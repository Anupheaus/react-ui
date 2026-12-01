import type { ReactNode } from 'react';
import { createContext } from 'react';
import type { FlexProps } from '../Flex';

export interface UpsertTabProps {
  id: string;
  ordinalPosition?: number;
  className?: string;
  label: ReactNode;
  /** Optional icon shown alongside (navigation variant: above) the label in the tab button. */
  icon?: ReactNode;
  /** Overrides the tab button's background colour. */
  backgroundColor?: string;
  /** Overrides the tab button's text colour. */
  textColor?: string;
  testId?: string;
  children: ReactNode;
  noPadding?: boolean;
  disableScroller?: boolean;
  lazy?: boolean;
  contentProps?: FlexProps;
}

export interface TabsContextProps {
  isValid: boolean;
  upsertTab(props: UpsertTabProps): void;
  removeTab(id: string): void;
}

export const TabsContext = createContext<TabsContextProps>({
  isValid: false,
  upsertTab: () => void 0,
  removeTab: () => void 0,
});