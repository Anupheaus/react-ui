import type { ReactNode } from 'react';
import { useState } from 'react';
import { act, createEvent, fireEvent, render, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { DefaultTheme, ThemeProvider } from '../../theme';
import type { TableColumn, TableOnRequest } from './TableModels';
import { Table } from './Table';
import { TableRows } from './TableRows';
import { TABLE_BODY_SCROLLER_SCROLLBAR_GUTTER } from './tableBodyScrollerLayout';

interface TestRecord {
  id: string;
  name: string;
}

const columns: TableColumn<TestRecord>[] = [
  { id: 'name', field: 'name', label: 'Name', type: 'string', width: 150 },
];

const records: TestRecord[] = [
  { id: 'record-1', name: 'Alpha' },
  { id: 'record-2', name: 'Beta' },
];

class MockIntersectionObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: MockIntersectionObserver,
  });
  Object.defineProperty(globalThis, 'ResizeObserver', {
    writable: true,
    configurable: true,
    value: MockResizeObserver,
  });
});

function renderTable(children: ReactNode) {
  return render(
    <ThemeProvider theme={DefaultTheme}>
      <div style={{ width: 900, height: 400, display: 'flex' }}>
        {children}
      </div>
    </ThemeProvider>,
  );
}

function createTableRequest(sourceRecords: TestRecord[]): TableOnRequest<TestRecord> {
  return async ({ requestId, pagination }, response) => {
    const offset = pagination.offset ?? 0;
    const limit = pagination.limit;
    response({
      requestId,
      records: sourceRecords.slice(offset, offset + limit),
      total: sourceRecords.length,
    });
  };
}

function findCssPropertyMatchingSelector(selectorIncludes: string, property: string): string | undefined {
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try {
      rules = sheet.cssRules;
    } catch {
      continue;
    }

    for (const rule of Array.from(rules)) {
      if (!(rule instanceof CSSStyleRule)) continue;
      if (!rule.selectorText.includes(selectorIncludes)) continue;
      const value = rule.style.getPropertyValue(property).trim();
      if (value) return value;
    }
  }
  return undefined;
}

function getBodyScroller(container: HTMLElement): Element | null {
  return container.querySelector('table-rows scroller-container');
}

function getRowsClassName(container: HTMLElement): string {
  const tableRows = container.querySelector('table-rows');
  expect(tableRows).not.toBeNull();
  const rowsClassName = Array.from(tableRows!.classList).find(className => className.includes('rows'));
  expect(rowsClassName).toBeDefined();
  return rowsClassName!;
}

function expectBodyScrollerScrollbarGutterAuto(container: HTMLElement) {
  const rowsClassName = getRowsClassName(container);
  const gutter = findCssPropertyMatchingSelector(`${rowsClassName} scroller-container`, 'scrollbar-gutter');
  expect(gutter).toBe(TABLE_BODY_SCROLLER_SCROLLBAR_GUTTER);
}

