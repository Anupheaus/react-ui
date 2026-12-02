import type { ReactElement, ReactNode } from 'react';
import { Children, Fragment } from 'react';
import { is } from '@anupheaus/common';
import { createComponent } from '../Component';
import { createStyles } from '../../theme';
import { Icon } from '../Icon';

const FADE_TO_BUSY_DURATION_MS = 150;
/** Slower than going busy: at the quicker speed the return looks like a switch. */
const FADE_BACK_DURATION_MS = 500;

const useStyles = createStyles({
  // Both labels share one grid cell, so the cell is always as large as the larger of the two
  stack: {
    display: 'inline-grid',
    justifyItems: 'center',
    alignItems: 'center',
    '.left-align &': {
      justifyItems: 'start',
    },
    '.right-align &': {
      justifyItems: 'end',
    },
  },
  layer: {
    gridArea: '1 / 1',
    transition: `opacity ${FADE_BACK_DURATION_MS}ms ease`,
    '.is-fading-to-busy &': {
      transitionDuration: `${FADE_TO_BUSY_DURATION_MS}ms`,
    },
    '&[aria-hidden="true"]': {
      opacity: 0,
    },
  },
});

/** Icons can arrive wrapped in a fragment, so fragments are opened up to find them. */
function flattenChildren(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap(child => is.reactElement(child) && child.type === Fragment
    ? flattenChildren((child as ReactElement<{ children?: ReactNode }>).props.children)
    : [child]);
}

const isIcon = (child: ReactNode) => is.reactElement(child) && child.type === Icon;

export type ButtonLabelState = 'normal' | 'busy' | 'success' | 'error';

interface Props {
  children: ReactNode;
  busyLabel?: ReactNode;
  successLabel?: ReactNode;
  failedLabel?: ReactNode;
  isBusy: boolean;
  outcome?: 'success' | 'error';
}

/** Cross-fades a button's label with its busy, success and failed labels. Icons stay where they are. */
export const ButtonLabel = createComponent('ButtonLabel', ({ children, busyLabel, successLabel, failedLabel, isBusy, outcome }: Props) => {
  const { css, join } = useStyles();
  const allChildren = flattenChildren(children);
  const labelStart = allChildren.findIndex(child => !isIcon(child));
  const leadingIcons = labelStart === -1 ? allChildren : allChildren.slice(0, labelStart);
  const afterLeadingIcons = allChildren.slice(leadingIcons.length);
  const label = afterLeadingIcons.filter(child => !isIcon(child));
  const trailingIcons = afterLeadingIcons.filter(isIcon);

  // An outcome without a label of its own keeps the busy label up until the button settles
  const outcomeLabel = outcome === 'success' ? successLabel : failedLabel;
  const hasOutcomeLabel = outcome != null && outcomeLabel != null;
  const isWorking = isBusy || outcome != null;
  const waitingState: ButtonLabelState = isWorking && busyLabel != null ? 'busy' : 'normal';
  const shownState: ButtonLabelState = hasOutcomeLabel ? outcome : waitingState;
  const hidden = (state: ButtonLabelState) => state === shownState ? undefined : true;

  return (
    <>
      {leadingIcons}
      <span className={join(css.stack, shownState !== 'normal' && 'is-fading-to-busy')}>
        <span className={css.layer} aria-hidden={hidden('normal')} data-label-layer>{label}</span>
        {busyLabel != null && <span className={css.layer} aria-hidden={hidden('busy')} data-label-layer>{busyLabel}</span>}
        {successLabel != null && <span className={css.layer} aria-hidden={hidden('success')} data-label-layer>{successLabel}</span>}
        {failedLabel != null && <span className={css.layer} aria-hidden={hidden('error')} data-label-layer>{failedLabel}</span>}
      </span>
      {trailingIcons}
    </>
  );
});
