import { createComponent } from '../Component';
import { useRipple } from '../Ripple';
import { NoSkeletons, Skeleton } from '../Skeleton';
import { useBound, useForceUpdate, useOnUnmount } from '../../hooks';
import { useDOMRef } from '../../hooks/useDOMRef';
import { createStyles } from '../../theme';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode, Ref } from 'react';
import { Children, useRef } from 'react';
import { Tag } from '../Tag';
import type { PromiseMaybe } from '@anupheaus/common';
import { is } from '@anupheaus/common';
import { Icon } from '../Icon';
import { useUIState } from '../../providers';
import { AnimatingBorder } from '../AnimatingBorder';
import { ButtonLabel } from './ButtonLabel';
import { ButtonOutcome } from './ButtonOutcome';
import { isLightColor } from './isLightColor';

export interface ButtonProps {
  className?: string;
  ref?: Ref<HTMLButtonElement>;
  variant?: 'default' | 'bordered' | 'hover',
  size?: 'default' | 'small' | 'large';
  align?: 'left' | 'middle' | 'right';
  style?: CSSProperties;
  iconOnly?: boolean;
  children?: ReactNode;
  /** Shown in place of the label while the button's own action runs. Icons stay, and the button is sized for both labels. */
  busyLabel?: ReactNode;
  /** Shown with the success colour once the action resolves. Without it the busy label stays up instead. */
  successLabel?: ReactNode;
  /** Shown with the failure colour once the action rejects. Without it the busy label stays up instead. */
  failedLabel?: ReactNode;
  testId?: string;
  'aria-label'?: string;
  /** Names the button from other elements on the page, such as a drop-down's label, instead of from its own (empty) content. */
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-haspopup'?: boolean | 'listbox';
  'aria-invalid'?: boolean;
  onClick?(event: MouseEvent): PromiseMaybe<unknown>;
  onSelect?(event: MouseEvent | KeyboardEvent): PromiseMaybe<unknown>;
}

/** How long a button keeps its outcome colour before going back to its own. */
const FLASH_DURATION_MS = 1_800;
const SUCCESS_BACKGROUND_COLOR = '#c8f2c4';
const ERROR_BACKGROUND_COLOR = '#f9caca';
// Light text is unreadable on the pale colours, so it gets these instead
const DARK_SUCCESS_BACKGROUND_COLOR = '#2e7d32';
const DARK_ERROR_BACKGROUND_COLOR = '#c62828';

type ButtonFlashOutcome = 'success' | 'error';

