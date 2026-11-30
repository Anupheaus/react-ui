import { describe, it, expect, vi } from 'vitest';
import { render, fireEvent, screen } from '@testing-library/react';
import { Selector } from './Selector';
import type { SelectorItem, SelectorSubItem } from './selector-models';
import { UIState } from '../../providers/UIStateProvider/UIState';

const createItems = (): SelectorItem[] => [
  { id: 'furniture', text: 'Furniture', subItems: [{ id: 'window', text: 'Window' }, { id: 'door', text: 'Door' }] },
  { id: 'fittings', text: 'Fittings', subItems: [{ id: 'handle', text: 'Handle' }, { id: 'hinge', text: 'Hinge' }] },
];

const getSectionItem = (text: string): HTMLElement => {
  const element = screen.getByText(text).closest('selector-section-item');
  if (element == null) throw new Error(`Could not find selector-section-item for "${text}"`);
  return element as HTMLElement;
};

const toIds = (selectedItems: SelectorSubItem[]): string[] => selectedItems.map(selectedItem => selectedItem.id);

describe('Selector', () => {
  it('renders a header for each section and all of the sub-items', () => {
    const { container } = render(<Selector items={createItems()} />);
    expect(screen.getByText('Furniture')).toBeInTheDocument();
    expect(screen.getByText('Fittings')).toBeInTheDocument();
    expect(container.querySelectorAll('selector-section-header')).toHaveLength(2);
    expect(container.querySelectorAll('selector-section-item')).toHaveLength(4);
  });

  it('hides the section header when there is only a single section', () => {
    const [firstItem] = createItems();
    const { container } = render(<Selector items={[firstItem!]} />);
    expect(container.querySelector('selector-section-header')).toBeNull();
    expect(container.querySelector('selector-section')!.className).toContain('no-header');
  });

  it('marks items that are initially selected', () => {
    const items = createItems();
    items[0]!.subItems[1]!.isSelected = true;
    render(<Selector items={items} />);
    expect(getSectionItem('Door').className).toContain('is-selected');
    expect(getSectionItem('Window').className).not.toContain('is-selected');
  });

  it('calls onSelect with the full list of selected sub-items as items are toggled', () => {
    const onSelect = vi.fn();
    render(<Selector items={createItems()} onSelect={onSelect} />);

    fireEvent.click(getSectionItem('Window'));
    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['window']);
    expect(getSectionItem('Window').className).toContain('is-selected');

    fireEvent.click(getSectionItem('Handle'));
    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['window', 'handle']);

    fireEvent.click(getSectionItem('Window'));
    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['handle']);
    expect(getSectionItem('Window').className).not.toContain('is-selected');
  });

  it('trims the oldest selections when totalSelectableItems is exceeded', () => {
    const onSelect = vi.fn();
    render(<Selector items={createItems()} selectionConfiguration={{ totalSelectableItems: 2 }} onSelect={onSelect} />);

    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Door'));
    fireEvent.click(getSectionItem('Hinge'));

    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['door', 'hinge']);
    expect(getSectionItem('Window').className).not.toContain('is-selected');
  });

  it('only keeps one selection when using the Single configuration', () => {
    const onSelect = vi.fn();
    render(<Selector items={createItems()} selectionConfiguration={Selector.Configuration.Single} onSelect={onSelect} />);

    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Hinge'));

    expect(Selector.Configuration.Single).toEqual({ totalSelectableItems: 1 });
    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['hinge']);
  });

  it('keeps selections across sections when within a generous maxSectionsWithSelectableItems limit', () => {
    const onSelect = vi.fn();
    render(<Selector items={createItems()} selectionConfiguration={{ maxSectionsWithSelectableItems: 5 }} onSelect={onSelect} />);

    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Handle'));

    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['window', 'handle']);
  });

  it('respects a section maxSelectableItems by removing the oldest selection in that section', () => {
    const onSelect = vi.fn();
    const items = createItems();
    items[0]!.maxSelectableItems = 1;
    render(<Selector items={items} onSelect={onSelect} />);

    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Handle'));
    fireEvent.click(getSectionItem('Door'));

    expect(toIds(onSelect.mock.lastCall![0])).toEqual(['door', 'handle']);
  });

  it('shows the required message once a selection change leaves nothing selected', () => {
    render(<Selector items={createItems()} requiredMessage="Pick something" />);
    expect(screen.queryByText('Pick something')).toBeNull();

    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Window'));

    expect(screen.getByText('Pick something')).toBeInTheDocument();
  });

  it('does not show a required message when the selector is optional', () => {
    render(<Selector items={createItems()} isOptional />);
    fireEvent.click(getSectionItem('Window'));
    fireEvent.click(getSectionItem('Window'));
    expect(screen.queryByText('Please select at least one item')).toBeNull();
  });

  it('renders placeholder sections while loading with no items', () => {
    const { container } = render(
      <UIState isLoading>
        <Selector items={[]} />
      </UIState>,
    );
    expect(container.querySelectorAll('selector-section')).toHaveLength(2);
    expect(container.querySelectorAll('selector-section-item')).toHaveLength(5);
  });

  it('renders a sub-item label directly (without the content wrapper) when fullWidthItems is set', () => {
    const items = createItems();
    items[0]!.subItems[0]!.label = 'Big window';
    const { container } = render(<Selector items={items} fullWidthItems />);
    const labelledItem = getSectionItem('Big window');
    expect(labelledItem.querySelector('selector-section-item-content')).toBeNull();
    expect(container.querySelectorAll('selector-section-item-content')).toHaveLength(3);
  });
});
