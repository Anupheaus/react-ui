import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { Calendar } from './Calendar';
import { CalendarView } from './CalendarView';
import type { CalendarEntriesProvider } from './useCalendarEntries';
import type { CalendarEntryRecord } from './CalendarModels';

vi.mock('use-resize-observer/polyfilled.js', () => ({
  default: () => ({ ref: () => undefined, width: undefined, height: undefined }),
}));

// `isTouchEnvironment` is evaluated at import time, so mock it to flip per test.
let isTouch = false;
vi.mock('./calendarNavigation', async importOriginal => {
  const actual = await importOriginal<typeof import('./calendarNavigation')>();
  return { ...actual, get isTouchEnvironment() { return isTouch; } };
});

// jsdom has no layout, so the week and day views' scroller has nothing to scroll.
beforeAll(() => { Element.prototype.scrollTo = () => undefined; });

beforeEach(() => { isTouch = false; });

/** Wednesday 16 September 2026, mid-morning. */
const VIEWING_DATE = new Date(2026, 8, 16, 10);

const createEntry = (overrides: Partial<CalendarEntryRecord> = {}): CalendarEntryRecord => ({
  id: 'meeting',
  title: 'Team meeting',
  startDate: new Date(2026, 8, 16, 9),
  endDate: new Date(2026, 8, 16, 10),
  ...overrides,
});

const getDayEntry = (title: string): HTMLElement => {
  const element = screen.getByText(title).closest('calendar-day-view-entry-content');
  if (element == null) throw new Error(`Expected a day view entry for "${title}"`);
  return element as HTMLElement;
};

describe('Calendar', () => {
  describe('onEntries mode', () => {
    it('requests the visible range and renders the entries pushed back', async () => {
      const onEntries = vi.fn<CalendarEntriesProvider>((_range, setEntries) => setEntries([createEntry()]));
      const { container } = render(<Calendar view="day" viewingDate={VIEWING_DATE} onEntries={onEntries} />);

      expect(await screen.findByText('Team meeting')).toBeInTheDocument();
      const [range] = onEntries.mock.calls[0]!;
      expect(range.from).toEqual(new Date(2026, 8, 16));
      expect(range.to.getDate()).toBe(16);
      expect(container.querySelector('calendar-swipe-viewport')).toBeNull();
    });

    it('re-renders when the provider pushes updated entries', async () => {
      let pushEntries: ((entries: readonly CalendarEntryRecord[]) => void) | undefined;
      const onEntries: CalendarEntriesProvider = (_range, setEntries) => { pushEntries = setEntries; };
      render(<Calendar view="day" viewingDate={VIEWING_DATE} onEntries={onEntries} />);
      await waitFor(() => expect(pushEntries).toBeDefined());

      act(() => pushEntries!([createEntry({ title: 'Pushed later' })]));

      expect(await screen.findByText('Pushed later')).toBeInTheDocument();
    });

    it('uses a swipe carousel spanning the neighbouring periods on touch devices', async () => {
      isTouch = true;
      const onEntries = vi.fn<CalendarEntriesProvider>();
      const { container } = render(<Calendar view="day" viewingDate={VIEWING_DATE} onEntries={onEntries} />);

      expect(container.querySelector('calendar-swipe-viewport')).not.toBeNull();
      expect(container.querySelectorAll('calendar-day-view')).toHaveLength(3);
      await waitFor(() => expect(onEntries).toHaveBeenCalled());
      const [range] = onEntries.mock.calls[0]!;
      expect(range.from).toEqual(new Date(2026, 8, 15));
      expect(range.to.getDate()).toBe(17);
    });
  });

  describe('day view entries', () => {
    it('selects an entry when it is clicked', () => {
      const onSelect = vi.fn();
      const entry = createEntry();
      render(<Calendar view="day" viewingDate={VIEWING_DATE} entries={[entry]} onSelect={onSelect} />);

      fireEvent.click(getDayEntry('Team meeting'));

      expect(onSelect).toHaveBeenCalledWith(entry);
    });

    it('renders the entry icon and uses the entry colour', () => {
      render(<Calendar view="day" viewingDate={VIEWING_DATE} entries={[createEntry({ icon: 'tick', color: 'rgb(255, 0, 0)' })]} />);
      const entryContent = getDayEntry('Team meeting');
      expect(entryContent.querySelector('[data-icon-type="tick"]')).not.toBeNull();
      expect(entryContent.style.backgroundColor).toBe('rgb(255, 0, 0)');
    });

    it('lays out overlapping entries side by side and drops entries on other days', () => {
      const entries = [
        createEntry({ id: 'first', title: 'First' }),
        createEntry({ id: 'second', title: 'Second', startDate: new Date(2026, 8, 16, 9, 30), endDate: new Date(2026, 8, 16, 11) }),
        createEntry({ id: 'other-day', title: 'Other day', startDate: new Date(2026, 8, 18, 9), endDate: new Date(2026, 8, 18, 10) }),
      ];
      render(<Calendar view="day" viewingDate={VIEWING_DATE} entries={entries} />);

      const firstEntry = getDayEntry('First').parentElement!;
      const secondEntry = getDayEntry('Second').parentElement!;
      expect(firstEntry.style.width).toBe('50%');
      expect(secondEntry.style.left).toBe('50%');
      expect(screen.queryByText('Other day')).toBeNull();
    });

    it('expands a truncated entry on hover and selects it from the overlay', async () => {
      const onSelect = vi.fn();
      const entry = createEntry({ title: 'A very long title that does not fit' });
      // jsdom has no layout: make every element report content wider than its box so the entry is seen as truncated.
      const scrollWidthSpy = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300);
      const clientWidthSpy = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
      try {
        render(<Calendar view="day" viewingDate={VIEWING_DATE} entries={[entry]} onSelect={onSelect} />);

        fireEvent.mouseEnter(getDayEntry('A very long title that does not fit'));

        await waitFor(() => expect(document.querySelector('.MuiPopover-paper')).not.toBeNull());
        const overlayPaper = document.querySelector('.MuiPopover-paper') as HTMLElement;
        expect(overlayPaper.textContent).toBe('A very long title that does not fit');

        fireEvent.click(overlayPaper);
        expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: 'meeting' }));
        await waitFor(() => expect(document.querySelector('.MuiPopover-paper')).toBeNull());
      } finally {
        scrollWidthSpy.mockRestore();
        clientWidthSpy.mockRestore();
      }
    });
  });

  describe('CalendarView', () => {
    it('renders nothing for an unknown view', () => {
      const unknownView = 'year' as unknown as 'month';
      const { container } = render(<CalendarView view={unknownView} viewingDate={VIEWING_DATE} entries={[]} onSelect={() => void 0} />);
      expect(container.innerHTML).toBe('');
    });
  });
});
