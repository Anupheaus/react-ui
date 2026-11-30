import type { ReactNode } from 'react';
import { useContext, useState } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { useBound } from '../../hooks';
import { Dialogs } from './Dialogs';
import { useConfirmationDialog } from './useConfirmationDialog';
import { ConfirmationDialogContext } from './ConfirmationDialogContext';

// A confirmation dialog asks a yes/no question and resolves to true for Yes and false for No. Given one argument it is
// the message (under a "Confirmation" title); given two, they are the title and the message. With neither it asks
// "Are you sure?". Dialogs also provides one through ConfirmationDialogContext.

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

interface AskerProps {
  title?: ReactNode;
  message?: ReactNode;
  argumentCount: 0 | 1 | 2;
}

function Asker({ title, message, argumentCount }: AskerProps) {
  const { openConfirmationDialog } = useConfirmationDialog();
  const [answer, setAnswer] = useState('none');

  const ask = useBound(async () => {
    const result = await (() => {
      if (argumentCount === 0) return openConfirmationDialog();
      if (argumentCount === 1) return openConfirmationDialog(message);
      return openConfirmationDialog(title, message);
    })();
    setAnswer(result ? 'yes' : 'no');
  });

  return (
    <>
      <button onClick={ask}>Ask</button>
      <span data-testid="answer">{answer}</span>
    </>
  );
}

function ContextAsker() {
  const context = useContext(ConfirmationDialogContext);
  const [answer, setAnswer] = useState('none');
  const ask = useBound(async () => { setAnswer(await context?.openConfirmationDialog('Delete it?') ? 'yes' : 'no'); });
  return (
    <>
      <button onClick={ask}>Ask via context</button>
      <span data-testid="answer">{answer}</span>
    </>
  );
}

function renderInApp(children: ReactNode) {
  return render(<ThemeProvider theme={DefaultTheme}><Dialogs>{children}</Dialogs></ThemeProvider>);
}

/**
 * jsdom runs no CSS transitions, so the `transitionend` that ends a closing window's fade-out never arrives on its own;
 * send it as the browser would, so the dialog is removed (and its promise resolved) without waiting on the fallback timer.
 */
function endDialogFadeOut() {
  const element = document.querySelector('window');
  if (element == null) return;
  const event = new Event('transitionend');
  Object.assign(event, { propertyName: 'opacity' });
  element.dispatchEvent(event);
}

async function expectAnswer(answer: string) {
  await waitFor(() => {
    endDialogFadeOut();
    expect(screen.getByTestId('answer').textContent).toBe(answer);
  });
}

describe('useConfirmationDialog', () => {
  it('asks "Are you sure?" under a Confirmation title when given nothing, and resolves true on Yes', async () => {
    renderInApp(<Asker argumentCount={0} />);
    fireEvent.click(screen.getByText('Ask'));

    expect(await screen.findByText('Are you sure?')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Confirmation' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));

    await expectAnswer('yes');
  });

  it('treats a single argument as the message, and resolves false on No', async () => {
    renderInApp(<Asker argumentCount={1} message="Discard your changes?" />);
    fireEvent.click(screen.getByText('Ask'));

    expect(await screen.findByText('Discard your changes?')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Confirmation' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));

    await expectAnswer('no');
  });

  it('treats two arguments as the title and the message', async () => {
    renderInApp(<Asker argumentCount={2} title="Remove customer" message="This cannot be undone." />);
    fireEvent.click(screen.getByText('Ask'));

    expect(await screen.findByText('This cannot be undone.')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Remove customer' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));

    await expectAnswer('yes');
  });

  it('is provided to descendants of Dialogs through ConfirmationDialogContext', async () => {
    renderInApp(<ContextAsker />);
    fireEvent.click(screen.getByText('Ask via context'));

    expect(await screen.findByText('Delete it?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'No' }));

    await expectAnswer('no');
  });
});
