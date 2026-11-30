import { fireEvent, render, screen } from '@testing-library/react';
import { Email } from './Email';

const INVALID_MESSAGE = 'Invalid email address';

function getInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

describe('Email', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders an email input with the given value', () => {
    const { container } = render(<Email label="Email" value="a@b.com" />);
    const input = getInput(container);
    expect(input.type).toBe('email');
    expect(input.value).toBe('a@b.com');
    expect(container.querySelector('email')).not.toBeNull();
  });

  it('calls onChange with the typed text', () => {
    const onChange = vi.fn();
    const { container } = render(<Email value="" onChange={onChange} />);
    fireEvent.change(getInput(container), { target: { value: 'x@y.com' } });
    expect(onChange).toHaveBeenCalledWith('x@y.com');
  });

  it('shows the invalid email message only after the field has been blurred', () => {
    const onBlur = vi.fn();
    const { container } = render(<Email value="not-an-email" isOptional onBlur={onBlur} />);
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
    fireEvent.blur(getInput(container));
    expect(screen.getByText(INVALID_MESSAGE)).toBeInTheDocument();
    expect(onBlur).toHaveBeenCalledTimes(1);
  });

  it('shows no invalid message for a valid email after blur', () => {
    const { container } = render(<Email value="someone@example.com" />);
    fireEvent.blur(getInput(container));
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
  });

  it('prefers a provided error over its own validation', () => {
    const { container } = render(<Email value="nope" error="Server says no" />);
    fireEvent.blur(getInput(container));
    expect(screen.getByText('Server says no')).toBeInTheDocument();
    expect(screen.queryByText(INVALID_MESSAGE)).toBeNull();
  });

  it('opens a mailto link when the send button is clicked with a valid address', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<Email value="someone@example.com" />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).toHaveBeenCalledWith('mailto:someone@example.com');
  });

  it('does not open a mailto link when the address is empty, or shown as invalid', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const { container, rerender } = render(<Email value="bad" />);
    // The invalid error only counts once it is shown, i.e. after the field has been blurred.
    fireEvent.blur(getInput(container));
    fireEvent.click(screen.getByRole('button'));
    rerender(<Email value="" isOptional />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).not.toHaveBeenCalled();
  });

  it('does not open a mailto link for an invalid address before the field has been blurred', () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    render(<Email value="bad" />);
    fireEvent.click(screen.getByRole('button'));
    expect(open).not.toHaveBeenCalled();
  });

  it('hides the send button when disableSendEmailButton is set', () => {
    render(<Email value="someone@example.com" disableSendEmailButton />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
