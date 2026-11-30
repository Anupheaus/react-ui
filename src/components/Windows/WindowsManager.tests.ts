import type { RecordsModifiedReason } from '@anupheaus/common';
import { vi } from 'vitest';
import { createWindow } from './createWindow';
import type { ActiveWindowState } from './InternalWindowModels';
import { DIALOGS_DEFAULT_ID, WINDOWS_DEFAULT_ID, WindowsManager } from './WindowsManager';
import type { WindowState } from './WindowsModels';

const MANAGER_ID = 'windows-manager-tests';
const DIALOGS_MANAGER_ID = 'windows-manager-tests-dialogs';
/** How long a window event may stay pending before the manager gives up waiting for its transition. */
const EVENT_TIMEOUT_MS = 4_000;

const GloballyDefinedWindow = createWindow('WindowsManagerTestsWindow', () => () => null);

let manager: WindowsManager;

function createState(id: string, extra: Partial<WindowState> = {}): WindowState {
  return { id, definitionId: id, args: [id], ...extra };
}

/** Opens a window and finishes its opening transition straight away. */
async function openWindow(id: string, extra: Partial<WindowState> = {}): Promise<void> {
  const opening = manager.open(createState(id, extra));
  manager.endEvent(id, 'opening');
  await opening;
}

/** Answers the window's "may I close?" question and finishes its closing transition, as a rendered window would. */
function respondToClosing(id: string, isAllowed: boolean): void {
  manager.subscribeToEventChanges(id, events => {
    if (events.allowClosing != null) {
      if (isAllowed) events.allowClosing.resolve(); else events.allowClosing.reject();
    }
    events.closing?.resolve();
  });
}

beforeEach(() => {
  manager = WindowsManager.getOrCreate(MANAGER_ID, 'windows-manager-tests-instance', 'windows');
});

