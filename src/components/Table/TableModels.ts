import type { ReactNode } from 'react';
import type { TableCellValue } from './TableCellValue';
import type { DataFilterValueTypes, Record } from '@anupheaus/common';
import type { ListOnRequest } from '../List';
import type { UseDataResponse } from '../../extensions';
import type { ReactListItem } from '../../models';

export interface TableColumnCommonProps {
  id: string;
  field: string;
  type?: DataFilterValueTypes;
  label: ReactNode;
  alignment?: 'left' | 'center' | 'right';
  width?: string | number;
  isResizable?: boolean;
  isVisible?: boolean;
  className?: string;
}

/** Persisted table preferences. Sorting and filtering will be added here later. */
export interface TableSettings {
  columnWidths?: { [columnId: string]: number };
}

export interface TableRenderValueProps<T extends Record = Record> extends TableColumnCommonProps {
  columnIndex: number;
  rowIndex: number;
  record: T | undefined;
  CellValue: typeof TableCellValue;
}

export interface TableColumn<T extends Record = Record> extends TableColumnCommonProps {
  renderValue?(props: TableRenderValueProps<T>): ReactNode;
}

/**
 * A record that heads a group: `label` is shown across the table, with `subItems` as rows below it. The response's
 * `total` and the pagination count top-level records, so a group counts as one.
 */
export interface TableGroupRecord<T extends Record = Record> extends Record {
  label: ReactNode;
  subItems: T[];
}

type ChangeItemsToRecords<Func extends (response: UseDataResponse<never>) => void> = Func extends (response: UseDataResponse<ReactListItem<infer T>>) => void
  ? (response: Omit<UseDataResponse<T>, 'items'> & { records: (T | TableGroupRecord<Extract<T, Record>>)[]; }) => void : never;

export type TableOnRequest<T extends Record = Record> = (request: Parameters<ListOnRequest<T>>[0], response: ChangeItemsToRecords<Parameters<ListOnRequest<T>>[1]>) => Promise<void>;