describe('Table', () => {
  it('renders header, body scroller, and footer', async () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} />,
    );

    expect(container.querySelector('react-table')).not.toBeNull();
    expect(container.querySelector('table-header')).not.toBeNull();
    expect(container.querySelector('table-rows')).not.toBeNull();
    expect(getBodyScroller(container)).not.toBeNull();
    expect(container.querySelector('internal-list-footer')).not.toBeNull();

    await waitFor(() => {
      expect(container.querySelectorAll('table-row').length).toBeGreaterThan(0);
    });
  });

  it('loads row data from onRequest', async () => {
    const { container, getByText } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} />,
    );

    await waitFor(() => {
      expect(getByText('Alpha')).not.toBeNull();
      expect(getByText('Beta')).not.toBeNull();
    });

    expect(container.querySelectorAll('table-row')).toHaveLength(2);
  });

  it('shows the record count in the footer after data loads', async () => {
    const { getByText } = renderTable(
      <Table columns={columns} unitName="person" onRequest={createTableRequest(records)} />,
    );

    await waitFor(() => {
      expect(getByText(/2/)).not.toBeNull();
      expect(getByText(/people|person/i)).not.toBeNull();
    });
  });

  it('renders header and row fill spacers when row actions are enabled', async () => {
    const { container } = renderTable(
      <Table
        columns={columns}
        onRequest={createTableRequest(records)}
        onEdit={() => void 0}
        onRemove={() => void 0}
      />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('table-row').length).toBeGreaterThan(0);
    });

    await waitFor(() => {
      expect(container.querySelector('table-header-fill')).not.toBeNull();
      expect(container.querySelector('table-row-fill')).not.toBeNull();
    });
  });

  describe('canRemove', () => {
    // canRemove gates only the per-row remove (ellipsis) action; edit is unaffected.
    const rowContaining = (container: HTMLElement, text: string): Element => {
      const row = Array.from(container.querySelectorAll('table-row')).find(element => element.textContent?.includes(text));
      expect(row, `expected a table-row containing "${text}"`).toBeDefined();
      return row!;
    };
    const removeAction = (row: Element) => row.querySelector('[data-icon-type="ellipsis-menu"]');
    const editAction = (row: Element) => row.querySelector('[data-icon-type="table-edit"]');

    it('hides the remove action only on rows where canRemove returns false', async () => {
      const { container } = renderTable(
        <Table
          columns={columns}
          onRequest={createTableRequest(records)}
          onEdit={() => void 0}
          onRemove={() => void 0}
          canRemove={record => record.id !== 'record-1'}
        />,
      );

      await waitFor(() => expect(container.querySelectorAll('table-row')).toHaveLength(2));

      const alphaRow = rowContaining(container, 'Alpha'); // record-1 → not removable
      const betaRow = rowContaining(container, 'Beta'); // record-2 → removable
      expect(removeAction(alphaRow)).toBeNull();
      expect(removeAction(betaRow)).not.toBeNull();
      // Edit is never gated by canRemove — both rows keep it.
      expect(editAction(alphaRow)).not.toBeNull();
      expect(editAction(betaRow)).not.toBeNull();
    });

    it('shows the remove action on every row when canRemove is not provided', async () => {
      const { container } = renderTable(
        <Table
          columns={columns}
          onRequest={createTableRequest(records)}
          onEdit={() => void 0}
          onRemove={() => void 0}
        />,
      );

      await waitFor(() => expect(container.querySelectorAll('table-row')).toHaveLength(2));

      expect(removeAction(rowContaining(container, 'Alpha'))).not.toBeNull();
      expect(removeAction(rowContaining(container, 'Beta'))).not.toBeNull();
    });
  });

  it('applies scrollbar-gutter auto on the body scroller-container', async () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} onEdit={() => void 0} />,
    );

    await waitFor(() => {
      expect(getBodyScroller(container)).not.toBeNull();
    });

    expectBodyScrollerScrollbarGutterAuto(container);
  });

  it('stretches data cells to the row height with ellipsis on the inner content', async () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('table-row').length).toBeGreaterThan(0);
    });

    const dataCellClassName = Array.from(container.querySelector('table-cell')!.classList)
      .find(className => className.includes('dataCell'));
    expect(dataCellClassName).toBeDefined();

    const dataCellContentClassName = Array.from(container.querySelector('table-cell-content')!.classList)
      .find(className => className.includes('dataCellContent'));
    expect(dataCellContentClassName).toBeDefined();

    expect(findCssPropertyMatchingSelector(dataCellClassName!, 'align-self')).toBe('stretch');
    expect(findCssPropertyMatchingSelector(dataCellClassName!, 'height')).not.toBe('fit-content');
    expect(findCssPropertyMatchingSelector(dataCellContentClassName!, 'text-overflow')).toBe('ellipsis');
  });

  it('pins row actions on a sticky host outside the data cell flex layout', async () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} onEdit={() => void 0} />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll('table-row').length).toBeGreaterThan(0);
    });

    const actionsPin = container.querySelector('table-row-actions-pin');
    expect(actionsPin).not.toBeNull();

    const actionsPinClassName = Array.from(actionsPin!.classList)
      .find(className => className.includes('actionsPin'));
    expect(actionsPinClassName).toBeDefined();
    expect(findCssPropertyMatchingSelector(actionsPinClassName!, 'position')).toBe('sticky');

    const actionsCell = actionsPin!.querySelector('table-cell');
    expect(actionsCell).not.toBeNull();

    const actionsCellClassName = Array.from(actionsCell!.classList)
      .find(className => className.includes('tableActionsCell'));
    expect(actionsCellClassName).toBeDefined();
    expect(Array.from(actionsCell!.classList).some(className => className.includes('dataCell'))).toBe(false);
    expect(findCssPropertyMatchingSelector(actionsCellClassName!, 'position')).not.toBe('sticky');
    expect(findCssPropertyMatchingSelector(actionsCellClassName!, 'overflow')).toBe('unset');
  });
});

