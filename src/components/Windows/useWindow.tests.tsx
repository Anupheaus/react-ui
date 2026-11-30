import type { ReactNode } from 'react';
import { renderHook, act } from '@testing-library/react';
import { vi } from 'vitest';

// Control the device the hook sees. Each test sets currentDevice before rendering.
let currentDevice: 'web' | 'tablet' | 'mobile' = 'web';
// NOTE: Mutating currentDevice after renderHook does NOT trigger a re-render
// because the vi.mock bypasses useSyncExternalStore's subscribe mechanism.
// Set currentDevice before calling renderHook.
vi.mock('../../theme/useDevice', () => ({
  useDevice: () => currentDevice,
}));

import { useWindow } from './useWindow';
import { createWindow } from './createWindow';
import { WindowsManager, WINDOWS_DEFAULT_ID, DIALOGS_DEFAULT_ID } from './WindowsManager';
import { WindowRenderContext } from './WindowsContexts';

const RoutingTestWindow = createWindow('RoutingTestWindow', () => () => null);

function createDefaultManagers() {
  WindowsManager.getOrCreate(WINDOWS_DEFAULT_ID, 'uw-test-windows', 'windows');
  WindowsManager.getOrCreate(DIALOGS_DEFAULT_ID, 'uw-test-dialogs', 'dialogs');
}

beforeEach(() => {
  currentDevice = 'web';
  WindowsManager.remove(WINDOWS_DEFAULT_ID);
  WindowsManager.remove(DIALOGS_DEFAULT_ID);
});

afterEach(() => {
  WindowsManager.remove(WINDOWS_DEFAULT_ID);
  WindowsManager.remove(DIALOGS_DEFAULT_ID);
});

describe('useWindow device routing', () => {
  it('opens into the windows manager on web', async () => {
    createDefaultManagers();
    const { result } = renderHook(() => useWindow(RoutingTestWindow));
    await act(async () => { await result.current.openRoutingTestWindow('rt-web'); });
    expect(WindowsManager.get(WINDOWS_DEFAULT_ID).has('rt-web')).toBe(true);
    expect(WindowsManager.get(DIALOGS_DEFAULT_ID).has('rt-web')).toBe(false);
  });

  it('opens into the dialogs manager on mobile', async () => {
    createDefaultManagers();
    currentDevice = 'mobile';
    const { result } = renderHook(() => useWindow(RoutingTestWindow));
    await act(async () => { await result.current.openRoutingTestWindow('rt-mobile'); });
    expect(WindowsManager.get(DIALOGS_DEFAULT_ID).has('rt-mobile')).toBe(true);
    expect(WindowsManager.get(WINDOWS_DEFAULT_ID).has('rt-mobile')).toBe(false);
  });

  it('opens into the windows manager on tablet', async () => {
    createDefaultManagers();
    currentDevice = 'tablet';
    const { result } = renderHook(() => useWindow(RoutingTestWindow));
    await act(async () => { await result.current.openRoutingTestWindow('rt-tablet'); });
    expect(WindowsManager.get(WINDOWS_DEFAULT_ID).has('rt-tablet')).toBe(true);
    expect(WindowsManager.get(DIALOGS_DEFAULT_ID).has('rt-tablet')).toBe(false);
  });

  it('throws a clear error on mobile when no dialogs manager is mounted', async () => {
    WindowsManager.getOrCreate(WINDOWS_DEFAULT_ID, 'uw-test-windows', 'windows');
    currentDevice = 'mobile';
    const { result } = renderHook(() => useWindow(RoutingTestWindow));
    await expect(result.current.openRoutingTestWindow('rt-none'))
      .rejects.toThrow(/No default dialogs manager found/);
  });
});

const ArgsTestWindow = createWindow('ArgsTestWindow', () => (label: string) => <span>{label}</span>);
const DialogOnlyTestWindow = createWindow('DialogOnlyTestWindow', () => () => null, { dialogOnly: true });

/**
 * Creates the default windows manager with nothing rendering its windows, so every transition (opening, focusing,
 * maximizing, restoring) is finished as soon as the window state changes, as a rendered window would on its transition end.
 */
function createManagerFinishingTransitions(): WindowsManager {
  const manager = WindowsManager.getOrCreate(WINDOWS_DEFAULT_ID, 'uw-test-windows', 'windows');
  manager.subscribeToStateChanges(states => states.forEach(({ id }) => {
    manager.endEvent(id, 'opening');
    manager.endEvent(id, 'focusing');
    manager.endEvent(id, 'maximizing');
    manager.endEvent(id, 'restoring');
  }));
  return manager;
}

/** Allows the window to close and finishes its closing, recording the response it was closed with. */
function allowClosing(manager: WindowsManager, id: string): unknown[] {
  const responses: unknown[] = [];
  manager.subscribeToEventChanges(id, events => {
    if (events.allowClosing != null) {
      responses.push(manager.get(id).closingResponse);
      events.allowClosing.resolve();
    }
    events.closing?.resolve();
  });
  return responses;
}

