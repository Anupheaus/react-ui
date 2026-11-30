import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeAll } from 'vitest';
import type { ListItemClickEvent, ListItemEvent, ReactListItem } from '../../models';
import { InternalList } from './InternalList';
import { InternalListItem } from './InternalListItem';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { Dialogs } from '../Dialog/Dialogs';
import { List } from '../List';

// A row with an `onClick` is the thing you press, so it must work from the keyboard as well as the mouse: Enter or Space on
// a focused clickable row does what a click does. A row with no click does nothing, and a key typed into a control inside
// the row belongs to that control.
//
// A list item with a `tooltip` explains itself: the words show when the item is pointed at or reached with the
// keyboard, and a screen reader reads them with the item. An item without one renders as it always did.

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

function renderList(items: React.ComponentProps<typeof List>['items']) {
  return render(<ThemeProvider theme={DefaultTheme}><Dialogs><List label="Things" items={items} /></Dialogs></ThemeProvider>);
}

const rowOf = async (text: string) => (await screen.findByText(text)).closest('list-item') as HTMLElement;

describe('InternalListItem keyboard activation', () => {
  it.each(['Enter', ' '])('fires a clickable row\'s onClick on %j', async key => {
    const onClick = vi.fn();
    renderList([{ id: 'one', text: 'Roller Blind', onClick }]);

    fireEvent.keyDown(await rowOf('Roller Blind'), { key });

    await waitFor(() => expect(onClick).toHaveBeenCalledTimes(1));
  });

  it('does nothing on a row that has no click', async () => {
    const onClick = vi.fn();
    renderList([{ id: 'one', text: 'Venetian Blind' }, { id: 'two', text: 'Roller Blind', onClick }]);

    fireEvent.keyDown(await rowOf('Venetian Blind'), { key: 'Enter' });

    expect(onClick).not.toHaveBeenCalled();
  });

  it('ignores other keys', async () => {
    const onClick = vi.fn();
    renderList([{ id: 'one', text: 'Roller Blind', onClick }]);

    fireEvent.keyDown(await rowOf('Roller Blind'), { key: 'a' });

    expect(onClick).not.toHaveBeenCalled();
  });

  it('leaves a key typed into an input inside the row to that input', async () => {
    const onClick = vi.fn();
    renderList([{ id: 'one', text: 'Roller Blind', onClick, label: <input aria-label="note" /> }]);

    fireEvent.keyDown(await screen.findByLabelText('note'), { key: 'Enter' });

    expect(onClick).not.toHaveBeenCalled();
  });
});

const OUTSTANDING_TOOLTIP = 'Anything still owed: unpaid and part-paid invoices together';

const ITEMS: ReactListItem[] = [
  { id: 'outstanding', text: 'Outstanding', tooltip: OUTSTANDING_TOOLTIP },
  { id: 'all', text: 'All' },
];

function renderTooltipList() {
  return render(<ThemeProvider theme={DefaultTheme}><List label="Status" items={ITEMS} /></ThemeProvider>);
}

const outstandingItem = async () => (await screen.findByText('Outstanding')).closest('list-item') as HTMLElement;

describe('List item tooltip', () => {
  it('shows the tooltip when the item is hovered', async () => {
    renderTooltipList();

    fireEvent.mouseOver(await outstandingItem());

    expect(await screen.findByText(OUTSTANDING_TOOLTIP)).toBeTruthy();
  });

  it('shows the tooltip when the item gets keyboard focus', async () => {
    renderTooltipList();

    fireEvent.focus(await outstandingItem());

    expect(await screen.findByText(OUTSTANDING_TOOLTIP)).toBeTruthy();
  });

  it('links the explanation to the item for screen readers', async () => {
    renderTooltipList();

    const describedBy = (await outstandingItem()).getAttribute('aria-describedby');

    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)?.textContent).toBe(OUTSTANDING_TOOLTIP);
  });

  it('renders an item without a tooltip as before: no description, no tooltip', async () => {
    renderTooltipList();

    const plainItem = (await screen.findByText('All')).closest('list-item') as HTMLElement;
    fireEvent.mouseOver(plainItem);

    expect(plainItem.getAttribute('aria-describedby')).toBeNull();
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });
});

