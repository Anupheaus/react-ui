import { act, render, screen } from '@testing-library/react';
import { UIState } from './UIState';
import { useUIState } from './useUIState';

function StateReader() {
  const { isLoading, isReadOnly, isCompact, isCompactAndReadOnly } = useUIState();
  return (
    <div data-testid="state">
      {`loading:${isLoading} readOnly:${isReadOnly} compact:${isCompact} compactAndReadOnly:${isCompactAndReadOnly}`}
    </div>
  );
}

function readState(): string {
  return screen.getByTestId('state').textContent ?? '';
}

describe('UIState', () => {
  it('provides the given states to its children', () => {
    render(<UIState isLoading isReadOnly isCompact><StateReader /></UIState>);
    expect(readState()).toBe('loading:true readOnly:true compact:true compactAndReadOnly:true');
  });

  it('leaves the context untouched for states it is not given', () => {
    render(<UIState><StateReader /></UIState>);
    expect(readState()).toBe('loading:false readOnly:false compact:false compactAndReadOnly:false');
  });

  it('keeps a parent loading or read-only state even when a child sets it to false', () => {
    render(
      <UIState isLoading isReadOnly>
        <UIState isLoading={false} isReadOnly={false}>
          <StateReader />
        </UIState>
      </UIState>,
    );
    expect(readState()).toBe('loading:true readOnly:true compact:false compactAndReadOnly:false');
  });

  it('lets a child override the compact state of its parent', () => {
    render(
      <UIState isCompact>
        <UIState isCompact={false}>
          <StateReader />
        </UIState>
      </UIState>,
    );
    expect(readState()).toBe('loading:false readOnly:false compact:false compactAndReadOnly:false');
  });
});

describe('useUIState — useManagedUIState', () => {
  it('shows children as loading while waitOnProcess runs, and not loading once it settles', async () => {
    let finishProcess: () => void = () => void 0;
    let waitOnProcess: ((delegate: () => Promise<void>) => Promise<void>) | undefined;

    function Managed() {
      const { useManagedUIState } = useUIState();
      const managed = useManagedUIState();
      waitOnProcess = managed.waitOnProcess;
      const { ManagedUIState } = managed;
      return <ManagedUIState><StateReader /></ManagedUIState>;
    }

    render(<Managed />);
    expect(readState()).toContain('loading:false');

    let processPromise: Promise<void> | undefined;
    act(() => {
      processPromise = waitOnProcess?.(() => new Promise<void>(resolve => { finishProcess = resolve; }));
    });
    expect(readState()).toContain('loading:true');

    await act(async () => {
      finishProcess();
      await processPromise;
    });
    expect(readState()).toContain('loading:false');
  });

  it('stops loading even when the process fails', async () => {
    let waitOnProcess: ((delegate: () => Promise<void>) => Promise<void>) | undefined;

    function Managed() {
      const managed = useUIState().useManagedUIState();
      waitOnProcess = managed.waitOnProcess;
      const { ManagedUIState } = managed;
      return <ManagedUIState><StateReader /></ManagedUIState>;
    }

    render(<Managed />);

    await act(async () => {
      await expect(waitOnProcess?.(async () => { throw new Error('process failed'); })).rejects.toThrow('process failed');
    });
    expect(readState()).toContain('loading:false');
  });

  it('still shows loading when ManagedUIState is given isLoading itself', () => {
    function Managed() {
      const { ManagedUIState } = useUIState().useManagedUIState();
      return <ManagedUIState isLoading><StateReader /></ManagedUIState>;
    }

    render(<Managed />);
    expect(readState()).toContain('loading:true');
  });
});
