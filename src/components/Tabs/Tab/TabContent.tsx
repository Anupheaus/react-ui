import type { ReactNode } from 'react';
import { useState } from 'react';
import type { DistributedState } from '../../../hooks';
import { useBatchUpdates, useDistributedState } from '../../../hooks';
import { createComponent } from '../../Component';
import { createStyles } from '../../../theme';
import { Flex, type FlexProps } from '../../Flex';
import { Scroller } from '../../Scroller';

const SLIDE_OFFSET_PX = 50;

const useStyles = createStyles(({ windows: { content: { active: contentActive } } }) => ({
  tab: {
    gridRow: '1 / 1',
    gridColumn: '1 / 1',
    opacity: 0,
    transitionDuration: '400ms',
    transitionTimingFunction: 'ease',
    // Clipped, not hidden, so focus inside never scrolls the tab itself (see `tabsContent` in Tabs.tsx).
    overflow: 'clip',
    // `hidden` also let a flex or grid item shrink below its content (its automatic minimum size is 0); `clip` does not, so say so.
    minWidth: 0,
    minHeight: 0,
    pointerEvents: 'none',
    zIndex: -1,

    '&.is-visible': {
      opacity: 1,
      pointerEvents: 'all',
      zIndex: 0,
    },

    '&.slide-left': {
      marginLeft: -SLIDE_OFFSET_PX,
      marginRight: SLIDE_OFFSET_PX,
    },

    '&.slide-right': {
      marginLeft: SLIDE_OFFSET_PX,
      marginRight: -SLIDE_OFFSET_PX,
    },

    '&.slide-up': {
      marginTop: -SLIDE_OFFSET_PX,
      marginBottom: SLIDE_OFFSET_PX,
    },

    '&.slide-down': {
      marginTop: SLIDE_OFFSET_PX,
      marginBottom: -SLIDE_OFFSET_PX,
    },
  },
  tabHorizontal: {
    transitionProperty: 'opacity, margin-left, margin-right',
  },
  tabVertical: {
    transitionProperty: 'opacity, margin-top, margin-bottom',
  },
  tabContent: {
    padding: contentActive.padding,

    '&.no-padding': {
      padding: 0,
    },
  },
}));

interface Props {
  className?: string;
  tabIndex: number;
  state: DistributedState<number>;
  children: ReactNode;
  noPadding?: boolean;
  disableScroller?: boolean;
  /** Renders the children only once the tab has first been shown (see `Tab`'s `lazy`). */
  lazy?: boolean;
  contentProps?: FlexProps;
  orientation: 'horizontal' | 'vertical';
}

export const TabContent = createComponent('Tab', ({
  className,
  tabIndex,
  state,
  children,
  noPadding = false,
  disableScroller = false,
  lazy = false,
  contentProps,
  orientation,
}: Props) => {
  const { onChange, get } = useDistributedState(state);
  const { css, join } = useStyles();
  const [isFocused, setIsFocused] = useState(get() === tabIndex);
  const [hasBeenShown, setHasBeenShown] = useState(isFocused);
  const [direction, setDirection] = useState(orientation === 'vertical' ? 'down' : 'right');
  const batchUpdate = useBatchUpdates();

  onChange(newIndex => batchUpdate(() => {
    if (orientation === 'vertical') {
      setDirection(newIndex > tabIndex ? 'up' : 'down');
    } else {
      setDirection(newIndex > tabIndex ? 'left' : 'right');
    }
    setIsFocused(newIndex === tabIndex);
    if (newIndex === tabIndex) setHasBeenShown(true);
  }));

  // Default the content wrapper to min-width:0 so a child that manages its own horizontal overflow
  // (a Table with resizable columns, a horizontal board) can shrink to the tab width and let its own
  // scroller take the overflow, rather than forcing the tab — and its ancestors — wider. Resolved via
  // `?? 0` so a caller can still opt out with an explicit minWidth without an undefined clobbering it.
  const { minWidth: contentMinWidth, ...restContentProps } = contentProps ?? {};
  const content = (
    <Flex tagName="tab-content-inner" isVertical minWidth={contentMinWidth ?? 0} className={join(css.tabContent, noPadding && 'no-padding', className)} {...restContentProps}>
      {!lazy || isFocused || hasBeenShown ? children : null}
    </Flex>
  );

  return (
    <Flex tagName="tab" className={join(css.tab, orientation === 'vertical' ? css.tabVertical : css.tabHorizontal, !isFocused && `slide-${direction}`, isFocused && 'is-visible')}>
      {disableScroller ? content : <Scroller fullHeight>{content}</Scroller>}
    </Flex>
  );
});