import { createComponent } from '../Component';
import { Tag } from '../Tag';
import { createAnimationKeyFrame, createStyles } from '../../theme';

/** The perimeter is declared as this many units, so dash lengths are percentages whatever the button's size. */
const PERIMETER_LENGTH = 100;

// Lengths are in perimeter units. The faint halo starts behind the solid core and reaches further ahead of it.
const CORE_LENGTH = 24;
const HALO_BEHIND = 6;
const HALO_AHEAD = 12;
const HALO_LENGTH = HALO_BEHIND + CORE_LENGTH + HALO_AHEAD;
const ORBIT_DURATION = '1.35s';

// Property names are hyphenated because createAnimationKeyFrame writes them into the CSS as they are
const createOrbit = (startOffset: number) => createAnimationKeyFrame({
  from: { 'stroke-dashoffset': startOffset },
  to: { 'stroke-dashoffset': startOffset - PERIMETER_LENGTH },
});

const coreOrbit = createOrbit(0);
const haloOrbit = createOrbit(HALO_BEHIND);

const moving = {
  strokeLinecap: 'round',
  animationDuration: ORBIT_DURATION,
  animationTimingFunction: 'linear',
  animationIterationCount: 'infinite',
} as const;

const useStyles = createStyles({
  animatingBorder: {
    position: 'absolute',
    inset: 0,
    pointerEvents: 'none',
  },
  svg: {
    width: '100%',
    height: '100%',
    overflow: 'visible',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
  },
  // Kept 1px inside the parent: half the stroke would otherwise be cut off where the parent hides its overflow
  outline: {
    x: '1px',
    y: '1px',
    width: 'calc(100% - 2px)',
    height: 'calc(100% - 2px)',
    rx: 6,
  },
  track: {
    opacity: 0.22,
  },
  halo: {
    ...moving,
    opacity: 0.4,
    strokeDasharray: `${HALO_LENGTH} ${PERIMETER_LENGTH - HALO_LENGTH}`,
    animationName: haloOrbit,
  },
  core: {
    ...moving,
    strokeWidth: 2.5,
    strokeDasharray: `${CORE_LENGTH} ${PERIMETER_LENGTH - CORE_LENGTH}`,
    animationName: coreOrbit,
    filter: 'drop-shadow(0 0 3px color-mix(in srgb, currentColor 45%, transparent))',
  },
});

interface Props {
  isEnabled?: boolean;
  className?: string;
}

/** A comet (solid core within a fainter halo) travelling at constant speed around the edge of its parent. */
export const AnimatingBorder = createComponent('AnimatingBorder', ({
  isEnabled = true,
  className,
}: Props) => {
  const { css, join } = useStyles();

  if (!isEnabled) return null;

  return (
    <Tag name="animating-border" className={join(css.animatingBorder, className)}>
      <svg className={css.svg} aria-hidden="true" focusable="false">
        <rect className={join(css.outline, css.track)} />
        <rect className={join(css.outline, css.halo)} pathLength={PERIMETER_LENGTH} />
        <rect className={join(css.outline, css.core)} pathLength={PERIMETER_LENGTH} />
      </svg>
    </Tag>
  );
});
