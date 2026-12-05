import { act, render } from '@testing-library/react';
import { createRef } from 'react';
import { vi } from 'vitest';
import { WindowResizer } from './WindowResizer';

interface PointerPosition {
  x: number;
  y: number;
}

interface WindowBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const START_BOX: WindowBox = { top: 100, left: 100, width: 200, height: 150 };
const HOST_WIDTH = 800;
const HOST_HEIGHT = 600;
/** Further than useDrag's 10px threshold, so the first move starts the drag and the next one resizes. */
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

function renderResizer(isEnabled = true) {
  const host = document.createElement('div');
  Object.defineProperties(host, { clientWidth: { value: HOST_WIDTH }, clientHeight: { value: HOST_HEIGHT } });
  const windowElement = document.createElement('div');
  Object.assign(windowElement.style, { top: `${START_BOX.top}px`, left: `${START_BOX.left}px`, width: `${START_BOX.width}px`, height: `${START_BOX.height}px` });
  host.appendChild(windowElement);
  document.body.appendChild(host);
  const windowElementRef = { current: windowElement };
  const onResizingStart = vi.fn();
  const onResizingEnd = vi.fn();
  const result = render(<WindowResizer isEnabled={isEnabled} windowElementRef={windowElementRef} onResizingStart={onResizingStart} onResizingEnd={onResizingEnd} />);
  return { ...result, host, windowElement, onResizingStart, onResizingEnd };
}

/** Drags the named resize handle by the given offset and releases it. */
function dragHandle(handleName: string, { x: diffX, y: diffY }: PointerPosition): void {
  const handle = document.querySelector(`window-resizer-${handleName}`);
  if (handle == null) throw new Error(`Resize handle "${handleName}" is not rendered.`);
  dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
  dispatchMouse(document, 'mousemove', { x: DRAG_START_OFFSET, y: DRAG_START_OFFSET });
  dispatchMouse(document, 'mousemove', { x: diffX, y: diffY });
  dispatchMouse(document, 'mouseup', { x: diffX, y: diffY });
}

function readBox(element: HTMLElement): WindowBox {
  const { top, left, width, height } = element.style;
  return { top: parseFloat(top), left: parseFloat(left), width: parseFloat(width), height: parseFloat(height) };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('WindowResizer', () => {
  it('renders nothing while disabled', () => {
    const { container } = renderResizer(false);

    expect(container.querySelector('window-resizer')).toBeNull();
  });

  it('renders a handle on every edge and corner', () => {
    renderResizer();

    const handleNames = Array.from(document.querySelectorAll('window-resizer > *')).map(handle => handle.tagName.toLowerCase().replace('window-resizer-', ''));
    expect(handleNames).toEqual(['top', 'top-right', 'right-top', 'right', 'right-bottom', 'bottom-right', 'bottom', 'bottom-left', 'left-bottom', 'left', 'left-top', 'top-left']);
  });

  it('reports when resizing starts and ends', () => {
    const { windowElement, onResizingStart, onResizingEnd } = renderResizer();

    dragHandle('right', { x: 30, y: 0 });

    expect(onResizingStart).toHaveBeenCalledTimes(1);
    expect(onResizingEnd).toHaveBeenCalledTimes(1);
    expect(readBox(windowElement).width).toBe(230);
  });

  it.each<[string, WindowBox]>([
    ['top', { top: 120, left: 100, width: 200, height: 130 }],
    ['top-right', { top: 120, left: 100, width: 230, height: 130 }],
    ['right-top', { top: 120, left: 100, width: 230, height: 130 }],
    ['right', { top: 100, left: 100, width: 230, height: 150 }],
    ['right-bottom', { top: 100, left: 100, width: 230, height: 170 }],
    ['bottom-right', { top: 100, left: 100, width: 230, height: 170 }],
    ['bottom', { top: 100, left: 100, width: 200, height: 170 }],
    ['bottom-left', { top: 100, left: 130, width: 170, height: 170 }],
    ['left-bottom', { top: 100, left: 130, width: 170, height: 170 }],
    ['left', { top: 100, left: 130, width: 170, height: 150 }],
    ['left-top', { top: 120, left: 130, width: 170, height: 130 }],
    ['top-left', { top: 120, left: 130, width: 170, height: 130 }],
  ])('resizes the window from the %s handle', (handleName, expectedBox) => {
    const { windowElement } = renderResizer();

    dragHandle(handleName, { x: 30, y: 20 });

    expect(readBox(windowElement)).toEqual(expectedBox);
  });

  it('stops the right edge at the right of the host', () => {
    const { windowElement } = renderResizer();

    dragHandle('right', { x: 1_000, y: 0 });

    expect(readBox(windowElement).width).toBe(HOST_WIDTH - START_BOX.left);
  });

  it('stops the bottom edge at the bottom of the host', () => {
    const { windowElement } = renderResizer();

    dragHandle('bottom', { x: 0, y: 1_000 });

    expect(readBox(windowElement).height).toBe(HOST_HEIGHT - START_BOX.top);
  });

  it('stops the left edge at the left of the host, growing the window only as far as that', () => {
    const { windowElement } = renderResizer();

    dragHandle('left', { x: -150, y: 0 });

    expect(readBox(windowElement)).toEqual({ ...START_BOX, left: 0, width: START_BOX.width + START_BOX.left });
  });

  it('stops the top edge at the top of the host, growing the window only as far as that', () => {
    const { windowElement } = renderResizer();

    dragHandle('top', { x: 0, y: -150 });

    expect(readBox(windowElement)).toEqual({ ...START_BOX, top: 0, height: START_BOX.height + START_BOX.top });
  });

  it.each<[string, PointerPosition, WindowBox]>([
    ['top', { x: 0, y: 500 }, { top: 150, left: 100, width: 200, height: 100 }],
    ['left', { x: 500, y: 0 }, { top: 100, left: 180, width: 120, height: 150 }],
    ['top-left', { x: 500, y: 500 }, { top: 150, left: 180, width: 120, height: 100 }],
    ['right', { x: -500, y: 0 }, { top: 100, left: 100, width: 120, height: 150 }],
    ['bottom', { x: 0, y: -500 }, { top: 100, left: 100, width: 200, height: 100 }],
  ])('stops the %s handle at the minimum size without moving the window', (handleName, offset, expectedBox) => {
    const { windowElement } = renderResizer();
    Object.assign(windowElement.style, { minWidth: '120px', minHeight: '100px' });

    dragHandle(handleName, offset);

    expect(readBox(windowElement)).toEqual(expectedBox);
  });

  it('does not resize or report a start when there is no window element', () => {
    const onResizingStart = vi.fn();
    const onResizingEnd = vi.fn();
    const windowElementRef = createRef<HTMLElement>();
    render(<WindowResizer isEnabled windowElementRef={windowElementRef} onResizingStart={onResizingStart} onResizingEnd={onResizingEnd} />);

    dragHandle('right', { x: 30, y: 0 });

    expect(onResizingStart).not.toHaveBeenCalled();
    expect(onResizingEnd).toHaveBeenCalledTimes(1);
  });
});
