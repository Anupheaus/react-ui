import { act, fireEvent, render } from '@testing-library/react';
import { vi } from 'vitest';
import { Configurator } from './Configurator';
import type { ConfiguratorFirstCell, ConfiguratorItem, ConfiguratorSlice, ConfiguratorSubItem } from './configurator-models';

interface Room {
  name: string;
}

interface Opening {
  price: number;
}

interface Quote {
  multiplier: number;
}

const HEADER_CELL_WIDTH = 150;

const firstCell: ConfiguratorFirstCell = { label: 'Room', minWidth: 120, maxWidth: 300 };

const slices: ConfiguratorSlice<Quote>[] = [
  { id: 'quote-1', text: 'Quote 1', data: { multiplier: 1 } },
  { id: 'quote-2', text: 'Quote 2', label: 'Second quote', data: { multiplier: 2 }, minWidth: 80, maxWidth: 200 },
];

function createSubItem(id: string, price: number): ConfiguratorSubItem<Opening, Quote> {
  return {
    id,
    text: `Opening ${id}`,
    data: { price },
    renderCell: (subItem, slice) => `${subItem.data.price * slice.data.multiplier}`,
  };
}

function createItems(): ConfiguratorItem<Room, Opening, Quote>[] {
  return [
    {
      id: 'lounge',
      text: 'Lounge',
      data: { name: 'Lounge' },
      renderCell: (item, slice) => `${item.data.name} @ ${slice.data.multiplier}`,
      subItems: [createSubItem('a', 10), createSubItem('b', 20)],
    },
    {
      id: 'kitchen',
      text: 'Kitchen',
      data: { name: 'Kitchen' },
      renderCell: (item, slice) => `${item.data.name} @ ${slice.data.multiplier}`,
      subItems: [],
    },
  ];
}

const footer: ConfiguratorItem<Room, Opening, Quote> = {
  id: 'total',
  text: 'Total',
  data: { name: 'Total' },
  renderCell: (_item, slice) => `total ${slice.data.multiplier}`,
  subItems: [],
};

function rowTexts(container: HTMLElement, rowSelector: string): string[][] {
  return Array.from(container.querySelectorAll(rowSelector)).map(row => Array.from(row.querySelectorAll(':scope > configurator-cell')).map(cell => cell.textContent ?? ''));
}

function getItemRow(container: HTMLElement, text: string): HTMLElement {
  const row = Array.from(container.querySelectorAll('configurator-row')).find(element => element.querySelector('configurator-item-row > configurator-cell')?.textContent === text);
  if (row == null) throw new Error(`Row "${text}" is not rendered.`);
  return row as HTMLElement;
}

afterEach(() => {
  vi.restoreAllMocks();
});

function getButton(element: Element, iconType: string): HTMLElement {
  const button = element.querySelector(`icon[data-icon-type="${iconType}"]`)?.closest('button');
  if (button == null) throw new Error(`No "${iconType}" button is rendered.`);
  return button;
}

function getExpandIcon(row: HTMLElement): HTMLElement {
  const icon = row.querySelector('configurator-item-row > configurator-cell icon[data-icon-type="dropdown"]');
  if (icon == null) throw new Error('No expand icon is rendered.');
  return icon as HTMLElement;
}

function getCells(row: Element): HTMLElement[] {
  return Array.from(row.querySelectorAll<HTMLElement>('configurator-item-row > configurator-cell'));
}

