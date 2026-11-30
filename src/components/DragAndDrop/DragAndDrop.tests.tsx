import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import type { Record } from '@anupheaus/common';
import { DragAndDropData } from './DragAndDropData';
import { Draggable } from './Draggable';
import { DropArea } from './DropArea';
import type { MouseLeaveEvent, MouseMoveEvent } from './InteractionEvents';

interface Task extends Record {
  title: string;
}

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PointerPosition {
  x: number;
  y: number;
}

const DROP_AREA_RECT: Rect = { left: 0, top: 0, width: 400, height: 400 };
const DRAGGABLE_RECT: Rect = { left: 100, top: 100, width: 100, height: 50 };
const INSIDE_DRAGGABLE: PointerPosition = { x: 150, y: 110 };
const INSIDE_DROP_AREA: PointerPosition = { x: 300, y: 300 };
const OUTSIDE_DROP_AREA: PointerPosition = { x: 600, y: 600 };

/** Generated class names carry the style key, which tells the overlay states apart. */
const VALID_OVERLAY = /draggedItemsAreValid/;
const INVALID_OVERLAY = /draggedItemsAreInvalid/;

const task: Task = { id: 'task-1', title: 'Write tests' };

function mockRect(element: Element, { left, top, width, height }: Rect): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}),
  });
}

function dispatchMouse(target: EventTarget, type: string, { x, y }: PointerPosition): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  act(() => { target.dispatchEvent(event); });
}

/**
 * jsdom's MouseEvent has no pageX/pageY. Define them on the prototype, as browsers do (the interaction events copy
 * prototype members only), mirroring the client coordinates of a page scrolled to the origin.
 */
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

function getElement(selector: string): HTMLElement {
  const element = document.querySelector(selector);
  if (element == null) throw new Error(`Element "${selector}" is not rendered.`);
  return element as HTMLElement;
}

interface Callbacks {
  onDroppedItems?(items: Task[]): void;
  onDraggingOverItem?(item: Task, draggedItems: Task[], event: MouseMoveEvent): void;
  onValidateDraggedItems?(items: Record[]): boolean;
  onDraggedOut?(draggedItems: Task[], event: MouseLeaveEvent): void;
}

function renderBoard(callbacks: Callbacks = {}, disableOverlay = false) {
  const result = render(
    <DropArea<Task> {...callbacks} disableOverlay={disableOverlay} overlayClassName="my-overlay">
      <Draggable data={task} className="my-draggable" onDraggingClassName="is-being-dragged" clonedClassName="my-clone" onDraggingClonedClassName="my-clone-dragging">
        <span>{task.title}</span>
      </Draggable>
    </DropArea>,
  );
  mockRect(getElement('drop-area'), DROP_AREA_RECT);
  mockRect(getElement('draggable'), DRAGGABLE_RECT);
  return result;
}

/** Presses the draggable and moves far enough for the drag to start. */
function startDragging(): void {
  dispatchMouse(getElement('draggable'), 'mousedown', INSIDE_DRAGGABLE);
  dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);
}

afterEach(() => {
  DragAndDropData.remove(DragAndDropData.ids());
  document.body.removeAttribute('style');
  vi.restoreAllMocks();
});

describe('Draggable', () => {
  it('renders its children with the given class and a hidden clone of itself in the body', () => {
    renderBoard();

    const draggable = getElement('draggable');
    expect(draggable).toHaveClass('my-draggable');
    expect(draggable).toHaveAttribute('drag-id', task.id);
    expect(draggable).not.toHaveClass('is-being-dragged');

    const clone = getElement('body > draggable-clone');
    expect(clone).toHaveAttribute('drag-id', task.id);
    expect(clone).toHaveClass('my-clone');
    expect(clone).not.toHaveClass('my-clone-dragging');
    expect(clone.innerHTML).toContain(task.title);
  });

  it('marks itself as dragged and registers its data once a drag starts', () => {
    renderBoard();

    startDragging();

    expect(getElement('draggable')).toHaveClass('is-being-dragged');
    expect(getElement('body > draggable-clone')).toHaveClass('my-clone-dragging');
    expect(DragAndDropData.ids()).toEqual([task.id]);
    expect(document.body.getAttribute('style')).toContain('cursor: grabbing');
  });

  it('places the clone over the original element when the drag starts', () => {
    renderBoard();

    startDragging();

    const { style } = getElement('body > draggable-clone');
    expect(style.top).toBe(`${DRAGGABLE_RECT.top}px`);
    expect(style.left).toBe(`${DRAGGABLE_RECT.left}px`);
    expect(style.width).toBe(`${DRAGGABLE_RECT.width}px`);
    expect(style.height).toBe(`${DRAGGABLE_RECT.height}px`);
  });

  it('moves the clone with the pointer while dragging', () => {
    renderBoard();

    startDragging();
    dispatchMouse(document.body, 'mousemove', { x: 170, y: 140 });

    expect(getElement('body > draggable-clone').style.transform).toBe('translate(20px, 30px)');
  });

  it('restores itself and clears the dragged data when the drag ends', () => {
    renderBoard();

    startDragging();
    dispatchMouse(document.body, 'mousemove', { x: 170, y: 140 });
    dispatchMouse(document.body, 'mouseup', OUTSIDE_DROP_AREA);

    expect(getElement('draggable')).not.toHaveClass('is-being-dragged');
    expect(getElement('body > draggable-clone').style.transform).toBe('');
    expect(DragAndDropData.isEmpty).toBe(true);
    expect(document.body.hasAttribute('style')).toBe(false);
  });
});

