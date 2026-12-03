import type { ReactNode } from 'react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PaperProps, PopoverActions, PopoverProps } from '@mui/material';
import { Popover } from '@mui/material';
import { createComponent } from '../Component';
import { createStyles } from '../../theme';
import { useBound, useOnResize, useOnUnmount } from '../../hooks';
import { isTouchEnvironment } from './calendarNavigation';

const MAX_OVERLAY_WIDTH = 360;
const CLOSE_DELAY_MS = 80;
/** How long the overlay takes to grow out of its entry, and to shrink back into it. */
const ANIMATION_MS = 160;

/** The overlay showing only the part of itself that covers the entry, and showing all of itself (shadow included). */
const COLLAPSED_CLIP = 'inset(0 calc(100% - var(--entry-width)) calc(100% - var(--entry-height)) 0 round 8px)';
const EXPANDED_CLIP = 'inset(-16px -16px -16px -16px round 8px)';

const useStyles = createStyles(({ surface: { shadows } }) => ({
  overlayPaper: {
    ...shadows.light,
    border: '1px solid rgba(0 0 0 / 20%)',
    borderRadius: 8,
    padding: '1px 2px',
    boxSizing: 'border-box',
    // For entries wider than this, the per-entry minWidth (set inline) wins, which is intended.
    maxWidth: MAX_OVERLAY_WIDTH,
    maxHeight: '90vh',
    overflow: 'auto',
    pointerEvents: 'auto',
    animation: `calendar-entry-expand ${ANIMATION_MS}ms ease-out`,
    '@keyframes calendar-entry-expand': { from: { clipPath: COLLAPSED_CLIP }, to: { clipPath: EXPANDED_CLIP } },
    '@keyframes calendar-entry-contract': { from: { clipPath: EXPANDED_CLIP }, to: { clipPath: COLLAPSED_CLIP } },
    '@media (prefers-reduced-motion: reduce)': { animationDuration: '1ms !important' },
  },
  contracting: {
    animation: `calendar-entry-contract ${ANIMATION_MS}ms ease-in forwards`,
  },
  selectable: {
    cursor: 'pointer',
  },
}));

interface OverlayProps {
  anchor: HTMLElement;
  minWidth: number;
  minHeight: number;
  color: string;
  content: ReactNode;
  isContracting: boolean;
  onMouseEnter(): void;
  onMouseLeave(): void;
  /** When provided the overlay is tappable/clickable and invokes this on click (used to "select" the entry). */
  onSelect?(): void;
}

