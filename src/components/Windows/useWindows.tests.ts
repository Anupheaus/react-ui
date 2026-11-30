import { act, renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { WindowsManager } from './WindowsManager';
import type { WindowState } from './WindowsModels';
import { useWindows } from './useWindows';

const MANAGER_ID = 'use-windows-tests';

let manager: WindowsManager;

function createState(id: string): WindowState {
  return { id, definitionId: id, args: [] };
}

beforeEach(() => {
  manager = WindowsManager.getOrCreate(MANAGER_ID, 'use-windows-tests-instance', 'windows');
  // Nothing renders these windows, so finish each transition as soon as the window state changes.
  manager.subscribeToStateChanges(states => states.forEach(({ id }) => {
    manager.endEvent(id, 'opening');
    manager.endEvent(id, 'focusing');
    manager.endEvent(id, 'maximizing');
    manager.endEvent(id, 'restoring');
  }));
});

afterEach(() => {
  WindowsManager.remove(MANAGER_ID);
});

describe('useWindows', () => {
  it('opens, focuses, maximizes, restores and closes windows of the given manager', async () => {
    const { result } = renderHook(() => useWindows(MANAGER_ID));

    await act(async () => {
      await result.current.openWindow(createState('first'));
      await result.current.openWindow(createState('second'));
    });
    expect(manager.entries.ids()).toEqual(['first', 'second']);

    await act(async () => { await result.current.focusWindow('first'); });
    expect(manager.isFocused('first')).toBe(true);

    await act(async () => { await result.current.maximizeWindow('second'); });
    expect(manager.get('second').isMaximized).toBe(true);

    await act(async () => { await result.current.restoreWindow('second'); });
    expect(manager.get('second').isMaximized).toBe(false);

    manager.subscribeToEventChanges('second', events => {
      events.allowClosing?.resolve();
      events.closing?.resolve();
    });
    await act(async () => { await result.current.closeWindow('second'); });
    expect(manager.has('second')).toBe(false);
  });

  it('throws when the manager does not exist', () => {
    // React reports the render error to jsdom and the console as well; keep the expected throw out of the output.
    const suppressUncaughtRenderError = (event: ErrorEvent) => event.preventDefault();
    window.addEventListener('error', suppressUncaughtRenderError);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => void 0);
    try {
      expect(() => renderHook(() => useWindows('missing-manager'))).toThrow('Window manager with id "missing-manager" not found.');
    } finally {
      consoleError.mockRestore();
      window.removeEventListener('error', suppressUncaughtRenderError);
    }
  });
});
