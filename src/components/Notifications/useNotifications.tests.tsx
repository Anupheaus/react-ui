import { act, fireEvent, render, screen } from '@testing-library/react';
import { toast } from 'react-hot-toast';
import { NotificationsProvider } from './NotificationsProvider';
import { useNotifications } from './useNotifications';

// Notifications show as toasts: success, error, warning (with a warning icon) and info. They close by themselves after
// their timeout (5s by default); a timeout of 0 keeps one open until its own close button is pressed.

type Notifications = ReturnType<typeof useNotifications>;

let notifications: Notifications | undefined;

function Notifier() {
  notifications = useNotifications();
  return null;
}

function renderNotifications() {
  render(<NotificationsProvider><Notifier /></NotificationsProvider>);
  if (notifications == null) throw new Error('useNotifications did not render');
  return notifications;
}

/** The toast element that holds the given message. */
function getToast(message: string): HTMLElement {
  return screen.getByText(message).closest('[role="status"]')?.parentElement as HTMLElement;
}

beforeEach(() => {
  notifications = undefined;
  // react-hot-toast checks for reduced motion; jsdom has no matchMedia.
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => void 0, removeEventListener: () => void 0, addListener: () => void 0, removeListener: () => void 0 }));
});

afterEach(() => {
  act(() => { toast.remove(); });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('useNotifications', () => {
  it.each([
    { kind: 'success', show: (api: Notifications) => api.showSuccess },
    { kind: 'error', show: (api: Notifications) => api.showError },
    { kind: 'warning', show: (api: Notifications) => api.showWarning },
    { kind: 'info', show: (api: Notifications) => api.showInfo },
  ])('shows a $kind toast with the message and no close button by default', async ({ kind, show }) => {
    const api = renderNotifications();
    act(() => { show(api)(`A ${kind} message`); });

    expect(await screen.findByText(`A ${kind} message`)).toBeInTheDocument();
    expect(getToast(`A ${kind} message`).querySelector('notification-button')).toBeNull();
  });

  it('shows a warning icon on a warning', async () => {
    const api = renderNotifications();
    act(() => { api.showWarning('Check the dates'); });
    await screen.findByText('Check the dates');
    expect(document.querySelector('icon[data-icon-type="warning"]')).not.toBeNull();
  });

  it('closes a toast by itself once its timeout has passed', async () => {
    vi.useFakeTimers();
    const api = renderNotifications();
    act(() => { api.showInfo('Saved a draft', { timeout: 1_000 }); });
    expect(screen.getByText('Saved a draft')).toBeInTheDocument();

    act(() => { vi.advanceTimersByTime(1_000); });
    // A dismissed toast is removed after its exit animation.
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(screen.queryByText('Saved a draft')).toBeNull();
  });

  it.each([
    { kind: 'success', show: (api: Notifications) => api.showSuccess },
    { kind: 'error', show: (api: Notifications) => api.showError },
    { kind: 'warning', show: (api: Notifications) => api.showWarning },
    { kind: 'info', show: (api: Notifications) => api.showInfo },
  ])('keeps a $kind toast with no timeout open until its close button is pressed', async ({ kind, show }) => {
    vi.useFakeTimers();
    const api = renderNotifications();
    act(() => { show(api)(`Sticky ${kind}`, { timeout: 0 }); });

    // Far longer than any timeout: a toast with no timeout is still open.
    act(() => { vi.advanceTimersByTime(60_000); });
    const closeButton = screen.getByText(`Sticky ${kind}`).closest('notification-content')?.querySelector('notification-button button') as HTMLElement;
    expect(closeButton).not.toBeNull();
    expect(closeButton.querySelector('icon')).toHaveAttribute('data-icon-type', 'dialog-close');

    await act(async () => { fireEvent.click(closeButton); });
    // A dismissed toast is removed after its exit animation.
    act(() => { vi.advanceTimersByTime(2_000); });
    expect(screen.queryByText(`Sticky ${kind}`)).toBeNull();
  });

  it('shows the same message only once at a time', async () => {
    const api = renderNotifications();
    act(() => {
      api.showError('Could not save');
      api.showError('Could not save');
    });
    await screen.findByText('Could not save');
    expect(screen.getAllByText('Could not save')).toHaveLength(1);
  });
});