describe('TableRows', () => {
  it('renders rows inside the body scroller after onRequest resolves', async () => {
    const scrollLeftCalls: number[] = [];
    const { container, getByText } = renderTable(
      <TableRows
        columns={columns}
        onRequest={createTableRequest(records)}
        onScrollLeft={value => scrollLeftCalls.push(value)}
      />,
    );

    expect(container.querySelector('table-rows')).not.toBeNull();
    expect(getBodyScroller(container)).not.toBeNull();

    await waitFor(() => {
      expect(getByText('Alpha')).not.toBeNull();
      expect(getByText('Beta')).not.toBeNull();
    });
  });

  it('applies scrollbar-gutter auto on the body scroller-container', async () => {
    const { container } = renderTable(
      <TableRows
        columns={columns}
        onRequest={createTableRequest(records)}
        onScrollLeft={() => void 0}
      />,
    );

    await waitFor(() => {
      expect(getBodyScroller(container)).not.toBeNull();
    });

    expectBodyScrollerScrollbarGutterAuto(container);
  });

  it('reports vertical scrollbar width changes to the parent', async () => {
    const reportedWidths: number[] = [];
    const { container } = renderTable(
      <TableRows
        columns={columns}
        onRequest={createTableRequest(records)}
        onScrollLeft={() => void 0}
        onVerticalScrollbarWidthChange={width => reportedWidths.push(width)}
      />,
    );

    await waitFor(() => {
      expect(getBodyScroller(container)).not.toBeNull();
    });

    await act(async () => {
      await Promise.resolve();
    });

    expect(reportedWidths.length).toBeGreaterThan(0);
    expect(reportedWidths.at(-1)).toBe(0);
  });
});

// ─── Row actions, resizing, persistence and empty / error states ─────────────

const PERSISTENCE_KEY = 'table-tests-widths';

interface PricedRecord {
  id: string;
  name: string;
  price: number;
}

const pricedRecords: PricedRecord[] = [
  { id: 'priced-1', name: 'Widget', price: 12.5 },
];

function createPricedRequest(sourceRecords: PricedRecord[]): TableOnRequest<PricedRecord> {
  return async ({ requestId }, response) => {
    response({ requestId, records: sourceRecords, total: sourceRecords.length });
  };
}

const resizableColumns: TableColumn<TestRecord>[] = [
  { id: 'name', field: 'name', label: 'Name', type: 'string', width: 150, isResizable: true },
];

/** jsdom's MouseEvent has no pageX, so define it to mimic a browser at scroll position 0. */
function fireMouseWithPageX(target: Element | Document, type: 'mouseDown' | 'mouseMove' | 'mouseUp', pageX: number): void {
  const event = createEvent[type](target, { button: 0 });
  Object.defineProperties(event, { pageX: { value: pageX }, pageY: { value: 0 } });
  fireEvent(target, event);
}

function getResizeHandle(container: HTMLElement): Element {
  const handle = container.querySelector('table-header-cell-resize-handle');
  if (handle == null) throw new Error('Expected a resize handle on the resizable column');
  return handle;
}

