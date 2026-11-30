import type { PropsWithChildren, ReactNode } from 'react';
import { createContext, useContext } from 'react';
import { createComponent } from '../Component';
import type { ListItemEvent } from '../../models';

interface InternalListContextProps<T = void> {
  deleteTooltip?: ReactNode;
  onDelete?(event: ListItemEvent<T>): void;
  onSelectChange(event: ListItemEvent<T>, isSelected: boolean): void;
  onActiveChange(event: ListItemEvent<T>, isActive: boolean): void;
}

const InternalListItemContext = createContext<InternalListContextProps<unknown>>({
  onSelectChange: () => void 0,
  onActiveChange: () => void 0,
});

export const InternalListContextProvider = createComponent('InternalListContextProvider', function <T>({ children, ...props }: PropsWithChildren<InternalListContextProps<T>>) {
  return (
    <InternalListItemContext.Provider value={props}>
      {children}
    </InternalListItemContext.Provider>
  );
});

export function useInternalListContext<T = void>(): InternalListContextProps<T> {
  return useContext(InternalListItemContext);
}
interface InternalListItemSelection {
  /** Whether the list lets its items be selected. */
  isSelectable: boolean;
  isSelected: boolean;
  /** Selects the item, or clears it once selected, exactly as clicking the item's checkbox does. */
  toggle(): void;
}

const ItemSelectionContext = createContext<InternalListItemSelection>({ isSelectable: false, isSelected: false, toggle: () => void 0 });

/**
 * Provided around an item drawn by its own `renderItem`, which the list does not wrap in its checkbox: that renderer (a
 * table row, say) reads its selection here and draws its own checkbox.
 */
export const InternalListItemSelectionProvider = ItemSelectionContext.Provider;

/** The selection of the list item this renders inside; see {@link InternalListItemSelectionProvider}. */
export function useInternalListItemSelection(): InternalListItemSelection {
  return useContext(ItemSelectionContext);
}
