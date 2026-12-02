import type { PopoverOrigin, PopoverProps } from '@mui/material';
import { Popover } from '@mui/material';
import type { PromiseMaybe } from '@anupheaus/common';
import { is } from '@anupheaus/common';
import type { MouseEvent, ReactNode } from 'react';
import { useMemo, useRef } from 'react';
import { useBooleanState, useBound, useDOMRef, useOnResize } from '../../hooks';
import type { ListItemClickEvent } from '../../models';
import { ReactListItem } from '../../models';
import { UIState } from '../../providers';
import { createStyles } from '../../theme';
import { Button } from '../Button';
import type { ButtonProps } from '../Button';
import { createComponent } from '../Component';
import { Icon } from '../Icon';
import { InternalList } from '../InternalList';
import { Tag } from '../Tag';

const MENU_BUTTON_LABEL = 'More options';

const useStyles = createStyles(({ menu: { normal } }) => ({
  splitButton: {
    display: 'inline-flex',
    flex: 'none',
    alignItems: 'stretch',
  },
  // !important throughout: Button sets radius and icon margins in selectors that are more specific than these
  labelButton: {
    flexGrow: 1,
    // Button's trailing-icon margins miss here (its skeleton is the last child), which leaves the content off centre
    '& > icon': {
      marginLeft: '4px !important',
      marginRight: '0 !important',
    },
  },
  mainButton: {
    flexGrow: 1,
    borderTopRightRadius: '0 !important',
    borderBottomRightRadius: '0 !important',
  },
  menuButton: {
    borderTopLeftRadius: '0 !important',
    borderBottomLeftRadius: '0 !important',
    // The same cause: the arrow has nothing beside it, so it takes no margin at all
    '& > icon': {
      margin: '0 !important',
    },
  },
  // Bordered halves share one pixel where they meet. At rest the arrow button's edge is clipped off so the main button's
  // shows, whole, including its hover colour; the arrow button draws its own only while it is the one being used.
  borderedMenuButton: {
    marginLeft: -1,
    clipPath: 'inset(0 0 0 1px)',
    '&:hover, &:focus-visible, &:active': {
      clipPath: 'none',
    },
  },
  // The other variants have no edge, so one is drawn in the button's own text colour
  menuButtonDivider: {
    '&::before': {
      content: '""',
      position: 'absolute',
      top: 0,
      bottom: 0,
      left: 0,
      width: 1,
      backgroundColor: 'currentColor',
      opacity: 0.25,
    },
  },
  popover: {
    ...normal,
    display: 'flex',
    flexDirection: 'column',
    marginTop: 4,
    padding: 4,
    boxSizing: 'border-box',
    overflow: 'hidden',
  },
  list: {
    overflow: 'hidden',
  },
}));

export interface SplitButtonProps<T = void> extends Pick<ButtonProps, 'variant' | 'size' | 'className' | 'testId'> {
  /** The actions offered in the drop-down. */
  items: ReactListItem<T>[];
  /** The item the main button shows and runs. Defaults to the first item. */
  defaultItemId?: string;
  /** Turns the control into a single button with this content, which only opens the drop-down. */
  label?: ReactNode;
  /** Called with the item that was run, after the item's own `onClick`. */
  onClick?(event: ListItemClickEvent<T>): PromiseMaybe<void>;
}

export const SplitButton = createComponent('SplitButton', function <T = void>({
  items,
  defaultItemId,
  label,
  variant,
  size,
  className,
  testId,
  onClick,
}: SplitButtonProps<T>) {
  const { css, join } = useStyles();
  const anchorRef = useRef<HTMLElement | null>(null);
  const { target: resizeTarget, width } = useOnResize({ observeWidthOnly: true });
  const ref = useDOMRef([anchorRef, resizeTarget]);
  const [isOpen, setIsOpen, setIsClosed] = useBooleanState(false);

  const defaultItem = defaultItemId == null ? items[0] : items.findById(defaultItemId);
  const isMenuOnly = label != null;
  // A list sorts items without an ordinal by their text; actions must stay in the order they were given
  const menuItems = useMemo(() => items.map((menuItem, ordinal) => ({ ordinal, ...menuItem })), [items]);

  const runDefaultItem = useBound((event: MouseEvent) => {
    if (defaultItem == null) return;
    const itemEvent = ReactListItem.createClickEvent(event, defaultItem);
    // Data that is still loading is not handed on as if it were the value
    if (!is.promise(defaultItem.data)) itemEvent.data = defaultItem.data as T;
    defaultItem.onClick?.(itemEvent);
    return onClick?.(itemEvent);
  });

  const open = useBound(() => setIsOpen());

  const chooseItem = useBound((event: ListItemClickEvent<T>) => {
    setIsClosed();
    return onClick?.(event);
  });

  const anchorOrigin = useMemo<PopoverOrigin>(() => ({ horizontal: 'right', vertical: 'bottom' }), []);
  const transformOrigin = useMemo<PopoverOrigin>(() => ({ horizontal: 'right', vertical: 'top' }), []);
  const slotProps = useMemo<PopoverProps['slotProps']>(() => ({
    paper: { className: css.popover, style: { minWidth: width } },
  }), [width, css.popover]);

  return (
    <Tag name="split-button" ref={ref} className={join(css.splitButton, className)} testId={testId}>
      {isMenuOnly && (
        <Button variant={variant} size={size} className={css.labelButton} aria-haspopup onSelect={open}>
          {label}
          <Icon name="dropdown" />
        </Button>
      )}
      {!isMenuOnly && (
        <>
          <UIState isReadOnly={defaultItem?.isDisabled === true ? true : undefined}>
            <Button variant={variant} size={size} className={css.mainButton} onClick={runDefaultItem}>
              {defaultItem?.label ?? defaultItem?.text}
            </Button>
          </UIState>
          <Button variant={variant} size={size} className={join(css.menuButton, variant === 'bordered' ? css.borderedMenuButton : css.menuButtonDivider)} iconOnly={false} aria-label={MENU_BUTTON_LABEL} aria-haspopup onSelect={open}>
            <Icon name="dropdown" />
          </Button>
        </>
      )}
      <Popover
        open={isOpen}
        anchorEl={anchorRef.current}
        anchorOrigin={anchorOrigin}
        transformOrigin={transformOrigin}
        slotProps={slotProps}
        onClose={setIsClosed}
      >
        <InternalList<T> tagName="split-button-list" items={menuItems} className={css.list} onClick={chooseItem} />
      </Popover>
    </Tag>
  );
});
