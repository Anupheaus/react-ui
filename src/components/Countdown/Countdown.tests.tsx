import { act, render } from '@testing-library/react';
import type { DurationLikeObject } from 'luxon';
import { DateTime } from 'luxon';
import { Countdown } from './Countdown';

// A Countdown shows the time left until `to`, as hh:mm (optionally with days and seconds) or as readable text, and
// ticks every minute, or every second when seconds are shown.

const NOW = new Date('2026-03-01T09:00:00');

function inFuture(duration: DurationLikeObject): DateTime {
  return DateTime.fromJSDate(NOW).plus(duration);
}

function getText(container: HTMLElement): string | null | undefined {
  return container.querySelector('countdown')?.textContent;
}

describe('Countdown', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });

  afterEach(() => { vi.useRealTimers(); });

  it('shows hours and minutes left and ticks down every minute', () => {
    const { container } = render(<Countdown className="timer" to={inFuture({ hours: 2, minutes: 5, seconds: 30 })} />);
    expect(container.querySelector('countdown')).toHaveClass('timer');
    expect(getText(container)).toBe('02:05');

    act(() => { vi.advanceTimersByTime(60_000); });
    expect(getText(container)).toBe('02:04');
  });

  it('shows seconds and ticks every second when asked to', () => {
    const { container } = render(<Countdown to={inFuture({ hours: 2, minutes: 5, seconds: 30 })} showSeconds />);
    expect(getText(container)).toBe('02:05:30');

    act(() => { vi.advanceTimersByTime(1_000); });
    expect(getText(container)).toBe('02:05:29');
  });

  it('shows days when asked to', () => {
    const { container } = render(<Countdown to={inFuture({ days: 1, hours: 2, minutes: 5 })} showDays />);
    expect(getText(container)).toBe('1: 02:05');
  });

  describe('as readable text', () => {
    it('joins hours and minutes with "and"', () => {
      const { container } = render(<Countdown to={inFuture({ hours: 2, minutes: 5 })} asReadable />);
      expect(getText(container)).toBe('2 hours and 5 minutes');
    });

    it('uses the singular for one hour and one minute', () => {
      const { container } = render(<Countdown to={inFuture({ hours: 1, minutes: 1 })} asReadable />);
      expect(getText(container)).toBe('1 hour and 1 minute');
    });

    it('leaves out the hours when none are left', () => {
      const { container } = render(<Countdown to={inFuture({ minutes: 5 })} asReadable />);
      expect(getText(container)).toBe('5 minutes');
    });

    it('counts whole days as hours when days are not shown', () => {
      const { container } = render(<Countdown to={inFuture({ days: 1, hours: 2, minutes: 5 })} asReadable />);
      expect(getText(container)).toBe('26 hours and 5 minutes');
    });

    it('uses the singular for one day', () => {
      const { container } = render(<Countdown to={inFuture({ days: 1, hours: 2, minutes: 5 })} asReadable showDays />);
      expect(getText(container)).toBe('1 day, 2 hours and 5 minutes');
    });

    it('shows whole seconds when part of a second is left over', () => {
      const { container } = render(<Countdown to={inFuture({ minutes: 5, seconds: 1, milliseconds: 500 })} asReadable showSeconds />);
      expect(getText(container)).toBe('5 minutes and 1 second');
    });

    it('lists days, hours, minutes and seconds when all are shown', () => {
      const { container } = render(<Countdown to={inFuture({ days: 2, hours: 2, minutes: 5, seconds: 2 })} asReadable showDays showSeconds />);
      expect(getText(container)).toBe('2 days, 2 hours, 5 minutes and 2 seconds');

      act(() => { vi.advanceTimersByTime(1_000); });
      expect(getText(container)).toBe('2 days, 2 hours, 5 minutes and 1 second');
    });
  });

  it('stops ticking once unmounted', () => {
    const { unmount } = render(<Countdown to={inFuture({ hours: 1 })} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
