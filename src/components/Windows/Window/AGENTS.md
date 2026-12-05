# Window (internal rendering layer)

The internal components and hooks that render a single open window instance. This directory is consumed exclusively by `Windows/WindowRenderer.tsx` — do not use these directly from application code.

## Overview

When `WindowsManager` decides to render an open window, it passes control to `WindowRenderer`, which mounts `<Window>`. Everything in this directory handles what happens inside that mounted element: sizing, dragging, focus, open/close animation, validation gating, and form-dirty checking. The public API (`createWindow`, `useWindow`) lives one level up in `src/components/Windows/`.

## Contents

### Core component
- `Window.tsx` — the draggable, resizable window shell. Renders the header slot (the consumer's `WindowHeader` or a default one) with the close/maximize/restore buttons, a `UIState` loading overlay, validation, a `FormObserver`, and the `children` content area. Connects all sub-hooks.

### Header
- `WindowHeader.tsx` — the window's titlebar, exposed to definitions as `Header` (see [Customising the header](../AGENTS.md#5-customising-the-header)). Reads the Window's title, icon, drag props and buttons from `WindowHeaderContext`, which is also provided (with no buttons or drag props) by the Wizard's `WizardInlineShell` — see [Wizard/AGENTS.md](../../Wizard/AGENTS.md#4-customise-the-header). Its titlebar wraps when crowded (`wrapWhenCrowded`, see [Titlebar](../../Titlebar/AGENTS.md)): on a phone-width window the title and the close button stay on the first row and header actions go on a row below.
- `splitWindowHeader.ts` — separates a `WindowHeader` from `Window`'s children (looking through fragments) so `Window` can render it in the header slot. Returns the original children untouched when there is no header. Also used by `Wizard`, which lifts the Header out before laying out its steps.

### Content and actions
- `WindowContent.tsx` — wraps children in a `Scroller` unless `disableScrolling` is set via `WindowContext`. The no-scroll path allows the window height to be driven by content measurement rather than the ResizeObserver path.
- `useFitWindowToContent.ts` / `fitWindowToContent.ts` — with `fitToContent` (Dialogs set it by default), once the window has sized itself it watches its content scroller and grows the window by however much the content overflows, up to its host's size, and gives that growth back when the content gets shorter (only what it grew by, never below the opened height, so a window whose content fills it is never shrunk), re-centred; it never gets narrower. It stops for good once the user resizes the window. Off while maximised, on mobile (a bottom sheet already fits its content) and with `disableScrolling`.
- `WindowAction.tsx` — a single action button rendered in the window's bottom action bar. Reads `WindowRenderContext` to expose `close()` to the action.
- `../WindowResizer.tsx` — the resize handles. A drag stops at the window's minimum size (read from its computed `min-width` / `min-height`) as well as at the host's edges, so the top and left handles never slide the window once it cannot get smaller.
- `WindowActions.tsx` — the bottom action bar container. Renders a `Flex` row of `WindowAction` children above the window content.
- `WindowOkAction.tsx` — a pre-built "OK" action that validates the window contents before closing.

### State and lifecycle hooks
- `useWindowState.ts` — bridges component state with `WindowsManager`. Initialises from `manager.get(id)`, subscribes to external state changes (manager broadcast), and mirrors local state back via `manager.updateStateWithoutNotifications`. Returns `[state, setState]`.
- `useWindowEvents.ts` — manages the open/close animation lifecycle. Drives the `is-visible` CSS class and calls `onClosing`/`onClosed` callbacks at the right moments. Returns `{ isVisible }`.
- `useWindowDimensions.ts` — the window sizing and preparation phase. During preparation (`preparing` → `prepared` CSS classes), measures content width/height and applies them as inline styles, then keeps the window inside its host (`keepWindowInsideHost`). It also tracks the host's size (on mount and browser resize) to cap `minWidth` / `minHeight` at it. After preparation, dimensions change via user resize, via fit-to-content, and when the host shrinks: a window that no longer fits is brought back on screen with `keepWindowInsideHost` (moved, and made smaller only if it must be), while one that still fits is not touched; maximised windows and phone bottom sheets (`isPlacedByHost`) are left alone. Returns `{ style, preparationClassName, allowIsMaximized }`.
- `keepWindowInsideHost.ts` — pure placement rules: `keepWindowInsideHost(placement, host)` caps a window's px size at the host's and moves it so it is wholly inside (title bar and bottom buttons visible); `capMinSizeToHost(min, available)` caps a minimum size. String (CSS) values and an unmeasured (0 × 0) host are left alone, but a window with a CSS size is still moved inside by the size it is drawn at (`placement.drawn`): a '75%' window held at its min-width, remembered on a wider screen, otherwise reopened partly off the right edge (Vision sc-3365). `useWindowDimensions` passes the drawn size and, in a laid-out host, waits for it before finishing a CSS-sized window's placement.

### Validation
- `WindowValidationContext.tsx` — provides a `WindowValidationProvider` that bridges `useValidation` (from `ValidationProvider`) into the window. Exposes `onCheckIsValid` so `WindowOkAction` can gate close on validation passing.

## Architecture

```
Window
├── WindowHeaderContext.Provider (title, icon, drag props, buttons)
│   └── WindowHeader → Titlebar (consumer's Header hoisted from children, or a default one)
├── UIState (isLoading overlay)
│   ├── WindowValidationProvider
│   │   └── FormObserver (dirty tracking via useFormObserver)
│   │       └── ValidateSection
│   │           └── WindowContext.Provider (disableScrolling)
│   │               └── children (e.g. WindowContent + WindowActions)
│   └── WindowResizer (drag handles on all 4 edges)
```

## Decision rationale

**The preparation phase (`preparing` → `prepared` → visible)**

Windows need to know their own dimensions before they become visible so they can be positioned correctly (centred, or at `initialPosition`). The preparation sequence:
1. Mount with `preparing` class — `transitionProperty: none`, opacity 0, scale 1. The window is invisible but in the layout.
2. Measure content width/height from the `contentWrapperRef`.
3. Apply measured dimensions as inline `style`. Switch to `prepared` class — opacity 0, scale 0.7.
4. On the next frame, remove `preparationClassName`. CSS transitions kick in: opacity 1, scale 1 → the window "pops in".

This avoids a flash of incorrectly sized/positioned content.

**The header is hoisted out of `children` rather than rendered where it is declared**

`Window` always renders exactly one `WindowHeader`, so there is a single code path for the titlebar whether or not the consumer customises it. Hoisting keeps it above the content and outside the `UIState` loading overlay and validation/form wrappers, regardless of declaration order. `WindowHeaderContext` is provided only around the header slot, which is how a wrongly nested `Header` detects that it was not hoisted and throws.

**`FormObserver` is embedded in every window**

`Window` calls `useFormObserver()` and wraps its content in the returned `<FormObserver>`. This means any `<Form>` rendered inside a window automatically reports its dirty state to the window. When the user clicks close, `closeWindow` calls `getIsDirty()` — if dirty, it blocks the close and shows an error notification instead of letting the user lose unsaved changes.

## Ambiguities and gotchas

- **`disableScrolling` is read from `WindowContext`, not a prop on `WindowContent`** — setting it on `Window` propagates to `WindowContent` via context. Do not pass it directly to `WindowContent`.
- **`allowIsMaximized`** is a separate flag from `isMaximized`. It is `false` during the preparation phase to prevent the maximize animation from firing before the window is sized. The `useLayoutEffect` that syncs `isMaximized` only fires when `allowIsMaximized` is `true`.
- **`WindowAction` reads `WindowRenderContext`** — this means it only works when rendered inside a window created with `createWindow`. Rendering it outside a window will throw (context will be the default empty value).
- **`useWindowState` calls `manager.updateStateWithoutNotifications` on every state change** — this pushes state back to the manager without triggering a re-render cascade. Do not replace this with `manager.setState` (the notifying variant) as it will cause an infinite loop.
- **Mobile bottom-sheet safe area** — in mobile mode (`.is-mobile`, sheet anchored `bottom: 0`), `window-content-wrapper` is padded by the OS `env(safe-area-inset-*)` so the sheet's content (and bottom action bar) clears the on-screen navigation buttons / gesture bar and any landscape side cut-outs, while the sheet *background* still fills to the physical screen edge. The insets are `0` on platforms that don't expose them (and require the host page's viewport to use `viewport-fit=cover`), so this is inert on desktop.

## Related

- [../AGENTS.md](../AGENTS.md) — parent Windows component: public API (`createWindow`, `useWindow`), manager, persistence
- [../../Form/AGENTS.md](../../Form/AGENTS.md) — `useFormObserver` used by `Window` to block close when a child form is dirty
- [../../providers/ValidationProvider/AGENTS.md](../../../providers/ValidationProvider/AGENTS.md) — `useValidation` integrated via `WindowValidationContext`

---

[← Back to Windows](../AGENTS.md)
