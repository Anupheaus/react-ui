import { render, screen } from '@testing-library/react';
import { AssistiveLabel } from './AssistiveLabel';

function getText(container: HTMLElement): HTMLElement {
  return container.querySelector('assistive-label-text') as HTMLElement;
}

describe('AssistiveLabel', () => {
  it('shows its help text with the given id and no alert role', () => {
    const { container } = render(<AssistiveLabel id="help-1">Use your work address</AssistiveLabel>);
    const text = getText(container);
    expect(text).toHaveTextContent('Use your work address');
    expect(text).toHaveAttribute('id', 'help-1');
    expect(text).not.toHaveAttribute('role');
  });

  it('shows a string error in place of the help text as an alert', () => {
    render(<AssistiveLabel error="Required">Use your work address</AssistiveLabel>);
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    expect(screen.queryByText('Use your work address')).toBeNull();
  });

  it('shows an element error as given', () => {
    render(<AssistiveLabel error={<strong>Bad value</strong>} />);
    expect(screen.getByRole('alert').querySelector('strong')).toHaveTextContent('Bad value');
  });

  it('shows the message of an Error object', () => {
    render(<AssistiveLabel error={new Error('Could not save')} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save');
  });

  it('keeps its line with a non-breaking space when there is nothing to show', () => {
    const { container } = render(<AssistiveLabel />);
    expect(getText(container).textContent).toBe(' ');
  });

  it('renders nothing when its children are false', () => {
    const { container } = render(<AssistiveLabel>{false}</AssistiveLabel>);
    expect(container.querySelector('assistive-label')).toBeNull();
  });
});
