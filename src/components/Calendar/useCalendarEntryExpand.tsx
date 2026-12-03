import type { ReactNode } from 'react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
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
/** How long after something is picked before entries expand again, while whatever it opens appears. */
const AFTER_SELECT_MS = 600;

/** Shared by every entry, so that one cannot expand through another's overlay, nor straight after a pick. */
const openOverlays = new Set<HTMLElement>();
let noExpandUntil = 0;

/** Where the pointer is, on the events that say. */
interface PointerPosition {
  clientX?: number;
  clientY?: number;
}

/**
 * Whether the pointer is within the area another entry's overlay covers, or is growing to cover: the part not yet
 * revealed lets the pointer through to the entry underneath.
 */
function isUnderAnOverlay({ clientX, clientY }: PointerPosition, anchor: HTMLElement | null): boolean {
  if (clientX == null || clientY == null) return false;
  return Array.from(openOverlays).some(paper => {
    // Its own overlay, or one the entry is drawn inside (a card within an expanded card).
    if (paper.dataset['entry'] === anchor?.dataset['expandId'] || (anchor != null && paper.contains(anchor))) return false;
    const { left, right, top, bottom } = paper.getBoundingClientRect();
    return clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
  });
}

/** The overlay showing only the part of itself that covers the entry, and showing all of itself (shadow included). */
const COLLAPSED_CLIP = 'inset(var(--clip-top, 0px) var(--clip-right, 0px) var(--clip-bottom, 0px) var(--clip-left, 0px) round 8px)';
const EXPANDED_CLIP = 'inset(-16px -16px -16px -16px round 8px)';

/** The overlay is shown once its content has stopped changing for this long... */
const SETTLE_MS = 100;
/** ...or after this long, for content that never stops. */
const MAX_SETTLE_MS = 400;

/**
 * The overlay draws its own copy of the entry's content, which may load its data again and so be briefly incomplete.
 * Showing it only once it has stopped changing keeps that from flashing over the entry.
 */
function useSettledContent(onSettled: () => void) {
  const [isSettled, setIsSettled] = useState(false);
  const [element, setElement] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (element == null) return;
    let quietTimer: ReturnType<typeof setTimeout>;
    const settle = () => { setIsSettled(true); onSettled(); };
    const waitForQuiet = () => { clearTimeout(quietTimer); quietTimer = setTimeout(settle, SETTLE_MS); };
    const observer = new MutationObserver(waitForQuiet);
    observer.observe(element, { childList: true, subtree: true, characterData: true });
    const maxTimer = setTimeout(settle, MAX_SETTLE_MS);
    waitForQuiet();
    return () => { observer.disconnect(); clearTimeout(quietTimer); clearTimeout(maxTimer); };
  }, [element, onSettled]);
  return { isSettled, settleTarget: setElement };
}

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
    display: 'flex',
    flexDirection: 'column',
  },
  // The overlay is at least the entry's size: content that grows (`flex-grow`) fills it.
  fill: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 0 auto',
  },
  expanding: {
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
  maxWidth?: number;
  anchor: HTMLElement;
  minWidth: number;
  minHeight: number;
  color: string;
  content: ReactNode;
  isContracting: boolean;
  onMouseEnter(): void;
  onMouseLeave(): void;
  /** The content is complete and the overlay is now showing. */
  onShown(): void;
  /** When provided the overlay is tappable/clickable and invokes this on click (used to "select" the entry). */
  onSelect?(event: { defaultPrevented: boolean }): void;
}

/**
 * Tells the overlay's animation where the entry lies within it, so it grows out of (and shrinks back into) the entry
 * wherever the popover had to put it: near the bottom or right of the screen it extends up or left of the entry.
 */
function clipToAnchor(paper: HTMLElement, anchor: HTMLElement) {
  const entry = anchor.getBoundingClientRect();
  // The offsets, not the paper's rect, which a transition's transform would distort.
  const top = Math.max(0, entry.top - paper.offsetTop);
  const left = Math.max(0, entry.left - paper.offsetLeft);
  paper.style.setProperty('--clip-top', `${top}px`);
  paper.style.setProperty('--clip-left', `${left}px`);
  paper.style.setProperty('--clip-right', `${Math.max(0, paper.offsetWidth - left - entry.width)}px`);
  paper.style.setProperty('--clip-bottom', `${Math.max(0, paper.offsetHeight - top - entry.height)}px`);
}

