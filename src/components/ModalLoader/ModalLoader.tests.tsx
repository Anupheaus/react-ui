import type { ReactNode } from 'react';
import { useContext } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { createAnimationKeyFrame } from '../../theme';
import { ModalLoader } from './ModalLoader';
import { useModalLoader } from './useModalLoader';
import type { ModalLoaderContextType } from './ModalLoaderContext';
import { ModalLoaderContext } from './ModalLoaderContext';

// The ModalLoader shows a small modal listing what is loading, blurring the content behind it. Each item shows a spinner
// until it is hidden (after `hidingDelay`), then a tick; once everything is done the modal slides out and is removed.

// Same definition as the loader's slide-out keyframe, so it resolves to the same generated animation name.
const slideOut = createAnimationKeyFrame({
  from: { opacity: 0.8, transform: 'translateY(0)' },
  to: { opacity: 0, transform: 'translateY(50px)' },
});

/** jsdom has no AnimationEvent, so build an animationend event carrying the animation name by hand. */
function createAnimationEndEvent(animationName: string): Event {
  const event = new Event('animationend', { bubbles: true });
  Object.defineProperty(event, 'animationName', { value: animationName });
  return event;
}

interface LoaderControls {
  showLoading(message: ReactNode): void;
  hideLoading(): void;
}

function renderWithLoaders(count: number, hidingDelay?: number) {
  const controls: LoaderControls[] = [];
  function Consumer() {
    controls.push(useModalLoader());
    return <span>content</span>;
  }
  const consumers = Array.from({ length: count }, (_ignore, consumerIndex) => <Consumer key={consumerIndex} />);
  const result = render(<ModalLoader hidingDelay={hidingDelay}>{consumers}</ModalLoader>);
  return { ...result, controls };
}

describe('ModalLoader', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('renders its children and no loader until something starts loading', () => {
    const { container, getByText } = renderWithLoaders(1);
    expect(getByText('content')).toBeInTheDocument();
    expect(container.querySelector('modal-loader-dialog')).toBeNull();
  });

  it('shows a spinner with the message while loading, then a tick once hidden', () => {
    const { container, controls: [loader] } = renderWithLoaders(1, 200);

    act(() => { loader.showLoading('Saving the quote'); });
    act(() => { vi.advanceTimersByTime(0); });

    const item = container.querySelector('modal-loader-item') as HTMLElement;
    expect(item.textContent).toContain('Saving the quote');
    expect(item.querySelector('busy')).not.toBeNull();
    expect(container.querySelector('modal-loader')).toHaveClass('is-visible');
    expect(container.querySelector('modal-loader-dialog')).not.toHaveClass('is-finished');

    act(() => { loader.hideLoading(); });
    act(() => { vi.advanceTimersByTime(199); });
    expect(item.querySelector('busy')).not.toBeNull();

    act(() => { vi.advanceTimersByTime(1); });
    expect(container.querySelector('modal-loader-item icon')).toHaveAttribute('data-icon-type', 'tick');
    expect(container.querySelector('modal-loader-dialog')).toHaveClass('is-finished');
    expect(container.querySelector('modal-loader')).not.toHaveClass('is-visible');
  });

  it('removes the modal only when the slide-out animation ends', () => {
    const { container, controls: [loader] } = renderWithLoaders(1);
    act(() => { loader.showLoading('Loading'); });
    act(() => { vi.advanceTimersByTime(0); });
    act(() => { loader.hideLoading(); });
    act(() => { vi.advanceTimersByTime(500); });

    const dialog = container.querySelector('modal-loader-dialog') as HTMLElement;
    fireEvent(dialog, createAnimationEndEvent('some-other-animation'));
    expect(container.querySelector('modal-loader-dialog')).not.toBeNull();

    fireEvent(dialog, createAnimationEndEvent(slideOut.name));
    expect(container.querySelector('modal-loader-dialog')).toBeNull();
  });

  it('lists every loading item in the order they were added and stays unfinished until all are done', () => {
    const { container, controls: [first, second] } = renderWithLoaders(2, 10);
    act(() => { first.showLoading('First'); });
    act(() => { vi.advanceTimersByTime(5); });
    act(() => { second.showLoading('Second'); });
    act(() => { vi.advanceTimersByTime(0); });

    const items = Array.from(container.querySelectorAll('modal-loader-item')).map(itemElement => itemElement.textContent);
    expect(items).toEqual(['First', 'Second']);

    act(() => { first.hideLoading(); });
    act(() => { vi.advanceTimersByTime(10); });
    expect(container.querySelector('modal-loader-dialog')).not.toHaveClass('is-finished');

    act(() => { second.hideLoading(); });
    act(() => { vi.advanceTimersByTime(10); });
    expect(container.querySelector('modal-loader-dialog')).toHaveClass('is-finished');
  });

  it('ignores loading updates that arrive after it has unmounted', () => {
    const { controls: [loader], unmount } = renderWithLoaders(1);
    act(() => { loader.showLoading('Late'); loader.hideLoading(); });
    unmount();
    expect(() => { vi.runAllTimers(); }).not.toThrow();
  });
});

describe('ModalLoaderContext', () => {
  it('defaults to no-op loaders outside a ModalLoader', () => {
    let context: ModalLoaderContextType | undefined;
    function Consumer() {
      context = useContext(ModalLoaderContext);
      return null;
    }
    render(<Consumer />);
    expect(() => { context?.showLoadingOf('id', 'message'); context?.hideLoadingOf('id'); }).not.toThrow();
  });
});
