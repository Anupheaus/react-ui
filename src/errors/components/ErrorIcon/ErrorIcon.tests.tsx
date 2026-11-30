import { render } from '@testing-library/react';
import { Error } from '@anupheaus/common';
import { ErrorIcon } from './ErrorIcon';

// An ErrorIcon shows the "error" icon (wrapped in an ErrorTooltip with the error's details), passing any other Icon props through.

function getIcon(container: HTMLElement): HTMLElement {
  return container.querySelector('icon') as HTMLElement;
}

describe('ErrorIcon', () => {
  it('renders the error icon', () => {
    const { container } = render(<ErrorIcon error={new Error({ message: 'Something went wrong' })} />);
    const icon = getIcon(container);
    expect(icon).toHaveAttribute('data-icon-type', 'error');
    expect(icon.querySelector('svg')).not.toBeNull();
  });

  it('keeps the given class name and passes other icon props through', () => {
    const { container } = render(<ErrorIcon error={new Error({ message: 'Something went wrong' })} className="field-error" size="small" />);
    const icon = getIcon(container);
    expect(icon).toHaveClass('field-error');
    expect(icon.style.minWidth).toBe('16px');
  });
});
