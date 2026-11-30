import { fireEvent, render } from '@testing-library/react';
import type { IconTypeRenderFn } from '../../theme';
import { Icon } from './Icon';

// An Icon renders a named icon at a named or pixel size, optionally rotated or flipped. Icons can be added at runtime
// with Icon.augmentWith; an icon that is missing, throws or renders nothing falls back to the "no image" icon.

const renderStar: IconTypeRenderFn = ({ size }) => <svg data-testid="star" data-size={size} />;
const throwingIcon: IconTypeRenderFn = () => { throw new Error('broken icon'); };
const emptyIcon: IconTypeRenderFn = () => null;

const AugmentedIcon = Icon.augmentWith({
  'test-star': renderStar,
  'test-rotated': { render: renderStar, rotate: 45 },
  'test-flipped-horizontal': { render: renderStar, flip: 'horizontal' },
  'test-flipped-vertical': { render: renderStar, flip: 'vertical' },
  'test-throwing': throwingIcon,
  'test-empty': emptyIcon,
  'test-no-render': { render: undefined as unknown as IconTypeRenderFn },
});

function getIcon(container: HTMLElement): HTMLElement {
  return container.querySelector('icon') as HTMLElement;
}

describe('Icon', () => {
  afterEach(() => { vi.restoreAllMocks(); });

  it('renders a built-in icon at the normal size', () => {
    const { container } = render(<Icon name="add" className="add-icon" />);
    const icon = getIcon(container);
    expect(icon).toHaveAttribute('data-icon-type', 'add');
    expect(icon).toHaveClass('add-icon');
    expect(icon.querySelector('svg')).not.toBeNull();
    expect(icon.style.minWidth).toBe('20px');
  });

  it.each([
    { size: 'small' as const, pixels: 16 },
    { size: 'large' as const, pixels: 24 },
    { size: 32, pixels: 32 },
  ])('renders at $pixels px for size $size', ({ size, pixels }) => {
    const { getByTestId, container } = render(<AugmentedIcon name="test-star" size={size} />);
    expect(getByTestId('star')).toHaveAttribute('data-size', `${pixels}`);
    expect(getIcon(container).style.minHeight).toBe(`${pixels}px`);
  });

  it('rotates by the rotate prop, overriding the icon\'s own rotation', () => {
    const { container, rerender } = render(<AugmentedIcon name="test-rotated" />);
    expect(getIcon(container).style.transform).toBe('rotate(45deg)');
    rerender(<AugmentedIcon name="test-rotated" rotate={90} />);
    expect(getIcon(container).style.transform).toBe('rotate(90deg)');
  });

  it('flips icons configured to be flipped', () => {
    const { container, rerender } = render(<AugmentedIcon name="test-flipped-horizontal" />);
    expect(getIcon(container).style.transform).toBe('scaleX(-1)');
    rerender(<AugmentedIcon name="test-flipped-vertical" />);
    expect(getIcon(container).style.transform).toBe('scaleY(-1)');
  });

  it('adds a drop shadow and a click handler when asked', () => {
    const onClick = vi.fn();
    const { container } = render(<Icon name="edit" dropShadow onClick={onClick} />);
    const icon = getIcon(container);
    expect(icon).toHaveClass('drop-shadow');
    fireEvent.click(icon);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it.each([
    { name: 'test-throwing' as const, message: 'Error rendering icon "test-throwing":' },
    { name: 'test-empty' as const, message: 'Icon "test-empty" is not a valid icon' },
  ])('falls back to the no-image icon and logs when $name cannot be rendered', ({ name, message }) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => void 0);
    const { container, queryByTestId } = render(<AugmentedIcon name={name} />);
    expect(consoleError).toHaveBeenCalledWith(message, ...(name === 'test-throwing' ? [expect.any(Error)] : []));
    expect(queryByTestId('star')).toBeNull();
    expect(getIcon(container).querySelector('svg')).not.toBeNull();
  });

  it('falls back to the no-image icon when the icon has no render function', () => {
    const { container } = render(<AugmentedIcon name="test-no-render" />);
    expect(getIcon(container).querySelector('svg')).not.toBeNull();
  });
});
