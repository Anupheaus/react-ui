import { act, fireEvent, render, screen } from '@testing-library/react';
import { Signature } from './Signature';

// ─── signature_pad and resize fakes ───

interface FakePoint {
  x: number;
  y: number;
}

interface FakeStroke {
  points: FakePoint[];
}

interface FakePadOptions {
  penColor?: string;
  backgroundColor?: string;
}

type FakeListener = () => void;

const { FakeSignaturePad, resizeState } = vi.hoisted(() => {
  class HoistedFakeSignaturePad {
    public static instances: HoistedFakeSignaturePad[] = [];
    /** When set, loading a data URL onto any pad fails with this error, as it does for a corrupt image. */
    public static loadError: Error | undefined;
    public strokes: FakeStroke[] = [];
    public listeners = new Map<string, FakeListener>();
    public clear = vi.fn();
    public off = vi.fn();
    public fromData = vi.fn();
    public fromDataURL = vi.fn((_dataUrl: string) => (HoistedFakeSignaturePad.loadError == null ? Promise.resolve() : Promise.reject(HoistedFakeSignaturePad.loadError)));
    public removeEventListener = vi.fn((eventName: string) => { this.listeners.delete(eventName); });

    public constructor(public canvas: HTMLCanvasElement, public options: FakePadOptions) {
      HoistedFakeSignaturePad.instances.push(this);
    }

    public addEventListener(eventName: string, listener: FakeListener): void {
      this.listeners.set(eventName, listener);
    }

    public toData(): FakeStroke[] {
      return this.strokes;
    }

    /** Simulates the user finishing a stroke made of the given strokes so far. */
    public endStroke(strokes: FakeStroke[]): void {
      this.strokes = strokes;
      this.listeners.get('endStroke')?.();
    }
  }
  return {
    FakeSignaturePad: HoistedFakeSignaturePad,
    resizeState: { onResize: undefined as (() => void) | undefined },
  };
});

vi.mock('signature_pad', () => ({ default: FakeSignaturePad }));

interface ResizeObserverOptions {
  onResize?(): void;
}

vi.mock('use-resize-observer', () => ({
  default: ({ onResize }: ResizeObserverOptions) => {
    resizeState.onResize = onResize;
    return {};
  },
}));

// ─── helpers ───

class FakePointerEvent extends MouseEvent {
  public pointerId: number;

  public constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    this.pointerId = init.pointerId ?? 0;
  }
}

const DATA_URL = 'data:image/png;base64,signature';
const NOT_ENOUGH_MESSAGE = 'There isn\'t quite enough of a signature to proceed — please provide a little more to continue.';
const LONG_STROKE: FakeStroke = { points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }] };
const SHORT_STROKE: FakeStroke = { points: [{ x: 0, y: 0 }, { x: 3, y: 4 }] };
/** Pointer travel small enough to count as a deliberate tap on the clear button. */
const TAP_JITTER_PX = 3;
/** Pointer travel large enough to count as a stray slide across the clear button. */
const SLIDE_DISTANCE_PX = 40;

function getPad(): InstanceType<typeof FakeSignaturePad> {
  const pad = FakeSignaturePad.instances[FakeSignaturePad.instances.length - 1];
  if (pad == null) throw new Error('Expected a signature pad to have been created, but none was.');
  return pad;
}

function endStroke(strokes: FakeStroke[]): void {
  act(() => { getPad().endStroke(strokes); });
}

function getClearWrapper(container: HTMLElement): HTMLElement {
  return container.querySelector('signature-clear-button-wrapper') as HTMLElement;
}

function tapClear(container: HTMLElement, distance: number): void {
  const wrapper = getClearWrapper(container);
  fireEvent.pointerDown(wrapper, { clientX: 10, clientY: 10, pointerId: 1 });
  act(() => {
    fireEvent.pointerUp(wrapper, { clientX: 10 + distance, clientY: 10, pointerId: 1 });
  });
}

