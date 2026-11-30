import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ListItemClickEvent, ReactListItem } from '../../models';
import { UserProfileMenu } from './UserProfileMenu';

// The user profile menu is a button showing the user's avatar and name; pressing it opens a menu of the given items.

const ITEMS: ReactListItem[] = [
  { id: 'profile', text: 'My profile' },
  { id: 'sign-out', text: 'Sign out' },
];

function getMenuButton(): HTMLElement {
  return screen.getByTestId('user-profile-menu-button');
}

describe('UserProfileMenu', () => {
  it('shows the user\'s avatar and name on its button', () => {
    render(<UserProfileMenu displayName="Ada Lovelace" items={ITEMS} />);
    const button = getMenuButton();
    expect(button.textContent).toContain('Ada Lovelace');
    expect(button.querySelector('initials')?.textContent).toBe('AL');
  });

  it('shows only the avatar when iconOnly', () => {
    render(<UserProfileMenu displayName="Ada Lovelace" items={ITEMS} iconOnly />);
    expect(getMenuButton().textContent).toBe('AL');
  });

  it('opens the menu when pressed and reports the chosen item', async () => {
    const onClick = vi.fn<(event: ListItemClickEvent) => void>();
    render(<UserProfileMenu displayName="Ada Lovelace" items={ITEMS} onClick={onClick} />);
    expect(screen.queryByText('Sign out')).toBeNull();

    fireEvent.click(getMenuButton());
    const signOut = await screen.findByText('Sign out');
    fireEvent.click(signOut.closest('menu-item') as HTMLElement);

    await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
    expect(onClick.mock.calls[0][0].id).toBe('sign-out');
  });
});
