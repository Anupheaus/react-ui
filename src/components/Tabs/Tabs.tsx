import type { ReactNode, UIEvent } from 'react';
import { useMemo, useState } from 'react';
import type { DistributedState } from '../../hooks';
import { useBound, useDistributedState } from '../../hooks';
import { createStyles } from '../../theme';
import { createComponent } from '../Component';
import { Flex } from '../Flex';
import { Tag } from '../Tag';
import { useKeepNotificationsAbove } from '../Notifications';
import type { TabsContextProps, UpsertTabProps } from './TabsContext';
import { TabsContext } from './TabsContext';
import { TabButton, TabContent } from './Tab';
import { UIState } from '../../providers';

const useStyles = createStyles(({ tabs: { buttons } = {}, buttons: { default: { normal: { backgroundColor: activeButtonBackgroundColor } } } }) => {
  const stripColor = buttons?.stripColor ?? activeButtonBackgroundColor ?? 'rgba(0 0 0 / 5%)';
  const stripWidth = buttons?.stripWidth ?? 1;

  return {
    hidden: {
      display: 'none',
    },
    tabsButtons: {
      position: 'relative',
      borderBottomStyle: 'solid',
      borderBottomWidth: stripWidth,
      borderBottomColor: stripColor,
      // More tabs than fit the width wrap onto another row rather than being clipped off the edge, never squashed.
      minWidth: 0,
      flexShrink: 0,
      flexWrap: 'wrap',

      '&::before': {
        content: '""',
        position: 'absolute',
        inset: 0,
      },

      '&.is-hidden': {
        display: 'none',
      },
    },
    tabsButtonsVertical: {
      position: 'relative',
      borderRightStyle: 'solid',
      borderRightWidth: stripWidth,
      borderRightColor: stripColor,

      '&::before': {
        content: '""',
        position: 'absolute',
        inset: 0,
      },

      '&.is-hidden': {
        display: 'none',
      },
    },
    // Navigation variant: a mobile-style nav bar. Horizontal sits at the bottom with a top divider;
    // buttons are stretched to equal widths via `flex: 1` on each TabButton (see TabButton nav styles).
    tabsButtonsNav: {
      position: 'relative',
      borderTopStyle: 'solid',
      borderTopWidth: stripWidth,
      borderTopColor: stripColor,

      '&.is-hidden': {
        display: 'none',
      },
    },
    // The tabs take the width they are given rather than the width of their widest content (a strip of many tabs, a
    // wide table), so a window's content never runs past its right edge.
    tabs: {
      minWidth: 0,
    },
    tabsContent: {
      minWidth: 0,
      minHeight: 0,
      display: 'grid',
      position: 'relative',
      gridTemplateColumns: '1fr',
      flexGrow: 1,
      // `clip`, not `hidden`: a hidden box is still a scroll container, and the browser scrolls it sideways to reveal a control that
      // takes focus (opening a drop-down, tabbing) — by the 50px the neighbouring tab sits beside this one — which shifted the whole
      // tab and showed the neighbour at its edge. A clipped box cannot be scrolled at all.
      overflow: 'clip',
    },
  };
});

export type TabsVariant = 'tabs' | 'navigation';

export interface TabsProps {
  className?: string;
  children: ReactNode;
  alwaysShowTabs?: boolean;
  orientation?: 'horizontal' | 'vertical';
  /**
   * `'tabs'` (default) renders a standard tab strip above (or, when vertical, beside) the content.
   * `'navigation'` renders a mobile-style nav bar — icon-over-label buttons of equal width, at the
   * bottom for a horizontal orientation or as a left rail for a vertical one.
   */
  variant?: TabsVariant;
  onChange?(index: number): void;
}

interface Props extends TabsProps {
  state: DistributedState<number>;
}

