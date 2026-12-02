import type { ComponentProps, ReactNode } from 'react';
import { useMemo } from 'react';
import { createComponent } from '../Component';
import { createStyles } from '../../theme';
import { Icon } from '../Icon';
import { Button } from './Button';

// Storybook only: not exported from the library.

type ButtonVariant = NonNullable<ComponentProps<typeof Button>['variant']>;

const VARIANTS: ButtonVariant[] = ['default', 'bordered', 'hover'];

interface LabelSet {
  title: string;
  busyLabel?: ReactNode;
  successLabel?: ReactNode;
  failedLabel?: ReactNode;
}

const useStyles = createStyles({
  gallery: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, max-content)',
    alignItems: 'center',
    justifyItems: 'start',
    gap: '12px 24px',
    padding: 8,
  },
  description: {
    gridColumn: '1 / -1',
  },
  heading: {
    fontWeight: 600,
  },
});

interface Props {
  description: string;
  labelSets: LabelSet[];
  onSelect(): Promise<void>;
}

/** Every variant against every combination of state labels, captioned, for one kind of action. */
export const ButtonActionGallery = createComponent('ButtonActionGallery', ({ description, labelSets, onSelect }: Props) => {
  const { css } = useStyles();

  const headings = useMemo(() => VARIANTS.map(variant => (
    <span key={variant} className={css.heading}>{variant} variant</span>
  )), [css.heading]);

  const rows = useMemo(() => labelSets.flatMap(({ title, ...labels }) => [
    <span key={title} className={css.heading}>{title}</span>,
    ...VARIANTS.map(variant => (
      <Button key={`${title}-${variant}`} variant={variant} onSelect={onSelect} {...labels}>
        <Icon name="drawer-close" />Send
      </Button>
    )),
  ]), [labelSets, onSelect, css.heading]);

  return (
    <div className={css.gallery}>
      <span className={css.description}>{description}</span>
      <span />
      {headings}
      {rows}
    </div>
  );
});
