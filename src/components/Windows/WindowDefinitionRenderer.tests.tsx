import type { ComponentType } from 'react';
import { act, render } from '@testing-library/react';
import { vi } from 'vitest';
import { createWindow } from './createWindow';
import { WindowsManager } from './WindowsManager';
import type { WindowState } from './WindowsModels';

const MANAGER_ID = 'window-definition-renderer-tests';
/** How often a rendered window looks for its Windows host, and how long it keeps looking. */
const HOST_LOOKUP_INTERVAL_MS = 100;
const HOST_LOOKUP_TIMEOUT_MS = 5_000;

// Rendering a createWindow component in JSX is the legacy way of hosting its windows (see the Windows AGENTS.md); it is
// still supported through WindowDefinitionRenderer, which is what these tests cover.
const GreetingWindowDefinition = createWindow('DefinitionRendererGreetingWindow', ({ id }) => (name: string) => (
  <span data-window={id}>Hello {name}</span>
));

interface LegacyWindowHostProps {
  managerId: string;
}

/** The internal managerId prop is not part of the public window component type. */
const GreetingWindow = GreetingWindowDefinition as unknown as ComponentType<LegacyWindowHostProps> & { name: string; };

let manager: WindowsManager;

function createState(id: string, name: string): WindowState {
  return { id, definitionId: GreetingWindow.name, args: [name] };
}

async function openWindow(id: string, name: string): Promise<void> {
  await act(async () => {
    const opening = manager.open(createState(id, name));
    manager.endEvent(id, 'opening');
    await opening;
  });
}

function getGreetings(): string[] {
  return Array.from(document.querySelectorAll('[data-window]')).map(element => element.textContent ?? '');
}

beforeEach(() => {
  manager = WindowsManager.getOrCreate(MANAGER_ID, 'window-definition-renderer-tests-instance', 'windows');
});

afterEach(() => {
  WindowsManager.remove(MANAGER_ID);
  vi.useRealTimers();
});

describe('a window component rendered by its definition', () => {
  it('renders each window opened with its definition into the Windows host, with its arguments', async () => {
    const { getByTestId } = render(<>
      <div id={MANAGER_ID} data-testid="host" />
      <GreetingWindow managerId={MANAGER_ID} />
    </>);

    await openWindow('greeting-1', 'Ada');
    await openWindow('greeting-2', 'Grace');

    expect(getGreetings()).toEqual(['Hello Ada', 'Hello Grace']);
    expect(getByTestId('host').querySelector('[data-window="greeting-1"]')).not.toBeNull();
  });

  it('stops rendering windows once it is unmounted', async () => {
    const { rerender } = render(<>
      <div id={MANAGER_ID} />
      <GreetingWindow managerId={MANAGER_ID} />
    </>);
    await openWindow('greeting-1', 'Ada');

    rerender(<div id={MANAGER_ID} />);
    await openWindow('greeting-2', 'Grace');

    expect(getGreetings()).toEqual([]);
  });

  it('waits for the Windows host to appear before rendering the window into it', async () => {
    vi.useFakeTimers();
    const { rerender } = render(<GreetingWindow managerId={MANAGER_ID} />);
    await openWindow('greeting-1', 'Ada');
    expect(getGreetings()).toEqual([]);

    rerender(<>
      <div id={MANAGER_ID} />
      <GreetingWindow managerId={MANAGER_ID} />
    </>);
    await act(async () => { await vi.advanceTimersByTimeAsync(HOST_LOOKUP_INTERVAL_MS); });

    expect(getGreetings()).toEqual(['Hello Ada']);
  });

  it('gives up looking for a Windows host that never appears', async () => {
    vi.useFakeTimers();
    render(<GreetingWindow managerId={MANAGER_ID} />);
    await openWindow('greeting-1', 'Ada');

    expect(() => vi.advanceTimersByTime(HOST_LOOKUP_TIMEOUT_MS + HOST_LOOKUP_INTERVAL_MS)).toThrow(`Could not find Windows component with id "${MANAGER_ID}".`);
  });

  it('stops looking for the Windows host once the window has gone', async () => {
    vi.useFakeTimers();
    const { unmount } = render(<GreetingWindow managerId={MANAGER_ID} />);
    await openWindow('greeting-1', 'Ada');

    unmount();

    expect(() => vi.advanceTimersByTime(HOST_LOOKUP_TIMEOUT_MS + HOST_LOOKUP_INTERVAL_MS)).not.toThrow();
  });
});