describe('Configurator', () => {
  it('renders a header row, a row per item and a footer row, with a cell per slice', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} footer={footer} />);

    expect(rowTexts(container, 'configurator-item-row')).toEqual([
      ['Room', 'Quote 1', 'Second quote'],
      ['Lounge', 'Lounge @ 1', 'Lounge @ 2'],
      ['Kitchen', 'Kitchen @ 1', 'Kitchen @ 2'],
      ['Total', 'total 1', 'total 2'],
    ]);
    expect(container.querySelector('configurator-row.is-header')).not.toBeNull();
    expect(container.querySelector('configurator-row.is-footer')).not.toBeNull();
    expect(container.querySelector('configurator-row-top-shadow')).not.toBeNull();
    expect(container.querySelector('configurator-row-bottom-shadow')).not.toBeNull();
  });

  it('renders the sub items of each item with their own cells', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

    expect(rowTexts(container, 'configurator-sub-item-row')).toEqual([
      ['Opening a', '10', '20'],
      ['Opening b', '20', '40'],
    ]);
    expect(container.querySelectorAll('configurator-sub-item-row configurator-cell.is-sub-item')).toHaveLength(6);
  });

  it('renders no footer row without a footer, and a default header label without a first cell', () => {
    const { container } = render(<Configurator items={createItems()} slices={slices} />);

    expect(container.querySelector('configurator-row.is-footer')).toBeNull();
    expect(rowTexts(container, 'configurator-row.is-header configurator-item-row')).toEqual([['Item', 'Quote 1', 'Second quote']]);
  });

  it('only offers to expand items that have sub items', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

    expect(getItemRow(container, 'Lounge').querySelector('icon[data-icon-type="dropdown"]')).not.toBeNull();
    expect(getItemRow(container, 'Kitchen').querySelector('icon[data-icon-type="dropdown"]')).toBeNull();
    expect(getItemRow(container, 'Kitchen').querySelector('configurator-sub-item-rows')).toBeNull();
  });

  it('expands and collapses the sub items when the expand icon is clicked', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);
    const lounge = getItemRow(container, 'Lounge');
    const subItemRows = lounge.querySelector('configurator-sub-item-rows') as HTMLElement;
    expect(subItemRows).not.toHaveClass('is-expanded');

    fireEvent.click(getExpandIcon(lounge));
    expect(subItemRows).toHaveClass('is-expanded');

    fireEvent.click(getExpandIcon(lounge));
    expect(subItemRows).not.toHaveClass('is-expanded');
  });

  it('records the height of the sub items so that they can be animated open', () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(90);

    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

    expect(getItemRow(container, 'Lounge').style.getPropertyValue('--max-height')).toBe('90px');
  });

  it('calls onAddItem from the header row', () => {
    const onAddItem = vi.fn();
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} onAddItem={onAddItem} />);

    fireEvent.click(getButton(container.querySelector('configurator-row.is-header configurator-cell.is-first-column') as HTMLElement, 'add'));

    expect(onAddItem).toHaveBeenCalledTimes(1);
  });

  it('calls onAddSubItem with the item whose add button was clicked, and makes every item expandable', () => {
    const onAddSubItem = vi.fn();
    const items = createItems();
    const { container } = render(<Configurator firstCell={firstCell} items={items} slices={slices} onAddSubItem={onAddSubItem} />);
    const kitchen = getItemRow(container, 'Kitchen');

    fireEvent.click(getButton(kitchen.querySelector('configurator-item-row') as HTMLElement, 'add'));

    expect(onAddSubItem).toHaveBeenCalledWith(items[1]);
    expect(kitchen.querySelector('icon[data-icon-type="dropdown"]')).not.toBeNull();
  });

  it('does not offer to add sub items to the footer', () => {
    const onAddSubItem = vi.fn();
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} footer={footer} onAddSubItem={onAddSubItem} />);

    expect(container.querySelector('configurator-row.is-footer icon[data-icon-type="add"]')).toBeNull();
  });

  it('calls onAddSlice from the end of the header row', () => {
    const onAddSlice = vi.fn();
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} onAddSlice={onAddSlice} />);

    fireEvent.click(getButton(container.querySelector('configurator-add-slice') as HTMLElement, 'add'));

    expect(onAddSlice).toHaveBeenCalledTimes(1);
  });

  it('does not render the add buttons without their callbacks', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

    expect(container.querySelector('configurator-add-slice')).toBeNull();
    expect(container.querySelector('icon[data-icon-type="add"]')).toBeNull();
  });

  it('calls the onClick of a slice when its header is clicked', () => {
    const onClick = vi.fn();
    const clickableSlices: ConfiguratorSlice<Quote>[] = [{ ...slices[0] as ConfiguratorSlice<Quote>, onClick }];
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={clickableSlices} />);

    fireEvent.click(getCells(container.querySelector('configurator-row.is-header') as HTMLElement)[1] as HTMLElement);

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'quote-1' }));
  });

  it('calls the onClick of an item when its first cell is clicked, but not when one of its slice cells is', () => {
    const onClick = vi.fn();
    const items = createItems();
    items[1] = { ...items[1] as ConfiguratorItem<Room, Opening, Quote>, onClick };
    const { container } = render(<Configurator firstCell={firstCell} items={items} slices={slices} />);
    const kitchenCells = getCells(getItemRow(container, 'Kitchen'));
    expect(kitchenCells[0]).toHaveClass('is-clickable');

    fireEvent.click(kitchenCells[1] as HTMLElement);
    expect(onClick).not.toHaveBeenCalled();

    fireEvent.click(kitchenCells[0] as HTMLElement);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'kitchen' }));
  });

  it('does not treat clicking the expand icon as clicking the item', () => {
    const onClick = vi.fn();
    const items = createItems();
    items[0] = { ...items[0] as ConfiguratorItem<Room, Opening, Quote>, onClick };
    const { container } = render(<Configurator firstCell={firstCell} items={items} slices={slices} />);

    fireEvent.click(getExpandIcon(getItemRow(container, 'Lounge')));

    expect(onClick).not.toHaveBeenCalled();
  });

  it('marks odd and even items and slices, and skips slice styles when asked to', () => {
    const styledSlices: ConfiguratorSlice<Quote>[] = [...slices, { id: 'plain', text: 'Plain', data: { multiplier: 3 }, doNotApplySliceStyles: true }];
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={styledSlices} />);
    const loungeCells = getCells(getItemRow(container, 'Lounge'));
    const kitchenCells = getCells(getItemRow(container, 'Kitchen'));

    expect(loungeCells[0]).toHaveClass('is-odd-item', 'is-item');
    expect(kitchenCells[0]).toHaveClass('is-even-item');
    expect(loungeCells[1]).toHaveClass('is-odd-slice');
    expect(loungeCells[2]).toHaveClass('is-even-slice');
    expect(loungeCells[3]?.className).not.toMatch(/is-(odd|even)-slice/);
    expect(container.querySelectorAll('configurator-row.is-header configurator-cell-palette-bar')).toHaveLength(2);
  });

  it('pins a pinned slice at its current offset', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(42);
    const pinnedSlices: ConfiguratorSlice<Quote>[] = [{ ...slices[0] as ConfiguratorSlice<Quote>, isPinned: true }, slices[1] as ConfiguratorSlice<Quote>];

    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={pinnedSlices} />);

    const pinnedCells = Array.from(container.querySelectorAll<HTMLElement>('configurator-cell.is-pinned'));
    expect(pinnedCells.length).toBeGreaterThan(0);
    pinnedCells.forEach(pinnedCell => expect(pinnedCell.style.left).toBe('42px'));
  });

  it('sizes every body cell to the measured width of its header cell', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(HEADER_CELL_WIDTH);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(30);

    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

    const bodyCells = Array.from(container.querySelectorAll<HTMLElement>('configurator-row:not(.is-header) configurator-cell'));
    expect(bodyCells.length).toBeGreaterThan(0);
    bodyCells.forEach(bodyCell => {
      expect(bodyCell.style.width).toBe(`${HEADER_CELL_WIDTH}px`);
      expect(bodyCell.style.minWidth).toBe(`${HEADER_CELL_WIDTH}px`);
      expect(bodyCell.style.maxWidth).toBe(`${HEADER_CELL_WIDTH}px`);
    });
  });

  it('resizes body cells when the header width changes after they have mounted', async () => {
    vi.useFakeTimers();
    try {
      const clientWidth = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(HEADER_CELL_WIDTH);
      vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(30);
      const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);

      clientWidth.mockReturnValue(HEADER_CELL_WIDTH * 2);
      await act(async () => { await vi.advanceTimersByTimeAsync(200); });

      const bodyCell = container.querySelector<HTMLElement>('configurator-row:not(.is-header) configurator-cell');
      expect(bodyCell?.style.width).toBe(`${HEADER_CELL_WIDTH * 2}px`);
    } finally {
      vi.useRealTimers();
    }
  });

  it('applies the first cell and slice minimum and maximum widths to the header cells', () => {
    const { container } = render(<Configurator firstCell={firstCell} items={createItems()} slices={slices} />);
    const headerCells = getCells(container.querySelector('configurator-row.is-header') as HTMLElement);

    expect(headerCells[0]?.style.minWidth).toBe('120px');
    expect(headerCells[0]?.style.maxWidth).toBe('300px');
    expect(headerCells[1]?.style.minWidth).toBe('120px');
    expect(headerCells[2]?.style.minWidth).toBe('80px');
    expect(headerCells[2]?.style.maxWidth).toBe('200px');
  });
});
