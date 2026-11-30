import type { MouseEvent } from 'react';
import Color from 'color';
import { useBound } from '../../hooks';
import { ReactListItem } from '../../models';
import { createStyles } from '../../theme';
import { Button } from '../Button';
import { createComponent } from '../Component';

/** Corner radius of each button: a little tighter than the track's, so the nested boxes sit snugly inside it. */
const INNER_BORDER_RADIUS = 3;
/** How faint an unselected button's text is, so the selected (raised) one reads as the active choice. */
const UNSELECTED_TEXT_OPACITY = 0.65;
/** Tint an unselected button takes under the pointer: a flat wash, never a raise, so it can't be mistaken for selected. */
const UNSELECTED_HOVER_BACKGROUND = 'rgba(0 0 0 / 7%)';
/** Tint an unselected button takes while pressed. */
const UNSELECTED_PRESSED_BACKGROUND = 'rgba(0 0 0 / 12%)';

const useStyles = createStyles(({ text, shadows, fields: { content: { normal, active } } }, { applyTransition }) => ({
  // Repeating `&` raises specificity so these rules outrank the Button variant's own hover/focus/active rules, which darken the
  // face with a gradient and would otherwise make hovering a selected and an unselected button look the same. The state
  // rules carry one more `&` than the base rule, because tss-react merges all of these into one class.
  toggleButton: {
    '&&&&': {
      flex: '1 1 0',
      minWidth: 'max-content',
      paddingInline: 12,
      borderRadius: INNER_BORDER_RADIUS,
      backgroundColor: 'transparent',
      backgroundImage: 'none',
      boxShadow: 'none',
      color: text.color,
      ...applyTransition('background-color, box-shadow, color'),
    },

    // ─── Unselected: flat ───
    '&&&&&:not(.is-selected)': {
      color: Color(text.color).alpha(UNSELECTED_TEXT_OPACITY).string(),
    },
    '&&&&&:not(.is-selected):not(.is-read-only):hover': {
      backgroundColor: UNSELECTED_HOVER_BACKGROUND,
      color: text.color,
    },
    '&&&&&:not(.is-selected):not(.is-read-only):active': {
      backgroundColor: UNSELECTED_PRESSED_BACKGROUND,
    },

    // ─── Selected: raised ───
    '&&&&&.is-selected': {
      backgroundColor: normal.backgroundColor,
      boxShadow: shadows.light(false),
      fontWeight: 500,
    },
    // Hovering the selected button outlines it rather than tinting it, so it stays clearly selected.
    '&&&&&.is-selected:not(.is-read-only):hover': {
      boxShadow: `${shadows.light(false)}, 0 0 0 1px ${active.borderColor}`,
    },
    '&&&&&.is-selected:not(.is-read-only):active': {
      boxShadow: shadows.veryLight(false),
          },

    // Keyboard focus gets its own ring so it isn't confused with either hover state.
    '&&&&&:focus-visible': {
      outline: `2px solid ${active.borderColor}`,
      outlineOffset: 1,
    },

    '&&&&&.is-selected.is-read-only': {
      boxShadow: shadows.veryLight(false),
    },
  },
}));

interface Props {
  item: ReactListItem;
}

export const ToggleButton = createComponent('ToggleButton', ({
  item,
}: Props) => {
  const { css, join } = useStyles();
  const { isSelected = false, label, text } = item;

  const clicked = useBound((event: MouseEvent) => item.onClick?.(ReactListItem.createClickEvent(event, item)));

  return (
    <Button variant="hover" onClick={clicked} className={join(css.toggleButton, isSelected && 'is-selected')}>
      {label ?? text}
    </Button>
  );
});
