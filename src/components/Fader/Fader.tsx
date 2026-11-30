import type { CSSProperties, ReactNode } from 'react';
import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createComponent } from '../Component';
import { Tag } from '../Tag';
import { useBound, useId } from '../../hooks';
import { createAnimationKeyFrame, createStyles } from '../../theme';
import { FaderContext } from './FaderContext';

const fadeInKeyFrame = createAnimationKeyFrame({
  from: { opacity: 0 },
  to: { opacity: 1 },
});

const useStyles = createStyles({
  fader: {
    display: 'contents',

    '&>*': {
      opacity: 0,
      animationName: fadeInKeyFrame,
      animationDuration: 'inherit',
      animationFillMode: 'forwards',
    },
  },
});

interface Props {
  children?: ReactNode;
}

export const Fader = createComponent('Fader', ({
  children,
}: Props) => {
  const id = useId();
  const { css, join } = useStyles();
  const { isValid, duration, updateFadeData, fadeOut } = useContext(FaderContext);
  if (!isValid) throw new Error('Fader must be used within a FaderProvider');
  // Held in state (set from the ref callback) so the observer below is attached once per element: keying the effect on a
  // ref read during render re-subscribed it in the same commit as the first content change, losing those records.
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const ignoreMutationsRef = useRef(false);

  useLayoutEffect(() => {
    if (element == null) return;
    const observer = new MutationObserver(() => {
      if (ignoreMutationsRef.current) return;
      updateFadeData(id, element);
    });
    observer.observe(element, { childList: true, subtree: true, characterData: true });

    return () => { observer.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-observe only when the element changes; id and updateFadeData are stable for this instance
  }, [element]);

  useLayoutEffect(() => () => {
    ignoreMutationsRef.current = true;
    fadeOut(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- unmount-only cleanup; id and fadeOut are stable for this instance
  }, []);

  const saveElement = useBound((newElement: HTMLDivElement | null) => {
    setElement(newElement);
    if (newElement) updateFadeData(id, newElement);
  });

  const style = useMemo<CSSProperties>(() => ({ animationDuration: `${duration}ms` }), [duration]);

  return (
    <Tag name="fader" ref={saveElement} className={join(css.fader)} style={style}>
      {children}
    </Tag>
  );
});
