import type { ReactNode } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { vi } from 'vitest';
import { Window } from './Window';
import { WindowContent } from './WindowContent';
import { WindowActions } from './WindowActions';
import { WindowOkAction } from './WindowOkAction';
import { WindowRenderContext } from '../WindowsContexts';
import type { WindowRenderContextProps } from '../WindowsContexts';
import { WindowsManager } from '../WindowsManager';
import type { WindowEvents } from '../WindowsModels';

const { showError } = vi.hoisted(() => ({ showError: vi.fn() }));

vi.mock('../../Notifications', async importOriginal => ({
  ...await importOriginal<typeof import('../../Notifications')>(),
  useNotifications: () => ({ showError }),
}));

const MANAGER_ID = 'window-tests';
const WINDOW_ID = 'window-tests-window';
const OTHER_WINDOW_ID = 'window-tests-other-window';
const WINDOW_EVENTS: (keyof Omit<WindowEvents, 'id'>)[] = ['allowClosing', 'closing', 'focusing', 'maximizing', 'opening', 'restoring'];
/** Further than useDrag's 10px threshold, so the first move starts a drag. */
const DRAG_START_OFFSET = 20;

let manager: WindowsManager;

interface HarnessProps {
  close?: WindowRenderContextProps['close'];
  children: ReactNode;
}

function Harness({ close, children }: HarnessProps) {
  return (
    <WindowRenderContext.Provider value={{ id: WINDOW_ID, managerId: MANAGER_ID, close }}>
      {children}
    </WindowRenderContext.Provider>
  );
}

function getWindowElement(): HTMLElement {
  const element = document.querySelector(`window[data-window-id="${WINDOW_ID}"]`);
  if (element == null) throw new Error(`Window "${WINDOW_ID}" is not rendered.`);
  return element as HTMLElement;
}

function getTitlebarButton(iconType: string): HTMLElement {
  const button = document.querySelector(`titlebar icon[data-icon-type="${iconType}"]`)?.closest('button');
  if (button == null) throw new Error(`No "${iconType}" button in the titlebar.`);
  return button;
}

/** jsdom has no TransitionEvent; an Event carrying the property name is what the window listens for. */
function endTransition(target: HTMLElement, propertyName: string): void {
  const event = new Event('transitionend', { bubbles: true });
  Object.defineProperty(event, 'propertyName', { value: propertyName });
  act(() => { target.dispatchEvent(event); });
}

function dispatchMouse(target: EventTarget, type: string, x: number): void {
  act(() => { target.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 0, button: 0 })); });
}

function dragBy(handle: Element, offset: number): void {
  dispatchMouse(handle, 'mousedown', 0);
  dispatchMouse(document, 'mousemove', DRAG_START_OFFSET);
  dispatchMouse(document, 'mousemove', offset);
  dispatchMouse(document, 'mouseup', offset);
}

function endAllWindowEvents(): void {
  [WINDOW_ID, OTHER_WINDOW_ID].forEach(windowId => WINDOW_EVENTS.forEach(eventName => manager.endEvent(windowId, eventName)));
}

async function flushPromises(): Promise<void> {
  await act(async () => { await Promise.resolve(); });
}

/** jsdom's MouseEvent has no pageX/pageY; mirror the client coordinates of a page scrolled to the origin. */
beforeAll(() => {
  Object.defineProperties(MouseEvent.prototype, {
    pageX: { configurable: true, get(this: MouseEvent) { return this.clientX; } },
    pageY: { configurable: true, get(this: MouseEvent) { return this.clientY; } },
  });
});

afterAll(() => {
  Reflect.deleteProperty(MouseEvent.prototype, 'pageX');
  Reflect.deleteProperty(MouseEvent.prototype, 'pageY');
});

beforeEach(() => {
  showError.mockClear();
  manager = WindowsManager.getOrCreate(MANAGER_ID, `${MANAGER_ID}-instance`, 'windows');
  manager.add([{ id: WINDOW_ID, definitionId: 'WindowTests', args: [] }, { id: OTHER_WINDOW_ID, definitionId: 'WindowTests', args: [] }]);
});

afterEach(() => {
  endAllWindowEvents();
  WindowsManager.remove(MANAGER_ID);
  vi.restoreAllMocks();
});

