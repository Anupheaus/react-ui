import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactListItem } from '../../models';
import { InternalList } from './InternalList';
import type { ComponentProps } from 'react';
import type { InternalListActions, InternalListProps } from './InternalList';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { Dialogs } from '../Dialog/Dialogs';
import { List } from '../List';

// A list whose rows wrap to different heights (a history of "Moved from ... to ... by ..." lines) used to re-measure for
// ever: the row height came from the first rendered row, every window started on a different row, and each new height
// moved the window. React stopped with "Maximum update depth exceeded" and the page went blank. The list now settles:
// after a few changes it holds its height until its items change.

const LIST_HEIGHT = 400;
/** Far more rows than the list ever draws at once, so some are always left below the window. */
const ROW_COUNT = 300;
/** How many times the rows' height is changed in a row: far more than the list may follow. */
const MEASURE_COUNT = 40;
/** Long enough for the list's debounced row requests to land. */
const SETTLE_MS = 400;

const resizeCallbacks: Array<() => void> = [];

class MockResizeObserver {
  constructor(callback: () => void) { resizeCallbacks.push(callback); }
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

let rowHeight = 40;

const buildItems = (count: number): ReactListItem[] => Array.from({ length: count }, (_, index) => ({ id: `row-${index}`, text: `Row ${index}`, ordinal: index }));

beforeEach(() => {
  resizeCallbacks.length = 0;
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
  // jsdom has no layout: report the list's height and every row's height straight from the element.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function getBoundingClientRect(this: Element) {
    if (this.tagName === 'LIST-ITEM') return { height: rowHeight } as DOMRect;
    if (this.tagName === 'SCROLLER-CONTAINER') return { height: LIST_HEIGHT } as DOMRect;
    return { height: 0 } as DOMRect;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const listOf = (count: number) => <ThemeProvider theme={DefaultTheme}><Dialogs><List label="Changes" items={buildItems(count)} fullHeight /></Dialogs></ThemeProvider>;

/** The space the list keeps for the rows below its window: it moves whenever the list changes its row height. */
const footerHeight = (): string => (document.querySelector('lazy-load-footer') as HTMLElement).style.height;

/** The rows now measure `height` and the list's content has resized, as it does when the rows' text wraps differently. */
async function resizeRowsTo(height: number): Promise<void> {
  rowHeight = height;
  await act(async () => { resizeCallbacks.forEach(callback => callback()); });
}

describe('InternalList when its measured row height keeps changing', () => {
  it('stops following the measures after a few changes, so it can never re-render without end', async () => {
    rowHeight = 40;
    render(listOf(ROW_COUNT));
    await screen.findByText('Row 0');

    const seen = new Set<string>([footerHeight()]);
    // Alternating tall and short measures, many more than the list may follow.
    for (let measure = 0; measure < MEASURE_COUNT; measure += 1) {
      await resizeRowsTo(measure % 2 === 0 ? 100 : 20);
      seen.add(footerHeight());
    }

    // Written independently of the code: the starting height plus at most three changes.
    expect(seen.size).toBeLessThanOrEqual(4);
  });

  it('follows the measures again once its items change', async () => {
    rowHeight = 40;
    const { rerender } = render(listOf(ROW_COUNT));
    await screen.findByText('Row 0');
    for (let measure = 0; measure < MEASURE_COUNT; measure += 1) await resizeRowsTo(measure % 2 === 0 ? 100 : 20);
    // Let the list's own debounced requests for rows finish, so only the row height can move the footer.
    await act(async () => { await new Promise(resolve => setTimeout(resolve, SETTLE_MS)); });
    // Held: more measures change nothing.
    const held = new Set<string>();
    for (let measure = 0; measure < 6; measure += 1) {
      await resizeRowsTo(measure % 2 === 0 ? 100 : 20);
      held.add(footerHeight());
    }
    expect(held.size).toBe(1);

    rerender(listOf(ROW_COUNT - 10));
    await screen.findByText('Row 0');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, SETTLE_MS)); });
    await resizeRowsTo(100);
    const followed = new Set<string>();
    for (let measure = 0; measure < 6; measure += 1) {
      await resizeRowsTo(measure % 2 === 0 ? 20 : 100);
      followed.add(footerHeight());
    }

    expect(followed.size).toBeGreaterThan(1);
  });
});

// ─── Requests, scrolling and list-level options ───────────────────────────────

const REQUEST_TOTAL = 1000;

type ListRequestHandler = NonNullable<InternalListProps['onRequest']>;

