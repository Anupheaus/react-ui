import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button';
import { ButtonGroup } from './ButtonGroup';

describe('ButtonGroup', () => {
  it('renders its buttons inside a button-group element', () => {
    const { container } = render(
      <ButtonGroup>
        <Button>One</Button>
        <Button>Two</Button>
      </ButtonGroup>,
    );
    const group = container.querySelector('button-group') as HTMLElement;
    expect(group).not.toBeNull();
    expect(group.querySelectorAll('button')).toHaveLength(2);
  });

  it('leaves its buttons clickable', () => {
    const onClick = vi.fn();
    render(
      <ButtonGroup>
        <Button onClick={onClick}>Go</Button>
      </ButtonGroup>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