const useStyles = createStyles(({ text, buttons: { default: defaultButton, bordered, hover }, pseudoClasses }, { applyTransition }) => {

  const iconOnly = {
    '&.is-icon-only': {
      overflow: 'hidden',
      borderRadius: '50%',
    },
  };

  const notReadOnlyAndIconOnly = {
    '&:not(.is-read-only)': {
      [pseudoClasses.active]: iconOnly,
    },
  };

  const defineVariant = (variant: typeof defaultButton) => ({
    backgroundColor: variant.normal.backgroundColor,
    color: variant.normal.textColor,
    fontSize: variant.normal.textSize,
    boxShadow: variant.normal.borderColor == null ? 'none' : `inset 0 0 0 1px ${variant.normal.borderColor}`,
    borderRadius: variant.normal.borderRadius,

    [pseudoClasses.active]: {
      // darken the normal background (rather than swapping to the theme's active colour)
      backgroundColor: variant.normal.backgroundColor,
      backgroundImage: 'linear-gradient(rgba(0 0 0 / 15%), rgba(0 0 0 / 15%))',
      color: variant.active.textColor ?? variant.normal.textColor,
      boxShadow: (variant.active.borderColor ?? variant.normal.borderColor) == null ? 'none' : `inset 0 0 0 1px ${variant.active.borderColor ?? variant.normal.borderColor}`,
      borderRadius: variant.active.borderRadius ?? variant.normal.borderRadius,
    },

    [pseudoClasses.readOnly]: {
      backgroundColor: variant.readOnly.backgroundColor ?? variant.normal.backgroundColor,
      color: variant.readOnly.textColor ?? variant.normal.textColor,
      boxShadow: (variant.readOnly.borderColor ?? variant.normal.borderColor) == null ? 'none' : `inset 0 0 0 1px ${variant.readOnly.borderColor ?? variant.normal.borderColor}`,
      borderRadius: variant.readOnly.borderRadius ?? variant.normal.borderRadius,
    },

    ...notReadOnlyAndIconOnly,

    ...iconOnly
  });

  return {
    button: {
      appearance: 'none',
      borderStyle: 'none',
      cursor: 'pointer',
      position: 'relative',
      overflow: 'hidden',
      display: 'flex',
      flex: 'none',
      gap: 4,
      borderRadius: 4,
      alignItems: 'center',
      justifyContent: 'center',
      boxSizing: 'border-box',
      outline: 'none',
      fontFamily: text.family,
      fontSize: 'unset',
      fontWeight: text.weight,
      color: text.color,
      ...applyTransition('background-color, color'),

      [pseudoClasses.readOnly]: {
        cursor: 'default',
      },

      // A held button (loading) shows its skeleton in place of its face, but stays in the accessibility tree and the tab
      // order: `visibility: hidden` would remove its name and its focus, so the face is made see-through instead.
      '&.is-loading': {
        // !important: the variants' own state rules (active, read-only) are more specific and would show a block under the skeleton
        color: 'transparent !important',
        backgroundColor: 'transparent !important',
        backgroundImage: 'none !important',
        boxShadow: 'none !important',
        '& > *:not(skeleton)': {
          opacity: 0,
        },
      },

      // The busy border stands in for the button's own outline
      '&[aria-busy="true"]': {
        boxShadow: 'none !important',
        // Lets the border's glow spill outside the button
        overflow: 'visible !important',
      },

      // The outcome colour fades away at the same pace as the busy label fades back
      '&.has-flashed': {
        transitionDuration: '500ms',
      },

      // The outcome of an action replaces the background, whatever the variant or state would otherwise paint
      '&[data-flash]': {
        backgroundImage: 'none !important',
      },
      '&[data-flash="success"]': {
        backgroundColor: `${SUCCESS_BACKGROUND_COLOR} !important`,
      },
      '&[data-flash="error"]': {
        backgroundColor: `${ERROR_BACKGROUND_COLOR} !important`,
      },
      '&[data-flash="success"][data-light-text]': {
        backgroundColor: `${DARK_SUCCESS_BACKGROUND_COLOR} !important`,
      },
      '&[data-flash="error"][data-light-text]': {
        backgroundColor: `${DARK_ERROR_BACKGROUND_COLOR} !important`,
      },

      '&.left-align': {
        justifyContent: 'flex-start',
      },
      '&.right-align': {
        justifyContent: 'flex-end',
      },
      '&.middle-align': {
        justifyContent: 'center',
      },

      '&:not(.is-icon-only)': {
        '& > icon': {
          marginRight: 4,
        },

        '& > icon:last-child': {
          marginLeft: 4,
        },
      },

      // [pseudoClasses.tablet]: {
      //   fontSize: '1.2em',
      // },
    },
    size_variant_default: {
      '&:not(.is-icon-only)': {
        minHeight: 30,
        padding: '6px 8px',
      },
      '&.is-icon-only': {
        width: 36,
        height: 36,
        padding: 0,
      },

      [pseudoClasses.tablet]: {
        '&:not(.is-icon-only)': {
          minHeight: 30,
          padding: '12px 18px',
        },
        '&.is-icon-only': {
          width: 44,
          height: 44,
          padding: 0,
          ...iconOnly,
        },
      },
    },

    size_variant_small: {
      padding: '2px 4px',

      '&.is-icon-only': {
        padding: '1px 2px',
        width: 24,
        height: 24,
      },
    },
    size_variant_large: {
      minHeight: 34,
      padding: '8px 16px 12px',
    },
    variant_default: defineVariant(defaultButton),
    variant_bordered: defineVariant(bordered),
    variant_hover: {
      ...defineVariant(hover),

      [pseudoClasses.tablet]: {
        '&.is-icon-only': {
          borderStyle: 'dashed',
          borderWidth: 2,
          borderColor: defaultButton.normal.backgroundColor,
        },
      },
    },

    // The border follows the button's own corners
    busyBorder: {
      '& rect': {
        rx: defaultButton.normal.borderRadius ?? 4,
      },
      '.is-icon-only & rect': {
        rx: '50%',
      },
    },

    // The ripple clips itself, because the button stops clipping while busy
    rippleContainer: {
      borderRadius: 'inherit',
    },

    ripple: {
      '&.variant-default': {
        backgroundColor: defaultButton.normal.rippleColor,
      },

      '&.variant-bordered': {
        backgroundColor: bordered.normal.rippleColor,
      },

      '&.variant-hover': {
        backgroundColor: hover.normal.rippleColor,
      },
    },
  };
});

