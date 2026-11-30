import { List } from '../List';
import { createComponent } from '../Component';
import type { ListItemEvent, ReactListItem } from '../../models';
import type { ComponentProps, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { useMemo } from 'react';
import { useSimpleListItemDialog } from './SimpleListItemDialog';
import { useBound } from '../../hooks';
import { is } from '@anupheaus/common';

interface Props<T = void> extends Omit<ComponentProps<typeof List<T>>, 'items' | 'value' | 'onChange'> {
  value?: ReactListItem<T>[];
  allowAdd?: boolean;
  allowDelete?: boolean;
  textFieldLabel?: ReactNode;
  onChange?(value: ReactListItem<T>[]): void;
}


export const SimpleList = createComponent('SimpleList', function <T = void>({
  allowAdd = true,
  allowDelete = true,
  textFieldLabel,
  value,
  onChange,
  onDelete,
  ...props
}: Props<T>) {
  const items = useMemo(() => value ?? [], [value]);
  const { openSimpleListItemDialog } = useSimpleListItemDialog();

  const addNewItem = useBound(async (event: MouseEvent | KeyboardEvent) => {
    if (props.onAdd != null) return await props.onAdd(event);
    const item = await openSimpleListItemDialog(undefined, allowDelete, textFieldLabel);
    if (item == null) return;
    onChange?.([...items, item as ReactListItem<T>]);
  });

  // Driven by the row's delete control, not List's onItemsChange: that reports the rows loaded so far (a window of the
  // array, re-sent whenever value changes), so echoing it to onChange would truncate the value and loop on a controlled parent.
  const deleteItem = useBound((event: ListItemEvent<T>) => {
    const { id } = event;
    onDelete?.(event);
    onChange?.(items.filter(item => item.id !== id));
  });

  return (
    <>
      <List
        {...props}
        items={items}
        onDelete={allowDelete ? deleteItem : onDelete}
        onAdd={is.function(props.onAdd) ? props.onAdd : (allowAdd ? addNewItem : undefined)}
      />
    </>
  );
});