describe('Signature', () => {
  beforeEach(() => {
    FakeSignaturePad.instances = [];
    FakeSignaturePad.loadError = undefined;
    resizeState.onResize = undefined;
    // jsdom has no PointerEvent, so pointer events would lose their coordinates without this stand-in.
    if (window.PointerEvent == null) Object.defineProperty(window, 'PointerEvent', { configurable: true, writable: true, value: FakePointerEvent });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(DATA_URL);
    Object.defineProperty(HTMLElement.prototype, 'setPointerCapture', { configurable: true, writable: true, value: vi.fn() });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a signature pad on its canvas once mounted', () => {
    const { container } = render(<Signature label="Sign here" />);
    const canvas = container.querySelector('canvas');
    expect(FakeSignaturePad.instances).toHaveLength(1);
    expect(getPad().canvas).toBe(canvas);
    expect(screen.getByText('Sign here')).toBeInTheDocument();
  });

  it('reports the drawn signature as a PNG data URL at the end of each stroke', () => {
    const onChange = vi.fn();
    render(<Signature onChange={onChange} />);
    endStroke([LONG_STROKE]);
    expect(onChange).toHaveBeenCalledWith(DATA_URL);
  });

  it('asks for more when a required signature is too short', () => {
    render(<Signature />);
    expect(screen.queryByText(NOT_ENOUGH_MESSAGE)).toBeNull();
    endStroke([SHORT_STROKE]);
    expect(screen.getByText(NOT_ENOUGH_MESSAGE)).toBeInTheDocument();
  });

  it('accepts a required signature whose strokes are long enough together', () => {
    render(<Signature />);
    endStroke([LONG_STROKE, SHORT_STROKE]);
    expect(screen.queryByText(NOT_ENOUGH_MESSAGE)).toBeNull();
  });

  it('asks for the minimum number of strokes', () => {
    const { rerender } = render(<Signature isOptional minStrokes={2} />);
    endStroke([LONG_STROKE]);
    expect(screen.getByText('Please provide at least 2 strokes')).toBeInTheDocument();

    rerender(<Signature isOptional minStrokes={2} minStrokesMessage="Sign and initial, please" />);
    expect(screen.getByText('Sign and initial, please')).toBeInTheDocument();

    endStroke([LONG_STROKE, LONG_STROKE]);
    expect(screen.queryByText('Sign and initial, please')).toBeNull();
  });

  it('uses the singular for a minimum of one stroke', () => {
    render(<Signature isOptional minStrokes={1} />);
    endStroke([]);
    expect(screen.getByText('Please provide at least 1 stroke')).toBeInTheDocument();
  });

  it('loads a value given from outside onto the pad, and clears the pad when it is removed', () => {
    const { rerender } = render(<Signature value={DATA_URL} />);
    expect(getPad().fromDataURL).toHaveBeenCalledWith(DATA_URL);
    rerender(<Signature value={undefined} />);
    expect(getPad().clear).toHaveBeenCalled();
  });

  it('does not reload a value it has just drawn itself', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Signature onChange={onChange} />);
    endStroke([LONG_STROKE]);
    rerender(<Signature value={DATA_URL} onChange={onChange} />);
    expect(getPad().fromDataURL).not.toHaveBeenCalled();
  });

  it('ignores a value that cannot be loaded', async () => {
    FakeSignaturePad.loadError = new Error('corrupt');
    render(<Signature value="data:corrupt" />);
    // Let the rejected load settle: an unhandled rejection here would fail the run.
    await act(async () => { await Promise.resolve(); });
    expect(getPad().fromDataURL).toHaveBeenCalledWith('data:corrupt');
  });

  it('redraws the strokes after the canvas is resized', () => {
    render(<Signature />);
    endStroke([LONG_STROKE]);
    act(() => { resizeState.onResize?.(); });
    expect(getPad().fromData).toHaveBeenCalledWith([LONG_STROKE]);
  });

  it('shows a clear button only when allowClear is set', () => {
    const { container, rerender } = render(<Signature />);
    expect(screen.queryByRole('button', { name: 'Clear' })).toBeNull();
    rerender(<Signature allowClear />);
    expect(screen.getByRole('button', { name: 'Clear' })).toBeInTheDocument();
    expect(getClearWrapper(container)).not.toBeNull();
  });

  it('clears the pad and reports no value on a deliberate tap of the clear button', () => {
    const onChange = vi.fn();
    const { container } = render(<Signature allowClear onChange={onChange} />);
    endStroke([LONG_STROKE]);
    tapClear(container, TAP_JITTER_PX);
    expect(getPad().clear).toHaveBeenCalled();
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('does not clear when the pointer slides across the clear button', () => {
    const onChange = vi.fn();
    const { container } = render(<Signature allowClear onChange={onChange} />);
    tapClear(container, SLIDE_DISTANCE_PX);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('does not clear when the pointer is cancelled or was never pressed on the button', () => {
    const onChange = vi.fn();
    const { container } = render(<Signature allowClear onChange={onChange} />);
    const wrapper = getClearWrapper(container);
    fireEvent.pointerDown(wrapper, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerCancel(wrapper);
    fireEvent.pointerUp(wrapper, { clientX: 10, clientY: 10, pointerId: 1 });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('detaches from the pad when unmounted', () => {
    const { unmount } = render(<Signature />);
    const pad = getPad();
    unmount();
    expect(pad.removeEventListener).toHaveBeenCalledWith('endStroke', expect.any(Function));
    expect(pad.off).toHaveBeenCalled();
  });
});
