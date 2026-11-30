import { fireEvent, render } from '@testing-library/react';
import { vi } from 'vitest';
import { createComponent } from '../Component';
import { useBound } from '../../hooks';
import { Matrix } from './Matrix';
import type { MatrixCell, MatrixXYCategory } from './MatrixModels';
import type { MatrixCellRendererProps } from './MatrixCellRenderer';
import type { MatrixXYCategoryRendererProps } from './DefaultMatrixXYCategoryRenderer';

const UPDATED_CELL_VALUE = 'updated';

const xCategories: MatrixXYCategory<string>[] = [
  { id: 'x1', value: 'Small' },
  { id: 'x2', value: 'Large' },
];

const yCategories: MatrixXYCategory<string>[] = [
  { id: 'y1', value: 'Red' },
  { id: 'y2', value: 'Blue' },
];

const cells: MatrixCell<string>[] = [
  { id: 'x1-y1', xCategoryId: 'x1', yCategoryId: 'y1', value: 'small red' },
  { id: 'x2-y2', xCategoryId: 'x2', yCategoryId: 'y2', value: 'large blue' },
];

function textsOf(container: HTMLElement, selector: string): string[] {
  return Array.from(container.querySelectorAll(selector)).map(element => element.textContent ?? '');
}

const EditableCellRenderer = createComponent('EditableCellRenderer', ({ value, onChange }: MatrixCellRendererProps<string>) => {
  const handleClick = useBound(() => onChange({ ...value, value: UPDATED_CELL_VALUE }));
  return <button data-cell-id={value.id} onClick={handleClick}>{value.value ?? 'empty'}</button>;
});

const UpperCaseCategoryRenderer = createComponent('UpperCaseCategoryRenderer', ({ value, location }: MatrixXYCategoryRendererProps<string>) => (
  <span data-location={location}>{value.value.toUpperCase()}</span>
));

describe('Matrix', () => {
  it('renders a category header for every x and y category', () => {
    const { container } = render(<Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} />);

    expect(textsOf(container, 'matrix-xy-category matrix-xy-category')).toEqual(['Small', 'Large', 'Red', 'Blue']);
  });

  it('renders a cell for every x/y intersection, leaving missing cells empty', () => {
    const { container } = render(<Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} />);

    expect(textsOf(container, 'matrix-cell')).toEqual(['small red', '', '', 'large blue']);
  });

  it('renders the corner cell and axis labels for a two dimensional matrix', () => {
    const { container, getByText } = render(
      <Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} xCategoriesLabel="Sizes" yCategoriesLabel="Colours" />,
    );

    expect(container.querySelector('matrix-corner-cell')).not.toBeNull();
    expect(getByText('Sizes').closest('matrix-x-categories-label')).not.toBeNull();
    expect(getByText('Colours').closest('matrix-y-categories-label')).not.toBeNull();
    expect(container.querySelectorAll('matrix-y-category-label-line')).toHaveLength(2);
  });

  it('omits the y categories, y label and corner cell for a single dimension matrix', () => {
    const singleY: MatrixXYCategory<string | null>[] = [{ id: 'only', value: null }];
    const singleCells: MatrixCell<string | null>[] = [{ id: 'x1-only', xCategoryId: 'x1', yCategoryId: 'only', value: 'one' }];

    const { container, queryByText } = render(
      <Matrix<string | null> xCategories={xCategories} yCategories={singleY} cells={singleCells} yCategoriesLabel="Hidden" xCategoriesLabel="Sizes" />,
    );

    expect(container.querySelector('matrix-corner-cell')).toBeNull();
    expect(queryByText('Hidden')).toBeNull();
    expect(textsOf(container, 'matrix-xy-category matrix-xy-category')).toEqual(['Small', 'Large']);
    expect(textsOf(container, 'matrix-cell')).toEqual(['one', '']);
  });

  it('shows the error beneath the grid', () => {
    const { getByText } = render(<Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} error="Something is wrong" />);

    expect(getByText('Something is wrong')).toBeInTheDocument();
  });

  it('applies the class name to the root element', () => {
    const { container } = render(<Matrix className="my-matrix" xCategories={xCategories} yCategories={yCategories} cells={cells} />);

    expect(container.querySelector('matrix')).toHaveClass('my-matrix');
  });

  it('uses custom category renderers with the location of each category', () => {
    const { container } = render(
      <Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} CategoryRenderer={UpperCaseCategoryRenderer} />,
    );

    expect(textsOf(container, 'span[data-location="x"]')).toEqual(['SMALL', 'LARGE']);
    expect(textsOf(container, 'span[data-location="y"]')).toEqual(['RED', 'BLUE']);
  });

  it('calls onChange with the updated cell replacing the existing one', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} CellRenderer={EditableCellRenderer} onChange={onChange} />,
    );

    fireEvent.click(container.querySelector('button[data-cell-id="x1-y1"]') as HTMLElement);

    expect(onChange).toHaveBeenCalledTimes(1);
    const [changedXCategories, changedYCategories, changedCells] = onChange.mock.calls[0] as [MatrixXYCategory<string>[], MatrixXYCategory<string>[], MatrixCell<string>[]];
    expect(changedXCategories).toBe(xCategories);
    expect(changedYCategories).toBe(yCategories);
    expect(changedCells).toEqual([{ ...cells[0], value: UPDATED_CELL_VALUE }, cells[1]]);
  });

  it('calls onChange with a newly created cell appended when the cell did not exist', () => {
    const onChange = vi.fn();
    const { container } = render(
      <Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} CellRenderer={EditableCellRenderer} onChange={onChange} />,
    );

    fireEvent.click(container.querySelector('button[data-cell-id="x2-y1"]') as HTMLElement);

    const changedCells = onChange.mock.calls[0]?.[2] as MatrixCell<string>[];
    expect(changedCells).toEqual([...cells, { id: 'x2-y1', xCategoryId: 'x2', yCategoryId: 'y1', value: UPDATED_CELL_VALUE }]);
  });

  it('does not throw when a cell changes without an onChange handler', () => {
    const { container } = render(<Matrix xCategories={xCategories} yCategories={yCategories} cells={cells} CellRenderer={EditableCellRenderer} />);

    expect(() => fireEvent.click(container.querySelector('button[data-cell-id="x1-y1"]') as HTMLElement)).not.toThrow();
  });
});

describe('Matrix default renderers', () => {
  const date = new Date('2024-01-02T03:04:05.000Z');

  it.each<[string, unknown, string]>([
    ['a string', 'text', 'text'],
    ['a number', 42, '42'],
    ['a boolean', false, 'false'],
    ['a date', date, date.toISOString()],
    ['an object', { nested: true }, ''],
  ])('renders %s category and cell value', (_description, value, expected) => {
    const unknownX: MatrixXYCategory<unknown>[] = [{ id: 'x', value }];
    const unknownY: MatrixXYCategory<unknown>[] = [{ id: 'y', value }];
    const unknownCells: MatrixCell<unknown>[] = [{ id: 'x-y', xCategoryId: 'x', yCategoryId: 'y', value }];

    const { container } = render(<Matrix<unknown> xCategories={unknownX} yCategories={unknownY} cells={unknownCells} />);

    expect(textsOf(container, 'matrix-xy-category matrix-xy-category')).toEqual([expected, expected]);
    expect(textsOf(container, 'matrix-cell')).toEqual([expected]);
  });
});
