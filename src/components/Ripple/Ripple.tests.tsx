import { act, fireEvent, render } from '@testing-library/react';
import type { RippleProps } from './Ripple';
import { useRipple } from './useRipple';
import { UIState } from '../../providers/UIStateProvider';

// A ripple grows from where the target was pressed (or from its centre when focused, or when told to ignore the mouse
// position) and fades once the target loses focus to something outside it. Read-only targets do not ripple.

const RIPPLE_WIDTH = 40;
const RIPPLE_HEIGHT = 20;
/** The ripple is 2.5x the larger side of its container so it covers the container from any starting point. */
const RIPPLE_SIZE = Math.round(Math.max(RIPPLE_WIDTH, RIPPLE_HEIGHT) * 2.5);

interface HarnessProps extends RippleProps {
  isReadOnly?: boolean;
}

function RippleTarget(props: RippleProps) {
  const { rippleTarget, Ripple } = useRipple();
  return (
    <div ref={rippleTarget} data-testid="target" tabIndex={0}>
      <Ripple {...props} />
      <span data-testid="child">child</span>
      <button data-testid="inner-button">inner</button>
    </div>
  );
}

function Harness({ isReadOnly = false, ...props }: HarnessProps) {
  return (
    <UIState isReadOnly={isReadOnly}>
      <RippleTarget {...props} />
    </UIState>
  );
}

function getAnimation(container: HTMLElement): HTMLElement {
  return container.querySelector('ui-ripple-animation') as HTMLElement;
}

function pressAt(element: HTMLElement, offsetX: number, offsetY: number) {
  // jsdom does not set offsetX/offsetY on mouse events.
  const event = new MouseEvent('mousedown', { bubbles: true });
  Object.defineProperties(event, { offsetX: { value: offsetX }, offsetY: { value: offsetY } });
  act(() => { element.dispatchEvent(event); });
}

describe('Ripple', () => {
  beforeEach(() => {
    // jsdom has no layout: the ripple container reports the size a browser would give it.
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName.toLowerCase() === 'ui-ripple' ? RIPPLE_WIDTH : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.tagName.toLowerCase() === 'ui-ripple' ? RIPPLE_HEIGHT : 0;
    });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('is idle until the target is pressed or focused', () => {
    const { container } = render(<Harness className="ripple" containerClassName="ripple-container" stayWithinContainer />);
    const animation = getAnimation(container);
    expect(animation).toHaveClass('ripple');
    expect(container.querySelector('ui-ripple')).toHaveClass('ripple-container');
    expect(animation.classList).toHaveLength(2);
  });

  it('grows from the point that was pressed', () => {
    const { container, getByTestId } = render(<Harness />);
    const idleClasses = getAnimation(container).className;

    pressAt(getByTestId('target'), 10, 5);

    const animation = getAnimation(container);
    expect(animation.className).not.toBe(idleClasses);
    expect(animation.style.width).toBe(`${RIPPLE_SIZE}px`);
    expect(animation.style.height).toBe(`${RIPPLE_SIZE}px`);
    expect(animation.style.left).toBe(`${10 - RIPPLE_SIZE / 2}px`);
    expect(animation.style.top).toBe(`${5 - RIPPLE_SIZE / 2}px`);
  });

  it('adds the offsets of a pressed descendant to the press position', () => {
    const { container, getByTestId } = render(<Harness />);
    const child = getByTestId('child');
    Object.defineProperties(child, { offsetLeft: { value: 30 }, offsetTop: { value: 8 } });

    pressAt(child, 2, 2);

    const animation = getAnimation(container);
    expect(animation.style.left).toBe(`${32 - RIPPLE_SIZE / 2}px`);
    expect(animation.style.top).toBe(`${10 - RIPPLE_SIZE / 2}px`);
  });

  it('grows from the centre when focused', () => {
    const { container, getByTestId } = render(<Harness />);
    fireEvent.focus(getByTestId('target'));

    const animation = getAnimation(container);
    expect(animation.style.left).toBe(`${RIPPLE_WIDTH / 2 - RIPPLE_SIZE / 2}px`);
    expect(animation.style.top).toBe(`${RIPPLE_HEIGHT / 2 - RIPPLE_SIZE / 2}px`);
  });

  it('grows from the centre when told to ignore the mouse position', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 80, height: 60 } as DOMRect);
    const { container, getByTestId } = render(<Harness ignoreMouseCoords />);
    pressAt(getByTestId('target'), 3, 3);

    const animation = getAnimation(container);
    expect(animation.style.left).toBe(`${RIPPLE_WIDTH / 2 - RIPPLE_SIZE / 2}px`);
    expect(animation.style.top).toBe(`${RIPPLE_HEIGHT / 2 - RIPPLE_SIZE / 2}px`);
  });

  it('keeps going while focus moves within the target and fades once it leaves', () => {
    const { container, getByTestId } = render(<Harness />);
    const target = getByTestId('target');
    const idleClasses = getAnimation(container).className;

    pressAt(target, 1, 1);
    const activeClasses = getAnimation(container).className;
    // A second press while active does not restart it.
    pressAt(target, 20, 20);
    expect(getAnimation(container).style.left).toBe(`${1 - RIPPLE_SIZE / 2}px`);

    fireEvent.blur(target, { relatedTarget: getByTestId('inner-button') });
    expect(getAnimation(container).className).toBe(activeClasses);

    fireEvent.blur(target, { relatedTarget: document.body });
    const fadingClasses = getAnimation(container).className;
    expect(fadingClasses).not.toBe(activeClasses);
    expect(fadingClasses).not.toBe(idleClasses);

    // Losing focus again while already faded changes nothing.
    fireEvent.blur(target);
    expect(getAnimation(container).className).toBe(fadingClasses);
  });

  it('does not ripple when disabled', () => {
    const { container, getByTestId } = render(<Harness isDisabled />);
    const idleClasses = getAnimation(container).className;
    pressAt(getByTestId('target'), 1, 1);
    expect(getAnimation(container).className).toBe(idleClasses);
  });

  it('does not ripple a read-only target', () => {
    const { container, getByTestId } = render(<Harness isReadOnly />);
    const target = getByTestId('target');
    const idleClasses = getAnimation(container).className;
    const idleStyle = getAnimation(container).getAttribute('style');

    pressAt(target, 1, 1);
    fireEvent.focus(target);
    fireEvent.blur(target);

    expect(getAnimation(container).className).toBe(idleClasses);
    expect(getAnimation(container).getAttribute('style')).toBe(idleStyle);
  });

  it('stops listening once the target is removed', () => {
    const { getByTestId, unmount } = render(<Harness />);
    const target = getByTestId('target');
    const removeEventListener = vi.spyOn(target, 'removeEventListener');
    unmount();
    expect(removeEventListener).toHaveBeenCalledWith('mousedown', expect.any(Function));
    expect(removeEventListener).toHaveBeenCalledWith('focusout', expect.any(Function));
  });
});
