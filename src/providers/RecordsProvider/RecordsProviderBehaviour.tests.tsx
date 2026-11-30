import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { RecordsProvider } from './RecordsProvider';
import { useRecordsProvider } from './useRecordsProvider';
import type { RecordsProviderContextEntry, RecordsProviderContextProps } from './RecordsProviderContext';
import { RecordsProviderContext } from './RecordsProviderContext';

interface Item {
  id: string;
  name: string;
  colour?: string;
}

type ChangeAction = 'MODIFIED' | 'DELETED' | 'REMOVED';
// useRecordsProvider is overloaded; going through a one-argument call picks the all-records form.
function useAllItems(typeId: string) { return useRecordsProvider<Item>(typeId); }
type AllRecordsProvider = ReturnType<typeof useAllItems>;

const TYPE_ID = 'items';
const outerItems: Item[] = [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }];

interface ReaderProps {
  onProvider(provider: AllRecordsProvider): void;
  onChange?(record: Item, action: ChangeAction): void;
}

function Reader({ onProvider, onChange }: ReaderProps) {
  const provider = useAllItems(TYPE_ID);
  provider.onChanged((record, action) => onChange?.(record, action));
  onProvider(provider);
  return null;
}

function NameList() {
  const { records } = useRecordsProvider<Item>(TYPE_ID);
  const names = Array.from(records.values()).map(record => record.name).join(',');
  return <div data-testid="names">{names}</div>;
}

function SingleName({ id }: { id: string }) {
  const { record } = useRecordsProvider<Item>(TYPE_ID, id);
  return <div data-testid={`single-${id}`}>{record?.name ?? 'none'}</div>;
}

function captureProvider() {
  const captured: { current?: AllRecordsProvider } = {};
  const onProvider = (provider: AllRecordsProvider) => { captured.current = provider; };
  return { captured, onProvider };
}

describe('useRecordsProvider', () => {
  it('throws when no typeId is given', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => renderHook(() => useRecordsProvider<Item>(''))).toThrow('The typeId for the records provider is required.');
    vi.mocked(console.error).mockRestore();
  });

  it('gives an empty, inert store when there is no RecordsProvider', () => {
    const { result } = renderHook(() => useRecordsProvider<Item>(TYPE_ID));
    expect(result.current.records.size).toBe(0);
    expect(result.current.get('a')).toBeUndefined();
    expect(() => result.current.upsert({ id: 'a', name: 'Alpha' })).not.toThrow();
  });

  it('gives undefined for a single record when no id is known', () => {
    const { result } = renderHook(() => useRecordsProvider<Item>(TYPE_ID, undefined as unknown as string), {
      wrapper: ({ children }: { children: ReactNode }) => <RecordsProvider typeId={TYPE_ID} records={outerItems}>{children}</RecordsProvider>,
    });
    expect(result.current.record).toBeUndefined();
  });
});

describe('RecordsProvider — upsert and change notification', () => {
  it('adds a new record, notifies subscribers and re-renders consumers that read records', () => {
    const { captured, onProvider } = captureProvider();
    const onChange = vi.fn();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <Reader onProvider={onProvider} onChange={onChange} />
        <NameList />
      </RecordsProvider>,
    );
    expect(screen.getByTestId('names')).toHaveTextContent('Alpha,Beta');

    act(() => { captured.current?.upsert({ id: 'c', name: 'Gamma' }); });

    expect(onChange).toHaveBeenCalledWith({ id: 'c', name: 'Gamma' }, 'MODIFIED');
    expect(captured.current?.get('c')).toEqual({ id: 'c', name: 'Gamma' });
    expect(screen.getByTestId('names')).toHaveTextContent('Alpha,Beta,Gamma');
  });

  it('merges an upsert into the existing record', () => {
    const { captured, onProvider } = captureProvider();
    render(<RecordsProvider typeId={TYPE_ID} records={outerItems}><Reader onProvider={onProvider} /></RecordsProvider>);

    act(() => { captured.current?.upsert({ id: 'a', colour: 'red' }); });

    expect(captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha', colour: 'red' });
  });

  it('gives a new record an id when it has none', () => {
    const { captured, onProvider } = captureProvider();
    const onChange = vi.fn();
    render(<RecordsProvider typeId={TYPE_ID}><Reader onProvider={onProvider} onChange={onChange} /></RecordsProvider>);

    act(() => { captured.current?.upsert({ name: 'Nameless' }); });

    const [[added]] = onChange.mock.calls;
    expect(typeof added.id).toBe('string');
    expect(added.id.length).toBeGreaterThan(0);
    expect(captured.current?.get()).toEqual([added]);
  });

  it('does nothing when the upsert changes nothing', () => {
    const { captured, onProvider } = captureProvider();
    const onChange = vi.fn();
    render(<RecordsProvider typeId={TYPE_ID} records={outerItems}><Reader onProvider={onProvider} onChange={onChange} /></RecordsProvider>);

    act(() => { captured.current?.upsert({ id: 'a', name: 'Alpha' }); });

    expect(onChange).not.toHaveBeenCalled();
  });

  it('re-renders a single-record consumer only for its own record', () => {
    const { captured, onProvider } = captureProvider();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <Reader onProvider={onProvider} />
        <SingleName id="a" />
      </RecordsProvider>,
    );
    expect(screen.getByTestId('single-a')).toHaveTextContent('Alpha');

    act(() => { captured.current?.upsert({ id: 'a', name: 'Alpha 2' }); });

    expect(screen.getByTestId('single-a')).toHaveTextContent('Alpha 2');
  });
});

