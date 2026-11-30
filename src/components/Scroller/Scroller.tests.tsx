import type { ReactNode } from 'react';
import { act, fireEvent, render } from '@testing-library/react';
import { createElement, createRef } from 'react';
import type { OnScrollEventData, OnShadowVisibleChangeEvent, ScrollerActions } from './Scroller';
import { Scroller } from './Scroller';
import type { ScrollContextValue } from './ScrollContext';
import { ScrollContextProvider, getScrollContextValueFromElement } from './ScrollContext';
import { useScroller } from './useScroller';

// The Scroller shows an edge shadow on each side that has more content to scroll to, publishes its scroll position to
// descendants through ScrollContext (or forwards it to a parent context), and can be scrolled programmatically.

interface ScrollMetrics {
  scrollTop?: number;
  scrollLeft?: number;
  scrollHeight?: number;
  scrollWidth?: number;
  clientHeight?: number;
  clientWidth?: number;
}

/** jsdom has no layout: give the scroll container the metrics a browser would. */
function setScrollMetrics(element: HTMLElement, { scrollTop = 0, scrollLeft = 0, scrollHeight = 100, scrollWidth = 100, clientHeight = 100, clientWidth = 100 }: ScrollMetrics) {
  Object.defineProperties(element, {
    scrollTop: { configurable: true, value: scrollTop },
    scrollLeft: { configurable: true, value: scrollLeft },
    scrollHeight: { configurable: true, value: scrollHeight },
    scrollWidth: { configurable: true, value: scrollWidth },
    clientHeight: { configurable: true, value: clientHeight },
    clientWidth: { configurable: true, value: clientWidth },
  });
}

function getContainer(container: HTMLElement): HTMLDivElement {
  return container.querySelector('scroller-container') as HTMLDivElement;
}

function isShadowVisible(container: HTMLElement, edge: 'top' | 'bottom' | 'left' | 'right'): boolean {
  return container.querySelector(`scroller-shadow-${edge}`)?.classList.contains('is-visible') ?? false;
}

function scrollTo(container: HTMLElement, metrics: ScrollMetrics) {
  const scrollContainer = getContainer(container);
  setScrollMetrics(scrollContainer, metrics);
  fireEvent.scroll(scrollContainer);
}

let scrollPositionSeen: ScrollContextValue | undefined;

function ScrollPositionReader() {
  scrollPositionSeen = useScroller();
  return null;
}

const scrollToSpy = vi.fn();

beforeEach(() => {
  scrollPositionSeen = undefined;
  scrollToSpy.mockReset();
  // Run scheduled shadow updates straight away rather than on a real animation frame.
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 1; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => void 0);
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, writable: true, value: scrollToSpy });
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (HTMLElement.prototype as Partial<HTMLElement>).scrollTo;
});