export const TabsComponent = createComponent('Tabs', ({
  className,
  state,
  alwaysShowTabs = false,
  orientation = 'horizontal',
  variant = 'tabs',
  children,
  onChange: providedOnChange,
}: Props) => {
  const { css, join } = useStyles();
  const [tabs, setTabs] = useState<UpsertTabProps[]>([]);
  const { onChange } = useDistributedState(state);

  const isTabsHidden = (tabs.length <= 1 || tabs.every(({ label }) => label == null)) && !alwaysShowTabs;

  onChange(index => providedOnChange?.(index));

  const upsertTab = useBound((props: UpsertTabProps) => setTabs(innerTabs => {
    const newTabs = (() => {
      const existingIndex = innerTabs.findIndex(({ id }) => id === props.id);
      if (existingIndex === -1) return innerTabs.concat(props);
      const copyOfTabs = innerTabs.slice();
      copyOfTabs[existingIndex] = props;
      return copyOfTabs;
    })();
    return newTabs.orderBy(tab => tab.ordinalPosition ?? ((newTabs.indexOf(tab) + 1) * 1000));
  }));

  const removeTab = useBound((id: string) => setTabs(innerTabs => innerTabs.removeById(id)));

  const context = useMemo<TabsContextProps>(() => ({
    isValid: true,
    upsertTab,
    removeTab,
  }), [upsertTab, removeTab]);

  const renderedTabButtons = useMemo(() => tabs.map(({ id, label, icon, backgroundColor, textColor, testId }, index) => (
    <TabButton
      key={id}
      tabIndex={index}
      state={state}
      label={label}
      icon={icon}
      backgroundColor={backgroundColor}
      textColor={textColor}
      testId={testId}
      orientation={orientation}
      variant={variant}
    />
  )), [tabs, orientation, variant, state]);

  const renderedTabs = useMemo(() => tabs.map(({ id, className: tabContentClassName, children: tabContent, noPadding, disableScroller, lazy, contentProps }, index) => (
    <TabContent
      key={id}
      className={tabContentClassName}
      tabIndex={index}
      state={state}
      noPadding={noPadding}
      disableScroller={disableScroller}
      lazy={lazy}
      contentProps={contentProps}
      orientation={orientation}
    >{tabContent}</TabContent>
  )), [tabs, orientation, state]);

  // Navigation + horizontal renders as a bottom nav bar (strip after the content).
  const isBottomNav = variant === 'navigation' && orientation !== 'vertical';
  const buttonsClassName = variant === 'navigation'
    ? (orientation === 'vertical' ? css.tabsButtonsVertical : css.tabsButtonsNav)
    : (orientation === 'vertical' ? css.tabsButtonsVertical : css.tabsButtons);

  // A bottom navigation bar keeps toasts above it, so a toast never covers the app's navigation.
  const buttonsStripRef = useKeepNotificationsAbove<HTMLDivElement>(isBottomNav && !isTabsHidden);

  const buttonsStrip = (
    <Flex ref={buttonsStripRef} tagName="tabs-buttons" isVertical={orientation === 'vertical'} disableGrow className={join(buttonsClassName, isTabsHidden && 'is-hidden')}>
      <UIState isReadOnly={false}>
        {renderedTabButtons}
      </UIState>
    </Flex>
  );

  // A browser without `overflow: clip` falls back to hidden, which scrolls to reveal focus: put it straight back.
  const keepContentInPlace = useBound((event: UIEvent<HTMLElement>) => {
    const { currentTarget } = event;
    if (currentTarget.scrollLeft !== 0 || currentTarget.scrollTop !== 0) currentTarget.scrollTo(0, 0);
  });

  const contentTag = (
    <Tag name="tabs-content" className={css.tabsContent} onScroll={keepContentInPlace}>
      {renderedTabs}
    </Tag>
  );

  return (
    <Flex tagName="tabs" isVertical={orientation !== 'vertical'} className={join(css.tabs, className)} maxHeight>
      <Tag name="hidden" className={css.hidden}>
        <TabsContext.Provider value={context}>
          {children}
        </TabsContext.Provider>
      </Tag>
      {isBottomNav
        ? <>{contentTag}{buttonsStrip}</>
        : <>{buttonsStrip}{contentTag}</>}
    </Flex>
  );
});