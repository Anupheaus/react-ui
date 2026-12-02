# SplitButton

A button joined to a drop-down arrow. The main button always runs one fixed action; the arrow opens a list of actions under the control. Choosing one runs it without changing the main button. Given a `label`, it is a single button that only opens the list (a "More actions" menu).

## Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `items` | `ReactListItem<T>[]` | Yes | The actions in the drop-down. Each may have its own `onClick`. |
| `defaultItemId` | `string` | No | Item the main button shows and runs. Defaults to the first item. |
| `label` | `ReactNode` | No | Renders a single menu button with this content instead of a split button. |
| `onClick` | `(event: ListItemClickEvent<T>) => PromiseMaybe<void>` | No | Called with the item that was run, from the main button or the list, after the item's `onClick`. |
| `variant` | `'default' \| 'bordered' \| 'hover'` | No | As [Button](../Button/AGENTS.md). |
| `size` | `'default' \| 'small' \| 'large'` | No | As [Button](../Button/AGENTS.md). |
| `className` | `string` | No | Class for the outer `<split-button>` element. |
| `testId` | `string` | No | `data-testid` on the outer element. |

## Usage

```tsx
import { SplitButton } from '@anupheaus/react-ui';

const items = useMemo<ReactListItem[]>(() => [
  { id: 'assess', text: 'Book an assess visit', onClick: bookAssessVisit },
  { id: 'repair', text: 'Book a repair visit', onClick: bookRepairVisit },
], [bookAssessVisit, bookRepairVisit]);

<SplitButton items={items} defaultItemId="repair" />

<SplitButton items={items} label="More actions" variant="bordered" />
```

## Behaviour

- The drop-down is an `InternalList` in a popover, aligned under the control and at least as wide as it.
- Actions are listed in the order of `items` (not alphabetically, as a plain list would), unless an item sets its own `ordinal`.
- When run from the main button, a Promise returned by `onClick` (the component's, not the item's) shows the Button's busy border until it settles. Actions chosen from the list show no busy state.
- A disabled (`isDisabled`) default item makes the main button read-only; the arrow still opens the list.
- Read-only and loading UI states apply to both halves, as on `Button`.
- The arrow's accessible name is "More options".

---

[← Back to Components](../AGENTS.md)
