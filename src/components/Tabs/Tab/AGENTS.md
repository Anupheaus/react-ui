# Tab (internal registration components)

The internal components that implement the `Tab` registration-and-rendering pattern used by `Tabs`. Do not import from this directory directly — use `useTabs()` from the parent module.

## Overview

`Tab` uses a declarative JSX registration pattern: the `<Tab>` element is written as a child of `<Tabs>`, but it **renders nothing** — it exists solely to register its `label`, `children`, and layout props with `TabsContext`. `Tabs` then reads the registered data and renders the actual tab buttons and content panels itself. This keeps the consumer API clean (JSX children) while giving `Tabs` full control over the DOM structure.

## Contents

- `Tab.tsx` — the `<Tab>` component. On mount, calls `upsertTab` via `TabsContext` to register its props (label, children, className, ordinalPosition, etc.). **Returns `null`** — it produces no DOM output. On unmount, calls `removeTab` to deregister. Re-registers whenever `children`, `label`, its colours, `ordinalPosition`, `testId` or `className` change.
- `TabButton.tsx` — renders the clickable tab button in the button bar. Receives `orientation` to apply either a bottom-strip (horizontal) or right-strip (vertical) active indicator. Not rendered by `Tab` — rendered by `Tabs` from the registered data.
- `TabContent.tsx` — renders the tab content panel. Hidden when not active; applies left/right slide (horizontal) or up/down slide (vertical) CSS transitions. The tab and the `tabs-content` area that holds the tabs use `overflow: clip`, not `hidden` (sc-1935): a hidden box is still a scroll container, so focus inside a tab (a drop-down opening, tabbing) made the browser scroll it sideways by the slide offset, shifting the tab and showing its neighbour. `Tabs` also puts `tabs-content` straight back to 0,0 on any scroll, for a browser without `clip`. Not rendered by `Tab` — rendered by `Tabs` from the registered data.
- `index.ts` — re-exports `TabComponent` as `Tab`, and exports `TabProps`, `TabButtonProps`, `TabContentProps`.

## Decision rationale

**Why does `Tab` return `null`?**

The registration pattern decouples the *declaration* of a tab from its *rendering*. If `Tab` rendered its own button and content, `Tabs` would have no way to control the tab bar layout (e.g. animated indicator, orientation, `alwaysShowTabs` logic) without complex ref-based coordination. By having `Tab` register data into context and `Tabs` render everything, the rendering logic is centralised in one place.

This also means `ordinalPosition` works naturally — `Tabs` sorts the registered tabs before rendering, which would be impossible if each `Tab` rendered itself at its own DOM position.

## Ambiguities and gotchas

- **`<Tab>` renders `null`** — if you inspect the DOM, you will not find a `tab` element corresponding to `<Tab>`. The rendered output (button + content panel) comes from `Tabs`, not from `Tab`.
- **`Tab` must be a direct child of `Tabs`** — `Tab` reads `TabsContext` and throws `'Tab must be a child of Tabs'` if the context is not valid (`isValid === false`). Wrapping `Tab` in an intermediate component that does not forward the context will cause this error.
- **Children are re-registered on every change** — `Tab` calls `upsertTab` in a `useLayoutEffect` that depends on `children` and the button and content props. If `children` is an inline JSX expression that creates a new reference on every render, `upsertTab` will fire on every parent render. Memoising the children passed to `Tab` prevents unnecessary re-registrations.
- **`ordinalPosition` overrides DOM order** — the tabs are sorted by `ordinalPosition` (if provided) before rendering. A tab declared third in JSX order with `ordinalPosition={0}` will render first. If `ordinalPosition` is not set, insertion order is preserved.
- **`tab-content-inner` defaults to `minWidth={0}`** — the content wrapper sets `min-width: 0` so a child that manages its own horizontal overflow (a `Table` with resizable columns, a horizontal board) can shrink to the tab width and let its own scroller take the overflow, instead of forcing the whole tab — and its ancestors — wider. It is applied as a `contentProps.minWidth ?? 0` default, so a tab that genuinely wants to push wider can override it with `minWidth` (via the `Tab` props, forwarded as `contentProps`) — while a `minWidth={undefined}` still falls back to `0`.

## Related

- [../AGENTS.md](../AGENTS.md) — parent Tabs component: `useTabs` hook, `Tabs` component, full architecture description

---

[← Back to Tabs](../AGENTS.md)
