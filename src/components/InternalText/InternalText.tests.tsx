import { fireEvent, render, screen } from '@testing-library/react';
import { UIState } from '../../providers';
import { InternalText } from './InternalText';

const REQUIRED_MESSAGE = 'Please enter something';

function getInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

describe('InternalText', () => {
  it('renders an input of the given type with the value, placeholder and max length', () => {
    const { container } = render(<InternalText tagName="test-text" type="search" value="abc" placeholder="Find" maxLength={5} />);
    const input = getInput(container);
    expect(input.type).toBe('search');
    expect(input.value).toBe('abc');
    expect(input.placeholder).toBe('Find');
    expect(input.maxLength).toBe(5);
    expect(container.querySelector('test-text')).not.toBeNull();
  });

  it('asks password managers to ignore ordinary text inputs but not email or password inputs', () => {
    const { container, rerender } = render(<InternalText tagName="test-text" type="text" />);
    expect(getInput(container)).toHaveAttribute('data-1p-ignore');
    rerender(<InternalText tagName="test-text" type="email" />);
    expect(getInput(container)).not.toHaveAttribute('data-1p-ignore');
  });

  it('calls onChange with the new value', () => {
    const onChange = vi.fn();
    const { container } = render(<InternalText tagName="test-text" type="text" value="" onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: 'hello' } });
    expect(onChange).toHaveBeenCalledWith('hello');
  });

  it('calls onFocus, onClick and onBlur', () => {
    const onFocus = vi.fn();
    const onClick = vi.fn();
    const onBlur = vi.fn();
    const { container } = render(<InternalText tagName="test-text" type="text" isOptional onFocus={onFocus} onClick={onClick} onBlur={onBlur} />);
    const input = getInput(container);
    fireEvent.focus(input);
    fireEvent.click(input);
    fireEvent.blur(input);
    expect(onFocus).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('calls onEnter only for the Enter key, and onKeyUp for every key', () => {
    const onEnter = vi.fn();
    const onKeyUp = vi.fn();
    const { container } = render(<InternalText tagName="test-text" type="text" onEnter={onEnter} onKeyUp={onKeyUp} />);
    const input = getInput(container);
    fireEvent.keyUp(input, { key: 'a' });
    fireEvent.keyUp(input, { key: 'Enter' });
    expect(onEnter).toHaveBeenCalledTimes(1);
    expect(onKeyUp).toHaveBeenCalledTimes(2);
  });

  it('blocks the exponent key in number inputs, and decimals and negatives unless allowed', () => {
    const onKeyDown = vi.fn();
    const { container, rerender } = render(<InternalText tagName="test-number" type="number" onKeyDown={onKeyDown} />);
    const input = getInput(container);
    expect(fireEvent.keyDown(input, { key: 'e' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '.' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '-' })).toBe(false);
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(input, { key: '5' })).toBe(true);
    expect(onKeyDown).toHaveBeenCalledTimes(1);

    rerender(<InternalText tagName="test-number" type="number" onKeyDown={onKeyDown} allowDecimals allowNegatives />);
    expect(fireEvent.keyDown(input, { key: '.' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: '-' })).toBe(true);
    expect(fireEvent.keyDown(input, { key: 'e' })).toBe(false);
  });

  it('does not block number-only keys in text inputs', () => {
    const { container } = render(<InternalText tagName="test-text" type="text" />);
    expect(fireEvent.keyDown(getInput(container), { key: 'e' })).toBe(true);
  });

  it('shows the required message after blur when empty and required', () => {
    const { container } = render(<InternalText tagName="test-text" type="text" value="" requiredMessage={REQUIRED_MESSAGE} />);
    expect(screen.queryByText(REQUIRED_MESSAGE)).toBeNull();
    fireEvent.blur(getInput(container));
    expect(screen.getByText(REQUIRED_MESSAGE)).toBeInTheDocument();
  });

  it('shows no required message for an optional field', () => {
    const { container } = render(<InternalText tagName="test-text" type="text" value="" isOptional requiredMessage={REQUIRED_MESSAGE} />);
    fireEvent.blur(getInput(container));
    expect(screen.queryByText(REQUIRED_MESSAGE)).toBeNull();
  });

  it('disables the input when read-only', () => {
    const { container } = render(
      <UIState isReadOnly>
        <InternalText tagName="test-text" type="text" value="x" />
      </UIState>,
    );
    expect(getInput(container)).toBeDisabled();
  });

  it('renders a textarea with the given rows when multiline is more than one', () => {
    const onChange = vi.fn();
    const onEnter = vi.fn();
    const { container } = render(<InternalText tagName="test-text" type="text" value="line" multiline={3} onChange={onChange} onEnter={onEnter} />);
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(container.querySelector('input')).toBeNull();
    expect(textarea.rows).toBe(3);
    expect(textarea.value).toBe('line');
    fireEvent.change(textarea, { target: { value: 'line two' } });
    expect(onChange).toHaveBeenCalledWith('line two');
    fireEvent.keyUp(textarea, { key: 'Enter' });
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('renders a single-line input when multiline is one', () => {
    const { container } = render(<InternalText tagName="test-text" type="text" multiline={1} />);
    expect(container.querySelector('textarea')).toBeNull();
    expect(getInput(container)).not.toBeNull();
  });
});
