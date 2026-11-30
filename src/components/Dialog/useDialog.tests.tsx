import type { ReactNode } from 'react';
import { useState } from 'react';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { useBound } from '../../hooks';
import { WindowsManager } from '../Windows/WindowsManager';
import type { UseDialogApi } from '../Windows/WindowsModels';
import type { DialogDefinitionUtils } from './createDialog';
import { createDialog } from './createDialog';
import { Dialogs } from './Dialogs';
import { useDialog } from './useDialog';

// useDialog returns open/close/focus/restore/maximize functions named after the dialog. Opening resolves with whatever the
// dialog closed with, whether the dialog closed itself or the caller closed it with a response.

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

afterEach(() => { vi.restoreAllMocks(); });

const GreetingDialog = createDialog('GreetingDialog', ({ Dialog, Content }: DialogDefinitionUtils<string | undefined>) => (name: string) => (
  <Dialog title="Greeting">
    <Content>Hello {name}</Content>
  </Dialog>
));

function renderInApp(children: ReactNode) {
  return render(<ThemeProvider theme={DefaultTheme}><Dialogs>{children}</Dialogs></ThemeProvider>);
}

/** jsdom runs no CSS transitions: end a closing window's fade-out as the browser would, so it is removed. */
function endDialogFadeOut() {
  const element = document.querySelector('window');
  if (element == null) return;
  const event = new Event('transitionend');
  Object.assign(event, { propertyName: 'opacity' });
  element.dispatchEvent(event);
}

function getDialogsManager(): WindowsManager {
  return WindowsManager.get(WindowsManager.DIALOGS_DEFAULT_ID);
}

type ManagerMethodName = 'open' | 'focus' | 'restore' | 'maximize';

const restoreManagerMethods: Array<() => void> = [];

/** vi.spyOn cannot wrap the manager's methods here, so wrap one by hand (still calling through) and undo it after the test. */
function watchManagerMethod(manager: WindowsManager, methodName: ManagerMethodName) {
  const original = manager[methodName] as (...args: unknown[]) => Promise<void>;
  const watched = vi.fn((...args: unknown[]) => original.apply(manager, args));
  Object.defineProperty(manager, methodName, { configurable: true, writable: true, value: watched });
  restoreManagerMethods.push(() => { delete (manager as Partial<WindowsManager>)[methodName]; });
  return watched;
}

afterEach(() => { restoreManagerMethods.splice(0).forEach(restoreMethod => restoreMethod()); });

type GreetingDialogApi = UseDialogApi<'GreetingDialog', [name: string], string | undefined>;

interface GreeterControlsProps {
  api: GreetingDialogApi;
}

function GreeterControls({ api: { openGreetingDialog, closeGreetingDialog, focusGreetingDialog, restoreGreetingDialog, maximizeGreetingDialog } }: GreeterControlsProps) {
  const [response, setResponse] = useState('none');
  const open = useBound(async () => { setResponse(await openGreetingDialog('Ada') ?? 'undefined'); });
  const close = useBound(() => closeGreetingDialog('closed by caller'));
  const focus = useBound(() => focusGreetingDialog());
  const restore = useBound(() => restoreGreetingDialog());
  const maximize = useBound(() => maximizeGreetingDialog());
  return (
    <>
      <button onClick={open}>Open</button>
      <button onClick={close}>Close</button>
      <button onClick={focus}>Focus</button>
      <button onClick={restore}>Restore</button>
      <button onClick={maximize}>Maximize</button>
      <span data-testid="response">{response}</span>
    </>
  );
}

/** Opens the dialog through useDialog(dialog), under an id of the hook's own. */
function Greeter() {
  return <GreeterControls api={useDialog(GreetingDialog)} />;
}

interface GreeterWithIdProps {
  dialogId: string;
}

/** Opens the dialog through useDialog({ window, id }), under the given id. */
function GreeterWithId({ dialogId }: GreeterWithIdProps) {
  return <GreeterControls api={useDialog({ window: GreetingDialog, id: dialogId })} />;
}

function press(name: string) {
  fireEvent.click(screen.getByRole('button', { name, hidden: true }));
}

describe('useDialog', () => {
  it('throws when given no dialog', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    const useDialogWithoutArguments = useDialog as unknown as () => unknown;
    expect(() => renderHook(() => useDialogWithoutArguments())).toThrow('No arguments have been provided to the useDialog hook.');
  });

  it('opens the dialog with its arguments and resolves with the response it is closed with', async () => {
    renderInApp(<Greeter />);
    press('Open');
    expect(await screen.findByText('Hello Ada')).toBeInTheDocument();

    press('Close');

    await waitFor(() => {
      endDialogFadeOut();
      expect(screen.getByTestId('response').textContent).toBe('closed by caller');
    });
  });

  it('opens a dialog with a given id when given props', async () => {
    renderInApp(<GreeterWithId dialogId="greeting-dialog" />);
    const open = watchManagerMethod(getDialogsManager(), 'open');
    press('Open');

    expect(await screen.findByText('Hello Ada')).toBeInTheDocument();
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'greeting-dialog', args: ['Ada'] }));
  });

  it('focuses, restores and maximises the dialog it opened', async () => {
    renderInApp(<GreeterWithId dialogId="managed-dialog" />);
    const manager = getDialogsManager();
    const focus = watchManagerMethod(manager, 'focus');
    const restore = watchManagerMethod(manager, 'restore');
    const maximize = watchManagerMethod(manager, 'maximize');
    press('Open');
    await screen.findByText('Hello Ada');

    await act(async () => {
      press('Focus');
      press('Restore');
      press('Maximize');
    });

    expect(focus).toHaveBeenCalledWith('managed-dialog');
    expect(restore).toHaveBeenCalledWith('managed-dialog');
    expect(maximize).toHaveBeenCalledWith('managed-dialog');
  });
});
