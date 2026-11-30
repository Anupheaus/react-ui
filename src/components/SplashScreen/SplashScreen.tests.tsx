import type { ReactNode } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { UIState } from '../../providers/UIStateProvider';
import { SplashScreen } from './SplashScreen';

// While its UI is loading, the SplashScreen covers the app with a loading message instead of rendering the app. When it
// starts loading again, a copy of the last app content is kept underneath so the splash fades in over it, and that copy
// is removed once the fade has finished.

/** How long the SplashScreen waits after a transition ends before acting on it. */
const TRANSITION_DEBOUNCE_MS = 200;

interface HarnessProps {
  isLoading: boolean;
  whenLoading?: ReactNode;
}

function Harness({ isLoading, whenLoading }: HarnessProps) {
  return (
    <UIState isLoading={isLoading}>
      <SplashScreen className="splash" whenLoading={whenLoading}>
        <span className="app">App content</span>
      </SplashScreen>
    </UIState>
  );
}

function getRenderer(container: HTMLElement): HTMLElement {
  return container.querySelector('splash-screen-renderer') as HTMLElement;
}

function endTransition(container: HTMLElement) {
  fireEvent.transitionEnd(getRenderer(container));
  act(() => { vi.advanceTimersByTime(TRANSITION_DEBOUNCE_MS); });
}

describe('SplashScreen', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('shows the default loading message instead of the app while loading', () => {
    const { container, queryByText } = render(<Harness isLoading />);
    expect(container.querySelector('splash-screen')).toHaveClass('splash');
    expect(container.querySelector('splash-screen-loader')?.textContent).toBe('Loading, please wait...');
    expect(queryByText('App content')).toBeNull();
  });

  it('shows the given loading content', () => {
    const { container, getByText } = render(<Harness isLoading whenLoading={<span>Starting up</span>} />);
    expect(getByText('Starting up')).toBeInTheDocument();
    expect(container.querySelector('splash-screen-loader')).toBeNull();
  });

  it('shows the app and makes the splash see-through once loaded', () => {
    const { container, getByText, rerender } = render(<Harness isLoading />);
    const loadingClass = getRenderer(container).className;

    rerender(<Harness isLoading={false} />);
    expect(getByText('App content')).toBeInTheDocument();
    expect(getRenderer(container).className).not.toBe(loadingClass);
  });

  it('keeps a copy of the app under the splash while it fades back in, then removes it', () => {
    const { container, rerender } = render(<Harness isLoading={false} />);
    const splashScreen = container.querySelector('splash-screen') as HTMLElement;
    // The fade-out of the splash has finished: the app as it is now is remembered.
    endTransition(container);

    rerender(<Harness isLoading />);
    const keptCopies = splashScreen.querySelectorAll('.app');
    expect(keptCopies).toHaveLength(1);
    expect(keptCopies[0].textContent).toBe('App content');

    // The splash has faded in fully: the copy is no longer needed.
    endTransition(container);
    expect(splashScreen.querySelector('.app')).toBeNull();
    expect(getRenderer(container)).toBeInTheDocument();
  });
});
