import { createStyles } from '../../../theme';
import type { ComponentProps } from 'react';
import { createComponent } from '../../../components/Component';
// Imported from the Icon file rather than the components barrel: Icon's own import graph never reaches src/errors, so this
// cannot form a cycle, whereas the barrel pulls in components (e.g. Checkbox) that import ErrorIcon back.
import { Icon } from '../../../components/Icon/Icon';
import { ErrorTooltip } from '../ErrorTooltip';
import type { Error } from '@anupheaus/common';

interface Props extends Omit<ComponentProps<typeof Icon>, 'name'> {
  error: Error;
}

const useStyles = createStyles(({ errorIcon }) => ({
  icon: {
    color: errorIcon.iconColor,
  },
}));

export const ErrorIcon = createComponent('ErrorIcon', ({
  error,
  ...props
}: Props) => {
  const { css, join } = useStyles();
  return (
    <ErrorTooltip error={error}>
      <Icon {...props} name={'error'} className={join(props.className, css.icon)} />
    </ErrorTooltip>
  );
});
