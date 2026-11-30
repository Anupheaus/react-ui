import { act, render } from '@testing-library/react';
import { useContext } from 'react';
import type { FaderContextProps } from './FaderContext';
import { FaderContext } from './FaderContext';
import { Fader } from './Fader';
import { FaderProvider } from './FaderProvider';

// A Fader fades its content in when it mounts; when it unmounts, the provider portals a copy of the last rendered
// content back into the same parent so it can fade out, then removes the copy once the fade-out duration elapses.

interface HarnessProps {
  isVisible: boolean;
  label?: string;
  duration?: number;
  fadeInDuration?: number;
  fadeOutDuration?: number;
}

function Harness({ isVisible, label = 'Hello', duration, fadeInDuration, fadeOutDuration }: HarnessProps) {
  return (
    <FaderProvider duration={duration} fadeInDuration={fadeInDuration} fadeOutDuration={fadeOutDuration}>
      <div data-testid="fader-parent">
        {isVisible && (
          <Fader>
            <span key={label} className="card">{label}</span>
          </Fader>
        )}
      </div>
    </FaderProvider>
  );
}

/** Unkeyed, so a new label only edits the existing text node (a characterData mutation) rather than replacing the element. */
function TextOnlyHarness({ isVisible, label = 'Hello' }: HarnessProps) {
  return (
    <FaderProvider duration={100}>
      <div data-testid="fader-parent">
        {isVisible && (
          <Fader>
            <span className="card">{label}</span>
          </Fader>
        )}
      </div>
    </FaderProvider>
  );
}

describe('Fader', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('throws when used outside a FaderProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => render(<Fader><span>orphan</span></Fader>)).toThrow('Fader must be used within a FaderProvider');
    vi.restoreAllMocks();
  });

  it('renders its children with the fade-in duration from the provider', () => {
    const { container } = render(<Harness isVisible fadeInDuration={250} duration={900} />);
    const fader = container.querySelector('fader') as HTMLElement;
    expect(fader).not.toBeNull();
    expect(fader.textContent).toBe('Hello');
    expect(fader.style.animationDuration).toBe('250ms');
  });

  it('falls back to a 1000ms fade-in when no duration is given', () => {
    const { container } = render(<Harness isVisible />);
    expect((container.querySelector('fader') as HTMLElement).style.animationDuration).toBe('1000ms');
  });

  it('keeps a copy of the content fading out after unmount and removes it once the duration elapses', () => {
    const { container, getByTestId, rerender } = render(<Harness isVisible duration={400} />);
    rerender(<Harness isVisible={false} duration={400} />);

    const parent = getByTestId('fader-parent');
    expect(container.querySelector('fader')).toBeNull();
    const fadingOut = parent.querySelector('fading-out') as HTMLElement;
    expect(fadingOut).not.toBeNull();
    expect(fadingOut.style.animationDuration).toBe('400ms');
    expect(fadingOut.querySelector('.card')?.textContent).toBe('Hello');

    act(() => { vi.advanceTimersByTime(399); });
    expect(parent.querySelector('fading-out')).not.toBeNull();

    act(() => { vi.advanceTimersByTime(1); });
    expect(parent.querySelector('fading-out')).toBeNull();
  });

  it('uses fadeOutDuration for the fade-out when given', () => {
    const { getByTestId, rerender } = render(<Harness isVisible duration={400} fadeOutDuration={50} />);
    rerender(<Harness isVisible={false} duration={400} fadeOutDuration={50} />);
    const parent = getByTestId('fader-parent');
    expect((parent.querySelector('fading-out') as HTMLElement).style.animationDuration).toBe('50ms');
    act(() => { vi.advanceTimersByTime(50); });
    expect(parent.querySelector('fading-out')).toBeNull();
  });

  it('fades out the latest content when the children change in the first re-render', async () => {
    const { getByTestId, rerender } = render(<Harness isVisible label="First" duration={100} />);
    rerender(<Harness isVisible label="Second" duration={100} />);
    // The MutationObserver that records the new content delivers its records asynchronously.
    await act(async () => { await Promise.resolve(); });
    rerender(<Harness isVisible={false} label="Second" duration={100} />);

    const fadingOut = getByTestId('fader-parent').querySelector('fading-out');
    expect(fadingOut?.textContent).toBe('Second');
  });

  it('fades out the latest content after several changes', async () => {
    const { getByTestId, rerender } = render(<Harness isVisible label="First" duration={100} />);
    rerender(<Harness isVisible label="Second" duration={100} />);
    await act(async () => { await Promise.resolve(); });
    rerender(<Harness isVisible label="Third" duration={100} />);
    await act(async () => { await Promise.resolve(); });
    rerender(<Harness isVisible={false} label="Third" duration={100} />);

    const fadingOut = getByTestId('fader-parent').querySelector('fading-out');
    expect(fadingOut?.textContent).toBe('Third');
  });

  it('fades out the latest content after a text-only edit', async () => {
    const { getByTestId, rerender } = render(<TextOnlyHarness isVisible label="First" />);
    rerender(<TextOnlyHarness isVisible label="Second" />);
    await act(async () => { await Promise.resolve(); });
    rerender(<TextOnlyHarness isVisible={false} label="Second" />);

    const fadingOut = getByTestId('fader-parent').querySelector('fading-out');
    expect(fadingOut?.textContent).toBe('Second');
  });
});

describe('FaderContext', () => {
  it('is marked invalid, with a 1000ms duration and no-op handlers, outside a FaderProvider', () => {
    let context: FaderContextProps | undefined;
    function Consumer() {
      context = useContext(FaderContext);
      return null;
    }
    render(<Consumer />);

    expect(context?.isValid).toBe(false);
    expect(context?.duration).toBe(1_000);
    expect(context?.updateFadeData('id', document.createElement('div'))).toBeUndefined();
    expect(context?.fadeOut('id')).toBeUndefined();
  });
});
