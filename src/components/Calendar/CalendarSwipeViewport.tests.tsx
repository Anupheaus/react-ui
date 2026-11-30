import { act, fireEvent, render } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { CalendarSwipeViewport } from './CalendarSwipeViewport';

/** Wednesday 16 September 2026. */
const VIEWING_DATE = new Date(2026, 8, 16);

interface TouchPoint {
  clientX: number;
  clientY: number;
}

const renderPanel = (date: Date) => <span>{date.toDateString()}</span>;

/** jsdom's TouchEvent cannot be given touch lists, so build a plain event and attach them. */
function fireTouch(target: Element, type: 'touchstart' | 'touchmove' | 'touchend', point: TouchPoint | undefined): Event {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const touches = point == null ? [] : [point];
  Object.defineProperties(event, {
    touches: { value: type === 'touchend' ? [] : touches },
    changedTouches: { value: touches },
  });
  act(() => { target.dispatchEvent(event); });
  return event;
}

function swipe(target: Element, points: TouchPoint[]): Event[] {
  const [start, ...moves] = points;
  const events = [fireTouch(target, 'touchstart', start)];
  moves.forEach(movePoint => events.push(fireTouch(target, 'touchmove', movePoint)));
  events.push(fireTouch(target, 'touchend', moves.at(-1) ?? start));
  return events;
}

function renderViewport(onViewingDateChange?: (date: Date) => void, viewingDate: Date = VIEWING_DATE) {
  const result = render(
    <CalendarSwipeViewport view="day" viewingDate={viewingDate} onViewingDateChange={onViewingDateChange} renderPanel={renderPanel} />,
  );
  const viewport = result.container.querySelector('calendar-swipe-viewport')!;
  const getTrack = () => viewport.firstElementChild as HTMLElement;
  return { ...result, viewport, getTrack };
}

describe('CalendarSwipeViewport', () => {
  it('renders the previous, current and next periods with the current one centred', () => {
    const { viewport, getTrack } = renderViewport();
    const panelTexts = Array.from(getTrack().children).map(panel => panel.textContent);
    expect(panelTexts).toEqual([
      new Date(2026, 8, 15).toDateString(),
      VIEWING_DATE.toDateString(),
      new Date(2026, 8, 17).toDateString(),
    ]);
    expect(viewport).not.toBeNull();
    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
    expect(getTrack().style.transition).toBe('none');
  });

  it('follows a horizontal drag and prevents the browser history gesture', () => {
    const { viewport, getTrack } = renderViewport();
    fireTouch(viewport, 'touchstart', { clientX: 200, clientY: 100 });
    const moveEvent = fireTouch(viewport, 'touchmove', { clientX: 170, clientY: 102 });

    expect(moveEvent.defaultPrevented).toBe(true);
    expect(getTrack().style.transform).toContain('-30px');
    expect(getTrack().style.transition).toBe('none');
  });

  it('ignores tiny movements below the direction-lock threshold', () => {
    const { viewport, getTrack } = renderViewport();
    fireTouch(viewport, 'touchstart', { clientX: 200, clientY: 100 });
    const moveEvent = fireTouch(viewport, 'touchmove', { clientX: 198, clientY: 101 });

    expect(moveEvent.defaultPrevented).toBe(false);
    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
  });

  it('commits to the next period when swiped left past the threshold', () => {
    const onViewingDateChange = vi.fn();
    const { viewport, getTrack } = renderViewport(onViewingDateChange);

    swipe(viewport, [{ clientX: 300, clientY: 100 }, { clientX: 250, clientY: 100 }, { clientX: 200, clientY: 100 }]);

    expect(getTrack().style.transform).toBe(`translateX(${-200 / 3}%)`);
    expect(getTrack().style.transition).toContain('transform');
    fireEvent.transitionEnd(getTrack());
    expect(onViewingDateChange).toHaveBeenCalledWith(new Date(2026, 8, 17));
  });

  it('commits to the previous period when swiped right past the threshold', () => {
    const onViewingDateChange = vi.fn();
    const { viewport, getTrack } = renderViewport(onViewingDateChange);

    swipe(viewport, [{ clientX: 100, clientY: 100 }, { clientX: 200, clientY: 100 }]);

    expect(getTrack().style.transform).toBe('translateX(0%)');
    fireEvent.transitionEnd(getTrack());
    expect(onViewingDateChange).toHaveBeenCalledWith(new Date(2026, 8, 15));
  });

  it('snaps back to the centre when the swipe is too short', () => {
    const onViewingDateChange = vi.fn();
    const { viewport, getTrack } = renderViewport(onViewingDateChange);

    swipe(viewport, [{ clientX: 200, clientY: 100 }, { clientX: 170, clientY: 100 }]);

    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
    expect(getTrack().style.transition).toContain('transform');
    fireEvent.transitionEnd(getTrack());
    expect(onViewingDateChange).not.toHaveBeenCalled();
    expect(getTrack().style.transition).toBe('none');
  });

  it('ignores vertical swipes', () => {
    const onViewingDateChange = vi.fn();
    const { viewport, getTrack } = renderViewport(onViewingDateChange);

    const [, moveEvent] = swipe(viewport, [{ clientX: 200, clientY: 100 }, { clientX: 195, clientY: 300 }]);

    expect(moveEvent!.defaultPrevented).toBe(false);
    expect(getTrack().style.transition).toBe('none');
    fireEvent.transitionEnd(getTrack());
    expect(onViewingDateChange).not.toHaveBeenCalled();
  });

  it('ignores new touches while a commit animation is running', () => {
    const { viewport, getTrack } = renderViewport();
    swipe(viewport, [{ clientX: 300, clientY: 100 }, { clientX: 200, clientY: 100 }]);
    const committedTransform = getTrack().style.transform;

    swipe(viewport, [{ clientX: 100, clientY: 100 }, { clientX: 250, clientY: 100 }]);

    expect(getTrack().style.transform).toBe(committedTransform);
  });

  it('returns to the centre after a commit with no change handler', () => {
    const { viewport, getTrack } = renderViewport();
    swipe(viewport, [{ clientX: 300, clientY: 100 }, { clientX: 200, clientY: 100 }]);

    fireEvent.transitionEnd(getTrack());

    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
    expect(getTrack().style.transition).toBe('none');
  });

  it('re-centres instantly when the viewing date changes', () => {
    const onViewingDateChange = vi.fn();
    const { viewport, getTrack, rerender } = renderViewport(onViewingDateChange);
    swipe(viewport, [{ clientX: 300, clientY: 100 }, { clientX: 200, clientY: 100 }]);

    const nextDate = new Date(2026, 8, 17);
    rerender(<CalendarSwipeViewport view="day" viewingDate={nextDate} onViewingDateChange={onViewingDateChange} renderPanel={renderPanel} />);

    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
    expect(getTrack().children[1]!.textContent).toBe(nextDate.toDateString());
  });

  it('ignores touch events without touch points and moves without a start', () => {
    const { viewport, getTrack } = renderViewport();
    fireTouch(viewport, 'touchmove', { clientX: 100, clientY: 100 });
    fireTouch(viewport, 'touchend', { clientX: 100, clientY: 100 });
    fireTouch(viewport, 'touchstart', undefined);
    fireTouch(viewport, 'touchmove', { clientX: 10, clientY: 100 });

    expect(getTrack().style.transform).toBe(`translateX(${-100 / 3}%)`);
  });
});
