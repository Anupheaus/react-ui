import { fireEvent, render, screen } from '@testing-library/react';
import { PhoneNumber } from './PhoneNumber';

const INVALID_MESSAGE = 'Invalid phone number';
const VALID_NUMBER = '+44 7700 900123';

function getInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

describe('PhoneNumber', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders a telephone input limited to 15 characters', () => {
    const { container } = render(<PhoneNumber label="Phone" value={VALID_NUMBER} />);
    const input = getInput(container);
    expect(input.type).toBe('tel');
    expect(input.maxLength).toBe(15);
    expect(input.value).toBe(VALID_NUMBER);
    expect(container.querySelector('telephone-number')).not.toBeNull();
  });

  it('calls onChange with the typed text', () => {
    const onChange = vi.fn();
    const { container } = render(<PhoneNumber value="" onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: '0123' } });
    expect(onChange).toHaveBeenCalledWith('0123');
  });

  it('blocks keys that cannot appear in a phone number', () => {
    const { container } = render(<PhoneNumber value="" />);
    const input = getInput(container);
    expect(fireEvent.keyDown(input, { key: 'a' })).toBe(false);
    expect(fireEvent.keyDown(input, { key: '!' })).toBe(false);
  });

  it('allows digits, phone punctuation and editing keys', () => {
    const { container } = render(<PhoneNumber value="" />);
    const input = getInput(container);
    const allowedKeys = ['5', '+', '(', ')', ' ', '-', 'Backspace', 'Delete', 'Tab', 'Enter', 'ArrowLeft'];
    allowedKeys.forEach(allowedKey => {
      expect(fireEvent.keyDown(input, { key: allowedKey })).toBe(true);
    });
  });

  it('shows the invalid message after blur for a bad number and calls onBlur', () => {
    const onBlur = vi.fn();
    const { container } = render(<PhoneNumber value="12" onBlur={onBlur} />);
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
    fireEvent.blur(getInput(container));
    expect(screen.getByText(INVALID_MESSAGE)).toBeInTheDocument();
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('shows no invalid message for a valid number after blur', () => {
    const { container } = render(<PhoneNumber value={VALID_NUMBER} />);
    fireEvent.blur(getInput(container));
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
  });

  it('treats a number with surrounding spaces as valid', () => {
    const { container } = render(<PhoneNumber value={` ${VALID_NUMBER} `} />);
    fireEvent.blur(getInput(container));
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
  });

  it('prefers a provided error over its own validation', () => {
    const { container } = render(<PhoneNumber value="12" error="Taken" />);
    fireEvent.blur(getInput(container));
    expect(screen.getByText('Taken')).toBeInTheDocument();
  });

  it('opens a tel link with the trimmed number when the call button is clicked', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<PhoneNumber value={` ${VALID_NUMBER} `} />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).toHaveBeenCalledWith(`tel:${VALID_NUMBER}`);
  });

  it('does not open a tel link when the number is empty, or shown as invalid', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { container, rerender } = render(<PhoneNumber value="12" />);
    fireEvent.blur(getInput(container));
    fireEvent.click(screen.getByRole('button'));
    rerender(<PhoneNumber value="" />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).not.toHaveBeenCalled();
  });

  it('does not open a tel link for an invalid number before the field has been blurred', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<PhoneNumber value="12" />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).not.toHaveBeenCalled();
  });

  it('hides the call button when disableMakeCallButton is set', () => {
    render(<PhoneNumber value={VALID_NUMBER} disableMakeCallButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
