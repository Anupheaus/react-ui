import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactListItem } from '../../models';
import { UIState } from '../../providers';
import { InternalDropDown } from './InternalDropDown';
import { addOptionalItemTo, optionalItemKey } from './addOptionalItemTo';

const COLOURS: ReactListItem[] = [
  { id: 'red', text: 'Red' },
  { id: 'blue', text: 'Blue' },
];
const REQUIRED_MESSAGE = 'Pick a colour';
const LIST_HEIGHT = 400;
const ROW_HEIGHT = 30;

function getSelectedValue(container: HTMLElement): string | null | undefined {
  return container.querySelector('dropdown-selected-value')?.textContent;
}

function getOpenButton(): HTMLElement {
  return screen.getByRole('button');
}

async function openDropDown(): Promise<void> {
  await act(async () => {
    fireEvent.click(getOpenButton());
  });
}

describe('InternalDropDown', () => {
  beforeEach(() => {
    // jsdom has no layout: give the list a height and each row a height so the virtualised list draws its rows.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function getBoundingClientRect(this: Element) {
      if (this.tagName === 'LIST-ITEM') return { height: ROW_HEIGHT } as DOMRect;
      if (this.tagName === 'SCROLLER-CONTAINER') return { height: LIST_HEIGHT } as DOMRect;
      return { height: 0 } as DOMRect;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the text of the selected value', async () => {
    const { container } = render(<InternalDropDown tagName="test-dropdown" values={COLOURS} value="blue" />);
    await act(async () => { await Promise.resolve(); });
    expect(getSelectedValue(container)).toBe('Blue');
  });

  it('names its open button by the label and the selected value', async () => {
    render(<InternalDropDown tagName="test-dropdown" label="Colour" values={COLOURS} value="red" />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole('button', { name: 'Colour Red' })).toHaveAttribute('aria-haspopup', 'listbox');
  });

  it('opens its list and reports the clicked item id', async () => {
    const onChange = vi.fn();
    render(<InternalDropDown tagName="test-dropdown" values={COLOURS} onChange={onChange} />);
    await openDropDown();
    fireEvent.click(await screen.findByText('Blue'));
    expect(onChange).toHaveBeenCalledWith('blue');
  });

  it('offers N/A on an optional field and reports undefined when it is picked', async () => {
    const onChange = vi.fn();
    const { container } = render(<InternalDropDown tagName="test-dropdown" values={COLOURS} isOptional onChange={onChange} />);
    await openDropDown();
    // The empty selection of an optional field resolves to the N/A item, so it shows as the value too
    expect(getSelectedValue(container)).toBe('N/A');
    const optionalItems = await screen.findAllByText('N/A');
    fireEvent.click(optionalItems[optionalItems.length - 1]);
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('shows nothing for the empty selection when the optional item label is null', async () => {
    const { container } = render(<InternalDropDown tagName="test-dropdown" values={COLOURS} isOptional optionalItemLabel={null} />);
    await act(async () => { await Promise.resolve(); });
    expect(getSelectedValue(container)).toBe('');
  });

  it('uses renderSelectedValue to draw the selected value', async () => {
    const renderSelectedValue = (item: ReactListItem | undefined) => `Chosen: ${item?.text ?? 'none'}`;
    const { container } = render(<InternalDropDown tagName="test-dropdown" values={COLOURS} value="red" renderSelectedValue={renderSelectedValue} />);
    await act(async () => { await Promise.resolve(); });
    expect(getSelectedValue(container)).toBe('Chosen: Red');
  });

  it('shows the read-only value and does not open when read-only', async () => {
    const { container } = render(
      <UIState isReadOnly>
        <InternalDropDown tagName="test-dropdown" values={COLOURS} value="red" readOnlyValue="Locked" />
      </UIState>,
    );
    await openDropDown();
    expect(getSelectedValue(container)).toBe('Locked');
    expect(screen.queryByText('Blue')).toBeNull();
  });

  it('shows the filtered values only', async () => {
    const onFilterValues = (values: ReactListItem[]) => values.filter(value => value.id !== 'red');
    render(<InternalDropDown tagName="test-dropdown" values={COLOURS} onFilterValues={onFilterValues} />);
    await openDropDown();
    expect(await screen.findByText('Blue')).toBeInTheDocument();
    expect(screen.queryByText('Red')).toBeNull();
  });

  it('shows the required message after blur when nothing is selected', async () => {
    const onBlur = vi.fn();
    const { container } = render(<InternalDropDown tagName="test-dropdown" values={COLOURS} requiredMessage={REQUIRED_MESSAGE} onBlur={onBlur} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText(REQUIRED_MESSAGE)).toBeNull();
    fireEvent.blur(container.querySelector('test-dropdown-container') as HTMLElement);
    expect(onBlur).toHaveBeenCalled();
    expect(screen.getByText(REQUIRED_MESSAGE)).toBeInTheDocument();
  });

  it('shows the required message once the list is closed without a choice', async () => {
    render(<InternalDropDown tagName="test-dropdown" values={COLOURS} requiredMessage={REQUIRED_MESSAGE} />);
    await openDropDown();
    await screen.findByText('Blue');
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('presentation'), { key: 'Escape' });
    });
    expect(screen.getByText(REQUIRED_MESSAGE)).toBeInTheDocument();
  });

  it('as a multi-select, requires at least one selected item and offers no N/A item', async () => {
    const { container, rerender } = render(
      <InternalDropDown tagName="test-dropdown" values={COLOURS} isOptional selectionCount={0} requiredMessage={REQUIRED_MESSAGE} />,
    );
    await openDropDown();
    await screen.findByText('Blue');
    expect(screen.queryByText('N/A')).toBeNull();

    rerender(<InternalDropDown tagName="test-dropdown" values={COLOURS} selectionCount={0} requiredMessage={REQUIRED_MESSAGE} />);
    fireEvent.blur(container.querySelector('test-dropdown-container') as HTMLElement);
    await act(async () => {
      fireEvent.keyDown(screen.getByRole('presentation'), { key: 'Escape' });
    });
    expect(screen.getByText(REQUIRED_MESSAGE)).toBeInTheDocument();

    rerender(<InternalDropDown tagName="test-dropdown" values={COLOURS} selectionCount={2} requiredMessage={REQUIRED_MESSAGE} />);
    expect(screen.queryByText(REQUIRED_MESSAGE)).toBeNull();
  });
});

describe('addOptionalItemTo', () => {
  it('returns the items unchanged, or an empty list, when not optional', () => {
    expect(addOptionalItemTo(COLOURS, false)).toBe(COLOURS);
    expect(addOptionalItemTo(undefined)).toEqual([]);
  });

  it('prepends an N/A item when optional', () => {
    const items = addOptionalItemTo(COLOURS, true);
    expect(items.map(item => item.id)).toEqual([optionalItemKey, 'red', 'blue']);
    expect(items[0]?.text).toBe('N/A');
    expect(addOptionalItemTo(undefined, true).map(item => item.id)).toEqual([optionalItemKey]);
  });

  it('labels the optional item with a dash when its label is null', () => {
    expect(addOptionalItemTo(COLOURS, true, null)[0]?.text).toBe('-');
  });

  it('leaves items without ids untouched, since an optional item could not be told apart from them', () => {
    const itemsWithoutIds = [{ text: 'No id' }] as unknown as ReactListItem[];
    expect(addOptionalItemTo(itemsWithoutIds, true)).toBe(itemsWithoutIds);
  });
});
