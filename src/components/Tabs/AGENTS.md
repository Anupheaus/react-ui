# Tabs

A tabbed panel system that separates content into labelled sections. The `useTabs` hook provides bound `Tabs` and `Tab` components with shared state, plus a `selectTab` helper for programmatic navigation.

## Usage

```tsx
import { useTabs } from '@anupheaus/react-ui';

function MyComponent() {
  const { Tabs, Tab, selectTab, selectedTabIndex } = useTabs();

  return (
    <Tabs>
      <Tab label="First">Content for the first tab</Tab>
      <Tab label="Second">Content for the second tab</Tab>
      <Tab label="Third">Content for the third tab</Tab>
    </Tabs>
  );
}
```

## Tabs Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `children` | `ReactNode` | Yes | `Tab` components to render |
| `className` | `string` | No | Additional CSS class for the container |
| `alwaysShowTabs` | `boolean` | No | Show the tab button bar even when there is only one tab or all tabs lack labels (default: `false`) |
| `orientation` | `'horizontal' \| 'vertical'` | No | Layout direction: `'horizontal'` places tabs above content (default); `'vertical'` places tabs on the left with up/down slide animation |
| `variant` | `'tabs' \| 'navigation'` | No | `'tabs'` (default) is a standard tab strip. `'navigation'` renders a mobile-style nav bar — equal-width icon-over-label buttons; the strip sits at the **bottom** for `horizontal` orientation or as a **left rail** for `vertical`. Pair each `Tab` with an `icon`. A bottom bar keeps toasts above it (`useKeepNotificationsAbove`, see [Notifications](../Notifications/AGENTS.md)). |
| `onChange` | `(index: number) => void` | No | Called when the active tab changes |

## Tab Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `children` | `ReactNode` | Yes | Content to display when this tab is active |
| `label` | `ReactNode` | No | Label shown in the tab button bar |
| `icon` | `ReactNode` | No | Icon for the tab button. In the `navigation` variant it is shown above the label |
| `className` | `string` | No | Additional CSS class applied to the tab content area |
| `backgroundColor` | `string` | No | Overrides the tab button's background colour (transparent by default), for tabs whose colour carries meaning. Hovering darkens it; the active underline is unchanged |
| `textColor` | `string` | No | Overrides the tab button's text colour, so it stays readable on `backgroundColor` |
| `ordinalPosition` | `number` | No | Override the display order of this tab |
| `testId` | `string` | No | Test ID forwarded to the tab button |
| `noPadding` | `boolean` | No | Remove default content padding |
| `disableScroller` | `boolean` | No | Omit the default `Scroller` that `TabContent` wraps around this tab's children (default: `false`) |
| `lazy` | `boolean` | No | Render the children only once the tab is first shown, and keep them after (default: `false`, every tab renders while hidden). For costly content such as a table; not for fields a hidden tab must contribute, such as ones its window validates before saving |
| `isVertical` | `boolean` | No | Stack content vertically (passed to the inner `Flex`) |
| `alignCentrally` | `boolean` | No | Centre-align content |
| `align` | `FlexProps['align']` | No | Horizontal alignment of content |
| `valign` | `FlexProps['valign']` | No | Vertical alignment of content |
| `gap` | `FlexProps['gap']` | No | Gap between child elements |
| `padding` | `FlexProps['padding']` | No | Padding for the content area |
| `maxHeight` | `FlexProps['maxHeight']` | No | Constrain tab content height (e.g. `true` to fill the tab panel so inner components like `Table` can scroll) |

## useTabs return value

| Property | Type | Description |
|----------|------|-------------|
| `Tabs` | Component | The container component — renders the tab bar and content area |
| `Tab` | Component | Individual tab — must be a direct child of `Tabs` |
| `selectTab` | `(index: number \| ((current: number) => number)) => void` | Programmatically switch the active tab |
| `selectedTabIndex` | `number` | Currently active tab index (reactive) |

## Architecture

The system uses a context-based registration pattern:

- **`Tabs.tsx`** — renders a hidden `TabsContext.Provider` that collects `Tab` registrations, then renders the tab button bar and content panels from the collected data.
- **`Tab/Tab.tsx`** — registers itself with `TabsContext` via `useLayoutEffect` and returns `null`; its content is lifted into the parent.
- A horizontal tab strip **wraps** onto another row when its tabs outgrow the width — never clipped off the edge — and the tabs take the width they are given, so a window's content never runs past its right edge.
- **`Tab/TabButton.tsx`** — renders the clickable tab button in the button bar; accepts `orientation` to apply horizontal (bottom-strip) or vertical (right-strip) active indicator styles.
- **`TabContent.tsx`** — renders the tab content panel (hidden when not active); accepts `orientation` to switch between left/right and up/down slide transitions. Wraps content in `Scroller` unless `disableScroller` is set on `Tab` or `Tabs`.
- **`TabsContext.ts`** — React context that carries `upsertTab` / `removeTab` callbacks.
- **`useTabs.tsx`** — creates a shared `DistributedState<number>` and binds it to both `Tabs` and `Tab` components, exposing `selectTab` and `selectedTabIndex`.

## Decision rationale

**Why `useTabs` returns bound components rather than accepting them as props**

`Tabs` and `Tab` must share a `DistributedState<number>` instance to coordinate which tab is active. Returning both components from a single hook call is the cleanest way to guarantee they share the same state instance — no context lookup, no prop-threading, no possibility of accidentally mixing components from different `useTabs` calls.

**Why `Tab` renders null**

`Tab` exists solely as a declarative way to register content with `Tabs`. If `Tab` rendered its own button and panel, `Tabs` would have no way to own the tab bar layout (animated indicator, orientation, `alwaysShowTabs` logic) without complex ref-based coordination. Having `Tab` register data via context and `Tabs` render everything centralises the rendering logic in one place and makes `ordinalPosition` sorting trivially implementable.

## Ambiguities and gotchas

- **`<Tab>` produces no DOM output** — if you inspect the rendered DOM, you will not find an element corresponding to `<Tab>`. The rendered output (button + content panel) comes from `<Tabs>`, not from `<Tab>`.
- **`Tab` must be a direct child of `Tabs`** — `Tab` reads `TabsContext` and throws `'Tab must be a child of Tabs'` if the context is absent. Wrapping `Tab` in an intermediate element that does not forward context will cause this error.
- **`alwaysShowTabs` defaults to `false`** — if there is only one tab, or all tabs have no `label`, the tab bar is hidden by default. Pass `alwaysShowTabs` to override.
- **`ordinalPosition` overrides JSX order** — tabs are sorted by `ordinalPosition` before rendering. A tab declared third in JSX with `ordinalPosition={0}` renders first. Tabs without `ordinalPosition` keep their insertion order.

## Related

- [Tab/AGENTS.md](./Tab/AGENTS.md) — internal registration components: `Tab` (null-render, registers via `TabsContext`), `TabButton` (clickable tab in the button bar), `TabContent` (content panel with slide transitions)

---

[← Back to Components](../AGENTS.md)
