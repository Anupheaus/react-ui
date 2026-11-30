import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { FloatingActionButton } from './FloatingActionButton';

describe('FloatingActionButton', () => {
  it('shows the add icon by default and calls onClick when pressed', async () => {
    const onClick = vi.fn();
    const { container } = render(<FloatingActionButton className="fab" onClick={onClick} />);
    expect(container.querySelector('floating-action-button')).toHaveClass('fab');
    expect(container.querySelector('icon')).toHaveAttribute('data-icon-type', 'add');

    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
  });

  it('shows the given icon', () => {
    const { container } = render(<FloatingActionButton iconName="edit" />);
    expect(container.querySelector('icon')).toHaveAttribute('data-icon-type', 'edit');
  });

  it('reports the pointer moving over and leaving it', () => {
    const onMouseOver = vi.fn();
    const onMouseLeave = vi.fn();
    const { container } = render(<FloatingActionButton onMouseOver={onMouseOver} onMouseLeave={onMouseLeave} />);
    const fab = container.querySelector('floating-action-button') as HTMLElement;
    fireEvent.mouseOver(fab);
    fireEvent.mouseLeave(fab);
    expect(onMouseOver).toHaveBeenCalled();
    expect(onMouseLeave).toHaveBeenCalledTimes(1);
  });
});
