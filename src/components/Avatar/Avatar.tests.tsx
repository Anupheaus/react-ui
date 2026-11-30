import { fireEvent, render } from '@testing-library/react';
import { MD5 } from 'crypto-js';
import { UIState } from '../../providers/UIStateProvider';
import { Avatar } from './Avatar';

// An Avatar shows the given initials, else the initials of the display name, else an icon. With an email address it
// also loads the person's Gravatar, fading it in once it has loaded. It is hidden while its UI is loading.

function getAvatar(container: HTMLElement): HTMLElement {
  return container.querySelector('avatar') as HTMLElement;
}

describe('Avatar', () => {
  it('shows the initials of the display name', () => {
    const { container } = render(<Avatar displayName="Ada Byron Lovelace" />);
    expect(container.querySelector('initials')?.textContent).toBe('ABL');
    expect(container.querySelector('icon')).toBeNull();
  });

  it('prefers the given initials over the display name', () => {
    const { container } = render(<Avatar displayName="Ada Lovelace" initials="AL!" />);
    expect(container.querySelector('initials')?.textContent).toBe('AL!');
  });

  it('shows the user icon when there are no initials, or the given icon', () => {
    const { container, rerender } = render(<Avatar />);
    expect(container.querySelector('initials')).toBeNull();
    expect(container.querySelector('icon')).toHaveAttribute('data-icon-type', 'user');

    rerender(<Avatar displayName="" iconName="email" />);
    expect(container.querySelector('icon')).toHaveAttribute('data-icon-type', 'email');
  });

  it.each([
    { size: undefined, pixels: 28 },
    { size: 'small' as const, pixels: 18 },
    { size: 'medium' as const, pixels: 28 },
    { size: 'large' as const, pixels: 34 },
    { size: 50, pixels: 50 },
  ])('is $pixels px square for size $size', ({ size, pixels }) => {
    const { container } = render(<Avatar displayName="Ada" size={size} />);
    const avatar = getAvatar(container);
    expect(avatar.style.width).toBe(`${pixels}px`);
    expect(avatar.style.height).toBe(`${pixels}px`);
    expect(avatar.style.minWidth).toBe(`${pixels}px`);
    expect(avatar.style.maxHeight).toBe(`${pixels}px`);
  });

  it('loads the Gravatar for the trimmed, lower-cased email address and shows it once loaded', () => {
    const { container } = render(<Avatar displayName="Ada" emailAddress="  Ada@Example.com " />);
    const image = container.querySelector('img') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe(`https://www.gravatar.com/avatar/${MD5('ada@example.com').toString()}?s=24&d=404`);
    expect(image).not.toHaveClass('is-visible');

    fireEvent.load(image);
    expect(image).toHaveClass('is-visible');
  });

  it('has no Gravatar without an email address', () => {
    const { container } = render(<Avatar displayName="Ada" />);
    expect(container.querySelector('img')).toBeNull();
  });

  it('is hidden while its UI is loading', () => {
    const { container, rerender } = render(<UIState isLoading><Avatar displayName="Ada" /></UIState>);
    expect(getAvatar(container)).toHaveClass('is-loading');
    rerender(<UIState isLoading={false}><Avatar displayName="Ada" /></UIState>);
    expect(getAvatar(container)).not.toHaveClass('is-loading');
  });
});