describe('Table interactions', () => {
  afterEach(() => {
    window.localStorage.removeItem(PERSISTENCE_KEY);
  });

  it('calls onEdit with the record and row index when the edit action is clicked', async () => {
    const onEdit = vi.fn();
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} onEdit={onEdit} />,
    );
    await waitFor(() => expect(container.querySelectorAll('[data-icon-type="table-edit"]')).toHaveLength(2));

    const betaRow = Array.from(container.querySelectorAll('table-row')).find(row => row.textContent?.includes('Beta'))!;
    fireEvent.click(betaRow.querySelector('[data-icon-type="table-edit"]')!.closest('button')!);

    await waitFor(() => expect(onEdit).toHaveBeenCalledWith(records[1], 1));
  });

  it('uses a custom edit icon when provided', async () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} onEdit={() => void 0} editIcon="view" />,
    );
    await waitFor(() => expect(container.querySelectorAll('[data-icon-type="view"]')).toHaveLength(2));
    expect(container.querySelector('[data-icon-type="table-edit"]')).toBeNull();
  });

  it('only renders a resize handle for resizable columns and shows it while the table is hovered', () => {
    const { container } = renderTable(
      <Table columns={resizableColumns} onRequest={createTableRequest(records)} />,
    );
    const handle = getResizeHandle(container);
    expect(handle.className).not.toContain('is-visible');

    fireEvent.mouseEnter(container.querySelector('react-table')!);
    expect(getResizeHandle(container).className).toContain('is-visible');

    fireEvent.mouseLeave(container.querySelector('react-table')!);
    expect(getResizeHandle(container).className).not.toContain('is-visible');
  });

  it('does not render a resize handle for non-resizable columns', () => {
    const { container } = renderTable(
      <Table columns={columns} onRequest={createTableRequest(records)} />,
    );
    expect(container.querySelector('table-header-cell-resize-handle')).toBeNull();
  });

  it('resizes a column by dragging its handle and persists the new width', async () => {
    const { container } = renderTable(
      <Table columns={resizableColumns} onRequest={createTableRequest(records)} persistenceKey={PERSISTENCE_KEY} />,
    );
    const headerCell = container.querySelector('table-header-cell') as HTMLElement;
    await waitFor(() => expect(headerCell.style.width).toBe('150px'));

    const handle = getResizeHandle(container);
    // jsdom has no layout, so report the header cell's rendered width to the drag hook.
    const originalGetComputedStyle = window.getComputedStyle.bind(window);
    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudoElement) => {
      if (element === handle || element === headerCell) return { top: '0px', left: '0px', width: '150px', height: '30px' } as CSSStyleDeclaration;
      return originalGetComputedStyle(element, pseudoElement);
    });
    fireMouseWithPageX(handle, 'mouseDown', 100);
    getComputedStyleSpy.mockRestore();
    fireMouseWithPageX(document, 'mouseMove', 120);
    fireMouseWithPageX(document, 'mouseMove', 140);
    fireMouseWithPageX(document, 'mouseUp', 160);

    await waitFor(() => expect(headerCell.style.width).toBe('210px'));
    expect(JSON.parse(window.localStorage.getItem(PERSISTENCE_KEY)!)).toEqual({ columnWidths: { name: 210 } });
  });

  it('never shrinks a column below the minimum width when resizing', async () => {
    const { container } = renderTable(
      <Table columns={resizableColumns} onRequest={createTableRequest(records)} />,
    );
    const headerCell = container.querySelector('table-header-cell') as HTMLElement;
    await waitFor(() => expect(headerCell.style.width).toBe('150px'));

    const handle = getResizeHandle(container);
    fireMouseWithPageX(handle, 'mouseDown', 500);
    fireMouseWithPageX(document, 'mouseMove', 300);
    fireMouseWithPageX(document, 'mouseUp', 0);

    await waitFor(() => expect(headerCell.style.width).toBe('40px'));
  });

  it('restores persisted column widths on mount', async () => {
    window.localStorage.setItem(PERSISTENCE_KEY, JSON.stringify({ columnWidths: { name: 275, unknown: 99 } }));
    const { container } = renderTable(
      <Table columns={resizableColumns} onRequest={createTableRequest(records)} persistenceKey={PERSISTENCE_KEY} />,
    );
    const headerCell = container.querySelector('table-header-cell') as HTMLElement;
    await waitFor(() => expect(headerCell.style.width).toBe('275px'));
  });

  it('shows the empty message when there are no records', async () => {
    const { findByText } = renderTable(
      <Table columns={columns} onRequest={createTableRequest([])} emptyMessage="Nothing to see here" />,
    );
    expect(await findByText('Nothing to see here')).toBeInTheDocument();
  });

  it('shows an error in the footer when onRequest fails', async () => {
    const onRequest: TableOnRequest<TestRecord> = async () => { throw new Error('Request exploded'); };
    const { container } = renderTable(
      <Table columns={columns} onRequest={onRequest} />,
    );
    await waitFor(() => expect(container.querySelector('internal-list-footer-error')).not.toBeNull());
  });

  it('lets a column renderValue use the bound CellValue component', async () => {
    const pricedColumns: TableColumn<PricedRecord>[] = [
      { id: 'name', field: 'name', label: 'Name', width: 150 },
      { id: 'price', field: 'price', label: 'Price', width: 100, renderValue: ({ record, CellValue }) => <CellValue type="currency" value={record?.price} /> },
    ];
    const { findByText } = renderTable(
      <Table columns={pricedColumns} onRequest={createPricedRequest(pricedRecords)} />,
    );
    expect(await findByText('$12.50')).toBeInTheDocument();
  });

  it('hides columns whose isVisible is false', async () => {
    const columnsWithHidden: TableColumn<TestRecord>[] = [
      ...columns,
      { id: 'secret', field: 'id', label: 'Secret', width: 100, isVisible: false },
    ];
    const { container, findByText } = renderTable(
      <Table columns={columnsWithHidden} onRequest={createTableRequest(records)} />,
    );
    await findByText('Alpha');
    expect(container.querySelectorAll('table-header-cell')).toHaveLength(1);
    expect(container.textContent).not.toContain('record-1');
  });
});