const CalendarEntryExpandOverlay = createComponent('CalendarEntryExpandOverlay', ({
  anchor, minWidth, minHeight, color, content, isContracting, onMouseEnter, onMouseLeave, onSelect,
}: OverlayProps) => {
  const { css, join, useInlineStyle } = useStyles();
  const actionRef = useRef<PopoverActions>(null);
  const { width: contentWidth, height: contentHeight, target: contentTarget } = useOnResize();

  // MUI Popover applies viewport clamping when it computes position (on open) and on window
  // resize/scroll — but NOT when its own content changes size. Our overlay content can grow
  // after the initial position is computed (data settling, multi-line wrapping), which left it
  // overflowing the screen edge. Recompute position whenever the content resizes so MUI re-clamps.
  useEffect(() => {
    actionRef.current?.updatePosition();
  }, [contentWidth, contentHeight]);

  const paperStyle = useInlineStyle(() => ({
    minWidth, minHeight, backgroundColor: color, '--entry-width': `${minWidth}px`, '--entry-height': `${minHeight}px`,
  }), [minWidth, minHeight, color]);
  const paperProps: PaperProps = {
    className: join(css.overlayPaper, isContracting && css.contracting, onSelect != null && css.selectable),
    style: paperStyle,
    onMouseEnter,
    onMouseLeave,
    onClick: onSelect,
  };
  const slotProps: PopoverProps['slotProps'] = { root: { style: { pointerEvents: 'none' } } };
  return (
    <Popover
      open
      action={actionRef}
      anchorEl={anchor}
      anchorOrigin={{ vertical: 'top', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      hideBackdrop
      // The overlay animates itself out of the entry; the popover's own fade and scale would fight it.
      transitionDuration={0}
      disableScrollLock
      disableAutoFocus
      disableEnforceFocus
      disableRestoreFocus
      onClose={onMouseLeave}
      slotProps={slotProps}
      PaperProps={paperProps}
    >
      <div ref={contentTarget}>{content}</div>
    </Popover>
  );
});

interface ExpandResult {
  target(element: HTMLElement | null): void;
  onMouseEnter(): void;
  onMouseLeave(): void;
  /**
   * Click/tap handler for the entry itself. Touch: a truncated entry's first tap only expands the
   * popup (selection then happens by tapping the popup, which covers the entry); a non-truncated
   * entry selects immediately. Non-touch: always selects (hover handles expansion).
   */
  onClick(event: { stopPropagation(): void }): void;
  overlay: ReactNode;
}

/** What `useCalendarEntryExpand` expands. */
export interface CalendarEntryExpandOptions {
  /** What the expanded overlay shows: the entry's full title. */
  content: ReactNode;
  color: string;
  /** Called when the entry (or, on touch, its expanded overlay) is chosen. */
  onSelect?(): void;
  /**
   * The entry shows a summary of `content` rather than `content` itself (a month chip's `monthTitle`), so hovering
   * always expands it — not only when what it shows is cut off.
   */
  isSummary?: boolean;
}

export function useCalendarEntryExpand({ content, color, onSelect, isSummary = false }: CalendarEntryExpandOptions): ExpandResult {
  const elementRef = useRef<HTMLElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [isHovered, setIsHovered] = useState(false);
  const [isContracting, setIsContracting] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const { width, height, target: sizeTarget } = useOnResize();

  const target = useBound((element: HTMLElement | null) => {
    elementRef.current = element;
    sizeTarget(element);
  });

  useLayoutEffect(() => {
    const el = elementRef.current;
    if (el == null) { setIsTruncated(false); return; }
    // +1 tolerance guards against sub-pixel rounding so we don't flag a fit as truncated.
    setIsTruncated(el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1);
  }, [width, height, content]);

  const open = useBound(() => {
    if (closeTimer.current != null) clearTimeout(closeTimer.current);
    setIsContracting(false);
    setIsHovered(true);
  });
  const close = useBound(() => {
    if (closeTimer.current != null) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setIsContracting(true);
      closeTimer.current = setTimeout(() => setIsHovered(false), ANIMATION_MS);
    }, CLOSE_DELAY_MS);
  });
  const hide = useBound(() => {
    if (closeTimer.current != null) clearTimeout(closeTimer.current);
    setIsHovered(false);
  });

  const onClick = useBound((event: { stopPropagation(): void }) => {
    event.stopPropagation();
    // Touch + truncated: first tap only expands; the popup (which now covers the entry) is what
    // gets tapped to select. Everything else selects immediately.
    if (isTouchEnvironment && (isTruncated || isSummary)) { open(); return; }
    onSelect?.();
  });

  const onOverlaySelect = useBound(() => { hide(); onSelect?.(); });

  useOnUnmount(() => { if (closeTimer.current != null) clearTimeout(closeTimer.current); });

  const overlay = ((isTruncated || isSummary) && isHovered && elementRef.current != null)
    ? (
      <CalendarEntryExpandOverlay
        anchor={elementRef.current}
        minWidth={width ?? 0}
        minHeight={height ?? 0}
        color={color}
        content={content}
        isContracting={isContracting}
        onMouseEnter={open}
        onMouseLeave={close}
        onSelect={onSelect != null ? onOverlaySelect : undefined}
      />
    )
    : null;

  return { target, onMouseEnter: open, onMouseLeave: close, onClick, overlay };
}
