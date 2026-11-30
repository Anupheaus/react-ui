import { render, fireEvent, screen, waitFor } from '@testing-library/react';
import { SelectorButton } from './SelectorButton';
import { getButtonLabel, isSingleSelect } from './SelectorButtonUtils';
import type { SelectorItem } from './selector-models';

describe('getButtonLabel', () => {
  it('returns "Not Set" when no items are selected', () => {
    expect(getButtonLabel([])).toBe('Not Set');
  });

  it('returns the item text when one item is selected', () => {
    expect(getButtonLabel([{ id: '1', text: 'Window' }])).toBe('Window');
  });

  it('prefers label over text when one item is selected and label is a string', () => {
    expect(getButtonLabel([{ id: '1', text: 'Window', label: 'A Window' }])).toBe('A Window');
  });

  it('falls back to text when label is null', () => {
    expect(getButtonLabel([{ id: '1', text: 'Window', label: null }])).toBe('Window');
  });

  it('returns "2 selected" when two items are selected', () => {
    expect(getButtonLabel([{ id: '1', text: 'A' }, { id: '2', text: 'B' }])).toBe('2 selected');
  });

  it('returns "n selected" for any count greater than 1', () => {
    expect(getButtonLabel([
      { id: '1', text: 'A' },
      { id: '2', text: 'B' },
      { id: '3', text: 'C' },
    ])).toBe('3 selected');
  });
});

describe('isSingleSelect', () => {
  it('returns true when totalSelectableItems is 1', () => {
    expect(isSingleSelect([], { totalSelectableItems: 1 })).toBe(true);
  });

  it('returns false when totalSelectableItems is greater than 1', () => {
    expect(isSingleSelect([], { totalSelectableItems: 2 })).toBe(false);
  });

  it('returns true when there is exactly one section with maxSelectableItems of 1', () => {
    const items: SelectorItem[] = [
      { id: '1', text: 'Category', maxSelectableItems: 1, subItems: [] },
    ];
    expect(isSingleSelect(items)).toBe(true);
  });

  it('returns false when there are multiple sections even if one has maxSelectableItems of 1', () => {
    const items: SelectorItem[] = [
      { id: '1', text: 'Category A', maxSelectableItems: 1, subItems: [] },
      { id: '2', text: 'Category B', subItems: [] },
    ];
    expect(isSingleSelect(items)).toBe(false);
  });

  it('returns false when one section has no maxSelectableItems restriction', () => {
    const items: SelectorItem[] = [
      { id: '1', text: 'Category', subItems: [] },
    ];
    expect(isSingleSelect(items)).toBe(false);
  });

  it('returns false when no config and multiple sections', () => {
    const items: SelectorItem[] = [
      { id: '1', text: 'A', subItems: [] },
      { id: '2', text: 'B', subItems: [] },
    ];
    expect(isSingleSelect(items)).toBe(false);
  });

  it('uses items-based check when config has no totalSelectableItems', () => {
    const items: SelectorItem[] = [
      { id: '1', text: 'Category', maxSelectableItems: 1, subItems: [] },
    ];
    expect(isSingleSelect(items, { maxSectionsWithSelectableItems: 2 })).toBe(true);
  });
});

const createItems = (): SelectorItem[] => [
  { id: 'furniture', text: 'Furniture', subItems: [{ id: 'window', text: 'Window' }, { id: 'door', text: 'Door' }] },
  { id: 'fittings', text: 'Fittings', subItems: [{ id: 'handle', text: 'Handle' }] },
];

const getSectionItem = (text: string): HTMLElement => {
  const element = screen.getByText(text).closest('selector-section-item');
  if (element == null) throw new Error(`Could not find selector-section-item for "${text}"`);
  return element as HTMLElement;
};

describe('SelectorButton', () => {
  it('shows "Not Set" when nothing is selected and the popover is closed', () => {
    render(<SelectorButton label="Pick" items={createItems()} />);
    expect(screen.getByRole('button', { name: 'Pick', hidden: true })).toHaveTextContent('Not Set');
    expect(document.querySelector('selector-section-item')).toBeNull();
  });

  it('shows the selected item text derived from the initial items', () => {
    const items = createItems();
    items[1]!.subItems[0]!.isSelected = true;
    render(<SelectorButton label="Pick" items={items} />);
    expect(screen.getByRole('button', { name: 'Pick', hidden: true })).toHaveTextContent('Handle');
  });

  it('opens the popover on click and stays open in multi-select mode', () => {
    const onSelect = vi.fn();
    render(<SelectorButton label="Pick" items={createItems()} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pick', hidden: true }));
    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Handle'));

    expect(onSelect).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'window' }), expect.objectContaining({ id: 'handle' })]);
    expect(screen.getByRole('button', { name: 'Pick', hidden: true })).toHaveTextContent('2 selected');
    expect(document.querySelector('selector-section-item')).not.toBeNull();
  });

  it('closes the popover after a selection in single-select mode', async () => {
    const onSelect = vi.fn();
    render(<SelectorButton label="Pick" items={createItems()} selectionConfiguration={{ totalSelectableItems: 1 }} onSelect={onSelect} />);

    fireEvent.click(screen.getByRole('button', { name: 'Pick', hidden: true }));
    fireEvent.click(getSectionItem('Door'));

    expect(onSelect).toHaveBeenCalledWith([expect.objectContaining({ id: 'door' })]);
    expect(screen.getByRole('button', { name: 'Pick', hidden: true })).toHaveTextContent('Door');
    await waitFor(() => expect(document.querySelector('selector-section-item')).toBeNull());
  });

  it('closes the popover when the backdrop is clicked', async () => {
    render(<SelectorButton label="Pick" items={createItems()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pick', hidden: true }));
    expect(document.querySelector('selector-section-item')).not.toBeNull();

    const backdrop = document.querySelector('.MuiBackdrop-root');
    if (backdrop == null) throw new Error('Expected the popover backdrop to be rendered');
    fireEvent.click(backdrop);

    await waitFor(() => expect(document.querySelector('selector-section-item')).toBeNull());
  });
});
