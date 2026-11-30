import { createContext, useContext } from 'react';
import { createComponent } from '../Component';
import { Checkbox } from '../Checkbox';
import { Tooltip } from '../Tooltip';
import { useInternalListItemSelection } from '../InternalList/InternalListContext';

interface TableSelection {
  isAllSelected: boolean;
  toggleAll(): void;
}

/** What the header's checkbox shows and does; provided by a selectable `Table`. */
export const TableSelectionContext = createContext<TableSelection>({ isAllSelected: false, toggleAll: () => void 0 });

/** The header's checkbox: selects every record in the table, not just those drawn, or clears them all once they are. */
export const TableSelectAllCheckbox = createComponent('TableSelectAllCheckbox', () => {
  const { isAllSelected, toggleAll } = useContext(TableSelectionContext);
  return (
    <Tooltip content={isAllSelected ? 'Clear the selection' : 'Select all'}>
      <Checkbox assistiveHelp={false} value={isAllSelected} onChange={toggleAll} />
    </Tooltip>
  );
});

/** A row's checkbox, driven by the list item the row is drawn in (the list's own selection). */
export const TableRowSelectCheckbox = createComponent('TableRowSelectCheckbox', () => {
  const { isSelectable, isSelected, toggle } = useInternalListItemSelection();
  if (!isSelectable) return null;
  return <Checkbox assistiveHelp={false} value={isSelected} onChange={toggle} />;
});
