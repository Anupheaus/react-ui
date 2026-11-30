import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { useWindowDrag } from './useWindowDrag';

interface PointerPosition {
  x: number;
  y: number;
}

const HOST_WIDTH = 800;
const HOST_HEIGHT = 600;
const START = { left: 100, top: 100, width: 200, height: 150 };
/** Further than useDrag's 10px threshold, so the first move starts the drag. */
const DRAG_START_OFFSET = 20;

function dispatchMouse(target: EventTarget, type: string, { x, y }: PointerPosition): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  act(() => { target.dispatchEvent(event); });
}

/** jsdom's MouseEvent has no pageX/pageY; mirror the client coordinates of a page scrolled to the origin. */
beforeAll(() => {
  Object.defineProperties(MouseEvent.prototype, {
    pageX: { configurable: true, get(this: MouseEvent) { return this.clientX; } },
    pageY: { configurable: true, get(this: MouseEvent) { return this.clientY; } },
  });
});

afterAll(() => {
  Reflect.deleteProperty(MouseEvent.prototype, 'pageX');
  Reflect.deleteProperty(MouseEvent.prototype, 'pageY');
});

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(HOST_WIDTH);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(HOST_HEIGHT);
});

afterEach(() => {
  vi.restoreAllMocks();
});

interface HarnessProps {
  isEnabled: boolean;
  onDragStart?(): void;
  onDragEnd?(): void;
}

function DragHarness({ isEnabled, onDragStart, onDragEnd }: HarnessProps) {
  const { isDragging, dragTargetProps, dragMovableTarget } = useWindowDrag({ isEnabled, onDragStart, onDragEnd });
  return (
    <div data-testid="host">
      <div data-testid="window" ref={dragMovableTarget} data-is-dragging={isDragging}>
        <div data-testid="title" {...dragTargetProps} />
      </div>
    </div>
  );
}

function renderHarness(isEnabled = true) {
  const onDragStart = vi.fn();
  const onDragEnd = vi.fn();
  const result = render(<DragHarness isEnabled={isEnabled} onDragStart={onDragStart} onDragEnd={onDragEnd} />);
  const windowElement = result.getByTestId('window');
  Object.assign(windowElement.style, { left: `${START.left}px`, top: `${START.top}px`, width: `${START.width}px`, height: `${START.height}px` });
  return { ...result, windowElement, title: result.getByTestId('title'), onDragStart, onDragEnd };
}

function startDrag(title: HTMLElement): void {
  dispatchMouse(title, 'mousedown', { x: 0, y: 0 });
  dispatchMouse(document, 'mousemove', { x: DRAG_START_OFFSET, y: 0 });
}

describe('useWindowDrag', () => {
  it('reports dragging while the window follows the pointer, then moves it to where it was dropped', () => {
    const { title, windowElement, onDragStart, onDragEnd } = renderHarness();

    startDrag(title);
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(windowElement).toHaveAttribute('data-is-dragging', 'true');

    dispatchMouse(document, 'mousemove', { x: 50, y: 40 });
    expect(windowElement.style.transform).toBe('translate(50px, 40px)');

    dispatchMouse(document, 'mouseup', { x: 50, y: 40 });
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(windowElement.style.left).toBe('150px');
    expect(windowElement.style.top).toBe('140px');
    expect(windowElement.style.transform).toBe('');
    expect(windowElement).toHaveAttribute('data-is-dragging', 'false');
  });

  it('keeps the window inside the right and bottom edges of its host', () => {
    const { title, windowElement } = renderHarness();

    startDrag(title);
    dispatchMouse(document, 'mousemove', { x: 1_000, y: 1_000 });
    expect(windowElement.style.transform).toBe('translate(500px, 350px)');

    dispatchMouse(document, 'mouseup', { x: 1_000, y: 1_000 });
    expect(windowElement.style.left).toBe(`${HOST_WIDTH - START.width}px`);
    expect(windowElement.style.top).toBe(`${HOST_HEIGHT - START.height}px`);
  });

  it('keeps the window inside the left and top edges of its host', () => {
    const { title, windowElement } = renderHarness();

    startDrag(title);
    dispatchMouse(document, 'mousemove', { x: -500, y: -500 });
    expect(windowElement.style.transform).toBe('translate(-100px, -100px)');

    dispatchMouse(document, 'mouseup', { x: -500, y: -500 });
    expect(windowElement.style.left).toBe('0px');
    expect(windowElement.style.top).toBe('0px');
  });

  it('does not move the window while disabled', () => {
    const { title, windowElement, onDragStart, onDragEnd } = renderHarness(false);

    startDrag(title);
    dispatchMouse(document, 'mousemove', { x: 50, y: 40 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 40 });

    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
    expect(windowElement.style.left).toBe(`${START.left}px`);
    expect(windowElement.style.transform).toBe('');
  });
});