afterEach(() => {
  WindowsManager.remove(MANAGER_ID);
  WindowsManager.remove(DIALOGS_MANAGER_ID);
  WindowsManager.remove(WINDOWS_DEFAULT_ID);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('WindowsManager registry', () => {
  it('reports the type of a registered manager and nothing for an unknown one', () => {
    expect(WindowsManager.getManagerType(MANAGER_ID)).toBe('windows');
    expect(WindowsManager.getManagerType('unknown-manager')).toBeUndefined();
  });

  it('throws when getting an unknown manager', () => {
    expect(() => WindowsManager.get('unknown-manager')).toThrow('Window manager with id "unknown-manager" not found.');
  });

  it('returns the same manager for the same id', () => {
    expect(WindowsManager.getOrCreate(MANAGER_ID, 'another-instance', 'windows')).toBe(manager);
  });

  it('finds a manager by id and type', () => {
    expect(WindowsManager.getManagerForType('windows', MANAGER_ID)).toBe(manager);
  });

  it('throws when the manager asked for by id does not exist', () => {
    expect(() => WindowsManager.getManagerForType('windows', 'unknown-manager')).toThrow('Window manager with id "unknown-manager" not found.');
  });

  it('throws when the manager asked for by id is of the other type', () => {
    WindowsManager.getOrCreate(DIALOGS_MANAGER_ID, 'dialogs-instance', 'dialogs');

    expect(() => WindowsManager.getManagerForType('windows', DIALOGS_MANAGER_ID)).toThrow(`Manager "${DIALOGS_MANAGER_ID}" is type "dialogs", not "windows".`);
  });

  it('finds the default manager of a type, and explains how to fix a missing one', () => {
    expect(() => WindowsManager.getManagerForType('windows')).toThrow('No default windows manager found. Ensure a Windows component is mounted.');
    expect(() => WindowsManager.getManagerForType('dialogs')).toThrow('No default dialogs manager found. Ensure a Dialogs component is mounted.');

    const defaultManager = WindowsManager.getOrCreate(WINDOWS_DEFAULT_ID, 'default-instance', 'windows');
    expect(WindowsManager.getManagerForType('windows')).toBe(defaultManager);
    expect(WindowsManager.getDefaultManagerId('dialogs')).toBe(DIALOGS_DEFAULT_ID);
  });
});

describe('WindowsManager windows', () => {
  it('opens windows in order, the last opened being focused', async () => {
    await openWindow('first');
    await openWindow('second');

    expect(manager.entries.ids()).toEqual(['first', 'second']);
    expect(manager.isFocused('second')).toBe(true);
    expect(manager.isFocused('first')).toBe(false);
    expect(manager.get('first')).toEqual(expect.objectContaining({ id: 'first', index: 0, isFocused: false, isPersistable: true }));
  });

  it('returns the arguments a window was opened with', async () => {
    await openWindow('first');

    expect(manager.getArgs('first')).toEqual(['first']);
    expect(() => manager.getArgs('missing')).toThrow('Window with id "missing" not found when trying to retrieve the args.');
  });

  it('throws when getting a window that is not open', () => {
    expect(manager.has('missing')).toBe(false);
    expect(() => manager.get('missing')).toThrow('Window with id "missing" not found.');
  });

  it('focuses an already open window instead of opening it again', async () => {
    await openWindow('first');
    await openWindow('second');

    const reopening = manager.open(createState('first'));
    manager.endEvent('first', 'focusing');
    await reopening;

    expect(manager.entries.ids()).toEqual(['second', 'first']);
  });

  it('adds stored windows once each, naming globally defined ones after their definition', async () => {
    manager.add([createState(GloballyDefinedWindow.name), createState('other')]);
    manager.add([createState('other')]);
    manager.endEvent(GloballyDefinedWindow.name, 'opening');
    manager.endEvent('other', 'opening');

    expect(manager.entries.ids()).toEqual([GloballyDefinedWindow.name, 'other']);
    expect(manager.get(GloballyDefinedWindow.name).windowTypeName).toBe(GloballyDefinedWindow.name);
    expect(manager.get('other').windowTypeName).toBeUndefined();
  });

  it('clears all of its windows', async () => {
    await openWindow('first');

    manager.clear();

    expect(manager.entries).toEqual([]);
  });
});

describe('WindowsManager state subscriptions', () => {
  it('tells a subscriber to all windows about every change', async () => {
    const callback = vi.fn<(states: ActiveWindowState[], reason: RecordsModifiedReason, hasChanged: boolean) => void>();
    manager.subscribeToStateChanges(callback);

    await openWindow('first');

    expect(callback).toHaveBeenCalledWith([expect.objectContaining({ id: 'first', isFocused: true })], 'add', true);
  });

  it('tells a subscriber to one window its current state at once, then about its changes only', async () => {
    await openWindow('first');
    const callback = vi.fn<(state: ActiveWindowState, reason: RecordsModifiedReason, hasChanged: boolean) => void>();

    manager.subscribeToStateChanges('first', callback);
    expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'first' }), 'add', true);

    await openWindow('second');
    expect(callback).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'first', isFocused: false }), 'add', false);
  });

  it('does not tell a subscriber about windows that have nothing to do with it', async () => {
    const callback = vi.fn();
    manager.subscribeToStateChanges('unrelated', callback);

    await openWindow('first');

    expect(callback).not.toHaveBeenCalled();
  });

  it('updates a window without telling its subscribers', async () => {
    await openWindow('first');
    const callback = vi.fn();
    manager.subscribeToStateChanges('first', callback);
    callback.mockClear();

    manager.updateStateWithoutNotifications({ ...createState('first'), width: 300 });

    expect(callback).not.toHaveBeenCalled();
    expect(manager.get('first').width).toBe(300);
  });

  it('refuses a subscription without a callback', () => {
    const subscribe = manager.subscribeToStateChanges as (...args: unknown[]) => unknown;

    expect(() => subscribe()).toThrow('Invalid arguments provided to subscribeToStateChanges.');
  });

  it('tells a window whether it is focused when the windows are reordered', async () => {
    await openWindow('first');
    await openWindow('second');
    const onFocused = vi.fn();
    manager.onFocused('first', onFocused);

    const focusing = manager.focus('first');
    manager.endEvent('first', 'focusing');
    await focusing;

    expect(onFocused).toHaveBeenCalledWith(true);
  });
});

