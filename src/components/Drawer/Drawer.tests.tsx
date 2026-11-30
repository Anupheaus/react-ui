import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { DrawerProps } from './Drawer';
import { useDrawer } from './useDrawer';

// A drawer opens from openDrawer and closes from its close button, closeDrawer, a click on the backdrop or Escape. Either
// of the last two can be turned off, and onClose can veto a close by returning false.

interface HarnessProps extends DrawerProps {
  children?: ReactNode;
}

function Harness(props: HarnessProps) {
  const { Drawer, openDrawer, closeDrawer } = useDrawer();
  return (
    <>
      <button onClick={openDrawer}>Open</button>
      <button onClick={closeDrawer}>Close from outside</button>
      <Drawer title="Customer" headerActions={<button>Header action</button>} {...props}>
        <span>Drawer body</span>
      </Drawer>
    </>
  );
}

function open() {
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
}

async function expectClosed() {
  await waitFor(() => expect(screen.queryByText('Drawer body')).toBeNull());
}

function getBackdrop(): HTMLElement {
  return document.querySelector('.MuiBackdrop-root') as HTMLElement;
}

describe('Drawer', () => {
  it('is closed until opened, then shows its title, header actions and content', () => {
    render(<Harness />);
    expect(screen.queryByText('Drawer body')).toBeNull();

    open();
    expect(screen.getByText('Drawer body')).toBeInTheDocument();
    expect(screen.getByText('Customer').closest('drawer-title-text')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Header action' })).toBeInTheDocument();
  });

  it('slides in from the right by default and from the bottom when asked', () => {
    const { unmount } = render(<Harness className="right-drawer" />);
    open();
    expect(document.querySelector('.MuiDrawer-paperAnchorRight')).toHaveClass('right-drawer');
    unmount();

    render(<Harness position="bottom" />);
    open();
    expect(document.querySelector('.MuiDrawer-paperAnchorBottom')).not.toBeNull();
  });

  it('closes from its close button, telling onClose why', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    open();

    fireEvent.click(document.querySelector('drawer-title-text')?.previousElementSibling as HTMLElement);

    expect(onClose).toHaveBeenCalledWith('drawerClosed');
    await expectClosed();
  });

  it('closes from closeDrawer', async () => {
    render(<Harness />);
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Close from outside', hidden: true }));
    await expectClosed();
  });

  it('closes on a backdrop click and on Escape', async () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);
    open();
    fireEvent.click(getBackdrop());
    expect(onClose).toHaveBeenLastCalledWith('backdropClick');
    await expectClosed();

    open();
    fireEvent.keyDown(screen.getByText('Drawer body'), { key: 'Escape' });
    expect(onClose).toHaveBeenLastCalledWith('escapeKeyDown');
    await expectClosed();
  });

  it('stays open on a backdrop click or Escape when those are turned off', () => {
    const onClose = vi.fn();
    render(<Harness onClose={onClose} disableBackdropClick disableEscapeKeyDown />);
    open();

    fireEvent.click(getBackdrop());
    fireEvent.keyDown(screen.getByText('Drawer body'), { key: 'Escape' });

    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText('Drawer body')).toBeInTheDocument();
  });

  it('stays open when onClose returns false', async () => {
    const onClose = vi.fn(() => false);
    render(<Harness onClose={onClose} />);
    open();

    fireEvent.click(getBackdrop());

    expect(onClose).toHaveBeenCalledWith('backdropClick');
    // Give a close transition the chance to run, had one started.
    await new Promise(resolve => setTimeout(resolve, 300));
    expect(screen.getByText('Drawer body')).toBeInTheDocument();
  });
});
