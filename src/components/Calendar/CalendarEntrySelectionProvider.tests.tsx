import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CalendarEntrySelectionProvider, useCalendarEntrySelection } from './CalendarEntrySelectionProvider';

const wrapper = ({ children }: { children: ReactNode }) => <CalendarEntrySelectionProvider>{children}</CalendarEntrySelectionProvider>;

function useTwoEntrySelections() {
  return { first: useCalendarEntrySelection('first'), second: useCalendarEntrySelection('second') };
}

describe('useCalendarEntrySelection', () => {
  it('throws when used outside of a CalendarEntrySelectionProvider', () => {
    expect(() => renderHook(() => useCalendarEntrySelection('first'))).toThrow('No CalendarEntrySelectionProvider context found');
  });

  it('selects one entry at a time', () => {
    const { result } = renderHook(useTwoEntrySelections, { wrapper });
    expect(result.current.first.isSelected).toBe(false);

    act(() => result.current.first.select());
    expect(result.current.first.isSelected).toBe(true);
    expect(result.current.second.isSelected).toBe(false);

    act(() => result.current.second.select());
    expect(result.current.first.isSelected).toBe(false);
    expect(result.current.second.isSelected).toBe(true);
  });

  it('only clears the selection when the selected entry deselects itself', () => {
    const { result } = renderHook(useTwoEntrySelections, { wrapper });
    act(() => result.current.first.select());

    act(() => result.current.second.deselect());
    expect(result.current.first.isSelected).toBe(true);

    act(() => result.current.first.deselect());
    expect(result.current.first.isSelected).toBe(false);
  });
});
