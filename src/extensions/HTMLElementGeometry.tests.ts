import './HTMLElement';

interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

function stubRect(element: HTMLElement, { left, top, width, height }: Rect): void {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}),
  });
}

/** A 100x50 element at (10, 20) with a 5px margin, 3px padding and 2px border. */
function createBoxedElement(): HTMLElement {
  const element = document.createElement('div');
  element.style.margin = '5px';
  element.style.padding = '3px';
  element.style.borderStyle = 'solid';
  element.style.borderWidth = '2px';
  document.body.appendChild(element);
  stubRect(element, { left: 10, top: 20, width: 100, height: 50 });
  return element;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('HTMLElement.dimensions()', () => {
  it('includes the margins by default', () => {
    expect(createBoxedElement().dimensions()).toEqual({ top: -5, left: -5, width: 110, height: 60 });
  });

  it('excludes the margins when asked', () => {
    expect(createBoxedElement().dimensions({ excludingMargin: true })).toEqual({ top: 0, left: 0, width: 100, height: 50 });
  });

  it('excludes the padding when asked', () => {
    expect(createBoxedElement().dimensions({ excludingMargin: true, excludingPadding: true })).toEqual({ top: 3, left: 3, width: 94, height: 44 });
  });

  it('moves the origin inside the border and removes both sides of it when asked to exclude it', () => {
    expect(createBoxedElement().dimensions({ excludingMargin: true, excludingBorder: true })).toEqual({ top: 2, left: 2, width: 96, height: 46 });
  });

  it('excludes the margin, border and padding together', () => {
    expect(createBoxedElement().dimensions({ excludingMargin: true, excludingBorder: true, excludingPadding: true }))
      .toEqual({ top: 5, left: 5, width: 90, height: 40 });
  });
});

describe('HTMLElement coordinates', () => {
  it('pageCoordinates() adds the page scroll to the bounding rect', () => {
    const element = createBoxedElement();
    vi.spyOn(window, 'scrollX', 'get').mockReturnValue(30);
    vi.spyOn(window, 'scrollY', 'get').mockReturnValue(40);
    expect(element.pageCoordinates()).toEqual({ x: 40, y: 60 });
  });

  it('screenCoordinates() offsets the bounding rect by the parent margin and border', () => {
    const parent = document.createElement('section');
    parent.style.margin = '4px';
    parent.style.borderStyle = 'solid';
    parent.style.borderWidth = '1px';
    const element = document.createElement('div');
    parent.appendChild(element);
    document.body.appendChild(parent);
    stubRect(element, { left: 10, top: 20, width: 100, height: 50 });

    expect(element.screenCoordinates()).toEqual({ x: 5, y: 15 });
  });

  it('screenCoordinates() uses the bounding rect alone for a detached element', () => {
    const element = document.createElement('div');
    stubRect(element, { left: 10, top: 20, width: 100, height: 50 });
    expect(element.screenCoordinates()).toEqual({ x: 10, y: 20 });
  });

  it('coordinates() gives the client offsets', () => {
    const element = createBoxedElement();
    vi.spyOn(element, 'clientLeft', 'get').mockReturnValue(2);
    vi.spyOn(element, 'clientTop', 'get').mockReturnValue(3);
    expect(element.coordinates()).toEqual({ x: 2, y: 3 });
  });

  it('centreCoordinates() gives the centre of the element excluding its margin', () => {
    expect(createBoxedElement().centreCoordinates()).toEqual({ x: 50, y: 25 });
  });

  it('geometry() combines the page position with the size excluding margin', () => {
    expect(createBoxedElement().geometry()).toEqual({ x: 10, y: 20, width: 100, height: 50 });
  });
});

describe('HTMLElement.isUnderCoordinates() and distanceTo()', () => {
  it('is under coordinates inside the element, including its edges', () => {
    const element = createBoxedElement();
    expect(element.isUnderCoordinates({ x: 10, y: 20 })).toBe(true);
    expect(element.isUnderCoordinates({ x: 60, y: 45 })).toBe(true);
    expect(element.isUnderCoordinates({ x: 110, y: 70 })).toBe(true);
    expect(element.isUnderCoordinates({ x: 111, y: 45 })).toBe(false);
  });

  it('is zero distance from a point inside it', () => {
    expect(createBoxedElement().distanceTo({ x: 50, y: 30 })).toBe(0);
  });

  it('measures the straight-line distance from the nearest edges to a point outside it', () => {
    // nearest edges: right (x = 110) and bottom (y = 70); a 3-4-5 triangle away
    expect(createBoxedElement().distanceTo({ x: 113, y: 74 })).toBe(5);
  });

  it('measures straight across when the point is level with the element', () => {
    expect(createBoxedElement().distanceTo({ x: 0, y: 20 })).toBe(10);
  });

  it('ignores the vertical axis when the point is within the element\'s height', () => {
    // y = 45 is midway down the element, so only the 5px gap to the left edge counts
    expect(createBoxedElement().distanceTo({ x: 5, y: 45 })).toBe(5);
  });

  it('ignores the horizontal axis when the point is within the element\'s width', () => {
    // x = 60 is midway across the element, so only the 6px gap below the bottom edge counts
    expect(createBoxedElement().distanceTo({ x: 60, y: 76 })).toBe(6);
  });
});

describe('HTMLElement.simulateEvent()', () => {
  it('dispatches a mouse event with the given data on the element', () => {
    const element = createBoxedElement();
    const listener = vi.fn();
    element.addEventListener('mousedown', listener);

    element.simulateEvent('mousedown', { clientX: 12, clientY: 34 });

    expect(listener).toHaveBeenCalledTimes(1);
    const [event] = listener.mock.calls[0] as [MouseEvent];
    expect(event).toBeInstanceOf(MouseEvent);
    expect(event.clientX).toBe(12);
    expect(event.clientY).toBe(34);
  });

  it('ignores event names it does not know how to simulate', () => {
    const element = createBoxedElement();
    const listener = vi.fn();
    element.addEventListener('keydown', listener);

    element.simulateEvent('keydown', {});

    expect(listener).not.toHaveBeenCalled();
  });
});
