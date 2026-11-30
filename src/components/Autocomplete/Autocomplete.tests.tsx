import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactListItem } from '../../models';
import type { AutocompletePopupProps } from './Autocomplete';
import { Autocomplete } from './Autocomplete';

const FRUITS: ReactListItem[] = [
  { id: 'apple', text: 'Apple' },
  { id: 'apricot', text: 'Apricot' },
  { id: 'banana', text: 'Banana' },
];

function getInput(container: HTMLElement): HTMLInputElement {
  return container.querySelector('input') as HTMLInputElement;
}

async function typeInto(input: HTMLInputElement, value: string): Promise<void> {
  await act(async () => {
    fireEvent.change(input, { target: { value } });
  });
}

async function openPopup(): Promise<void> {
  await act(async () => {
    fireEvent.click(screen.getByRole('button'));
  });
}

function SearchEcho({ search }: AutocompletePopupProps) {
  return <div data-testid="popup-override">searching {search}</div>;
}

describe('Autocomplete', () => {
  it('shows the text of the item whose id is the value', () => {
    const { container } = render(<Autocomplete values={FRUITS} value="banana" />);
    expect(getInput(container).value).toBe('Banana');
  });

  it('shows the text of the value once the values it belongs to are provided', () => {
    const { container, rerender } = render(<Autocomplete value="banana" />);
    expect(getInput(container).value).toBe('');
    rerender(<Autocomplete values={FRUITS} value="banana" />);
    expect(getInput(container).value).toBe('Banana');
  });

  it('shows the text of an item given as the value', () => {
    const { container } = render(<Autocomplete value={{ id: 'kiwi', text: 'Kiwi' }} />);
    expect(getInput(container).value).toBe('Kiwi');
  });

  it('shows nothing when the value is not one of the values', () => {
    const { container } = render(<Autocomplete values={FRUITS} value="mango" />);
    expect(getInput(container).value).toBe('');
  });

  it('keeps short searches as typed without completing them', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    await typeInto(input, 'ap');
    expect(input.value).toBe('ap');
  });

  it('completes a search from the values and selects the completed part', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    await typeInto(input, 'apr');
    expect(input.value).toBe('Apricot');
    expect(input.selectionStart).toBe(3);
    expect(input.selectionEnd).toBe(7);
  });

  it('does not complete a search that matches nothing', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    await typeInto(input, 'xyz');
    expect(input.value).toBe('xyz');
  });

  it('honours a custom minimum search length', async () => {
    const { container } = render(<Autocomplete values={FRUITS} minSearchLength={1} />);
    const input = getInput(container);
    await typeInto(input, 'b');
    expect(input.value).toBe('Banana');
  });

  it('completes a search from onGetValues, asking for a single match', async () => {
    const onGetValues = vi.fn(async (search: string) => FRUITS.filter(fruit => fruit.text.toLowerCase().startsWith(search)));
    const { container } = render(<Autocomplete onGetValues={onGetValues} />);
    const input = getInput(container);
    await typeInto(input, 'ban');
    expect(onGetValues).toHaveBeenCalledWith('ban', { limit: 1 });
    expect(input.value).toBe('Banana');
  });

  it('ignores an onGetValues search that finds nothing', async () => {
    const onGetValues = vi.fn(async () => []);
    const { container } = render(<Autocomplete onGetValues={onGetValues} />);
    const input = getInput(container);
    await typeInto(input, 'zzz');
    expect(input.value).toBe('zzz');
  });

  it('removes the completed part on backspace while it is selected', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    await typeInto(input, 'apr');
    let event = true;
    await act(async () => {
      event = fireEvent.keyDown(input, { key: 'Backspace' });
    });
    // The default backspace is prevented, since the selection range is moved back by one instead.
    expect(event).toBe(false);
    expect(input.selectionStart).toBe(2);
  });

  it('lets backspace through when nothing is selected', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    await typeInto(input, 'ap');
    input.setSelectionRange(2, 2);
    expect(fireEvent.keyDown(input, { key: 'Backspace' })).toBe(true);
  });

  it('lets modifier and other keys through', async () => {
    const { container } = render(<Autocomplete values={FRUITS} />);
    const input = getInput(container);
    expect(fireEvent.keyDown(input, { key: 'Shift' })).toBe(true);
    await act(async () => {
      expect(fireEvent.keyDown(input, { key: 'a' })).toBe(true);
    });
  });

  it('opens a menu of the values matching the search and reports the clicked item', async () => {
    const onChange = vi.fn();
    const { container } = render(<Autocomplete values={FRUITS} onChange={onChange} minSearchLength={10} />);
    await typeInto(getInput(container), 'Ap');
    await openPopup();
    expect(await screen.findByText('Apricot')).toBeInTheDocument();
    expect(screen.queryByText('Banana')).toBeNull();
    fireEvent.click(screen.getByText('Apricot').closest('menu-item') as HTMLElement);
    // A popup menu closes first and reports the click once its closing transition has finished.
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('apricot', expect.objectContaining({ id: 'apricot', text: 'Apricot' })));
  });

  it('opens a menu of every value when nothing has been typed', async () => {
    render(<Autocomplete values={FRUITS} />);
    await openPopup();
    expect(await screen.findByText('Banana')).toBeInTheDocument();
    expect(screen.getByText('Apple')).toBeInTheDocument();
  });

  it('loads the menu from onGetValues with the current search', async () => {
    const onGetValues = vi.fn(async () => [{ id: 'cherry', text: 'Cherry' }]);
    render(<Autocomplete onGetValues={onGetValues} />);
    await openPopup();
    expect(onGetValues).toHaveBeenCalledWith('');
    expect(await screen.findByText('Cherry')).toBeInTheDocument();
  });

  it('keeps the typed search when the menu is opened', async () => {
    const { container } = render(<Autocomplete values={FRUITS} overridePopup={SearchEcho} minSearchLength={10} />);
    const input = getInput(container);
    await typeInto(input, 'ban');
    await openPopup();
    expect(screen.getByTestId('popup-override')).toHaveTextContent('searching ban');
    expect(input.value).toBe('ban');
  });

  it('renders the override popup instead of a menu', async () => {
    render(<Autocomplete values={FRUITS} overridePopup={SearchEcho} />);
    await openPopup();
    expect(screen.getByTestId('popup-override')).toHaveTextContent(/^searching\s*$/);
    expect(screen.queryByText('Banana')).toBeNull();
  });
});
