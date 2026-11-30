import { is } from '@anupheaus/common';
import { useValidation } from '../../providers';
import { createComponent } from '../Component';
import { InternalText, type InternalTextProps } from '../InternalText';
import { useBound } from '../../hooks';
import { useMemo, type FocusEvent } from 'react';
import { Button } from '../Button';
import { Icon } from '../Icon';

export interface EmailProps extends InternalTextProps<string> {
  disableSendEmailButton?: boolean;
}

function getEmailError(value: string | undefined): string | undefined {
  if (is.empty(value)) return;
  if (!is.email(value)) return 'Invalid email address';
}

export const Email = createComponent('Email', ({
  disableSendEmailButton = false,
  ...props
}: EmailProps) => {
  const {
    value,
  } = props;
  const { validate } = useValidation();

  const { error, enableErrors } = validate(() => getEmailError(value));

  const sendEmail = useBound(() => {
    // The shown error stays null until the field is blurred, so the current value is validated here instead.
    if (is.empty(value) || getEmailError(value) != null) return;
    window.open(`mailto:${value}`);
  });

  const sendEmailButton = useMemo(() => disableSendEmailButton ? null : (
    <Button size="small" iconOnly onClick={sendEmail}><Icon name="email" size="small" /></Button>
  ), [disableSendEmailButton, sendEmail]);

  const handleOnBlur = useBound((event: FocusEvent<HTMLInputElement>) => {
    enableErrors();
    props.onBlur?.(event);
  });

  return (
    <InternalText
      {...props}
      type={'email'}
      tagName={'email'}
      error={props.error ?? error}
      onBlur={handleOnBlur}
      endAdornments={sendEmailButton}
    />
  );
});
