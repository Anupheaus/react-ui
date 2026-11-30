import { act, fireEvent, render } from '@testing-library/react';
import { Expander } from './Expander';
import { useExpander } from './useExpander';

// The Expander animates its height: it pins the height to the content's scrollHeight (with a duration proportional to
// that height, min 400ms), then on transition end settles to `auto` when expanded or to 0 when collapsed.

const CONTENT_HEIGHT = 3_000;

function getExpander(container: HTMLElement): HTMLElement {
  return container.querySelector('expander') as HTMLElement;
}

describe('Expander', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(CONTENT_HEIGHT);
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 0; });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  it('renders its children collapsed without touching the height when first rendered collapsed', () => {
    const { container } = render(<Expander><span>content</span></Expander>);
    const expander = getExpander(container);
    expect(expander.textContent).toBe('content');
    expect(expander.style.getPropertyValue('height')).toBe('');
  });

  it('expands to the content height with a duration proportional to it, then settles to auto', () => {
    const { container } = render(<Expander isExpanded className="custom"><span>content</span></Expander>);
    const expander = getExpander(container);
    expect(expander).toHaveClass('custom');
    expect(expander.style.getPropertyValue('height')).toBe(`${CONTENT_HEIGHT}px`);
    expect(expander.style.getPropertyValue('transition-duration')).toBe('600ms');
    expect(expander.style.getPropertyValue('max-height')).toBe('');

    fireEvent.transitionEnd(expander);
    expect(expander.style.getPropertyValue('height')).toBe('auto');
  });

  it('uses a minimum transition duration of 400ms for short content', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(100);
    const { container } = render(<Expander isExpanded><span>content</span></Expander>);
    expect(getExpander(container).style.getPropertyValue('transition-duration')).toBe('400ms');
  });

  it('collapses back to 0 when isExpanded becomes false', () => {
    const { container, rerender } = render(<Expander isExpanded><span>content</span></Expander>);
    const expander = getExpander(container);
    fireEvent.transitionEnd(expander);

    rerender(<Expander isExpanded={false}><span>content</span></Expander>);
    // The animation frame drops the pinned height to 0 so the transition runs from the content height down.
    expect(expander.style.getPropertyValue('height')).toBe('0px');

    fireEvent.transitionEnd(expander);
    expect(expander.style.getPropertyValue('height')).toBe('0px');
  });

  it('ignores a transition end once it has settled', () => {
    const { container } = render(<Expander isExpanded><span>content</span></Expander>);
    const expander = getExpander(container);
    fireEvent.transitionEnd(expander);
    fireEvent.transitionEnd(expander);
    expect(expander.style.getPropertyValue('height')).toBe('auto');
  });
});

describe('useExpander().Expander', () => {
  beforeEach(() => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { callback(0); return 0; });
  });

  afterEach(() => { vi.restoreAllMocks(); });

  function Harness() {
    const { Expander: HookExpander, toggle } = useExpander(false);
    return (
      <>
        <button onClick={toggle}>toggle</button>
        <HookExpander><span>hook content</span></HookExpander>
      </>
    );
  }

  it('follows the hook state when toggled', () => {
    const { container, getByText } = render(<Harness />);
    const expander = getExpander(container);
    expect(expander.textContent).toBe('hook content');
    expect(expander.style.getPropertyValue('height')).toBe('');

    act(() => { fireEvent.click(getByText('toggle')); });
    fireEvent.transitionEnd(expander);
    expect(expander.style.getPropertyValue('height')).toBe('auto');

    act(() => { fireEvent.click(getByText('toggle')); });
    expect(expander.style.getPropertyValue('height')).toBe('0px');
  });
});