describe('Scroller', () => {
  it('renders header, content and footer content with the given classes', () => {
    const { container, getByText } = render(
      <Scroller className="content" containerClassName="scroll-area" headerContent={<span>header</span>} footerContent={<span>footer</span>} fullHeight horizontalOnly>
        <span>body</span>
      </Scroller>,
    );
    expect(getByText('header')).toBeInTheDocument();
    expect(getByText('body').closest('scroller-content')).toHaveClass('content', 'min-full-height');
    expect(getByText('footer').parentElement?.tagName.toLowerCase()).toBe('scroller');
    expect(getContainer(container)).toHaveClass('scroll-area', 'horizontal-only');
    expect(getContainer(container)).not.toHaveClass('keep-height-to-content');
  });

  it('shows the scrollbar only while hovered', () => {
    const { container } = render(<Scroller verticalOnly><span>body</span></Scroller>);
    const scroller = container.querySelector('scroller') as HTMLElement;
    expect(getContainer(container)).toHaveClass('vertical-only', 'keep-height-to-content');
    fireEvent.mouseOver(scroller);
    expect(getContainer(container)).toHaveClass('is-scrollbar-visible');
    fireEvent.mouseLeave(scroller);
    expect(getContainer(container)).not.toHaveClass('is-scrollbar-visible');
  });

  it('shows a shadow on each edge that has more content beyond it', () => {
    const onShadowVisibilityChange = vi.fn<(event: OnShadowVisibleChangeEvent) => void>();
    const { container } = render(<Scroller onShadowVisibilityChange={onShadowVisibilityChange}><span>body</span></Scroller>);

    scrollTo(container, { scrollTop: 50, scrollHeight: 300, scrollLeft: 20, scrollWidth: 400 });
    expect(isShadowVisible(container, 'top')).toBe(true);
    expect(isShadowVisible(container, 'bottom')).toBe(true);
    expect(isShadowVisible(container, 'left')).toBe(true);
    expect(isShadowVisible(container, 'right')).toBe(true);
    expect(onShadowVisibilityChange).toHaveBeenLastCalledWith({ top: true, left: true, bottom: true, right: true });

    scrollTo(container, { scrollTop: 200, scrollHeight: 300, scrollLeft: 300, scrollWidth: 400 });
    expect(isShadowVisible(container, 'bottom')).toBe(false);
    expect(isShadowVisible(container, 'right')).toBe(false);
    expect(onShadowVisibilityChange).toHaveBeenLastCalledWith({ top: true, left: true, bottom: false, right: false });
  });

  it('omits the horizontal shadows when they are turned off, and every shadow when shadows are disabled', () => {
    const { container, rerender } = render(<Scroller horizontalShadows={false}><span>body</span></Scroller>);
    scrollTo(container, { scrollTop: 50, scrollHeight: 300, scrollLeft: 20, scrollWidth: 400 });
    expect(isShadowVisible(container, 'top')).toBe(true);
    expect(isShadowVisible(container, 'left')).toBe(false);
    expect(isShadowVisible(container, 'right')).toBe(false);

    rerender(<Scroller disableShadows><span>body</span></Scroller>);
    expect(container.querySelector('scroller-shadow-top')).toBeNull();
  });

  it('reports scroll position to onScroll and to descendants through useScroller', () => {
    const onScroll = vi.fn<(event: OnScrollEventData) => void>();
    const { container } = render(<Scroller onScroll={onScroll}><ScrollPositionReader /></Scroller>);
    const scrollContainer = getContainer(container);

    scrollTo(container, { scrollTop: 40, scrollHeight: 300, clientHeight: 100 });
    expect(onScroll).toHaveBeenLastCalledWith({ left: 0, top: 40, element: scrollContainer });
    expect(scrollPositionSeen).toEqual({ scrollTop: 40, scrollLeft: 0, scrollRight: 0, scrollBottom: 160 });

    // A scroll event with no change in position is not reported again.
    onScroll.mockClear();
    fireEvent.scroll(scrollContainer);
    expect(onScroll).not.toHaveBeenCalled();
  });

  it('forwards scroll position to a parent ScrollContextProvider when useParentContext is set', () => {
    const { container } = render(
      <ScrollContextProvider>
        <ScrollPositionReader />
        <Scroller useParentContext><span>body</span></Scroller>
      </ScrollContextProvider>,
    );
    expect(scrollPositionSeen).toEqual({ scrollTop: 0, scrollLeft: 0, scrollRight: 0, scrollBottom: 0 });

    scrollTo(container, { scrollTop: 25, scrollHeight: 200 });
    expect(scrollPositionSeen).toEqual({ scrollTop: 25, scrollLeft: 0, scrollRight: 0, scrollBottom: 75 });
  });

  it('still tracks shadows when it has neither a context to report to nor an onScroll handler', async () => {
    const { container, rerender, unmount } = render(<Scroller useParentContext><span>body</span></Scroller>);
    setScrollMetrics(getContainer(container), { scrollTop: 0, scrollHeight: 300 });
    // No scroll listener is attached, so shadows follow content changes rather than scroll events.
    fireEvent.scroll(getContainer(container));
    expect(isShadowVisible(container, 'bottom')).toBe(false);

    rerender(<Scroller useParentContext><span>more body</span><span>and more</span></Scroller>);
    await act(async () => { await Promise.resolve(); });
    expect(isShadowVisible(container, 'bottom')).toBe(true);
    expect(() => unmount()).not.toThrow();
  });

  it('scrolls to the scrollTo prop, including to the bottom', () => {
    const { container, rerender } = render(<Scroller scrollTo={120}><span>body</span></Scroller>);
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 120, behavior: 'smooth' });

    setScrollMetrics(getContainer(container), { scrollHeight: 1_000 });
    rerender(<Scroller scrollTo="bottom"><span>body</span></Scroller>);
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 1_500, behavior: 'smooth' });
  });

  it('exposes scrollTo and refreshShadowVisibility actions', () => {
    let actions: ScrollerActions | undefined;
    const captureActions = (providedActions: ScrollerActions) => { actions = providedActions; };
    const { container } = render(<Scroller actions={captureActions}><span>body</span></Scroller>);

    actions?.scrollTo(60, 'instant');
    expect(scrollToSpy).toHaveBeenLastCalledWith({ top: 60, behavior: 'instant' });

    setScrollMetrics(getContainer(container), { scrollTop: 0, scrollHeight: 500 });
    act(() => { actions?.refreshShadowVisibility(); });
    expect(isShadowVisible(container, 'bottom')).toBe(true);
  });

  it('forwards the scroll container to object and function refs', () => {
    const objectRef = createRef<HTMLDivElement | null>();
    const { container: firstContainer } = render(<Scroller ref={objectRef}><span>body</span></Scroller>);
    expect(objectRef.current).toBe(getContainer(firstContainer));

    const functionRef = vi.fn<(element: HTMLDivElement | null) => void>();
    const { container: secondContainer } = render(<Scroller ref={functionRef}><span>body</span></Scroller>);
    expect(functionRef).toHaveBeenCalledWith(getContainer(secondContainer));
  });

  it('re-evaluates shadows when rows are added to the content', async () => {
    interface RowsProps {
      count: number;
    }
    function Rows({ count }: RowsProps): ReactNode {
      return Array.from({ length: count }, (_ignore, rowIndex) => createElement('list-item', { key: rowIndex }, `row ${rowIndex}`));
    }
    const { container, rerender } = render(<Scroller><Rows count={1} /></Scroller>);
    setScrollMetrics(getContainer(container), { scrollHeight: 400 });
    rerender(<Scroller><Rows count={5} /></Scroller>);
    // MutationObserver records are delivered asynchronously.
    await act(async () => { await Promise.resolve(); });
    expect(isShadowVisible(container, 'bottom')).toBe(true);
  });
});