describe('Window transitions', () => {
  it('finishes opening when its transform transition ends', () => {
    render(<Harness><Window title="Test"><WindowContent>body</WindowContent></Window></Harness>);

    endTransition(getWindowElement(), 'transform');

    expect(manager.endEvent(WINDOW_ID, 'opening')).toBe(false);
  });

  it('ignores transitions of the elements inside it', () => {
    render(<Harness><Window title="Test"><WindowContent><span data-testid="inner">body</span></WindowContent></Window></Harness>);

    endTransition(document.querySelector('[data-testid="inner"]') as HTMLElement, 'transform');

    expect(manager.endEvent(WINDOW_ID, 'opening')).toBe(true);
  });

  it('tells onFocus that it is focused once its focus transition ends', async () => {
    const onFocus = vi.fn();
    render(<Harness><Window title="Test" onFocus={onFocus}><WindowContent>body</WindowContent></Window></Harness>);

    let focusing: Promise<void> = Promise.resolve();
    act(() => { focusing = manager.focus(WINDOW_ID); });
    endTransition(getWindowElement(), 'filter');
    await act(async () => { await focusing; });

    expect(onFocus).toHaveBeenCalledWith(true);
  });

  it('asks onClosing before closing, then reports onClosed with the response once faded out', async () => {
    const onClosing = vi.fn(() => true);
    const onClosed = vi.fn();
    render(<Harness><Window title="Test" onClosing={onClosing} onClosed={onClosed}><WindowContent>body</WindowContent></Window></Harness>);
    endTransition(getWindowElement(), 'transform');

    let closing: Promise<void> = Promise.resolve();
    act(() => { closing = manager.close(WINDOW_ID, 'bye'); });
    await flushPromises();
    await flushPromises();

    expect(onClosing).toHaveBeenCalledWith('bye');
    expect(onClosed).not.toHaveBeenCalled();

    endTransition(getWindowElement(), 'opacity');
    await act(async () => { await closing; });

    expect(onClosed).toHaveBeenCalledWith('bye');
    expect(manager.has(WINDOW_ID)).toBe(false);
  });

  it('stays open when onClosing refuses', async () => {
    const onClosing = vi.fn(() => false);
    render(<Harness><Window title="Test" onClosing={onClosing}><WindowContent>body</WindowContent></Window></Harness>);

    await act(async () => { await manager.close(WINDOW_ID, 'bye'); });

    expect(onClosing).toHaveBeenCalledWith('bye');
    expect(manager.has(WINDOW_ID)).toBe(true);
  });

  it('maximizes and restores from its titlebar buttons, finishing each on its size transition', async () => {
    render(<Harness><Window title="Test"><WindowContent>body</WindowContent></Window></Harness>);
    endTransition(getWindowElement(), 'transform');

    fireEvent.click(getTitlebarButton('window-maximize'));
    await flushPromises();
    expect(manager.get(WINDOW_ID).isMaximized).toBe(true);
    endTransition(getWindowElement(), 'width');
    expect(manager.endEvent(WINDOW_ID, 'maximizing')).toBe(false);

    fireEvent.click(getTitlebarButton('window-restore'));
    await flushPromises();
    expect(manager.get(WINDOW_ID).isMaximized).toBe(false);
    endTransition(getWindowElement(), 'height');
    expect(manager.endEvent(WINDOW_ID, 'restoring')).toBe(false);
  });

  it('asks the manager to close it from its close button', async () => {
    const onClosing = vi.fn(() => false);
    render(<Harness><Window title="Test" onClosing={onClosing}><WindowContent>body</WindowContent></Window></Harness>);

    fireEvent.click(getTitlebarButton('window-close'));
    await flushPromises();
    await flushPromises();

    expect(onClosing).toHaveBeenCalledTimes(1);
  });
});

describe('Window moving and resizing', () => {
  it('remembers where it was dragged to', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(120);
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(80);
    render(<Harness><Window title="Test"><WindowContent>body</WindowContent></Window></Harness>);

    dragBy(document.querySelector('titlebar') as HTMLElement, 60);

    expect(manager.get(WINDOW_ID)).toEqual(expect.objectContaining({ x: 120, y: 80 }));
  });

  it('stops its transitions while being resized and remembers the size it was resized to', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(320);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(240);
    render(<Harness><Window title="Test"><WindowContent>body</WindowContent></Window></Harness>);
    const handle = document.querySelector('window-resizer-right') as HTMLElement;

    dispatchMouse(handle, 'mousedown', 0);
    dispatchMouse(document, 'mousemove', DRAG_START_OFFSET);
    expect(getWindowElement()).toHaveClass('stop-transitions');
    dispatchMouse(document, 'mouseup', DRAG_START_OFFSET);

    expect(getWindowElement()).not.toHaveClass('stop-transitions');
    expect(manager.get(WINDOW_ID)).toEqual(expect.objectContaining({ width: 320, height: 240 }));
  });

  it('cannot be resized when resizing is disabled', () => {
    render(<Harness><Window title="Test" disableResize><WindowContent>body</WindowContent></Window></Harness>);

    expect(document.querySelector('window-resizer')).toBeNull();
  });
});

