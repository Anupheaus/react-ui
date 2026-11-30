import { render, renderHook } from '@testing-library/react';
import { useDelegatedBound } from './useDelegatedBound';

describe('useDelegatedBound (useDelegatedBound.tsx)', () => {
  it('returns the same function for the same key and a different one for a different key', () => {
    let value = 0;
    const { result, rerender } = renderHook(() => useDelegatedBound((provided: string) => (): [number, string] => [value, provided]));
    const first = result.current('hey');
    expect(first()).toEqual([0, 'hey']);

    value = 1;
    rerender();
    const second = result.current('hey');
    expect(second).toBe(first);
    expect(second()).toEqual([1, 'hey']);

    const third = result.current('boo');
    expect(third).not.toBe(first);
    expect(third()).toEqual([1, 'boo']);
  });

  it('passes the inner arguments through to the latest delegate', () => {
    const { result } = renderHook(() => useDelegatedBound((prefix: string) => (name: string) => `${prefix} ${name}`));
    expect(result.current('Hello')('World')).toBe('Hello World');
  });

  it('treats functions with different bodies as different keys', () => {
    const { result } = renderHook(() => useDelegatedBound((format: () => string) => () => format()));
    const first = result.current(() => 'a');
    const second = result.current(() => 'b');
    expect(first).not.toBe(second);
    expect(second()).toBe('b');
  });

  it('accepts DOM elements and circular objects as arguments', () => {
    const onBound = vi.fn();
    function CircularTestComponent() {
      const bound = useDelegatedBound((element: HTMLElement | null) => () => onBound(element));
      return <div ref={element => bound(element)()} data-testid="circular" />;
    }
    const { getByTestId } = render(<CircularTestComponent />);
    expect(onBound).toHaveBeenCalledWith(getByTestId('circular'));
  });
});
