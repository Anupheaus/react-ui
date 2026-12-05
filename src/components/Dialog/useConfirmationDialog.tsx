import type { DialogDefinitionUtils } from './createDialog';
import { createDialog } from './createDialog';
import { useDialog } from './useDialog';
import type { ReactNode } from 'react';
import { useBound } from '../../hooks';
import { createStyles } from '../../theme';
import { Icon } from '../Icon';

export interface ConfirmationDialogOptions {
  /** Colours the dialog and gives it an icon: amber for a warning, red for an error. Left out, it looks as usual. */
  type?: 'warning' | 'error';
  /** What the confirming button says; "Yes" by default. */
  yesLabel?: ReactNode;
  /** What the declining button says; "No" by default. */
  noLabel?: ReactNode;
  /** Makes one answer the default: its button is green, on the right, and has focus as the dialog opens. */
  defaultButton?: 'yes' | 'no';
}

/** Each type's pale title bar and, paler still, the dialog beneath it, with dark text and an icon in the type's own colour. */
const TONES = {
  warning: { header: '#ffe2ad', border: '#ecc888', body: '#fdf8e7', icon: '#9a5b07', text: '#2f2f2f' },
  error: { header: '#ffd3d0', border: '#eeaaa5', body: '#fef1f0', icon: '#b3261e', text: '#2f2f2f' },
};

/** The icons' size, and the title bar's height: as tall as a window's. */
const ICON_SIZE = 36;
const HEADER_HEIGHT = 64;

const toneStyles = ({ header, border, body, icon, text }: typeof TONES.warning) => ({
  // Doubled so these win over the window's own colours.
  '&&': { backgroundColor: body, color: text },
  '&& window-content, && actions-toolbar': { backgroundColor: body, color: text },
  '&& titlebar': { backgroundColor: header, color: text, minHeight: HEADER_HEIGHT, borderBottom: `1px solid ${border}`, fontSize: 18, fontWeight: 700, gap: 12, paddingLeft: 16 },
  '&& titlebar icon': { color: icon },
  // The title sets its own weight, so the title bar's does not reach it.
  '&& titlebar titlebar-title': { fontSize: 18, fontWeight: 700 },
});

const useStyles = createStyles({
  warning: toneStyles(TONES.warning),
  error: toneStyles(TONES.error),
  // Takes no space of its own: the button inside sits in the toolbar as the others do.
  defaultButton: {
    display: 'contents',
    '& button': { backgroundColor: '#15803d !important', color: '#ffffff !important' },
  },
});

export interface ConfirmationDialogResult {
  openConfirmationDialog(message?: ReactNode): Promise<boolean>;
  openConfirmationDialog(title?: ReactNode, message?: ReactNode, options?: ConfirmationDialogOptions): Promise<boolean>;
}

const ConfirmationDialog = createDialog('ConfirmationDialog', ({ Dialog, Header, Content, Actions, Action, close }: DialogDefinitionUtils<boolean>) => (
  titleOrMessage?: ReactNode,
  messageArg?: ReactNode,
  { type, yesLabel = 'Yes', noLabel = 'No', defaultButton }: ConfirmationDialogOptions = {},
) => {
  const { css } = useStyles();
  const no = useBound(() => close(false));
  const yes = useBound(() => close(true));
  const focusDefault = useBound((element: HTMLSpanElement | null) => element?.querySelector('button')?.focus());
  const asDefault = (action: ReactNode) => <span ref={focusDefault} className={css.defaultButton}>{action}</span>;
  const noAction = <Action onClick={no}>{noLabel}</Action>;
  const yesAction = <Action onClick={yes}>{yesLabel}</Action>;
  const title = messageArg === undefined ? undefined : titleOrMessage;
  const message = messageArg === undefined ? titleOrMessage : messageArg;
  const content = message ?? 'Are you sure?';

  return (
    <Dialog title={title ?? 'Confirmation'} minHeight="150" className={type == null ? undefined : css[type]}>
      {type != null && <Header icon={<Icon name={type === 'error' ? 'error-dialog' : type} size={ICON_SIZE} />} />}
      <Content disableScrolling>
        {content}
      </Content>
      <Actions>
        {defaultButton == null && <>{noAction}{yesAction}</>}
        {defaultButton === 'yes' && <>{noAction}{asDefault(yesAction)}</>}
        {defaultButton === 'no' && <>{yesAction}{asDefault(noAction)}</>}
      </Actions>
    </Dialog>
  );
});

/** Returns a confirmation dialog instance. Each consumer gets its own. Must be used within Dialogs. */
export const useConfirmationDialog = (): ConfirmationDialogResult => useDialog(ConfirmationDialog) as ConfirmationDialogResult;
