# Dialogs Component

## Overview

The Dialogs component renders modal dialogs. It uses the same window infrastructure as Windows but with dialog-specific styling and behavior (e.g., overlay, blur). Each `useDialog` hook instance manages a single dialog instance.

## Accessibility

Every dialog (made with `createDialog`, `useDialog` or `Dialog` directly) is a modal dialog: `role="dialog"`, `aria-modal="true"`, named (`aria-labelledby`) by its title. When it opens, focus moves to its first control (unless a control inside has already taken it); Tab and Shift+Tab cycle through the dialog's own controls only; closing returns focus to the control that opened it. This comes from `Window`'s `isModal` prop (`Windows/Window/useModalWindow.ts`), which `Dialog` always sets; a plain `Window` is unchanged.

## Usage

### 1. Mount the Dialogs component

```tsx
<Dialogs />
```

Or with optional blur effect when dialogs are open:

```tsx
<Dialogs shouldBlurBackground />
```

### 2. Define dialogs with createDialog

```tsx
const MyDialog = createDialog('MyDialog', ({ Dialog, Content, Actions, OkButton, close }) => (message: string) => (
  <Dialog title="My Dialog">
    <Content>{message}</Content>
    <Actions>
      <OkButton />
    </Actions>
  </Dialog>
));
```

Dialog definitions also receive `Header` to customise the dialog's titlebar — see [Customising the header](../Windows/AGENTS.md#5-customising-the-header).

### 3. Open dialogs with useDialog

Dialogs use a **single instance per hook**—the id is derived from the hook. Call `open(args)` with only the dialog args:

```tsx
const { openMyDialog, closeMyDialog } = useDialog(MyDialog);
const result = await openMyDialog('Hello!');
// result is the value passed to close() when the dialog closes
```

### 4. Confirmation dialogs

Use `useConfirmationDialog` for yes/no confirmations:

```tsx
const { openConfirmationDialog } = useConfirmationDialog();
const confirmed = await openConfirmationDialog('Delete item?', 'This cannot be undone.');
// A third argument styles it and words the buttons: { type: 'warning' | 'error', yesLabel, noLabel, defaultButton: 'yes' | 'no' }
if (confirmed) {
  // user clicked Yes
}
```

## Props

| Prop | Type | Description |
|------|------|-------------|
| `id` | `string` | Manager id. Defaults to `dialogs-default`. |
| `className` | `string` | CSS class for the container. |
| `shouldBlurBackground` | `boolean` | When true, blurs background content when dialogs are open. Default: `false`. |
| `children` | `ReactNode` | Content rendered behind the dialog overlay. |

## Notes

- Dialogs **do not persist**—there is no `localStorageKey` prop.
- Dialogs must be used within a mounted `<Dialogs>` component.
- `createDialog` returns a dialog-only definition; use `useDialog` (not `useWindow`) with it.
- The `close` method returns a promise that resolves with the value passed to `close()` when the dialog is dismissed.

---

[← Back to Components](../AGENTS.md)

## Content that grows

A dialog grows with its content: when fields appear after it has opened (a choice adds them), it grows to show them, up to the size of the screen, and scrolls only beyond that; when they go again it shrinks back, never below the size it opened at (`Window`'s `fitToContent`, on for every `Dialog`). A resizable dialog (`allowResize`) does not fit to its content (its size is the user's), and no dialog is fitted again once the user has resized it; it only ever gives back height it grew by, so a dialog whose list fills it is never shrunk. Pass `disableFitToContent` to keep the size it opened at (or `false` to fit a resizable one). See the "Content that grows after opening" story.
