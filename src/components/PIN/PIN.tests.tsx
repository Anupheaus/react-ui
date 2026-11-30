import { fireEvent, render } from '@testing-library/react';
import { UIState } from '../../providers';
import { PIN } from './PIN';

function getInputs(container: HTMLElement): HTMLInputElement[] {
  return Array.from(container.querySelectorAll('input'));
}

function getDigitValues(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('digit-value')).map(digitValue => digitValue.textContent ?? '');
}

describe('PIN', () => {
  it('renders one digit input per character, four by default', () => {
    const { container, rerender } = render(<PIN />);
    expect(getInputs(container)).toHaveLength(4);
    rerender(<PIN length={6} />);
    expect(getInputs(container)).toHaveLength(6);
  });

  it('hides the digits by default and shows them when not censored', () => {
    const { container, rerender } = render(<PIN value="12" />);
    expect(getDigitValues(container)).toEqual(['', '', '', '']);
    rerender(<PIN value="12" isCensored={false} />);
    expect(getDigitValues(container)).toEqual(['1', '2', ' ', ' ']);
  });

  it('reports a typed digit and moves focus to the next digit', () => {
    const onChange = vi.fn();
    const { container } = render(<PIN onChange={onChange} />);
    const inputs = getInputs(container);
    fireEvent.keyUp(inputs[0], { key: '7' });
    expect(onChange).toHaveBeenCalledWith('7');
    expect(document.activeElement).toBe(inputs[1]);
  });

  it('ignores keys that are not digits', () => {
    const onChange = vi.fn();
    const { container } = render(<PIN onChange={onChange} />);
    fireEvent.keyUp(getInputs(container)[0], { key: 'a' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('submits the PIN once the last digit is filled', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { container } = render(<PIN value="123" onChange={onChange} onSubmit={onSubmit} />);
    fireEvent.keyUp(getInputs(container)[3], { key: '4' });
    expect(onChange).toHaveBeenCalledWith('1234');
    expect(onSubmit).toHaveBeenCalledWith('1234');
  });

  it('does not submit when the last digit is typed while an earlier digit is empty', () => {
    const onChange = vi.fn();
    const onSubmit = vi.fn();
    const { container } = render(<PIN value="1" onChange={onChange} onSubmit={onSubmit} />);
    fireEvent.keyUp(getInputs(container)[3], { key: '4' });
    expect(onChange).toHaveBeenCalledWith('1  4');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not submit when a digit other than the last is typed', () => {
    const onSubmit = vi.fn();
    const { container } = render(<PIN value="1" onSubmit={onSubmit} />);
    fireEvent.keyUp(getInputs(container)[1], { key: '4' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('clears the digit under the cursor on backspace when it has a value', () => {
    const onChange = vi.fn();
    const { container } = render(<PIN value="12" onChange={onChange} />);
    fireEvent.keyUp(getInputs(container)[1], { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('1');
  });

  it('moves back and clears the previous digit on backspace in an empty digit', () => {
    const onChange = vi.fn();
    const { container } = render(<PIN value="12" onChange={onChange} />);
    const inputs = getInputs(container);
    fireEvent.keyUp(inputs[2], { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('1');
    expect(document.activeElement).toBe(inputs[1]);
  });

  it('clears the first digit on backspace without moving', () => {
    const onChange = vi.fn();
    const { container } = render(<PIN value="5" onChange={onChange} />);
    fireEvent.keyUp(getInputs(container)[0], { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('');
  });

  it('keeps its key presses from reaching its parents', () => {
    const onParentKeyDown = vi.fn();
    const onParentKeyUp = vi.fn();
    const { container } = render(
      <div onKeyDown={onParentKeyDown} onKeyUp={onParentKeyUp}>
        <PIN />
      </div>,
    );
    const input = getInputs(container)[0];
    fireEvent.keyDown(input, { key: '1' });
    fireEvent.keyUp(input, { key: '1' });
    expect(onParentKeyDown).not.toHaveBeenCalled();
    expect(onParentKeyUp).not.toHaveBeenCalled();
  });

  it('focuses the first digit when initialFocus is set', () => {
    const { container } = render(<PIN initialFocus />);
    expect(document.activeElement).toBe(getInputs(container)[0]);
  });

  it('disables its digits when read-only', () => {
    const { container } = render(
      <UIState isReadOnly>
        <PIN value="12" />
      </UIState>,
    );
    getInputs(container).forEach(input => expect(input).toBeDisabled());
    expect(container.querySelectorAll('pin-digit.is-read-only')).toHaveLength(4);
  });

  it('shows skeletons instead of inputs while loading', () => {
    const { container } = render(
      <UIState isLoading>
        <PIN />
      </UIState>,
    );
    expect(getInputs(container)).toHaveLength(0);
    expect(container.querySelectorAll('pin-digit.is-loading')).toHaveLength(4);
  });

  it('shows its label', () => {
    const { getByText } = render(<PIN label="Enter your PIN" />);
    expect(getByText('Enter your PIN')).toBeInTheDocument();
  });
});