describe('Window as a modal dialog', () => {
  function renderModal(children: ReactNode) {
    return render(<Harness><Window title="Modal title" isModal hideMaximizeButton>{children}</Window></Harness>);
  }

  it('is announced as a modal dialog named by its title', () => {
    renderModal(<WindowContent>body</WindowContent>);
    const windowElement = getWindowElement();

    expect(windowElement).toHaveAttribute('role', 'dialog');
    expect(windowElement).toHaveAttribute('aria-modal', 'true');
    expect(windowElement).toHaveAttribute('aria-labelledby', `${WINDOW_ID}-title`);
    expect(document.getElementById(`${WINDOW_ID}-title`)?.textContent).toBe('Modal title');
  });

  it('moves focus to its first control when it opens', () => {
    renderModal(<WindowContent><button>First</button><button>Last</button></WindowContent>);

    expect(document.activeElement).toBe(getTitlebarButton('window-close'));
  });

  it('keeps Tab and Shift+Tab cycling through its own controls', () => {
    const { getByText } = renderModal(<WindowContent><button>First</button><button>Last</button></WindowContent>);
    const closeButton = getTitlebarButton('window-close');
    const lastButton = getByText('Last');

    lastButton.focus();
    expect(fireEvent.keyDown(lastButton, { key: 'Tab' })).toBe(false);
    expect(document.activeElement).toBe(closeButton);

    expect(fireEvent.keyDown(closeButton, { key: 'Tab', shiftKey: true })).toBe(false);
    expect(document.activeElement).toBe(lastButton);
  });

  it('leaves Tab alone between its own controls and for other keys', () => {
    const { getByText } = renderModal(<WindowContent><button>First</button><button>Last</button></WindowContent>);
    const firstButton = getByText('First');
    firstButton.focus();

    expect(fireEvent.keyDown(firstButton, { key: 'Tab' })).toBe(true);
    expect(fireEvent.keyDown(firstButton, { key: 'Enter' })).toBe(true);
  });

  it('gives focus back to what had it before once it goes', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();

    const { unmount } = renderModal(<WindowContent>body</WindowContent>);
    expect(document.activeElement).not.toBe(opener);

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});

describe('WindowActions', () => {
  it('saves when the window is valid', async () => {
    const onSave = vi.fn();
    const { getByText } = render(<Harness><Window title="Test"><WindowContent>body</WindowContent><WindowActions onSave={onSave} /></Window></Harness>);

    fireEvent.click(getByText('Save'));
    await flushPromises();

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(showError).not.toHaveBeenCalled();
  });

  it('refuses to save, explaining why, when its own validity check fails', async () => {
    const onSave = vi.fn();
    const { getByText } = render(<Harness><Window title="Test"><WindowActions onSave={onSave} onCheckIsValid={() => false} /></Window></Harness>);

    fireEvent.click(getByText('Save'));
    await flushPromises();

    expect(onSave).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledWith('There are validation errors in this window that must be fixed before saving.');
  });

  it('refuses to save outside a window, where nothing can vouch for its validity', async () => {
    const onSave = vi.fn();
    const { getByText } = render(<WindowActions onSave={onSave} />);

    fireEvent.click(getByText('Save'));
    await flushPromises();

    expect(onSave).not.toHaveBeenCalled();
    expect(showError).toHaveBeenCalledTimes(1);
  });

  it('shows no save button without onSave', () => {
    const { queryByText } = render(<Harness><Window title="Test"><WindowActions /></Window></Harness>);

    expect(queryByText('Save')).toBeNull();
  });
});

describe('WindowOkAction', () => {
  it('runs its click handler then closes the window with "ok"', async () => {
    const close = vi.fn(async () => void 0);
    const onClick = vi.fn(async () => void 0);
    const { getByText } = render(<Harness close={close}><WindowOkAction onClick={onClick} /></Harness>);

    fireEvent.click(getByText('Okay'));
    await flushPromises();

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith('ok');
  });

  it('closes through the manager when the window gives no close of its own', async () => {
    const onClosing = vi.fn(() => false);
    const { getByText } = render(<Harness>
      <Window title="Test" onClosing={onClosing}>
        <WindowContent><WindowOkAction>Done</WindowOkAction></WindowContent>
      </Window>
    </Harness>);

    fireEvent.click(getByText('Done'));
    await flushPromises();
    await flushPromises();

    expect(onClosing).toHaveBeenCalledWith('ok');
  });
});
