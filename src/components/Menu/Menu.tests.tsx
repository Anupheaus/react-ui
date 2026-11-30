import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, fireEvent, screen, waitFor, act } from '@testing-library/react';
import { Menu } from './Menu';
import { EllipsisMenu } from './EllipsisMenu';
import type { ListItemClickEvent, ReactListItem } from '../../models';

const createItems = (): ReactListItem[] => [
  { id: 'edit', text: 'Edit' },
  { id: 'delete', text: 'Delete' },
];

const getMenuItem = (text: string): HTMLElement => {
  const element = screen.getByText(text).closest('menu-item');
  if (element == null) throw new Error(`Could not find menu-item for "${text}"`);
  return element as HTMLElement;
};

const createdAnchors: HTMLElement[] = [];

const createAnchor = (): HTMLElement => {
  const anchor = document.createElement('button');
  document.body.appendChild(anchor);
  createdAnchors.push(anchor);
  return anchor;
};

afterEach(() => {
  vi.useRealTimers();
  createdAnchors.splice(0).forEach(anchor => anchor.remove());
});

describe('Menu', () => {
  describe('inline mode', () => {
    it('renders each item inside a menu element', () => {
      const { container } = render(<Menu items={createItems()} />);
      expect(container.querySelector('menu')).not.toBeNull();
      expect(container.querySelectorAll('menu-item')).toHaveLength(2);
      expect(screen.getByText('Edit')).toBeInTheDocument();
    });

    it('calls onClick and item.onClick synchronously with the clicked item and its index', () => {
      const onClick = vi.fn<(event: ListItemClickEvent) => void>();
      const itemOnClick = vi.fn<(event: ListItemClickEvent) => void>();
      const items = createItems();
      items[1]!.onClick = itemOnClick;
      render(<Menu items={items} onClick={onClick} />);

      fireEvent.click(getMenuItem('Delete'));

      expect(itemOnClick).toHaveBeenCalledTimes(1);
      expect(onClick).toHaveBeenCalledTimes(1);
      const [event] = onClick.mock.calls[0]!;
      expect(event.id).toBe('delete');
      expect(event.item).toBe(items[1]);
      expect(event.ordinal).toBe(1);
    });

    it('marks items whose content is an element and applies item class names', () => {
      const items: ReactListItem[] = [
        { id: 'custom', text: 'Custom', label: <span>Custom label</span>, className: 'my-item' },
        { id: 'plain', text: 'Plain' },
      ];
      render(<Menu items={items} />);
      const customItem = getMenuItem('Custom label');
      expect(customItem.className).toContain('is-element-content');
      expect(customItem.className).toContain('my-item');
      expect(getMenuItem('Plain').className).not.toContain('is-element-content');
    });

    it('shows a sub-menu when hovering over an item with sub-items and fires onClick for sub-items', async () => {
      const onClick = vi.fn<(event: ListItemClickEvent) => void>();
      const items: ReactListItem[] = [
        { id: 'more', text: 'More', subItems: [{ id: 'archive', text: 'Archive' }] },
      ];
      render(<Menu items={items} onClick={onClick} />);
      expect(screen.queryByText('Archive')).toBeNull();

      fireEvent.mouseOver(getMenuItem('More'));
      await waitFor(() => expect(screen.getByText('Archive')).toBeInTheDocument());

      fireEvent.click(getMenuItem('Archive'));
      await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
      expect(onClick.mock.calls[0]![0].id).toBe('archive');
    });

    it('hides the sub-menu again when the mouse leaves the parent item', async () => {
      const items: ReactListItem[] = [
        { id: 'more', text: 'More', subItems: [{ id: 'archive', text: 'Archive' }] },
      ];
      render(<Menu items={items} />);
      fireEvent.mouseOver(getMenuItem('More'));
      await waitFor(() => expect(screen.getByText('Archive')).toBeInTheDocument());

      fireEvent.mouseLeave(getMenuItem('More'));
      fireEvent.mouseOut(getMenuItem('More'));
      await waitFor(() => expect(screen.queryByText('Archive')).toBeNull());
    });
  });

  describe('popup mode', () => {
    it('renders nothing when in popup mode without an anchor element', () => {
      const { container } = render(<Menu items={createItems()} isOpen />);
      expect(container.innerHTML).toBe('');
      expect(document.querySelector('menu')).toBeNull();
    });

    it('renders the menu in a popover when open with an anchor', () => {
      const anchor = createAnchor();
      render(<Menu items={createItems()} anchorEl={anchor} isOpen targetAnchorPosition="topLeft" menuAnchorPosition="bottomRight" useWidthOfTargetElement />);
      expect(document.querySelector('menu')).not.toBeNull();
      expect(screen.getByText('Edit')).toBeInTheDocument();
    });

    it('closes the popup and then fires the click handlers after the transition duration', async () => {
      const anchor = createAnchor();
      const onClose = vi.fn();
      const onClick = vi.fn<(event: ListItemClickEvent) => void>();
      render(<Menu items={createItems()} anchorEl={anchor} isOpen onClose={onClose} onClick={onClick} />);

      fireEvent.click(getMenuItem('Edit'));

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClick).not.toHaveBeenCalled();
      await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
      expect(onClick.mock.calls[0]![0].id).toBe('edit');
    });

    it('calls onClose when the popover requests to close via Escape', () => {
      const anchor = createAnchor();
      const onClose = vi.fn();
      render(<Menu items={createItems()} anchorEl={anchor} isOpen onClose={onClose} />);

      fireEvent.keyDown(document.querySelector('menu')!, { key: 'Escape' });

      expect(onClose).toHaveBeenCalled();
    });

    it('closes 200ms after isOpen becomes false', async () => {
      vi.useFakeTimers();
      const anchor = createAnchor();
      const { rerender } = render(<Menu items={createItems()} anchorEl={anchor} isOpen />);
      expect(screen.getByText('Edit')).toBeInTheDocument();

      rerender(<Menu items={createItems()} anchorEl={anchor} isOpen={false} />);
      act(() => { vi.advanceTimersByTime(250); });
      vi.useRealTimers();

      await waitFor(() => expect(screen.queryByText('Edit')).toBeNull());
    });

    it('keeps the popover open while the mouse is over it', async () => {
      const anchor = createAnchor();
      const { rerender } = render(<Menu items={createItems()} anchorEl={anchor} isOpen />);
      const paper = document.querySelector('.MuiPopover-paper') as HTMLElement;
      fireEvent.mouseEnter(paper);
      fireEvent.mouseOver(paper);

      rerender(<Menu items={createItems()} anchorEl={anchor} isOpen={false} />);
      await new Promise(resolve => setTimeout(resolve, 300));
      expect(screen.getByText('Edit')).toBeInTheDocument();

      fireEvent.mouseLeave(paper);
      fireEvent.mouseOut(paper);
      await waitFor(() => expect(screen.queryByText('Edit')).toBeNull());
    });
  });

  describe('EllipsisMenu', () => {
    it('opens the menu when the ellipsis button is clicked and fires onClick for the chosen item', async () => {
      const onClick = vi.fn<(event: ListItemClickEvent) => void>();
      render(<EllipsisMenu items={createItems()} onClick={onClick} />);
      expect(screen.queryByText('Edit')).toBeNull();

      fireEvent.click(screen.getByRole('button'));
      await waitFor(() => expect(screen.getByText('Edit')).toBeInTheDocument());

      fireEvent.click(getMenuItem('Delete'));
      await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
      expect(onClick.mock.calls[0]![0].id).toBe('delete');
    });
  });
});
