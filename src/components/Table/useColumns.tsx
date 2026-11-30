import type { Record } from '@anupheaus/common';
import type { ComponentProps } from 'react';
import { useMemo } from 'react';
import type { TableColumn } from './TableModels';
import { markDynamicFunction } from '../Component';
import { TableRowActionColumn } from './TableRowActionColumn';
import { createStyles } from '../../theme';
import { resolveOpaqueTableBackground, resolveTableTheme } from './resolveTableTheme';
import { TABLE_ACTIONS_COLUMN_ID, TABLE_SELECT_COLUMN_ID, TABLE_SELECT_COLUMN_WIDTH } from './tableConstants';
import { TableRowSelectCheckbox, TableSelectAllCheckbox } from './TableSelection';

/** The checkbox column of a selectable table; the header's box and each row's read their state from context. */
const selectColumn: TableColumn = {
  id: TABLE_SELECT_COLUMN_ID,
  field: '__select',
  label: <TableSelectAllCheckbox />,
  alignment: 'center',
  width: TABLE_SELECT_COLUMN_WIDTH,
  renderValue: () => <TableRowSelectCheckbox />,
};

const mergeClassNames = (...classNames: (string | undefined)[]) => classNames.filter(Boolean).join(' ');

const useStyles = createStyles((theme) => {
  const { rowBackgroundColor } = resolveTableTheme(theme);
  const surfaceBackgroundColor = theme.surface.asAContainer.normal.backgroundColor ?? '#ffffff';

  return {
    tableActionsCell: {
      display: 'block',
      width: '100%',
      height: '100%',
      boxSizing: 'border-box',
      backgroundColor: resolveOpaqueTableBackground(rowBackgroundColor, surfaceBackgroundColor),
      overflow: 'unset',
      textAlign: 'left',
      padding: 0,
    },
  };
});

interface AddActionColumnProps<RecordType extends Record> extends Pick<ComponentProps<typeof TableRowActionColumn<RecordType>>, 'onEdit' | 'onRemove' | 'unitName' | 'removeLabel' | 'editIcon' | 'canRemove'> {
  css: ReturnType<typeof useStyles>['css'];
}

function addActionColumn<RecordType extends Record>({ css, unitName, removeLabel, onEdit, onRemove, editIcon, canRemove }: AddActionColumnProps<RecordType>): TableColumn[] {
  if (onEdit == null && onRemove == null) return [];
  return [{
    id: 'table-actions',
    label: '',
    field: '__actions',
    alignment: 'left',
    isVisible: true,
    className: css.tableActionsCell,
    renderValue: props => (
      <TableRowActionColumn
        {...props}
        unitName={unitName}
        removeLabel={removeLabel}
        onEdit={onEdit}
        onRemove={onRemove}
        editIcon={editIcon}
        canRemove={canRemove}
      />
    ),
  }];
}

interface Props<RecordType extends Record> extends Omit<AddActionColumnProps<RecordType>, 'css'> {
  providedColumns: TableColumn<RecordType>[];
  /** Puts a checkbox column first. */
  isSelectable?: boolean;
}

function withTableActionsColumnStyles<RecordType extends Record>(
  columns: TableColumn<RecordType>[],
  tableActionsCellClassName: string,
): TableColumn<RecordType>[] {
  return columns.map(column => column.id === TABLE_ACTIONS_COLUMN_ID
    ? { ...column, alignment: 'left', className: mergeClassNames(column.className, tableActionsCellClassName) }
    : column);
}

export function useColumns<RecordType extends Record>({
  providedColumns,
  unitName,
  removeLabel,
  onEdit,
  onRemove,
  editIcon,
  canRemove,
  isSelectable = false,
}: Props<RecordType>) {
  const { css } = useStyles();

  const columns = useMemo(() => {
    const visibleColumns = (isSelectable ? [selectColumn as TableColumn<RecordType>] : []).concat(providedColumns.filter(({ isVisible }) => isVisible !== false));
    const enhancedColumns = withTableActionsColumnStyles(visibleColumns, css.tableActionsCell);
    const hasActionsColumn = visibleColumns.some(column => column.id === TABLE_ACTIONS_COLUMN_ID);
    const finalColumns = hasActionsColumn
      ? enhancedColumns
      : enhancedColumns.concat(...addActionColumn({ css, removeLabel, unitName, onEdit, onRemove, editIcon, canRemove }));
    // `renderValue` closures legitimately change each render; register each so prop-comparison never warns
    // about them, regardless of which component compares them or in what traversal order.
    finalColumns.forEach(({ renderValue }) => { if (renderValue != null) markDynamicFunction(renderValue); });
    return finalColumns;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only css.tableActionsCell is read from css, and the css object itself may be a new reference each render
  }, [providedColumns, css.tableActionsCell, removeLabel, unitName, onEdit, onRemove, editIcon, canRemove, isSelectable]);

  return {
    columns,
  };
}
