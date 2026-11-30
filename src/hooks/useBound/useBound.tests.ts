import { renderHook } from '@testing-library/react';
import { useBound, useDelegatedBound } from './useBound';

describe('useBound', () => {
  it('returns the same function reference across renders', () => {
    const { result, rerender } = renderHook(() => useBound(() => 42));
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('calls the latest delegate when invoked', () => {
    let value = 1;
    const { result, rerender } = renderHook(() => useBound(() => value));
    const bound = result.current;
    value = 2;
    rerender();
    expect(bound()).toBe(2);
  });

  it('passes arguments through to the delegate', () => {
    const { result } = renderHook(() => useBound((a: number, b: number) => a + b));
    expect(result.current(3, 4)).toBe(7);
  });
});

describe('useDelegatedBound (useBound.ts)', () => {
  it('returns the same bound function for the same arguments across renders', () => {
    const { result, rerender } = renderHook(() => useDelegatedBound((name: string) => () => name));
    const first = result.current('alpha');
    rerender();
    expect(result.current('alpha')).toBe(first);
  });

  it('returns a different bound function for different arguments', () => {
    const { result } = renderHook(() => useDelegatedBound((name: string) => () => name));
    expect(result.current('alpha')).not.toBe(result.current('beta'));
    expect(result.current('beta')()).toBe('beta');
  });

  it('calls the delegate from the latest render', () => {
    let suffix = 'one';
    const { result, rerender } = renderHook(() => useDelegatedBound((name: string) => () => `${name}-${suffix}`));
    const bound = result.current('alpha');
    suffix = 'two';
    rerender();
    result.current('alpha');
    expect(bound()).toBe('alpha-two');
  });

  it('reflects the latest delegate in toString()', () => {
    const { result } = renderHook(() => useBound(function namedDelegate() { return 1; }));
    expect(result.current.toString()).toContain('namedDelegate');
  });

  it('still binds when the arguments cannot be stringified, logging the failure', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => void 0);
    const { result } = renderHook(() => useDelegatedBound((value: bigint) => () => value * 2n));
    expect(result.current(21n)()).toBe(42n);
    expect(consoleError).toHaveBeenCalledWith('Error stringifying args for useDelegatedBound', expect.objectContaining({ args: [21n] }));
    consoleError.mockRestore();
  });
});
