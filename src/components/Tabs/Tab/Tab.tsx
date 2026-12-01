import type { ReactNode } from 'react';
import { useContext, useEffect, useLayoutEffect } from 'react';
import type { DistributedState } from '../../../hooks';
import { useId } from '../../../hooks';
import { createComponent } from '../../Component';
import { TabsContext } from '../TabsContext';
import type { FlexProps } from '../../Flex';

export interface TabProps extends Pick<FlexProps, 'isVertical' | 'alignCentrally' | 'align' | 'valign' | 'gap' | 'padding' | 'maxHeight' | 'disableOverflow' | 'minWidth' | 'testId'> {
  className?: string;
  label?: ReactNode;
  /** Optional icon for the tab button. In the `navigation` variant it is shown above the label. */
  icon?: ReactNode;
  /** Overrides the tab button's background colour (transparent by default) — for tabs whose colour carries meaning. */
  backgroundColor?: string;
  /** Overrides the tab button's text colour, so it stays readable on `backgroundColor`. */
  textColor?: string;
  ordinalPosition?: number;
  children: ReactNode;
  testId?: string;
  noPadding?: boolean;
  disableScroller?: boolean;
  /**
   * Renders the content only once the tab has first been shown, and keeps it after. For content that is costly to render
   * (a table) and has nothing a hidden tab must contribute, such as fields its window validates before saving.
   */
  lazy?: boolean;
}

export interface TabButtonProps {
  tabIndex: number;
}

export interface TabContentProps {
  tabIndex: number;
}

interface Props extends TabProps {
  state: DistributedState<number>;
}

export const TabComponent = createComponent('Tab', ({
  className,
  label,
  icon,
  backgroundColor,
  textColor,
  ordinalPosition,
  children,
  testId,
  noPadding,
  disableScroller,
  lazy,
  ...contentProps
}: Props) => {
  const id = useId();
  const { isValid, upsertTab, removeTab } = useContext(TabsContext);

  if (!isValid) throw new Error('Tab must be a child of Tabs');

  useLayoutEffect(() => {
    upsertTab({
      id,
      label,
      icon,
      backgroundColor,
      textColor,
      ordinalPosition,
      className,
      testId,
      children,
      noPadding,
      disableScroller,
      lazy,
      contentProps,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- contentProps is a fresh rest object every render (listing it would re-upsert every render); children changes on most renders anyway
  }, [children, label, icon, backgroundColor, textColor, ordinalPosition, testId, className, disableScroller, lazy]);

  useEffect(() => () => {
    removeTab(id);
  }, [id, removeTab]);

  return null;
});