describe('DropArea', () => {
  it('renders its children and an overlay with the given class', () => {
    renderBoard();

    expect(getElement('drop-area > draggable').textContent).toBe(task.title);
    expect(getElement('drop-area-overlay')).toHaveClass('my-overlay');
  });

  it('does not render the overlay when it is disabled', () => {
    renderBoard({}, true);

    expect(document.querySelector('drop-area-overlay')).toBeNull();
  });

  it('highlights the overlay and drops the dragged items when released over it', () => {
    const onDroppedItems = vi.fn();
    renderBoard({ onDroppedItems });
    expect(getElement('drop-area-overlay').className).not.toMatch(VALID_OVERLAY);

    startDragging();
    dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);
    expect(getElement('drop-area-overlay').className).toMatch(VALID_OVERLAY);

    dispatchMouse(document.body, 'mouseup', INSIDE_DROP_AREA);

    expect(onDroppedItems).toHaveBeenCalledWith([task]);
    expect(getElement('drop-area-overlay').className).not.toMatch(VALID_OVERLAY);
  });

  it('does not drop anything when the mouse is released without dragging', () => {
    const onDroppedItems = vi.fn();
    renderBoard({ onDroppedItems });

    dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);
    dispatchMouse(document.body, 'mouseup', INSIDE_DROP_AREA);

    expect(onDroppedItems).not.toHaveBeenCalled();
  });

  it('validates the dragged items once per set of items and refuses invalid drops', () => {
    const onDroppedItems = vi.fn();
    const onValidateDraggedItems = vi.fn(() => false);
    renderBoard({ onDroppedItems, onValidateDraggedItems });

    startDragging();
    dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);
    dispatchMouse(document.body, 'mousemove', { x: 310, y: 310 });

    expect(onValidateDraggedItems).toHaveBeenCalledTimes(1);
    expect(onValidateDraggedItems).toHaveBeenCalledWith([task]);
    expect(getElement('drop-area-overlay').className).toMatch(INVALID_OVERLAY);

    dispatchMouse(document.body, 'mouseup', INSIDE_DROP_AREA);
    expect(onDroppedItems).not.toHaveBeenCalled();
  });

  it('shows the valid overlay when the validator accepts the dragged items', () => {
    renderBoard({ onValidateDraggedItems: () => true });

    startDragging();
    dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);

    expect(getElement('drop-area-overlay').className).toMatch(VALID_OVERLAY);
  });

  it('reports the dragged items as dragged out when the pointer leaves', () => {
    const onDraggedOut = vi.fn();
    renderBoard({ onDraggedOut });

    startDragging();
    dispatchMouse(document.body, 'mousemove', OUTSIDE_DROP_AREA);

    expect(onDraggedOut).toHaveBeenCalledTimes(1);
    expect(onDraggedOut).toHaveBeenCalledWith([task], expect.objectContaining({ data: undefined }));
  });

  it('reports which draggable child the dragged items are over, with the pointer position within it', () => {
    const onDraggingOverItem = vi.fn();
    renderBoard({ onDraggingOverItem });

    startDragging();
    dispatchMouse(document.body, 'mousemove', INSIDE_DROP_AREA);
    dispatchMouse(document.body, 'mousemove', { x: 125, y: 140 });

    expect(onDraggingOverItem).toHaveBeenCalledTimes(1);
    expect(onDraggingOverItem).toHaveBeenCalledWith(task, [task], expect.objectContaining({ data: task, elementPctX: 25, elementPctY: 80 }));
  });

  it('stops listening to the page once unmounted', () => {
    const onDraggedOut = vi.fn();
    const { unmount } = renderBoard({ onDraggedOut });
    startDragging();

    unmount();
    dispatchMouse(document.body, 'mousemove', OUTSIDE_DROP_AREA);

    expect(onDraggedOut).not.toHaveBeenCalled();
  });
});
