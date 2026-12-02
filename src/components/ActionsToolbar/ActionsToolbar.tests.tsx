import type { ReactNode } from 'react';
import { useMemo } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ActionsToolbar } from './ActionsToolbar';
import type { ConfirmationDialogContextValue } from '../Dialog/ConfirmationDialogContext';
import { ConfirmationDialogContext } from '../Dialog/ConfirmationDialogContext';
import type { FormContextProps } from '../Form/FormContext';
import { FormContext } from '../Form/FormContext';

// The toolbar shows Delete, Cancel and Save for the handlers it is given; inside a form, Save and Cancel fall back to the
// form's own save and cancel. Cancel and Delete can ask for confirmation first, which needs Dialogs to be present.

const openConfirmationDialog = vi.fn<(title?: ReactNode, message?: ReactNode) => Promise<boolean>>();

interface ProvidersProps {
  form?: FormContextProps;
  children: ReactNode;
}

function Providers({ form, children }: ProvidersProps) {
  const confirmation = useMemo(() => ({ openConfirmationDialog }) as ConfirmationDialogContextValue, []);
  const content = form == null ? children : <FormContext.Provider value={form}>{children}</FormContext.Provider>;
  return <ConfirmationDialogContext.Provider value={confirmation}>{content}</ConfirmationDialogContext.Provider>;
}

function button(name: string): HTMLElement {
  return screen.getByRole('button', { name });
}

beforeEach(() => {
  openConfirmationDialog.mockReset();
});

describe('ActionsToolbar', () => {
  it('shows no buttons without handlers or a form, only its children', () => {
    render(<ActionsToolbar className="toolbar"><span>extra</span></ActionsToolbar>);
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByText('extra').closest('actions-toolbar')).toHaveClass('toolbar');
  });

  it('calls onSave, onCancel and onDelete from their buttons, with the given labels', async () => {
    const onSave = vi.fn();
    const onCancel = vi.fn();
    const onDelete = vi.fn();
    render(<ActionsToolbar onSave={onSave} onCancel={onCancel} onDelete={onDelete} saveLabel="Store" cancelLabel="Back" deleteLabel="Remove" />);

    fireEvent.click(button('Store'));
    fireEvent.click(button('Back'));
    fireEvent.click(button('Remove'));

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledTimes(1);
      expect(onCancel).toHaveBeenCalledTimes(1);
      expect(onDelete).toHaveBeenCalledTimes(1);
    });
  });

  it('saves and cancels the surrounding form when given no handlers', async () => {
    const form: FormContextProps = { isReal: true, save: vi.fn(), cancel: vi.fn() };
    render(<Providers form={form}><ActionsToolbar /></Providers>);

    fireEvent.click(button('Save'));
    fireEvent.click(button('Cancel'));

    await waitFor(() => {
      expect(form.save).toHaveBeenCalledTimes(1);
      expect(form.cancel).toHaveBeenCalledTimes(1);
    });
  });

  it('cancels only once the user confirms', async () => {
    const onCancel = vi.fn();
    openConfirmationDialog.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Providers><ActionsToolbar onCancel={onCancel} cancelDialogTitle="Leave?" cancelDialogMessage="Your changes will be lost." /></Providers>);

    fireEvent.click(button('Cancel'));
    await waitFor(() => expect(openConfirmationDialog).toHaveBeenCalledWith('Leave?', 'Your changes will be lost.'));
    expect(onCancel).not.toHaveBeenCalled();

    fireEvent.click(button('Cancel'));
    await waitFor(() => expect(onCancel).toHaveBeenCalledTimes(1));
  });

  it('cancels the surrounding form once the user confirms', async () => {
    const form: FormContextProps = { isReal: true, save: vi.fn(), cancel: vi.fn() };
    openConfirmationDialog.mockResolvedValue(true);
    render(<Providers form={form}><ActionsToolbar cancelDialogMessage="Discard?" /></Providers>);

    fireEvent.click(button('Cancel'));

    await waitFor(() => expect(form.cancel).toHaveBeenCalledTimes(1));
    expect(openConfirmationDialog).toHaveBeenCalledWith('Are you sure?', 'Discard?');
  });

  it('deletes only once the user confirms', async () => {
    const onDelete = vi.fn();
    openConfirmationDialog.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    render(<Providers><ActionsToolbar onDelete={onDelete} deleteDialogMessage="Delete this customer?" /></Providers>);

    fireEvent.click(button('Delete'));
    await waitFor(() => expect(openConfirmationDialog).toHaveBeenCalledWith('Are you sure?', 'Delete this customer?'));
    expect(onDelete).not.toHaveBeenCalled();

    fireEvent.click(button('Delete'));
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
  });

  it('refuses to ask for confirmation outside Dialogs', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => render(<ActionsToolbar onDelete={vi.fn()} deleteDialogMessage="Sure?" />))
      .toThrow('ActionsToolbar with cancelDialogMessage or deleteDialogMessage must be used within Dialogs.');
    vi.restoreAllMocks();
  });
});

describe('ActionsToolbar save labels', () => {
  it('shows the busy label while the save runs, then the success label', async () => {
    let finish: () => void = () => undefined;
    const onSave = () => new Promise<void>(resolve => { finish = resolve; });
    render(<ActionsToolbar onSave={onSave} saveBusyLabel="Saving" saveSuccessLabel="Saved" />);

    fireEvent.click(button('Save'));
    expect(button('Saving')).toBeInTheDocument();
    finish();

    await waitFor(() => expect(button('Saved')).toBeInTheDocument());
  });

  it('reports no outcome for a save that returns no promise', () => {
    render(<ActionsToolbar onSave={vi.fn()} saveSuccessLabel="Saved" />);

    fireEvent.click(button('Save'));

    expect(button('Save')).not.toHaveAttribute('data-flash');
    expect(button('Save')).not.toHaveAttribute('aria-busy');
  });
});
