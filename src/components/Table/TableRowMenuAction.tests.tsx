import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { TableRowMenuAction } from './TableRowMenuAction';

const { openConfirmationDialog } = vi.hoisted(() => ({
  openConfirmationDialog: vi.fn<(title?: unknown, message?: unknown) => Promise<boolean>>(),
}));

vi.mock('../Dialog', () => ({
  useConfirmationDialog: () => ({ openConfirmationDialog }),
}));

interface TestRecord {
  id: string;
  name: string;
}

const record: TestRecord = { id: 'record-1', name: 'Alpha' };

const chooseRemove = async (text: string): Promise<void> => {
  fireEvent.click(screen.getByRole('button'));
  const menuItem = (await screen.findByText(text)).closest('menu-item');
  if (menuItem == null) throw new Error(`Expected a menu item with text "${text}"`);
  fireEvent.click(menuItem);
};

beforeEach(() => {
  openConfirmationDialog.mockReset();
});

describe('TableRowMenuAction', () => {
  it('renders nothing when onRemove is not provided', () => {
    const { container } = render(<TableRowMenuAction record={record} rowIndex={0} unitName="record" />);
    expect(container.innerHTML).toBe('');
  });

  it('asks for confirmation using the unit name and removes the record when confirmed', async () => {
    openConfirmationDialog.mockResolvedValue(true);
    const onRemove = vi.fn();
    render(<TableRowMenuAction record={record} rowIndex={3} unitName="person" onRemove={onRemove} />);

    await chooseRemove('Delete');

    await waitFor(() => expect(onRemove).toHaveBeenCalledWith(record, 3));
    expect(openConfirmationDialog).toHaveBeenCalledWith('Delete Person?', 'Are you sure you want to delete this person?');
  });

  it('uses a custom remove label in the menu and the confirmation', async () => {
    openConfirmationDialog.mockResolvedValue(true);
    const onRemove = vi.fn();
    render(<TableRowMenuAction record={record} rowIndex={0} unitName="invoice" removeLabel="archive" onRemove={onRemove} />);

    await chooseRemove('Archive');

    await waitFor(() => expect(onRemove).toHaveBeenCalledTimes(1));
    expect(openConfirmationDialog).toHaveBeenCalledWith('Archive Invoice?', 'Are you sure you want to archive this invoice?');
  });

  it('does not remove the record when the confirmation is declined', async () => {
    openConfirmationDialog.mockResolvedValue(false);
    const onRemove = vi.fn();
    render(<TableRowMenuAction record={record} rowIndex={0} unitName="record" onRemove={onRemove} />);

    await chooseRemove('Delete');

    await waitFor(() => expect(openConfirmationDialog).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(onRemove).not.toHaveBeenCalled();
  });

  it('does not call onRemove when there is no record for the row', async () => {
    openConfirmationDialog.mockResolvedValue(true);
    const onRemove = vi.fn();
    render(<TableRowMenuAction record={undefined} rowIndex={0} unitName="record" onRemove={onRemove} />);

    await chooseRemove('Delete');

    await waitFor(() => expect(openConfirmationDialog).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(onRemove).not.toHaveBeenCalled();
  });
});
