import { act, render } from '@testing-library/react';
import { Carousel } from './Carousel';

// A Carousel of images shows one image at a time and moves to the next every interval, wrapping back to the first,
// telling onTransition which image is now showing.

const IMAGES = ['one.png', 'two.png', 'three.png'];

function getImages(container: HTMLElement): HTMLImageElement[] {
  return Array.from(container.querySelectorAll('img'));
}

/** Only the showing image is styled as visible, so its class differs from every other image's. */
function getVisibleIndex(container: HTMLElement): number {
  const classNames = getImages(container).map(image => image.className);
  return classNames.findIndex(className => classNames.filter(otherClassName => otherClassName === className).length === 1);
}

describe('Carousel', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('renders every image and shows the first', () => {
    const { container } = render(<Carousel className="hero" imageURLs={IMAGES} transitionDurationMS={300} />);
    expect(container.querySelector('carousel')).toHaveClass('hero');
    const images = getImages(container);
    expect(images.map(image => image.getAttribute('src'))).toEqual(IMAGES);
    expect(images[0].style.transitionDuration).toBe('300ms');
    expect(getVisibleIndex(container)).toBe(0);
  });

  it('moves to the next image every interval, wrapping back to the first', () => {
    const onTransition = vi.fn<(index: number) => void>();
    const { container } = render(<Carousel imageURLs={IMAGES} intervalMS={1_000} onTransition={onTransition} />);
    expect(onTransition).toHaveBeenLastCalledWith(0);

    act(() => { vi.advanceTimersByTime(1_000); });
    expect(getVisibleIndex(container)).toBe(1);
    expect(onTransition).toHaveBeenLastCalledWith(1);

    act(() => { vi.advanceTimersByTime(1_000); });
    act(() => { vi.advanceTimersByTime(1_000); });
    expect(getVisibleIndex(container)).toBe(0);
    expect(onTransition).toHaveBeenLastCalledWith(0);
    expect(onTransition).toHaveBeenCalledTimes(4);
  });

  it('uses a five second interval by default', () => {
    const onTransition = vi.fn<(index: number) => void>();
    render(<Carousel imageURLs={IMAGES} onTransition={onTransition} />);
    act(() => { vi.advanceTimersByTime(4_999); });
    expect(onTransition).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1); });
    expect(onTransition).toHaveBeenLastCalledWith(1);
  });

  it('renders nothing inside when given no images', () => {
    const { container } = render(<Carousel />);
    expect(container.querySelector('carousel')?.childElementCount).toBe(0);
  });

  it('stops moving once unmounted', () => {
    const { unmount } = render(<Carousel imageURLs={IMAGES} />);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