describe('Table selection', () => {
  const threeRecords: TestRecord[] = [...records, { id: 'record-3', name: 'Gamma' }];
  const checkboxes = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));

  function SelectableTable({ onChange }: { onChange(ids: string[]): void; }) {
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const change = (ids: string[]) => { setSelectedIds(ids); onChange(ids); };
    return <Table columns={columns} onRequest={createTableRequest(threeRecords)} selectedIds={selectedIds} onSelectionChange={change} />;
  }

  it('has no checkboxes unless the table is selectable', async () => {
    const { container } = renderTable(<Table columns={columns} onRequest={createTableRequest(records)} />);
    await waitFor(() => expect(container.querySelectorAll('table-row')).toHaveLength(2));
    expect(checkboxes(container)).toHaveLength(0);
  });

  it('selects rows by their checkboxes through the list\'s selection, and every record from the header', async () => {
    const changes: string[][] = [];
    const { container } = renderTable(<SelectableTable onChange={ids => changes.push(ids)} />);
    await waitFor(() => expect(checkboxes(container)).toHaveLength(4));

    // The header's box comes first, then one per row.
    fireEvent.click(checkboxes(container)[1]);
    await waitFor(() => expect(changes.at(-1)).toEqual(['record-1']));
    fireEvent.click(checkboxes(container)[3]);
    await waitFor(() => expect(changes.at(-1)).toEqual(['record-1', 'record-3']));
    expect(checkboxes(container).map(box => box.checked)).toEqual([false, true, false, true]);

    fireEvent.click(checkboxes(container)[0]);
    await waitFor(() => expect(changes.at(-1)).toEqual(['record-1', 'record-2', 'record-3']));
    await waitFor(() => expect(checkboxes(container).every(box => box.checked)).toBe(true));

    fireEvent.click(checkboxes(container)[0]);
    await waitFor(() => expect(changes.at(-1)).toEqual([]));
  });
});
