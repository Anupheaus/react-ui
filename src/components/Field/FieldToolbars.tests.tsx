import { act, fireEvent, render } from '@testing-library/react';
import { Field } from './Field';

// The toolbar stays hidden for this long after focus leaves, so moving focus into it does not flicker it away.
const HIDE_DELAY_MS = 100;

function getToolbar(container: HTMLElement): HTMLElement {
  return container.querySelector('toolbar') as HTMLElement;
}

describe('Field floating adornments', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows floating end adornments on focus and hides them shortly after blur', () => {
    const onBlur = vi.fn();
    const { container } = render(
      <Field tagName="test-field" endAdornments={<span>end</span>} useFloatingEndAdornments onBlur={onBlur}>
        <input />
      </Field>,
    );
    const fieldContainer = container.querySelector('test-field-container') as HTMLElement;
    expect(getToolbar(container)).not.toHaveClass('is-visible');

    fireEvent.focus(fieldContainer);
    act(() => { vi.advanceTimersByTime(0); });
    expect(getToolbar(container)).toHaveClass('is-visible');

    fireEvent.blur(fieldContainer);
    expect(onBlur).toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(HIDE_DELAY_MS); });
    expect(getToolbar(container)).not.toHaveClass('is-visible');
  });

  it('keeps non-floating start adornments visible after blur', () => {
    const { container } = render(
      <Field tagName="test-field" startAdornments={<span>start</span>}>
        <input />
      </Field>,
    );
    const fieldContainer = container.querySelector('test-field-container') as HTMLElement;
    fireEvent.focus(fieldContainer);
    fireEvent.blur(fieldContainer);
    act(() => { vi.advanceTimersByTime(HIDE_DELAY_MS); });
    expect(getToolbar(container)).toHaveClass('is-visible');
  });

  it('does not touch the toolbars when unmounted before the hide delay passes', () => {
    const { container, unmount } = render(
      <Field tagName="test-field" startAdornments={<span>start</span>} useFloatingStartAdornments>
        <input />
      </Field>,
    );
    fireEvent.blur(container.querySelector('test-field-container') as HTMLElement);
    unmount();
    expect(() => act(() => { vi.advanceTimersByTime(HIDE_DELAY_MS); })).not.toThrow();
  });
});
