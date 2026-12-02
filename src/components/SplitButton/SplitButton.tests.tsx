import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ReactListItem } from '../../models';
import { UIState } from '../../providers/UIStateProvider';
import { DefaultTheme, ThemeProvider } from '../../theme';
import { SplitButton } from './SplitButton';
import type { SplitButtonProps } from './SplitButton';

// The main button always runs the same action. The drop-down offers every action, and choosing one runs it without
// changing what the main button says or does.

class MockResizeObserver {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'ResizeObserver', { writable: true, configurable: true, value: MockResizeObserver });
});

function setup(props: Partial<SplitButtonProps> = {}) {
  const onAssess = vi.fn();
  const onRepair = vi.fn();
  const onClick = vi.fn();
  const items: ReactListItem[] = [
    { id: 'assess', text: 'Book an assess visit', onClick: onAssess },
    { id: 'repair', text: 'Book a repair visit', onClick: onRepair },
  ];
  render(<ThemeProvider theme={DefaultTheme}><SplitButton items={items} defaultItemId="repair" onClick={onClick} {...props} /></ThemeProvider>);
  return { onAssess, onRepair, onClick };
}

const mainButton = () => screen.getByRole('button', { name: 'Book a repair visit' });
const openMenu = () => fireEvent.click(screen.getByRole('button', { name: 'More options' }));
const menuItem = async (text: string) => (await screen.findAllByText(text)).map(element => element.closest('list-item')).find(Boolean) as HTMLElement;
const forItem = (id: string) => expect.objectContaining({ id, item: expect.objectContaining({ id }) });

describe('SplitButton', () => {
  it('runs the default item from the main button', () => {
    const { onRepair, onAssess, onClick } = setup();
    fireEvent.click(mainButton());
    expect(onRepair).toHaveBeenCalledWith(forItem('repair'));
    expect(onClick).toHaveBeenCalledWith(forItem('repair'));
    expect(onAssess).not.toHaveBeenCalled();
  });

  it('uses the first item when there is no default item id', () => {
    const { onAssess } = setup({ defaultItemId: undefined });
    fireEvent.click(screen.getByRole('button', { name: 'Book an assess visit' }));
    expect(onAssess).toHaveBeenCalledTimes(1);
  });

  it('runs a chosen item, closes the menu and leaves the main button as it was', async () => {
    const { onAssess, onRepair, onClick } = setup();
    openMenu();
    fireEvent.click(await menuItem('Book an assess visit'));
    expect(onAssess).toHaveBeenCalledWith(forItem('assess'));
    expect(onClick).toHaveBeenCalledWith(forItem('assess'));
    expect(onRepair).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByText('Book an assess visit')).toBeNull());
    expect(mainButton()).toBeInTheDocument();
  });

  it('offers the default item in the menu too', async () => {
    const { onRepair } = setup();
    openMenu();
    fireEvent.click(await menuItem('Book a repair visit'));
    expect(onRepair).toHaveBeenCalledTimes(1);
  });

  it('lists the actions in the order given, not alphabetically', async () => {
    setup({ items: [{ id: 'whatsapp', text: 'WhatsApp' }, { id: 'email', text: 'Email' }], defaultItemId: undefined, label: 'Send' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await screen.findByText('Email');
    expect(Array.from(document.querySelectorAll('list-item')).map(element => element.textContent)).toEqual(['WhatsApp', 'Email']);
  });

  it('is a single menu button when given a label', async () => {
    const { onAssess, onClick } = setup({ label: 'More actions' });
    expect(screen.getAllByRole('button')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(onClick).not.toHaveBeenCalled();
    fireEvent.click(await menuItem('Book an assess visit'));
    expect(onAssess).toHaveBeenCalledTimes(1);
  });

  it('does not open or run anything when read-only', () => {
    const onClick = vi.fn();
    render(
      <ThemeProvider theme={DefaultTheme}>
        <UIState isReadOnly><SplitButton items={[{ id: 'repair', text: 'Book a repair visit' }]} onClick={onClick} /></UIState>
      </ThemeProvider>,
    );
    fireEvent.click(mainButton());
    openMenu();
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getAllByText('Book a repair visit')).toHaveLength(1);
  });

  it.each([
    ['the main button', async () => { fireEvent.click(mainButton()); }],
    ['the menu', async () => { openMenu(); fireEvent.click(await menuItem('Book a repair visit')); }],
  ])('hands on the item\'s data when run from %s', async (_source, run) => {
    const onClick = vi.fn();
    setup({ items: [{ id: 'repair', text: 'Book a repair visit', data: 'visit-42' }], onClick });
    await run();
    expect(onClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'repair', data: 'visit-42' }));
  });

  it('ignores further presses of the main button until its action has finished', async () => {
    let finish: () => void = () => undefined;
    const onClick = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    setup({ onClick });

    fireEvent.click(mainButton());
    fireEvent.click(mainButton());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(mainButton()).toHaveAttribute('aria-disabled', 'true');

    await act(async () => finish());
    fireEvent.click(mainButton());
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it('runs nothing and closes when the menu is dismissed', async () => {
    const { onClick } = setup();
    openMenu();
    fireEvent.keyDown(await menuItem('Book an assess visit'), { key: 'Escape' });
    await waitFor(() => expect(screen.queryByText('Book an assess visit')).toBeNull());
    expect(onClick).not.toHaveBeenCalled();
  });

  it('runs a menu item from the keyboard', async () => {
    const { onAssess } = setup();
    openMenu();
    fireEvent.keyDown(await menuItem('Book an assess visit'), { key: 'Enter' });
    expect(onAssess).toHaveBeenCalledTimes(1);
  });

  it('does not run a disabled item chosen from the menu', async () => {
    const onClick = vi.fn();
    setup({ items: [{ id: 'repair', text: 'Book a repair visit' }, { id: 'assess', text: 'Book an assess visit', isDisabled: true }], onClick });
    openMenu();
    fireEvent.click(await menuItem('Book an assess visit'));
    expect(onClick).not.toHaveBeenCalled();
  });

  it('still offers the other actions when the default item is disabled', async () => {
    const onClick = vi.fn();
    setup({ items: [{ id: 'repair', text: 'Book a repair visit', isDisabled: true }, { id: 'assess', text: 'Book an assess visit' }], onClick });
    openMenu();
    fireEvent.click(await menuItem('Book an assess visit'));
    expect(onClick).toHaveBeenCalledWith(forItem('assess'));
  });

  it.each([
    ['there are no items', { items: [] }],
    ['the default item id matches nothing', { defaultItemId: 'survey' }],
  ])('runs nothing from the main button when %s', (_case, props) => {
    const { onClick, onAssess, onRepair } = setup(props);
    const [main] = screen.getAllByRole('button');
    fireEvent.click(main!);
    expect(onClick).not.toHaveBeenCalled();
    expect(onAssess).not.toHaveBeenCalled();
    expect(onRepair).not.toHaveBeenCalled();
  });

  it('does not run a disabled default item', () => {
    const onClick = vi.fn();
    setup({ items: [{ id: 'repair', text: 'Book a repair visit', isDisabled: true }], onClick });
    fireEvent.click(mainButton());
    expect(onClick).not.toHaveBeenCalled();
  });
});
