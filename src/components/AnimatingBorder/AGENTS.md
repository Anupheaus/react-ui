# AnimatingBorder

An absolutely-positioned busy border: a comet (a solid, softly glowing core inside a fainter halo that reaches further ahead than behind) travels at constant speed around the edge of its parent, over a faint track. It is drawn in the parent's text colour (`currentColor`) with 6px corners; override `& rect { rx }` through `className` to match other corners. Used by `Button` while its action runs and by `Skeleton useAnimatedBorder`. Place it as a child of a `position: relative` element.

## Props

| Prop | Type | Required | Description |
|------|------|----------|-------------|
| `isEnabled` | `boolean` | No | Show the animating border (default: `true`). When `false` the component renders nothing. |
| `className` | `string` | No | Additional CSS class names |

## Usage

```tsx
import { AnimatingBorder } from '@anupheaus/react-ui';

// The parent must be position: relative (Flex is by default)
<Flex style={{ position: 'relative', width: 200, height: 50 }}>
  <AnimatingBorder />
  <span>Content</span>
</Flex>

// Conditionally enabled
<Flex style={{ position: 'relative' }}>
  <AnimatingBorder isEnabled={isLoading} />
  <Content />
</Flex>
```

---

[← Back to Components](../AGENTS.md)