export const Button = createComponent('Button', ({
  className,
  children = null,
  busyLabel,
  successLabel,
  failedLabel,
  variant = 'default',
  align = 'middle',
  ref,
  size,
  iconOnly: providedIconOnly,
  style,
  testId,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  'aria-describedby': ariaDescribedBy,
  'aria-haspopup': ariaHasPopup,
  'aria-invalid': ariaInvalid,
  onClick,
  onSelect,
}: ButtonProps) => {
  const isIconOnly = providedIconOnly ?? (Children.count(children) === 1 && is.reactElement(children) && children.type === Icon);
  const { isReadOnly, isLoading, isCompact } = useUIState();
  if (size == null) size = isCompact ? 'small' : 'default';
  const { css, join } = useStyles();
  const { Ripple, rippleTarget } = useRipple();
  const isBusyRef = useRef(false);
  const hasStateLabels = busyLabel != null || successLabel != null || failedLabel != null;
  const buttonRef = useRef<HTMLButtonElement>(null);
  const internalRef = useDOMRef([ref, rippleTarget, buttonRef]);
  const update = useForceUpdate();
  const flashRef = useRef<ButtonFlashOutcome>(undefined);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hasFlashedRef = useRef(false);
  const hasLightTextRef = useRef(false);

  const clearFlash = () => {
    clearTimeout(flashTimerRef.current);
    flashRef.current = undefined;
  };

  useOnUnmount(clearFlash);

  const handleClick = useBound(async (event: MouseEvent) => {
    event.stopPropagation();
    if (isLoading || isReadOnly || isBusyRef.current) return;
    const clickResult = onClick?.(event);
    const selectResult = onSelect?.(event);
    if (!is.promise(clickResult) && !is.promise(selectResult)) return;
    clearFlash();
    isBusyRef.current = true;
    update();
    let outcome: ButtonFlashOutcome | undefined = 'error';
    try {
      const results: unknown[] = await Promise.all([clickResult, selectResult]);
      if (!results.includes(ButtonOutcome.failed)) outcome = results.includes(ButtonOutcome.none) ? undefined : 'success';
    } finally {
      // Released whether the action finished or failed, so a rejected action never leaves the button held for good
      isBusyRef.current = false;
      flashRef.current = outcome;
      if (outcome != null) {
        // Read from the element, so it holds whatever set the colour: theme, variant or className
        hasLightTextRef.current = buttonRef.current != null && isLightColor(getComputedStyle(buttonRef.current).color);
        hasFlashedRef.current = true;
        flashTimerRef.current = setTimeout(() => {
          clearFlash();
          update();
        }, FLASH_DURATION_MS);
      }
      update();
    }
  });

  return (
    <Tag
      ref={internalRef}
      name={'button'}
      {...{ type: 'button' }}
      className={join(
        css.button,
        isReadOnly && 'is-read-only',
        hasFlashedRef.current && 'has-flashed',
        isIconOnly && 'is-icon-only',
        `${align}-align`,
        isLoading && !isBusyRef.current && 'is-loading',
        css[`size_variant_${size}`],
        css[`variant_${variant}`],
        className,
      )}
      style={style}
      onClick={handleClick}
      testId={testId}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      aria-haspopup={ariaHasPopup}
      aria-invalid={ariaInvalid}
      // Held while it works: announced as disabled but still focusable (never the native `disabled`, which drops focus)
      aria-disabled={isLoading || isBusyRef.current ? true : undefined}
      aria-busy={isBusyRef.current ? true : undefined}
      data-flash={flashRef.current}
      data-light-text={flashRef.current != null && hasLightTextRef.current ? true : undefined}
    >
      <Ripple stayWithinContainer containerClassName={css.rippleContainer} className={join(css.ripple, `variant-${variant}`)} isDisabled={isReadOnly || isLoading} />
      <NoSkeletons>
        {!hasStateLabels || isIconOnly ? children : (
          <ButtonLabel busyLabel={busyLabel} successLabel={successLabel} failedLabel={failedLabel} isBusy={isBusyRef.current} outcome={flashRef.current}>
            {children}
          </ButtonLabel>
        )}
      </NoSkeletons>
      {isBusyRef.current ? <AnimatingBorder className={css.busyBorder} /> : <Skeleton />}
    </Tag>
  );
});