describe('WindowsManager focus', () => {
  it('does nothing for a window that is not open, or that is already in front', async () => {
    await openWindow('first');
    const callback = vi.fn();
    manager.subscribeToStateChanges(callback);

    await manager.focus('missing');
    await manager.focus('first');

    expect(callback).not.toHaveBeenCalled();
  });

  it('shares one focusing between requests made while it is still in progress', async () => {
    await openWindow('first');
    await openWindow('second');

    const firstRequest = manager.focus('first');
    const secondRequest = manager.focus('first');
    manager.endEvent('first', 'focusing');
    await Promise.all([firstRequest, secondRequest]);

    expect(manager.entries.ids()).toEqual(['second', 'first']);
  });

  it('gives up waiting for a transition that never ends', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => void 0);
    const opening = manager.open(createState('first'));

    await vi.advanceTimersByTimeAsync(EVENT_TIMEOUT_MS);
    await opening;

    expect(warn).toHaveBeenCalledWith('Event opening for window first took too long to resolve.');
  });

  it('does not warn about a transition that ended in time', async () => {
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => void 0);

    await openWindow('first');
    await vi.advanceTimersByTimeAsync(EVENT_TIMEOUT_MS);

    expect(warn).not.toHaveBeenCalled();
  });
});

describe('WindowsManager events', () => {
  it('reports whether there was an event to end', async () => {
    expect(manager.endEvent('missing', 'opening')).toBe(false);

    const opening = manager.open(createState('first'));
    expect(manager.endEvent('first', 'closing')).toBe(false);
    expect(manager.endEvent('first', 'opening')).toBe(true);
    await opening;
  });
});

describe('WindowsManager close', () => {
  it('removes a window once it is allowed to close and has closed', async () => {
    await openWindow('first');
    respondToClosing('first', true);

    await manager.close('first', 'done');

    expect(manager.has('first')).toBe(false);
  });

  it('keeps a window open when its closing is refused, forgetting the response', async () => {
    await openWindow('first');
    respondToClosing('first', false);

    await manager.close('first', 'done');

    expect(manager.has('first')).toBe(true);
    expect(manager.get('first').closingResponse).toBeUndefined();
  });

  it('ignores a second close while the window is closing', async () => {
    await openWindow('first');
    const firstClose = manager.close('first', 'done');

    await manager.close('first', 'again');

    expect(manager.get('first').closingResponse).toBe('done');
    respondToClosing('first', true);
    manager.endEvent('first', 'allowClosing');
    await firstClose;
    expect(manager.has('first')).toBe(false);
  });

  it('ignores a focus while the window is closing', async () => {
    await openWindow('first');
    await openWindow('second');
    const closingStarted = new Promise<void>(resolve => manager.subscribeToEventChanges('first', events => {
      events.allowClosing?.resolve();
      if (events.closing != null) resolve();
    }));
    const closing = manager.close('first');
    await closingStarted;

    await manager.focus('first');

    expect(manager.entries.ids()).toEqual(['first', 'second']);
    manager.endEvent('first', 'closing');
    await closing;
  });

  it('finishes any transition still in progress when the window is removed', async () => {
    await openWindow('first');
    await openWindow('second');
    const focusing = manager.focus('first');
    respondToClosing('first', true);

    await manager.close('first');
    await focusing;

    expect(manager.has('first')).toBe(false);
  });
});

describe('WindowsManager maximize and restore', () => {
  it('maximizes and restores a window, bringing it to the front', async () => {
    await openWindow('first');
    await openWindow('second');

    const maximizing = manager.maximize('first');
    manager.endEvent('first', 'maximizing');
    manager.endEvent('first', 'focusing');
    await maximizing;
    expect(manager.get('first').isMaximized).toBe(true);
    expect(manager.isFocused('first')).toBe(true);

    const restoring = manager.restore('first');
    manager.endEvent('first', 'restoring');
    await restoring;
    expect(manager.get('first').isMaximized).toBe(false);
  });

  it('does nothing when the window is already in the requested state or is not open', async () => {
    await openWindow('maximized', { isMaximized: true });
    await openWindow('restored', { isMaximized: false });
    const callback = vi.fn();
    manager.subscribeToStateChanges(callback);

    await manager.maximize('maximized');
    await manager.restore('restored');
    await manager.maximize('missing');
    await manager.restore('missing');

    expect(callback).not.toHaveBeenCalled();
  });
});