// ─── Item behaviours, rendered through InternalList directly ─────────────────

interface InternalListHarnessProps {
  items: ReactListItem<string>[];
  maxSelectableItems?: number;
  selectedItemIds?: string[];
  onSelectedItemsChange?(ids: string[]): void;
  onDelete?(event: ListItemEvent<string>): void;
  onActive?(event: ListItemEvent<string>, isActive: boolean): void;
  onClick?(event: ListItemClickEvent<string>): void;
}

function renderInternalList(props: InternalListHarnessProps) {
  return render(<ThemeProvider theme={DefaultTheme}><InternalList<string> tagName="test-list" deleteTooltip="Remove it" {...props} /></ThemeProvider>);
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: Error): void;
}

function createDeferred<T>(): Deferred<T> {
  const deferred = {} as Deferred<T>;
  deferred.promise = new Promise<T>((resolve, reject) => {
    deferred.resolve = resolve;
    deferred.reject = reject;
  });
  return deferred;
}

describe('InternalListItem behaviours', () => {
  it('toggles selection by clicking the row and reports the selected ids', async () => {
    const onSelectedItemsChange = vi.fn();
    renderInternalList({
      items: [{ id: 'one', text: 'First' }, { id: 'two', text: 'Second' }],
      maxSelectableItems: 5,
      onSelectedItemsChange,
    });

    fireEvent.click(await rowOf('First'));
    await waitFor(() => expect(onSelectedItemsChange).toHaveBeenLastCalledWith(['one']));

    fireEvent.click(await rowOf('Second'));
    await waitFor(() => expect(onSelectedItemsChange).toHaveBeenLastCalledWith(['one', 'two']));
  });

  it('trims the oldest selection beyond maxSelectableItems and deselects a selected item', async () => {
    const onSelectedItemsChange = vi.fn();
    const items: ReactListItem<string>[] = [{ id: 'one', text: 'First', isSelected: true }, { id: 'two', text: 'Second' }];
    const { rerender } = renderInternalList({ items, maxSelectableItems: 1, selectedItemIds: ['one'], onSelectedItemsChange });

    fireEvent.click(await rowOf('Second'));
    await waitFor(() => expect(onSelectedItemsChange).toHaveBeenLastCalledWith(['two']));

    const updatedItems: ReactListItem<string>[] = [{ id: 'one', text: 'First' }, { id: 'two', text: 'Second', isSelected: true }];
    rerender(
      <ThemeProvider theme={DefaultTheme}>
        <InternalList<string> tagName="test-list" items={updatedItems} maxSelectableItems={1} selectedItemIds={['two']} onSelectedItemsChange={onSelectedItemsChange} />
      </ThemeProvider>,
    );
    fireEvent.click(await rowOf('Second'));
    await waitFor(() => expect(onSelectedItemsChange).toHaveBeenLastCalledWith([]));
  });

  it('calls item.onSelectChange with the new selection state', async () => {
    const onSelectChange = vi.fn();
    renderInternalList({ items: [{ id: 'one', text: 'First', onSelectChange }] });
    await rowOf('First');

    fireEvent.click(screen.getByRole('checkbox', { hidden: true }));

    await waitFor(() => expect(onSelectChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' }), true));
  });

  it('deletes an item through its delete action, calling both the item and list handlers', async () => {
    const onDelete = vi.fn();
    const itemOnDelete = vi.fn();
    renderInternalList({ items: [{ id: 'one', text: 'First', onDelete: itemOnDelete }], onDelete });

    const row = await rowOf('First');
    fireEvent.click(row.querySelector('[data-icon-type="delete-list-item"]')!.closest('button')!);

    await waitFor(() => expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' })));
    expect(itemOnDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' }));
  });

  it('renders item actions and an icon alongside the content', async () => {
    renderInternalList({ items: [{ id: 'one', text: 'First', iconName: 'tick', actions: <span>Extra action</span> }] });
    const row = await rowOf('First');
    expect(row.querySelector('[data-icon-type="tick"]')).not.toBeNull();
    expect(row.querySelector('list-item-actions')?.textContent).toBe('Extra action');
  });

  it('treats disabled items as read-only: no click, no delete action', async () => {
    const onClick = vi.fn();
    renderInternalList({ items: [{ id: 'one', text: 'First', isDisabled: true, onClick, isDeletable: true }] });
    const row = await rowOf('First');

    fireEvent.click(row);

    expect(row.className).toContain('is-read-only');
    expect(row.querySelector('[data-icon-type="delete-list-item"]')).toBeNull();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('reports focus and blur of clickable items as active changes', async () => {
    const onActive = vi.fn();
    const onActiveChange = vi.fn();
    renderInternalList({ items: [{ id: 'one', text: 'First', onClick: () => void 0, onActiveChange }], onActive });
    const row = await rowOf('First');

    fireEvent.focus(row);
    expect(onActive).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'one' }), true);
    expect(onActiveChange).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'one' }), true);

    fireEvent.blur(row);
    expect(onActive).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'one' }), false);
  });

  it('expands and collapses sub-items when an expandable item is clicked', async () => {
    const { container } = renderInternalList({
      items: [{ id: 'parent', text: 'Parent', subItems: [{ id: 'child', text: 'Child' }] }],
    });
    const row = await rowOf('Parent');
    const getIconMarkup = () => row.querySelector('[data-icon-type="dropdown"]')!.outerHTML;
    const collapsedMarkup = getIconMarkup();
    expect(container.querySelector('internal-list-sub-items')).not.toBeNull();

    fireEvent.click(row);
    await waitFor(() => expect(getIconMarkup()).not.toBe(collapsedMarkup));

    fireEvent.click(row.querySelector('expandable-list-item-click-capture')!);
    await waitFor(() => expect(getIconMarkup()).toBe(collapsedMarkup));
  });

  it('uses render with the resolved data once it has loaded', async () => {
    const deferred = createDeferred<string>();
    renderInternalList({
      items: [{ id: 'one', text: 'First', data: deferred.promise, render: ({ data }) => <span>Loaded {data}</span>, renderLoading: () => <span>Loading row</span> }],
    });
    expect(await screen.findByText('Loading row')).toBeInTheDocument();

    deferred.resolve('value');

    expect(await screen.findByText('Loaded value')).toBeInTheDocument();
  });

  it('shows a skeleton while loading when there is no renderLoading', async () => {
    const deferred = createDeferred<string>();
    const { container } = renderInternalList({ items: [{ id: 'one', text: 'First', data: deferred.promise }] });
    await waitFor(() => expect(container.querySelector('list-item skeleton')).not.toBeNull());
    expect(container.querySelector('list-item')!.className).toContain('is-loading');
  });

  it('uses renderError when the item data fails to load', async () => {
    const deferred = createDeferred<string>();
    renderInternalList({ items: [{ id: 'one', text: 'First', data: deferred.promise, renderError: () => <span>Could not load</span> }] });

    deferred.reject(new Error('boom'));

    expect(await screen.findByText('Could not load')).toBeInTheDocument();
  });

  it('renders renderItem output without the default list-item wrapper', async () => {
    const { container } = renderInternalList({ items: [{ id: 'one', text: 'First', renderItem: ({ ordinal }) => <div>Custom row {ordinal}</div> }] });
    expect(await screen.findByText('Custom row 0')).toBeInTheDocument();
    expect(container.querySelector('list-item')).toBeNull();
  });

  it('still notifies the item itself when rendered outside of an InternalList', async () => {
    const onSelectChange = vi.fn();
    const onActiveChange = vi.fn();
    const item: ReactListItem = { id: 'lonely', text: 'Lonely', onSelectChange, onActiveChange };
    render(<ThemeProvider theme={DefaultTheme}><InternalListItem item={item} index={0} isSelectable={false} /></ThemeProvider>);
    const row = await rowOf('Lonely');

    fireEvent.focus(row);
    fireEvent.click(screen.getByRole('checkbox', { hidden: true }));

    await waitFor(() => expect(onSelectChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'lonely' }), true));
    expect(onActiveChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'lonely' }), true);
  });

  it('passes the list onClick a click event for the item', async () => {
    const onClick = vi.fn();
    renderInternalList({ items: [{ id: 'one', text: 'First' }], onClick });

    fireEvent.click(await rowOf('First'));

    await waitFor(() => expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'one' })));
  });
});
