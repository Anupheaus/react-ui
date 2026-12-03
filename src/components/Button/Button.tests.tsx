import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { UIState } from '../../providers/UIStateProvider';
import { Button } from './Button';
import { ButtonOutcome } from './ButtonOutcome';

// A button that is held while it works (its UI state is loading) must stay findable: read by its name as disabled
// (aria-disabled, never the native attribute, which removes focus), still in the tab order, and pressing it does nothing.

interface HostProps {
  onSelect(): void;
  onClick?(): void;
  isHeld?: boolean;
}

function Host({ onSelect, onClick, isHeld = false }: HostProps) {
  return (
    <UIState isLoading={isHeld}>
      <Button onSelect={onSelect} onClick={onClick}>Send the copy</Button>
    </UIState>
  );
}

function ToggleHost({ onSelect }: { onSelect(): void }) {
  const [isHeld, setIsHeld] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setIsHeld(current => !current)}>toggle</button>
      <Host onSelect={onSelect} isHeld={isHeld} />
    </>
  );
}

const sendButton = () => screen.getByRole('button', { name: 'Send the copy' });

describe('Button held while it works', () => {
  it('is found by role and name, with aria-disabled true and no disabled attribute', () => {
    render(<Host onSelect={() => undefined} isHeld />);
    const button = sendButton();
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(button).not.toHaveAttribute('disabled');
    expect(button).toHaveTextContent('Send the copy');
  });

  it('can receive focus and is in the tab order', () => {
    render(<Host onSelect={() => undefined} isHeld />);
    const button = sendButton();
    expect(button.tabIndex).toBeGreaterThanOrEqual(0);
    button.focus();
    expect(document.activeElement).toBe(button);
  });

  it('keeps focus when it becomes held, and is read as an ordinary button again once released', () => {
    const onSelect = vi.fn();
    render(<ToggleHost onSelect={onSelect} />);
    const button = sendButton();
    expect(button).not.toHaveAttribute('aria-disabled', 'true');
    button.focus();
    fireEvent.click(screen.getByText('toggle'));
    button.focus();
    expect(sendButton()).toBe(button);
    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(document.activeElement).toBe(button);
    fireEvent.click(screen.getByText('toggle'));
    expect(sendButton()).not.toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(sendButton());
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('does not run its action when clicked, or when Enter or Space is pressed (a keyboard press is a click on a button)', () => {
    const onSelect = vi.fn();
    const onClick = vi.fn();
    render(<Host onSelect={onSelect} onClick={onClick} isHeld />);
    const button = sendButton();
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Enter' });
    fireEvent.keyUp(button, { key: ' ' });
    expect(onSelect).not.toHaveBeenCalled();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('is not marked aria-disabled when it is not held, and runs its action', () => {
    const onSelect = vi.fn();
    render(<Host onSelect={onSelect} />);
    expect(sendButton()).not.toHaveAttribute('aria-disabled');
    fireEvent.click(sendButton());
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('is held while its own asynchronous action runs: aria-disabled, and a second press does not run it again', async () => {
    let finish: () => void = () => undefined;
    const onSelect = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    render(<Host onSelect={onSelect} />);
    await act(async () => { fireEvent.click(sendButton()); });
    expect(sendButton()).toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(onSelect).toHaveBeenCalledTimes(1);
    await act(async () => { finish(); });
    expect(sendButton()).not.toHaveAttribute('aria-disabled', 'true');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});

describe('Button held: rejected action and look', () => {
  it('is released again when its action rejects, so it is never held for good', async () => {
    const onSelect = vi.fn(() => Promise.reject(new Error('the server said no')));
    // The button lets the rejection reach the host as before; this test is the host, so it takes it
    const runnerListeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      render(<Host onSelect={onSelect} />);
      await act(async () => { fireEvent.click(sendButton()); });
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
      expect(sendButton()).not.toHaveAttribute('aria-disabled', 'true');
      await act(async () => { fireEvent.click(sendButton()); });
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
      expect(onSelect).toHaveBeenCalledTimes(2);
      expect(unhandled).toHaveBeenCalledTimes(2);
    } finally {
      process.removeAllListeners('unhandledRejection');
      runnerListeners.forEach(listener => process.on('unhandledRejection', listener));
    }
  });

  it('shows the comet border and aria-busy only while its own asynchronous action runs', async () => {
    let finish: () => void = () => undefined;
    const onSelect = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    render(<Host onSelect={onSelect} />);
    const cometBorder = () => sendButton().querySelector('animating-border');
    expect(cometBorder()).toBeNull();
    expect(sendButton()).not.toHaveAttribute('aria-busy');
    await act(async () => { fireEvent.click(sendButton()); });
    expect(cometBorder()).not.toBeNull();
    expect(sendButton()).toHaveAttribute('aria-busy', 'true');
    await act(async () => { finish(); });
    expect(cometBorder()).toBeNull();
    expect(sendButton()).not.toHaveAttribute('aria-busy');
  });

  it('draws no face of its own under the skeleton: every background and border rule for a loading button is !important', () => {
    render(<Host onSelect={() => undefined} isHeld />);
    const button = sendButton();
    const loadingClass = Array.from(button.classList).find(name => name.includes('react-ui-button'));
    expect(button.className).toContain('is-loading');
    const rules = Array.from(document.styleSheets).flatMap(sheet => Array.from(sheet.cssRules)).map(rule => rule.cssText);
    const loadingRule = rules.find(text => text.includes('.is-loading') && text.includes('background-color'));
    expect(loadingClass, 'the button has its styled class').toBeDefined();
    expect(loadingRule, 'there is a rule for a loading button').toBeDefined();
    for (const property of ['background-color', 'background-image', 'box-shadow', 'color']) {
      expect(loadingRule, `${property} is !important`).toMatch(new RegExp(`(^|[ {;])${property}: [^;]*!important`));
    }
  });
});

describe('Button busy label', () => {
  const layer = (text: string) => screen.getByText(text).closest('[data-label-layer]');

  it('swaps to the busy label while its action runs, keeping both labels and the icon in place', async () => {
    let finish: () => void = () => undefined;
    const onSelect = () => new Promise<void>(resolve => { finish = resolve; });
    render(<Button onSelect={onSelect} busyLabel="Sending..."><><span data-testid="lead">*</span>Send</></Button>);
    const button = screen.getByRole('button');
    // Both labels are always rendered, so the button is sized for the longer of the two
    expect(layer('Send')).not.toHaveAttribute('aria-hidden');
    expect(layer('Sending...')).toHaveAttribute('aria-hidden', 'true');
    await act(async () => { fireEvent.click(button); });
    expect(layer('Send')).toHaveAttribute('aria-hidden', 'true');
    expect(layer('Sending...')).not.toHaveAttribute('aria-hidden');
    expect(screen.getByTestId('lead')).toBeInTheDocument();
    await act(async () => { finish(); });
    // It stays up while the outcome colour shows; the test below covers it going back
    expect(layer('Sending...')).not.toHaveAttribute('aria-hidden');
  });

  it('adds no label layers when there is no busy label', () => {
    render(<Button>Send</Button>);
    expect(screen.getByRole('button').querySelector('[data-label-layer]')).toBeNull();
  });
});

describe('Button outcome flash', () => {
  const flash = () => screen.getByRole('button').getAttribute('data-flash');

  it('flashes success when its action resolves, then removes the flash', async () => {
    vi.useFakeTimers();
    try {
      render(<Button onSelect={() => Promise.resolve()}>Send</Button>);
      expect(flash()).toBeNull();
      await act(async () => { fireEvent.click(screen.getByRole('button')); });
      expect(flash()).toBe('success');
      await act(async () => { vi.advanceTimersByTime(1_500); });
      expect(flash()).toBe('success');
      await act(async () => { vi.advanceTimersByTime(500); });
      expect(flash()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('flashes error when its action rejects, and still lets the rejection reach the host', async () => {
    const runnerListeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    try {
      render(<Button onSelect={() => Promise.reject(new Error('refused'))}>Send</Button>);
      await act(async () => { fireEvent.click(screen.getByRole('button')); });
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
      expect(flash()).toBe('error');
      expect(unhandled).toHaveBeenCalledTimes(1);
    } finally {
      process.removeAllListeners('unhandledRejection');
      runnerListeners.forEach(listener => process.on('unhandledRejection', listener));
    }
  });

  it('does not flash for an action that returns no promise', () => {
    render(<Button onSelect={() => undefined}>Send</Button>);
    fireEvent.click(screen.getByRole('button'));
    expect(flash()).toBeNull();
  });
});

describe('Button busy label after the action', () => {
  it('keeps the busy label while the outcome colour shows, and drops both together', async () => {
    vi.useFakeTimers();
    try {
      render(<Button onSelect={() => Promise.resolve()} busyLabel="Sending...">Send</Button>);
      const button = screen.getByRole('button');
      const busyLayer = () => screen.getByText('Sending...').closest('[data-label-layer]');
      await act(async () => { fireEvent.click(button); });
      expect(button).toHaveAttribute('data-flash', 'success');
      expect(busyLayer()).not.toHaveAttribute('aria-hidden');
      await act(async () => { vi.advanceTimersByTime(2_000); });
      expect(button).not.toHaveAttribute('data-flash');
      expect(busyLayer()).toHaveAttribute('aria-hidden', 'true');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('Button success and failed labels', () => {
  const isShown = (text: string) => !screen.getByText(text).closest('[data-label-layer]')?.hasAttribute('aria-hidden');

  it('shows the success label with the outcome colour, then goes back to the normal label', async () => {
    vi.useFakeTimers();
    try {
      render(<Button onSelect={() => Promise.resolve()} busyLabel="Sending..." successLabel="Sent" failedLabel="Not sent">Send</Button>);
      await act(async () => { fireEvent.click(screen.getByRole('button')); });
      expect(isShown('Sent')).toBe(true);
      expect(isShown('Sending...')).toBe(false);
      expect(isShown('Not sent')).toBe(false);
      await act(async () => { vi.advanceTimersByTime(2_000); });
      expect(isShown('Send')).toBe(true);
      expect(isShown('Sent')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows the failed label when the action rejects, even with no busy label', async () => {
    const runnerListeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', () => undefined);
    try {
      render(<Button onSelect={() => Promise.reject(new Error('refused'))} failedLabel="Not sent">Send</Button>);
      await act(async () => { fireEvent.click(screen.getByRole('button')); });
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
      expect(isShown('Not sent')).toBe(true);
      expect(isShown('Send')).toBe(false);
    } finally {
      process.removeAllListeners('unhandledRejection');
      runnerListeners.forEach(listener => process.on('unhandledRejection', listener));
    }
  });
});

describe('ButtonOutcome', () => {
  const failing = () => Promise.resolve(ButtonOutcome.failed);
  const doingNothing = () => Promise.resolve(ButtonOutcome.none);

  it('flashes as failed when the handler resolves ButtonOutcome.failed', async () => {
    render(<Button onSelect={failing} failedLabel="Not sent">Send</Button>);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByRole('button')).toHaveAttribute('data-flash', 'error'));
    expect(screen.getByRole('button', { name: 'Not sent' })).toBeInTheDocument();
  });

  it('does not flash when the handler resolves ButtonOutcome.none', async () => {
    render(<Button onSelect={doingNothing} successLabel="Sent">Send</Button>);

    fireEvent.click(screen.getByRole('button'));

    await waitFor(() => expect(screen.getByRole('button')).not.toHaveAttribute('aria-busy'));
    expect(screen.getByRole('button')).not.toHaveAttribute('data-flash');
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });
});

describe('Button outcome colour with light text', () => {
  const run = async (color: string, onClick: () => Promise<unknown>) => {
    render(<Button style={{ color }} onClick={onClick}>Save</Button>);
    await act(async () => { fireEvent.click(screen.getByRole('button')); });
    return screen.getByRole('button');
  };

  it('asks for the darker colour when the text is light', async () => {
    const button = await run('#ffffff', async () => void 0);
    expect(button).toHaveAttribute('data-flash', 'success');
    expect(button).toHaveAttribute('data-light-text');
  });

  it('keeps the pale colour when the text is dark', async () => {
    const button = await run('#222222', async () => void 0);
    expect(button).toHaveAttribute('data-flash', 'success');
    expect(button).not.toHaveAttribute('data-light-text');
  });
});