function createRequestHandler(total: number) {
  return vi.fn<ListRequestHandler>(async ({ requestId, pagination }, response) => {
    const offset = pagination.offset ?? 0;
    const items = Array.from({ length: Math.min(pagination.limit, total - offset) }, (_, index) => ({ id: `row-${offset + index}`, text: `Row ${offset + index}` }));
    response({ requestId, items, total });
  });
}

const getScrollerContainer = (container: HTMLElement): HTMLElement => container.querySelector('scroller-container') as HTMLElement;

function scrollContainerTo(element: HTMLElement, { top = element.scrollTop, left = element.scrollLeft }: { top?: number; left?: number; }): void {
  element.scrollTop = top;
  element.scrollLeft = left;
  fireEvent.scroll(element);
}

type InternalListComponentProps = Partial<ComponentProps<typeof InternalList>>;

const renderInternalList = (props: InternalListComponentProps = {}) => render(
  <ThemeProvider theme={DefaultTheme}>
    <InternalList tagName="test-list" fullHeight {...props} />
  </ThemeProvider>,
);

describe('InternalList requests and scrolling', () => {
  it('requests the window of rows around the scroll position once the row height is known', async () => {
    rowHeight = 40;
    const onRequest = createRequestHandler(REQUEST_TOTAL);
    const { container } = renderInternalList({ onRequest });
    await screen.findByText('Row 0');

    scrollContainerTo(getScrollerContainer(container), { top: 2000 });

    // 400px list / 40px rows = 10 visible rows + 2 buffer; the window starts that many rows above the scrolled-to row.
    await waitFor(() => expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ pagination: expect.objectContaining({ offset: 37, limit: 24 }) }), expect.any(Function)));
  });

  it('clamps the requested window to the end of the data', async () => {
    rowHeight = 40;
    const onRequest = createRequestHandler(REQUEST_TOTAL);
    const { container } = renderInternalList({ onRequest });
    await screen.findByText('Row 0');

    scrollContainerTo(getScrollerContainer(container), { top: REQUEST_TOTAL * 40 });

    await waitFor(() => expect(onRequest).toHaveBeenCalledWith(expect.objectContaining({ pagination: { offset: 987, limit: 13 } }), expect.any(Function)));
  });

  it('reports vertical and horizontal scroll positions', async () => {
    const onScroll = vi.fn();
    const onScrollTopChange = vi.fn();
    const onScrollHorizontal = vi.fn();
    const { container } = renderInternalList({ items: buildItems(5), onScroll, onScrollTopChange, onScrollHorizontal });
    await screen.findByText('Row 0');

    scrollContainerTo(getScrollerContainer(container), { left: 25 });

    expect(onScrollHorizontal).toHaveBeenCalledWith(expect.objectContaining({ left: 25 }));
    expect(onScroll).toHaveBeenCalledWith(expect.objectContaining({ left: 25, top: 0 }));

    scrollContainerTo(getScrollerContainer(container), { top: 15 });
    expect(onScrollTopChange).toHaveBeenLastCalledWith(15);
    expect(onScrollHorizontal).toHaveBeenCalledTimes(1);
  });

  it('calls onError when the request fails', async () => {
    const onError = vi.fn();
    const onRequest = vi.fn<ListRequestHandler>(async () => { throw new Error('Request failed'); });
    renderInternalList({ onRequest, onError });

    await waitFor(() => expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: 'Request failed' })));
  });

  it('holds back rendering the items briefly when delayRenderingItems is set', async () => {
    renderInternalList({ items: buildItems(3), delayRenderingItems: true });
    expect(screen.queryByText('Row 0')).toBeNull();

    expect(await screen.findByText('Row 0')).toBeInTheDocument();
  });

  it('renders the sticky header content above the rows', async () => {
    renderInternalList({ items: buildItems(2), stickyHeader: <span>Sticky things</span> });
    expect(await screen.findByText('Sticky things')).toBeInTheDocument();
    expect(await screen.findByText('Row 0')).toBeInTheDocument();
  });

  it('exposes scrollTo and refresh through actions', async () => {
    rowHeight = 40;
    const onRequest = createRequestHandler(REQUEST_TOTAL);
    let listActions: InternalListActions | undefined;
    const { container } = renderInternalList({ onRequest, actions: receivedActions => { listActions = receivedActions; } });
    await screen.findByText('Row 0');
    const callCountBeforeRefresh = onRequest.mock.calls.length;

    act(() => listActions!.refresh());
    await waitFor(() => expect(onRequest.mock.calls.length).toBeGreaterThan(callCountBeforeRefresh));

    const scrollerContainer = getScrollerContainer(container);
    scrollerContainer.scrollTo = vi.fn();
    act(() => listActions!.scrollTo(120));
    expect(scrollerContainer.scrollTo).toHaveBeenCalled();
  });
});
