import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { Dialogs } from './Dialogs';
import { useConfirmationDialog } from './useConfirmationDialog';

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

const answered = vi.fn();

function Asker() {
  const { openConfirmationDialog } = useConfirmationDialog();
  const ask = async () => answered(await openConfirmationDialog('Careful', 'Go on?', { type: 'warning', yesLabel: 'Continue', noLabel: 'Stop', defaultButton: 'no' }));
  return <button type="button" onClick={ask}>Ask</button>;
}

describe('a warning confirmation dialog', () => {
  it('uses the given button labels and resolves true from the confirming one', async () => {
    render(<ThemeProvider theme={DefaultTheme}><Dialogs><Asker /></Dialogs></ThemeProvider>);

    fireEvent.click(screen.getByText('Ask'));
    expect(await screen.findByText('Go on?')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button').map(button => button.textContent);
    expect(buttons.indexOf('Stop')).toBeGreaterThan(buttons.indexOf('Continue'));
    expect(screen.getByRole('button', { name: 'Stop' })).toHaveFocus();
    fireEvent.click(screen.getByText('Continue'));

    // jsdom runs no CSS transitions, so send the end of the closing fade ourselves.
    await waitFor(() => {
      const event = new Event('transitionend');
      Object.assign(event, { propertyName: 'opacity' });
      document.querySelector('window')?.dispatchEvent(event);
      expect(answered).toHaveBeenCalledWith(true);
    });
  });
});