describe('useWindow with a window definition', () => {
  it('opens a window with its arguments under the given id', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));

    await act(async () => { await result.current.openArgsTestWindow('args-1', 'first'); });

    expect(manager.get('args-1')).toEqual(expect.objectContaining({ definitionId: 'args-1', windowTypeName: 'ArgsTestWindow', managerId: WINDOWS_DEFAULT_ID, args: ['first'] }));
  });

  it('opens a window with an initial state given after its arguments', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));

    await act(async () => { await result.current.openArgsTestWindow('args-1', 'first', { width: 300, isMaximized: true }); });

    expect(manager.get('args-1')).toEqual(expect.objectContaining({ args: ['first'], width: 300, isMaximized: true }));
  });

  it('keeps an extra argument that is not an initial state as an argument', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));
    const openWithExtraArgument = result.current.openArgsTestWindow as (...args: unknown[]) => Promise<void>;

    await act(async () => { await openWithExtraArgument('args-1', 'first', 'second'); });

    expect(manager.get('args-1').args).toEqual(['first', 'second']);
  });

  it('refuses to open a window without an id', async () => {
    createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));
    const openWithoutId = result.current.openArgsTestWindow as (...args: unknown[]) => Promise<void>;

    await expect(openWithoutId()).rejects.toThrow('useWindow(definition) requires id as first argument to open. Got: undefined');
  });

  it('focuses, maximizes, restores and closes a window by id', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));
    await act(async () => { await result.current.openArgsTestWindow('args-1', 'first'); });
    await act(async () => { await result.current.openArgsTestWindow('args-2', 'second'); });

    await act(async () => { await result.current.focusArgsTestWindow('args-1'); });
    expect(manager.isFocused('args-1')).toBe(true);

    await act(async () => { await result.current.maximizeArgsTestWindow('args-2'); });
    expect(manager.get('args-2').isMaximized).toBe(true);
    expect(manager.isFocused('args-2')).toBe(true);

    await act(async () => { await result.current.restoreArgsTestWindow('args-2'); });
    expect(manager.get('args-2').isMaximized).toBe(false);

    allowClosing(manager, 'args-2');
    await act(async () => { await result.current.closeArgsTestWindow('args-2'); });
    expect(manager.has('args-2')).toBe(false);
    expect(manager.has('args-1')).toBe(true);
  });

  it('closes a window by id with a response', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow));
    await act(async () => { await result.current.openArgsTestWindow('args-1', 'first'); });
    await act(async () => { await result.current.openArgsTestWindow('args-2', 'second'); });
    const closingResponses = allowClosing(manager, 'args-1');
    const closeById = result.current.closeArgsTestWindow as (id: string, response?: string) => Promise<void>;

    await act(async () => { await closeById('args-1', 'saved'); });

    expect(closingResponses).toEqual(['saved']);
    expect(manager.has('args-1')).toBe(false);
    expect(manager.has('args-2')).toBe(true);
  });

  it('refuses a dialog-only window', () => {
    createManagerFinishingTransitions();

    expectRenderHookToThrow(() => useWindow(DialogOnlyTestWindow as unknown as typeof ArgsTestWindow),
      'Window "DialogOnlyTestWindow" is dialog-only and cannot be used with useWindow. Use useDialog instead.');
  });
});

describe('useWindow with a fixed id', () => {
  it('opens, and closes with a response, the window with the given id', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow({ window: ArgsTestWindow, id: 'fixed' }));

    await act(async () => { await result.current.openArgsTestWindow('first'); });
    expect(manager.get('fixed').args).toEqual(['first']);

    const closingResponses = allowClosing(manager, 'fixed');
    await act(async () => { await result.current.closeArgsTestWindow('done'); });
    expect(closingResponses).toEqual(['done']);
    expect(manager.has('fixed')).toBe(false);
  });

  it('accepts the window and its id as separate arguments', async () => {
    const manager = createManagerFinishingTransitions();
    const { result } = renderHook(() => useWindow(ArgsTestWindow, 'separate'));

    await act(async () => { await result.current.openArgsTestWindow('first'); });

    expect(manager.get('separate').args).toEqual(['first']);
  });
});

interface WindowContentWrapperProps {
  children: ReactNode;
}

/** React reports render errors to jsdom and the console; swallow them so the expected throws do not flood the output. */
function suppressUncaughtRenderErrors(event: ErrorEvent): void {
  event.preventDefault();
}

function expectRenderHookToThrow(renderCallback: () => unknown, message: string): void {
  window.addEventListener('error', suppressUncaughtRenderErrors);
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => void 0);
  try {
    expect(() => renderHook(renderCallback)).toThrow(message);
  } finally {
    consoleError.mockRestore();
    window.removeEventListener('error', suppressUncaughtRenderErrors);
  }
}

describe('useWindow inside a window', () => {
  it('returns the title setter and close of the window it is rendered in', () => {
    const setTitle = vi.fn();
    const close = vi.fn(async () => void 0);
    const contextValue = { id: 'inside', managerId: WINDOWS_DEFAULT_ID, setTitle, close };
    const wrapper = ({ children }: WindowContentWrapperProps) => (
      <WindowRenderContext.Provider value={contextValue}>{children}</WindowRenderContext.Provider>
    );

    const { result } = renderHook(() => useWindow(), { wrapper });

    expect(result.current.setTitle).toBe(setTitle);
    expect(result.current.close).toBe(close);
  });

  it('explains that it must be used inside a window when it is not', () => {
    expectRenderHookToThrow(() => useWindow(), 'useWindow() with no arguments must be called from within window content.');
  });
});
