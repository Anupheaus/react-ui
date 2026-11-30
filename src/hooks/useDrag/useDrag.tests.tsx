import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import type { UseDragEvent } from './useDrag';
import { useDrag } from './useDrag';

const LEFT_BUTTON = 0;
const RIGHT_BUTTON = 2;

interface PointerPosition {
  x: number;
  y: number;
  button?: number;
}

/** jsdom's MouseEvent has no pageX/pageY, so define them to mimic a browser at scroll position 0. */
function dispatchMouse(target: EventTarget, type: string, { x, y, button = LEFT_BUTTON }: PointerPosition): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button });
  Object.defineProperties(event, { pageX: { value: x }, pageY: { value: y } });
  act(() => { target.dispatchEvent(event); });
}

interface HarnessProps {
  isEnabled?: boolean;
  useMovable?: boolean;
  onDragStart?(event: UseDragEvent): void;
  onDragging?(event: UseDragEvent): void;
  onDragEnd?(event: UseDragEvent): void;
  onContainerMouseDown?(): void;
}

function DragHarness({ isEnabled, useMovable = false, onDragStart, onDragging, onDragEnd, onContainerMouseDown }: HarnessProps) {
  const { draggableProps, dragMovable } = useDrag({ isEnabled, onDragStart, onDragging, onDragEnd });
  return (
    <div data-testid="container" onMouseDown={onContainerMouseDown}>
      <div data-testid="handle" {...draggableProps} />
      {useMovable && <div data-testid="movable" ref={dragMovable} />}
    </div>
  );
}

function renderHarness(props: HarnessProps = {}) {
  const callbacks = { onDragStart: vi.fn(), onDragging: vi.fn(), onDragEnd: vi.fn(), ...props };
  const result = render(<DragHarness {...callbacks} />);
  const handle = result.getByTestId('handle');
  return { ...result, handle, ...callbacks };
}

describe('useDrag', () => {
  it('only starts dragging once the pointer has moved more than 10px', () => {
    const { handle, onDragStart, onDragging } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 100, y: 100 });
    dispatchMouse(document, 'mousemove', { x: 105, y: 110 });
    expect(onDragStart).not.toHaveBeenCalled();

    dispatchMouse(document, 'mousemove', { x: 100, y: 89 });
    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(onDragStart).toHaveBeenCalledWith(expect.objectContaining({ initiatorElement: handle, movableElement: handle, mouseStartingX: 100, mouseStartingY: 100, diffX: 0, diffY: -11 }));
    expect(onDragging).not.toHaveBeenCalled();
  });

  it('reports every further move as dragging, then the release as the drag end', () => {
    const { handle, onDragStart, onDragging, onDragEnd } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 10, y: 20 });
    dispatchMouse(document, 'mousemove', { x: 30, y: 20 });
    dispatchMouse(document, 'mousemove', { x: 40, y: 50 });
    dispatchMouse(document, 'mouseup', { x: 45, y: 55 });

    expect(onDragStart).toHaveBeenCalledTimes(1);
    expect(onDragging).toHaveBeenCalledTimes(1);
    expect(onDragging).toHaveBeenCalledWith(expect.objectContaining({ diffX: 30, diffY: 30 }));
    expect(onDragEnd).toHaveBeenCalledTimes(1);
    expect(onDragEnd).toHaveBeenCalledWith(expect.objectContaining({ diffX: 35, diffY: 35 }));
  });

  it('stops listening to the document once the mouse is released', () => {
    const { handle, onDragStart, onDragging, onDragEnd } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mouseup', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 100, y: 100 });
    dispatchMouse(document, 'mouseup', { x: 100, y: 100 });

    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragging).not.toHaveBeenCalled();
    expect(onDragEnd).toHaveBeenCalledTimes(1);
  });

  it('starts a new drag afresh after the previous one ended', () => {
    const { handle, onDragStart } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 0 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 0 });
    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 0 });

    expect(onDragStart).toHaveBeenCalledTimes(2);
  });

  it('ignores a release of a button other than the left one', () => {
    const { handle, onDragging, onDragEnd } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 0 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 0, button: RIGHT_BUTTON });
    dispatchMouse(document, 'mousemove', { x: 60, y: 0 });

    expect(onDragEnd).not.toHaveBeenCalled();
    expect(onDragging).toHaveBeenCalledWith(expect.objectContaining({ diffX: 60 }));
  });

  it('ignores a press of a button other than the left one', () => {
    const { handle, onDragStart, onDragEnd } = renderHarness();

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0, button: RIGHT_BUTTON });
    dispatchMouse(document, 'mousemove', { x: 50, y: 50 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 50 });

    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('stops the press from reaching parent React handlers', () => {
    const onContainerMouseDown = vi.fn();
    const { handle } = renderHarness({ onContainerMouseDown });

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });

    expect(onContainerMouseDown).not.toHaveBeenCalled();
  });

  it('does nothing while disabled', () => {
    const { handle, onDragStart, onDragEnd } = renderHarness({ isEnabled: false });

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 50 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 50 });

    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('stops tracking a drag in progress when it becomes disabled', () => {
    const onDragStart = vi.fn();
    const onDragging = vi.fn();
    const onDragEnd = vi.fn();
    const { getByTestId, rerender } = render(<DragHarness onDragStart={onDragStart} onDragging={onDragging} onDragEnd={onDragEnd} />);

    dispatchMouse(getByTestId('handle'), 'mousedown', { x: 0, y: 0 });
    rerender(<DragHarness isEnabled={false} onDragStart={onDragStart} onDragging={onDragging} onDragEnd={onDragEnd} />);
    dispatchMouse(document, 'mousemove', { x: 50, y: 50 });
    dispatchMouse(document, 'mouseup', { x: 50, y: 50 });

    expect(onDragStart).not.toHaveBeenCalled();
    expect(onDragEnd).not.toHaveBeenCalled();
  });

  it('starts the next drag afresh after being disabled mid-drag and re-enabled', () => {
    const onDragStart = vi.fn();
    const onDragging = vi.fn();
    const onDragEnd = vi.fn();
    const { getByTestId, rerender } = render(<DragHarness onDragStart={onDragStart} onDragging={onDragging} onDragEnd={onDragEnd} />);

    dispatchMouse(getByTestId('handle'), 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 0 });
    expect(onDragStart).toHaveBeenCalledTimes(1);

    rerender(<DragHarness isEnabled={false} onDragStart={onDragStart} onDragging={onDragging} onDragEnd={onDragEnd} />);
    rerender(<DragHarness isEnabled onDragStart={onDragStart} onDragging={onDragging} onDragEnd={onDragEnd} />);

    dispatchMouse(getByTestId('handle'), 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 50, y: 0 });

    expect(onDragStart).toHaveBeenCalledTimes(2);
    expect(onDragging).not.toHaveBeenCalled();
  });

  it('measures the movable element instead of the handle when one is given', () => {
    const { handle, getByTestId, onDragStart } = renderHarness({ useMovable: true });
    const movable = getByTestId('movable');
    Object.assign(movable.style, { top: '15px', left: '25px', width: '200px', height: '120px' });

    dispatchMouse(handle, 'mousedown', { x: 0, y: 0 });
    dispatchMouse(document, 'mousemove', { x: 20, y: 0 });

    expect(onDragStart).toHaveBeenCalledWith(expect.objectContaining({
      initiatorElement: handle,
      movableElement: movable,
      originalTop: 15,
      originalLeft: 25,
      originalWidth: 200,
      originalHeight: 120,
    }));
  });
});