describe('getScrollContextValueFromElement', () => {
  it('derives the distance left to scroll on each side', () => {
    const element = document.createElement('div');
    setScrollMetrics(element, { scrollTop: 10, scrollLeft: 5, scrollHeight: 300, scrollWidth: 200, clientHeight: 100, clientWidth: 50 });
    expect(getScrollContextValueFromElement(element)).toEqual({ scrollTop: 10, scrollLeft: 5, scrollRight: 145, scrollBottom: 190 });
  });
});

describe('Scroller resizing', () => {
  const resizeCallbacks: Array<() => void> = [];

  class RecordingResizeObserver {
    constructor(callback: () => void) { resizeCallbacks.push(callback); }
    observe() { return undefined; }
    unobserve() { return undefined; }
    disconnect() { return undefined; }
  }

  beforeEach(() => {
    resizeCallbacks.length = 0;
    vi.stubGlobal('ResizeObserver', RecordingResizeObserver);
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('re-evaluates shadows when it or its content resizes', () => {
    const { container } = render(<Scroller><span>body</span></Scroller>);
    setScrollMetrics(getContainer(container), { scrollTop: 0, scrollHeight: 600 });
    expect(isShadowVisible(container, 'bottom')).toBe(false);

    act(() => { resizeCallbacks.forEach(callback => callback()); });

    expect(isShadowVisible(container, 'bottom')).toBe(true);
  });
});

describe('scrollbar thumb colour property', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('registers the animatable thumb colour property where the browser supports it', async () => {
    const registerProperty = vi.fn();
    vi.stubGlobal('CSS', { registerProperty });
    vi.resetModules();

    await import('./ScrollbarStyles');

    expect(registerProperty).toHaveBeenCalledWith({ name: '--scrollbar-thumb-color', syntax: '<color>', inherits: true, initialValue: 'transparent' });
  });

  it('ignores the property already being registered', async () => {
    const registerProperty = vi.fn(() => { throw new Error('already registered'); });
    vi.stubGlobal('CSS', { registerProperty });
    vi.resetModules();

    await expect(import('./ScrollbarStyles')).resolves.toHaveProperty('useScrollbarStyles');
    expect(registerProperty).toHaveBeenCalledTimes(1);
  });
});
