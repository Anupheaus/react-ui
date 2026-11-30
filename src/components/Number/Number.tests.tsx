import { act, fireEvent, render, screen } from '@testing-library/react';
import { UIState } from '../../providers';
import { Number } from './Number';

function getInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

function getStepButton(iconType: 'number-increase' | 'number-decrease'): HTMLElement {
  const icon = document.querySelector(`[data-icon-type="${iconType}"]`) as HTMLElement;
  return icon.closest('button') as HTMLElement;
}

/** Focusing the input shows the floating step buttons and switches it to a raw number input. */
async function focusInput(container: HTMLElement): Promise<HTMLInputElement> {
  const input = getInput(container);
  await act(async () => {
    fireEvent.focus(input);
  });
  return input;
}

describe('Number', () => {
  it('shows the value as text while blurred and as a number input while focused', async () => {
    const { container } = render(<Number value={42} />);
    const input = getInput(container);
    expect(input.type).toBe('text');
    expect(input.value).toBe('42');
    await focusInput(container);
    expect(input.type).toBe('number');
    expect(input.value).toBe('42');
  });

  it('reports typed text as a whole number by default', () => {
    const onChange = vi.fn();
    const { container } = render(<Number value={1} onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: '7.6' } });
    expect(onChange).toHaveBeenCalledWith(8);
  });

  it('keeps the allowed number of decimal places', () => {
    const onChange = vi.fn();
    const { container } = render(<Number value={1} allowDecimals={1} onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: '2.345' } });
    expect(onChange).toHaveBeenCalledWith(2.3);
  });

  it('shows and reports decimals unchanged when any number of decimals is allowed', () => {
    const onChange = vi.fn();
    const { container } = render(<Number value={2.5} allowDecimals onChange={onChange} />);
    expect(getInput(container).value).toBe('2.5');
    fireEvent.change(getInput(container), { target: { value: '3.25' } });
    expect(onChange).toHaveBeenCalledWith(3.25);
  });

  it('reports an empty input as no value', () => {
    const onChange = vi.fn();
    const { container } = render(<Number value={1} isOptional onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: '' } });
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('shows nothing for a missing optional value', () => {
    const { container } = render(<Number isOptional />);
    expect(getInput(container).value).toBe('');
  });

  it('formats currency while blurred and reports two decimal places', () => {
    const onChange = vi.fn();
    const { container } = render(<Number type="currency" value={12.5} onChange={onChange} />);
    expect(getInput(container).value).toBe('$12.50');
    fireEvent.change(getInput(container), { target: { value: '3.456' } });
    expect(onChange).toHaveBeenCalledWith(3.46);
  });

  it('shows a fraction as a percentage and reports percentages back as fractions', async () => {
    const onChange = vi.fn();
    const { container } = render(<Number type="percent" value={0.5} onChange={onChange} />);
    expect(getInput(container).value).toBe('50%');
    const input = await focusInput(container);
    expect(input.value).toBe('50');
    fireEvent.change(input, { target: { value: '25' } });
    expect(onChange).toHaveBeenCalledWith(0.25);
  });

  it('shows percentage decimals as allowed', () => {
    const { container, rerender } = render(<Number type="percent" value={0.12345} allowDecimals={1} />);
    expect(getInput(container).value).toBe('12.3%');
    rerender(<Number type="percent" value={0.5} allowDecimals={false} />);
    expect(getInput(container).value).toBe('50%');
  });

  it('steps a count up and down by the step size', async () => {
    const onChange = vi.fn();
    const { container } = render(<Number type="count" value={10} step={5} onChange={onChange} />);
    await focusInput(container);
    fireEvent.click(getStepButton('number-increase'));
    expect(onChange).toHaveBeenLastCalledWith(15);
    fireEvent.click(getStepButton('number-decrease'));
    expect(onChange).toHaveBeenLastCalledWith(5);
  });

  it('steps a percentage by one percent', async () => {
    const onChange = vi.fn();
    const { container } = render(<Number type="percent" value={0.5} onChange={onChange} />);
    await focusInput(container);
    fireEvent.click(getStepButton('number-increase'));
    expect(onChange).toHaveBeenLastCalledWith(0.51);
  });

  it('has no step buttons for a plain number or when read-only', async () => {
    const { container, unmount } = render(<Number value={1} />);
    await focusInput(container);
    expect(document.querySelector('[data-icon-type="number-increase"]')).toBeNull();
    unmount();

    const readOnly = render(
      <UIState isReadOnly>
        <Number type="count" value={1} />
      </UIState>,
    );
    await focusInput(readOnly.container);
    expect(document.querySelector('[data-icon-type="number-increase"]')).toBeNull();
    expect(document.querySelector('[data-icon-type="number-decrease"]')).toBeNull();
  });

  it('renders provided start and end adornments next to its own', async () => {
    const { container } = render(<Number type="count" value={1} startAdornments={<span>from</span>} endAdornments={<span>units</span>} />);
    await focusInput(container);
    expect(screen.getByText('from')).toBeInTheDocument();
    expect(screen.getByText('units')).toBeInTheDocument();
    expect(getStepButton('number-increase')).not.toBeNull();
  });

  it('reports values outside the min and max', () => {
    const { rerender } = render(<Number value={1} min={2} max={5} />);
    expect(screen.getByText('Value cannot be less than 2')).toBeInTheDocument();
    rerender(<Number value={6} min={2} max={5} />);
    expect(screen.getByText('Value cannot be greater than 5')).toBeInTheDocument();
    rerender(<Number value={3} min={2} max={5} />);
    expect(screen.queryByText(/Value cannot be/)).toBeNull();
  });

  it('does not check the range of a missing value', () => {
    render(<Number isOptional min={2} />);
    expect(screen.queryByText(/Value cannot be/)).toBeNull();
  });

  it('prefers a provided error over its range check', () => {
    render(<Number value={1} min={2} error="Too small for this order" />);
    expect(screen.getByText('Too small for this order')).toBeInTheDocument();
    expect(screen.queryByText('Value cannot be less than 2')).toBeNull();
  });

  it('calls onFocus and onBlur and returns to the formatted text on blur', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    const { container } = render(<Number type="currency" value={5} onFocus={onFocus} onBlur={onBlur} />);
    const input = await focusInput(container);
    expect(input.value).toBe('5');
    await act(async () => {
      fireEvent.blur(input);
    });
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
    expect(input.value).toBe('$5.00');
  });
});
