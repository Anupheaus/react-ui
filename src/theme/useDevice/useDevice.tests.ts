import { act, renderHook } from '@testing-library/react';
import { useDevice } from './useDevice';
import { mobileQuery, touchPointerQuery } from './deviceQueries';

type ChangeListener = () => void;

/** A controllable matchMedia: `setMatching` changes which queries match and notifies the listeners. */
function installMatchMedia(initiallyMatching: string[]) {
  let matching = new Set(initiallyMatching);
  const listeners = new Set<ChangeListener>();
  const removeEventListener = vi.fn((_type: string, listener: ChangeListener) => { listeners.delete(listener); });
  const matchMedia = vi.fn((query: string) => ({
    get matches() { return matching.has(query); },
    addEventListener: (_type: string, listener: ChangeListener) => { listeners.add(listener); },
    removeEventListener,
  }));
  vi.stubGlobal('matchMedia', matchMedia);
  return {
    listeners,
    removeEventListener,
    setMatching(queries: string[]) {
      matching = new Set(queries);
      listeners.forEach(listener => listener());
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useDevice', () => {
  it('reports web when no touch query matches', () => {
    installMatchMedia([]);
    const { result } = renderHook(() => useDevice());
    expect(result.current).toBe('web');
  });

  it('reports mobile on a narrow touch device', () => {
    installMatchMedia([touchPointerQuery, mobileQuery]);
    const { result } = renderHook(() => useDevice());
    expect(result.current).toBe('mobile');
  });

  it('re-renders with the new device when a media query changes', () => {
    const media = installMatchMedia([]);
    const { result } = renderHook(() => useDevice());

    act(() => { media.setMatching([touchPointerQuery]); });

    expect(result.current).toBe('tablet');
  });

  it('stops listening when unmounted', () => {
    const media = installMatchMedia([]);
    const { unmount } = renderHook(() => useDevice());
    expect(media.listeners.size).toBeGreaterThan(0);

    unmount();

    expect(media.listeners.size).toBe(0);
    expect(media.removeEventListener).toHaveBeenCalled();
  });

  it('reports web when matchMedia is not available', () => {
    vi.stubGlobal('matchMedia', undefined);
    const { result, unmount } = renderHook(() => useDevice());
    expect(result.current).toBe('web');
    expect(() => unmount()).not.toThrow();
  });
});