const CalendarEntryExpandOverlay = createComponent('CalendarEntryExpandOverlay', ({
  anchor, minWidth, minHeight, color, content, isContracting, onMouseEnter, onMouseLeave, onShown, onSelect, maxWidth,
}: OverlayProps) => {
  const { css, join, useInlineStyle } = useStyles();
  const actionRef = useRef<PopoverActions>(null);
  const { width: contentWidth, height: contentHeight, target: contentTarget } = useOnResize();
  const { isSettled, settleTarget } = useSettledContent(onShown);
  const paperRef = useRef<HTMLElement | null>(null);
  const clip = useBound(() => { if (paperRef.current != null) clipToAnchor(paperRef.current, anchor); });
  // The popover positions the paper straight after this is called, and before anything is drawn.
  const handleEntering = useBound((paper: HTMLElement) => {
    paperRef.current = paper;
    queueMicrotask(clip);
  });

  // MUI Popover applies viewport clamping when it computes position (on open) and on window
  // resize/scroll — but NOT when its own content changes size. Our overlay content can grow
  // after the initial position is computed (data settling, multi-line wrapping), which left it
  // overflowing the screen edge. Recompute position whenever the content resizes so MUI re-clamps.
  useEffect(() => {
    const paper = paperRef.current;
    if (paper == null || !isSettled || isContracting) return;
    paper.dataset['entry'] = anchor.dataset['expandId'];
    openOverlays.add(paper);
    return () => { openOverlays.delete(paper); };
  }, [anchor, isSettled, isContracting]);

  useEffect(() => {
    actionRef.current?.updatePosition();
    clip();
  }, [contentWidth, contentHeight, isContracting, clip]);

  const paperStyle = useInlineStyle(() => ({
    minWidth, minHeight, background: color, ...(maxWidth != null ? { maxWidth: `min(${maxWidth}px, 95vw)` } : {}), visibility: isSettled ? 'visible' as const : 'hidden' as const,
  }), [minWidth, minHeight, color, isSettled, maxWidth]);
  const transitionProps = useMemo(() => ({ onEntering: handleEntering }), [handleEntering]);
  const paperProps: PaperProps = {
    className: join(css.overlayPaper, isSettled && css.expanding, isContracting && css.contracting, onSelect != null && css.selectable),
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
      TransitionProps={transitionProps}
      // No margin from the screen's edges: it would push the overlay off an entry near one, leaving the entry showing.
      marginThreshold={0}
      disableScrollLock
      disableAutoFocus
      disableEnforceFocus
      disableRestoreFocus
      onClose={onMouseLeave}
      slotProps={slotProps}
      PaperProps={paperProps}
    >
      <div ref={contentTarget} className={css.fill}><div ref={settleTarget} className={css.fill}>{content}</div></div>
    </Popover>
  );
});

interface ExpandResult {
  target(element: HTMLElement | null): void;
  onMouseEnter(event?: PointerPosition): void;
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
  /** The widest the overlay may be, in px, in place of the usual limit. */
  maxWidth?: number;
}

export function useCalendarEntryExpand({ content, color, onSelect, isSummary = false, maxWidth }: CalendarEntryExpandOptions): ExpandResult {
  const elementRef = useRef<HTMLElement | null>(null);
  const expandId = useId();
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [isHovered, setIsHovered] = useState(false);
  const [isContracting, setIsContracting] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const { width, height, target: sizeTarget } = useOnResize();
  const [isShown, setIsShown] = useState(false);
  const onShown = useBound(() => setIsShown(true));
  useEffect(() => { if (!isHovered) setIsShown(false); }, [isHovered]);

  const target = useBound((element: HTMLElement | null) => {
    elementRef.current = element;
    if (element != null) element.dataset['expandId'] = expandId;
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
  const onEntryEnter = useBound((event?: PointerPosition) => {
    if (Date.now() < noExpandUntil || (event != null && isUnderAnOverlay(event, elementRef.current))) return;
    open();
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

  // Content that handles its own clicks (a list of entries) prevents the default, so the entry is not also selected.
  const onOverlaySelect = useBound((event: { defaultPrevented: boolean }) => {
    hide();
    noExpandUntil = Date.now() + AFTER_SELECT_MS;
    if (!event.defaultPrevented) onSelect?.();
  });

  const isExpandable = isTruncated || isSummary;

  // The entry fades out under its overlay, which would otherwise show both their shadows, and back in as it contracts.
  const isEntryHidden = isExpandable && isHovered && isShown && !isContracting;
  useLayoutEffect(() => {
    const el = elementRef.current;
    if (el == null || !isEntryHidden) return;
    el.style.transition = `opacity ${ANIMATION_MS}ms`;
    el.style.opacity = '0';
    return () => { el.style.opacity = ''; };
  }, [isEntryHidden]);

  useOnUnmount(() => { if (closeTimer.current != null) clearTimeout(closeTimer.current); });

  const overlay = (isExpandable && isHovered && elementRef.current != null)
    ? (
      <CalendarEntryExpandOverlay
        anchor={elementRef.current}
        minWidth={elementRef.current.offsetWidth || (width ?? 0)}
        minHeight={elementRef.current.offsetHeight || (height ?? 0)}
        color={color}
        content={content}
        isContracting={isContracting}
        onMouseEnter={open}
        onMouseLeave={close}
        onShown={onShown}
        maxWidth={maxWidth}
        onSelect={onSelect != null ? onOverlaySelect : undefined}
      />
    )
    : null;

  return { target, onMouseEnter: onEntryEnter, onMouseLeave: close, onClick, overlay };
}
