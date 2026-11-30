import type { ReactNode } from 'react';
import { useState } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { useBound } from '../../hooks';
import type { ReactListItem } from '../../models';
import { Dialogs } from '../Dialog/Dialogs';
import { SimpleList } from './SimpleList';
import { useSimpleListItemDialog } from './SimpleListItemDialog';

// A SimpleList adds items through its own small dialog (one text field) and hands the new array to onChange. A screen can
// replace that dialog with its own onAdd, or turn adding off. The same dialog edits an existing item, and can delete it.

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

const TAGS: ReactListItem[] = [{ id: 'urgent', text: 'Urgent' }];

function renderInApp(children: ReactNode) {
  return render(<ThemeProvider theme={DefaultTheme}><Dialogs>{children}</Dialogs></ThemeProvider>);
}

/** jsdom runs no CSS transitions: end a closing window's fade-out as the browser would, so it is removed. */
function endDialogFadeOut() {
  const element = document.querySelector('window');
  if (element == null) return;
  const event = new Event('transitionend');
  Object.assign(event, { propertyName: 'opacity' });
  element.dispatchEvent(event);
}

describe('SimpleList', () => {
  it('lists the given items', async () => {
    renderInApp(<SimpleList label="Tags" value={TAGS} />);
    expect(await screen.findByText('Urgent')).toBeInTheDocument();
  });

  it('adds an item through its own dialog and passes the new array to onChange', async () => {
    const onChange = vi.fn<(value: ReactListItem[]) => void>();
    renderInApp(<SimpleList label="Tags" value={TAGS} onChange={onChange} textFieldLabel="Tag name" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));
    expect(await screen.findByRole('dialog', { name: 'Add Item' })).toBeInTheDocument();
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Follow up' } }); });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      endDialogFadeOut();
      expect(onChange).toHaveBeenCalledTimes(1);
    });
    const [[newItems]] = onChange.mock.calls;
    expect(newItems).toHaveLength(2);
    expect(newItems[0]).toBe(TAGS[0]);
    expect(newItems[1]).toMatchObject({ text: 'Follow up' });
    expect(newItems[1].id).toEqual(expect.any(String));
  });

  it('adds nothing when its dialog is closed without saving', async () => {
    const onChange = vi.fn();
    renderInApp(<SimpleList label="Tags" onChange={onChange} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));
    await screen.findByRole('dialog', { name: 'Add Item' });
    fireEvent.click(screen.getByRole('button', { name: /close/i }));

    await waitFor(() => {
      endDialogFadeOut();
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('calls the screen\'s own onAdd instead of opening its dialog', async () => {
    const onAdd = vi.fn();
    renderInApp(<SimpleList label="Tags" value={TAGS} onAdd={onAdd} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));

    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('passes the array without a row to onChange when that row is deleted', async () => {
    const onChange = vi.fn<(value: ReactListItem[]) => void>();
    const tags: ReactListItem[] = [...TAGS, { id: 'later', text: 'Later' }];
    renderInApp(<SimpleList label="Tags" value={tags} onChange={onChange} />);

    const laterRow = (await screen.findByText('Later')).closest('list-item');
    const laterDeleteButton = laterRow?.querySelector('list-item-actions button');
    if (laterDeleteButton == null) throw new Error('The "Later" row has no delete control.');
    fireEvent.click(laterDeleteButton);

    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1));
    expect(onChange).toHaveBeenCalledWith([TAGS[0]]);
  });

  it('shows no delete control on its rows when deleting is turned off', async () => {
    renderInApp(<SimpleList label="Tags" value={TAGS} allowDelete={false} />);
    await screen.findByText('Urgent');
    expect(document.querySelector('list-item-actions')).toBeNull();
  });

  it('does not call onChange just because its items were shown', async () => {
    const onChange = vi.fn();
    renderInApp(<SimpleList label="Tags" value={TAGS} onChange={onChange} />);
    await screen.findByText('Urgent');
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows no Add button when adding is turned off', async () => {
    renderInApp(<SimpleList label="Tags" value={TAGS} allowAdd={false} />);
    await screen.findByText('Urgent');
    expect(screen.queryByRole('button', { name: 'Add' })).toBeNull();
  });
});

describe('useSimpleListItemDialog', () => {
  interface EditorProps {
    item: ReactListItem;
    allowDelete: boolean;
  }

  function Editor({ item, allowDelete }: EditorProps) {
    const { openSimpleListItemDialog } = useSimpleListItemDialog();
    const [result, setResult] = useState('none');
    const edit = useBound(async () => {
      const edited = await openSimpleListItemDialog(item, allowDelete);
      setResult(edited === null ? 'deleted' : (edited?.text?.toString() ?? 'undefined'));
    });
    return (
      <>
        <button onClick={edit}>Edit</button>
        <span data-testid="result">{result}</span>
      </>
    );
  }

  async function expectResult(result: string) {
    await waitFor(() => {
      endDialogFadeOut();
      expect(screen.getByTestId('result').textContent).toBe(result);
    });
  }

  it('edits an existing item and resolves to the edited item on Save', async () => {
    renderInApp(<Editor item={TAGS[0]} allowDelete />);
    fireEvent.click(screen.getByText('Edit'));

    expect(await screen.findByRole('dialog', { name: 'Edit Item' })).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toHaveValue('Urgent');
    await act(async () => { fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Very urgent' } }); });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await expectResult('Very urgent');
  });

  it('resolves to null when an existing item is deleted', async () => {
    renderInApp(<Editor item={TAGS[0]} allowDelete />);
    fireEvent.click(screen.getByText('Edit'));

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));

    await expectResult('deleted');
  });

  it('offers no Delete button when deleting is not allowed', async () => {
    renderInApp(<Editor item={TAGS[0]} allowDelete={false} />);
    fireEvent.click(screen.getByText('Edit'));

    await screen.findByRole('dialog', { name: 'Edit Item' });
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });
});