describe('RecordsProvider — inheritance', () => {
  it('does not see the outer records when inherit is off', () => {
    const { captured, onProvider } = captureProvider();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <RecordsProvider typeId={TYPE_ID} records={[{ id: 'z', name: 'Zeta' }]}>
          <Reader onProvider={onProvider} />
        </RecordsProvider>
      </RecordsProvider>,
    );
    expect(captured.current?.get()).toEqual([{ id: 'z', name: 'Zeta' }]);
  });

  it('merges the outer records with its own when inherit is on', () => {
    const { captured, onProvider } = captureProvider();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <RecordsProvider typeId={TYPE_ID} inherit records={[{ id: 'b', name: 'Beta (inner)' }, { id: 'z', name: 'Zeta' }]}>
          <Reader onProvider={onProvider} />
        </RecordsProvider>
      </RecordsProvider>,
    );
    expect(captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha' });
    expect(captured.current?.get('b')).toEqual({ id: 'b', name: 'Beta (inner)' });
    expect(captured.current?.get('z')).toEqual({ id: 'z', name: 'Zeta' });
  });

  it('applies onMatchingInherited and onUnmatchingInherited when merging', () => {
    const { captured, onProvider } = captureProvider();
    const onMatchingInherited = vi.fn((provided: Item, inherited: Item) => ({ ...inherited, ...provided, colour: 'matched' }));
    const onUnmatchingInherited = vi.fn((inherited: Item) => ({ ...inherited, colour: 'inherited' }));
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <RecordsProvider typeId={TYPE_ID} inherit records={[{ id: 'b', name: 'Beta (inner)' }]}
          onMatchingInherited={onMatchingInherited} onUnmatchingInherited={onUnmatchingInherited}>
          <Reader onProvider={onProvider} />
        </RecordsProvider>
      </RecordsProvider>,
    );
    expect(onMatchingInherited).toHaveBeenCalledWith({ id: 'b', name: 'Beta (inner)' }, { id: 'b', name: 'Beta' }, 'b');
    expect(onUnmatchingInherited).toHaveBeenCalledWith({ id: 'a', name: 'Alpha' }, 'a');
    expect(captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha', colour: 'inherited' });
    expect(captured.current?.get('b')).toEqual({ id: 'b', name: 'Beta (inner)', colour: 'matched' });
  });

  it('passes an outer upsert down to an inheriting provider', () => {
    const outer = captureProvider();
    const inner = captureProvider();
    const onInnerChange = vi.fn();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <Reader onProvider={outer.onProvider} />
        <RecordsProvider typeId={TYPE_ID} inherit>
          <Reader onProvider={inner.onProvider} onChange={onInnerChange} />
        </RecordsProvider>
      </RecordsProvider>,
    );

    act(() => { outer.captured.current?.upsert({ id: 'c', name: 'Gamma' }); });

    expect(inner.captured.current?.get('c')).toEqual({ id: 'c', name: 'Gamma' });
    expect(onInnerChange).toHaveBeenCalledWith({ id: 'c', name: 'Gamma' }, 'MODIFIED');
  });

  it('keeps its own version of a record when an outer change is overridden by it', () => {
    const outer = captureProvider();
    const inner = captureProvider();
    const onInnerChange = vi.fn();
    const innerItems = [{ id: 'a', name: 'Alpha (inner)' }];
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <Reader onProvider={outer.onProvider} />
        <RecordsProvider typeId={TYPE_ID} inherit records={innerItems}>
          <Reader onProvider={inner.onProvider} onChange={onInnerChange} />
        </RecordsProvider>
      </RecordsProvider>,
    );

    act(() => { outer.captured.current?.upsert({ id: 'a', name: 'Alpha (outer edit)' }); });

    expect(inner.captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha (inner)' });
    expect(onInnerChange).not.toHaveBeenCalled();
  });

  it('ignores outer changes when it does not inherit', () => {
    const outer = captureProvider();
    const onInnerChange = vi.fn();
    render(
      <RecordsProvider typeId={TYPE_ID} records={outerItems}>
        <Reader onProvider={outer.onProvider} />
        <RecordsProvider typeId={TYPE_ID}>
          <Reader onProvider={() => void 0} onChange={onInnerChange} />
        </RecordsProvider>
      </RecordsProvider>,
    );

    act(() => { outer.captured.current?.upsert({ id: 'c', name: 'Gamma' }); });

    expect(onInnerChange).not.toHaveBeenCalled();
  });

  it('removes a record when the inherited source reports it deleted', () => {
    const inherited = new Map<string, Item>(outerItems.map(item => [item.id, item]));
    let notifyInherited: (record: Item, action: ChangeAction) => void = () => void 0;
    const entry: RecordsProviderContextEntry<Item> = {
      records: inherited,
      onChanged: delegate => { notifyInherited = delegate; },
      upsert: () => void 0,
      get: (() => void 0) as unknown as RecordsProviderContextEntry<Item>['get'],
    };
    const contextValue = new Map([[TYPE_ID, entry]]) as unknown as RecordsProviderContextProps;
    const inner = captureProvider();
    const onInnerChange = vi.fn();
    render(
      <RecordsProviderContext.Provider value={contextValue}>
        <RecordsProvider typeId={TYPE_ID} inherit>
          <Reader onProvider={inner.onProvider} onChange={onInnerChange} />
        </RecordsProvider>
      </RecordsProviderContext.Provider>,
    );
    expect(inner.captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha' });

    act(() => { notifyInherited({ id: 'a', name: 'Alpha' }, 'DELETED'); });
    expect(inner.captured.current?.get('a')).toBeUndefined();
    expect(onInnerChange).toHaveBeenCalledWith({ id: 'a', name: 'Alpha' }, 'DELETED');

    onInnerChange.mockClear();
    act(() => { notifyInherited({ id: 'missing', name: 'Missing' }, 'DELETED'); });
    expect(onInnerChange).not.toHaveBeenCalled();
  });

  it('adds the inherited records when inherit is switched on, and removes them when switched off', () => {
    const inner = captureProvider();
    // a stable array, so the inner store is not rebuilt from scratch on every render
    const innerItems = [{ id: 'b', name: 'Beta (inner)' }];
    const onInnerChange = vi.fn();
    function Tree({ inherit }: { inherit: boolean }) {
      return (
        <RecordsProvider typeId={TYPE_ID} records={outerItems}>
          <RecordsProvider typeId={TYPE_ID} inherit={inherit} records={innerItems}>
            <Reader onProvider={inner.onProvider} onChange={onInnerChange} />
          </RecordsProvider>
        </RecordsProvider>
      );
    }
    const { rerender } = render(<Tree inherit={false} />);
    expect(inner.captured.current?.get('a')).toBeUndefined();

    rerender(<Tree inherit />);
    expect(inner.captured.current?.get('a')).toEqual({ id: 'a', name: 'Alpha' });
    expect(inner.captured.current?.get('b')).toEqual({ id: 'b', name: 'Beta (inner)' });
    expect(onInnerChange).toHaveBeenCalledWith({ id: 'a', name: 'Alpha' }, 'MODIFIED');

    onInnerChange.mockClear();
    rerender(<Tree inherit={false} />);
    expect(inner.captured.current?.get('a')).toBeUndefined();
    expect(onInnerChange).toHaveBeenCalledWith({ id: 'a', name: 'Alpha' }, 'REMOVED');
    expect(inner.captured.current?.get('b')).toEqual({ id: 'b', name: 'Beta (inner)' });
  });
});
