import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CalendarEntryHighlightProvider, useCalendarEntryHighlighting } from './CalenderEntryHighlightProvider';

const wrapper = ({ children }: { children: ReactNode }) => <CalendarEntryHighlightProvider>{children}</CalendarEntryHighlightProvider>;

function useTwoEntryHighlights() {
  return { first: useCalendarEntryHighlighting('first'), second: useCalendarEntryHighlighting('second') };
}

describe('useCalendarEntryHighlighting', () => {
  it('throws when used outside of a CalendarEntryHighlightProvider', () => {
    expect(() => renderHook(() => useCalendarEntryHighlighting('first'))).toThrow('No CalendarEntryHighlightProvider context found');
  });

  it('highlights one entry and dehighlights the others', () => {
    const { result } = renderHook(useTwoEntryHighlights, { wrapper });
    expect(result.current.first.isHighlighted).toBe(false);
    expect(result.current.first.isDehighlighted).toBe(false);

    act(() => result.current.first.highlight());

    expect(result.current.first.isHighlighted).toBe(true);
    expect(result.current.first.isDehighlighted).toBe(false);
    expect(result.current.second.isHighlighted).toBe(false);
    expect(result.current.second.isDehighlighted).toBe(true);
  });

  it('clears all highlighting only when the highlighted entry dehighlights itself', () => {
    const { result } = renderHook(useTwoEntryHighlights, { wrapper });
    act(() => result.current.first.highlight());

    act(() => result.current.second.dehighlight());
    expect(result.current.first.isHighlighted).toBe(true);

    act(() => result.current.first.dehighlight());
    expect(result.current.first.isHighlighted).toBe(false);
    expect(result.current.second.isDehighlighted).toBe(false);
  });
});
