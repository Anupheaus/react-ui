import { act, renderHook, waitFor } from '@testing-library/react';
import type { DataPagination } from '@anupheaus/common';
import { Error as CommonError } from '@anupheaus/common';
import type { UseDataRequest, UseDataResponse } from '../../extensions';
import type { UseItemsActions } from './useItems';
import { useItems } from './useItems';

interface Item {
  id: string;
  text: string;
}

type Respond = (response: UseDataResponse<Item>) => void;

function createItems(count: number, prefix = 'item'): Item[] {
  return Array.from({ length: count }, (_value, index) => ({ id: `${prefix}-${index}`, text: `${prefix} ${index}` }));
}

function respondFrom(source: Item[]) {
  return async ({ requestId, pagination: { offset = 0, limit } }: UseDataRequest, respond: Respond): Promise<void> => {
    respond({ requestId, items: source.slice(offset, offset + limit), total: source.length });
  };
}

describe('useItems — static items', () => {
  it('serves the first page of the provided items synchronously', () => {
    const items = createItems(5);
    const { result } = renderHook(() => useItems<Item>({ items }));

    expect(result.current.items).toEqual(items);
    expect(result.current.offset).toBe(0);
    expect(result.current.limit).toBe(20);
  });

  it('reports the total once the debounced update has run', async () => {
    const items = createItems(5);
    const { result } = renderHook(() => useItems<Item>({ items }));

    await waitFor(() => expect(result.current.total).toBe(5));
  });

  it('is not loading once the provided items have been served', async () => {
    const items = createItems(5);
    const { result } = renderHook(() => useItems<Item>({ items }));

    await waitFor(() => expect(result.current.total).toBe(5));
    expect(result.current.isLoading).toBe(false);
  });

  it('is not loading after paging through the provided items', async () => {
    const items = createItems(60);
    const { result } = renderHook(() => useItems<Item>({ items, initialLimit: 10 }));

    act(() => { result.current.request({ offset: 50, limit: 10 }); });

    await waitFor(() => expect(result.current.items).toEqual(items.slice(50, 60)));
    expect(result.current.isLoading).toBe(false);
  });

  it('pages through the items when request is called with a new offset', async () => {
    const items = createItems(60);
    const { result } = renderHook(() => useItems<Item>({ items, initialLimit: 10 }));

    act(() => { result.current.request({ offset: 50, limit: 10 }); });

    await waitFor(() => expect(result.current.items).toEqual(items.slice(50, 60)));
    expect(result.current.offset).toBe(50);
    expect(result.current.limit).toBe(10);
  });

  it('reloads from the new array when the items prop changes', async () => {
    const firstItems = createItems(3, 'first');
    const secondItems = createItems(4, 'second');
    const { result, rerender } = renderHook(({ items }) => useItems<Item>({ items }), { initialProps: { items: firstItems } });

    rerender({ items: secondItems });

    await waitFor(() => expect(result.current.items).toEqual(secondItems));
    expect(result.current.total).toBe(4);
  });

  it('serves an empty list when no items are provided', async () => {
    const { result } = renderHook(() => useItems<Item>({}));

    await waitFor(() => expect(result.current.total).toBe(0));
    expect(result.current.items).toEqual([]);
  });
});

describe('useItems — onRequest', () => {
  it('asks for the initial page with the initial limit', async () => {
    const onRequest = vi.fn(respondFrom(createItems(10)));
    renderHook(() => useItems<Item>({ onRequest, initialLimit: 20 }));

    await waitFor(() => expect(onRequest).toHaveBeenCalledTimes(1));
    const [request] = onRequest.mock.calls[0];
    expect(request.pagination).toEqual({ offset: 0, limit: 20 });
    expect(typeof request.requestId).toBe('string');
  });

  it('shows the items and total the response gives, and stops loading', async () => {
    const source = createItems(10);
    const onRequest = async (request: UseDataRequest, respond: Respond): Promise<void> => {
      await Promise.resolve();
      await respondFrom(source)(request, respond);
    };
    const { result } = renderHook(() => useItems<Item>({ onRequest }));

    await waitFor(() => expect(result.current.total).toBe(10));
    expect(result.current.items).toEqual(source);
    expect(result.current.isLoading).toBe(false);
  });

  it('stops loading when the response is given synchronously, before onRequest first awaits', async () => {
    const source = createItems(10);
    const { result } = renderHook(() => useItems<Item>({ onRequest: respondFrom(source) }));

    await waitFor(() => expect(result.current.total).toBe(10));
    expect(result.current.items).toEqual(source);
    expect(result.current.isLoading).toBe(false);
  });

  it('keeps loading while a request is still outstanding', async () => {
    const onRequest = vi.fn(async (): Promise<void> => { /* never responds */ });
    const { result } = renderHook(() => useItems<Item>({ onRequest }));

    await waitFor(() => expect(onRequest).toHaveBeenCalledTimes(1));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
    expect(result.current.isLoading).toBe(true);
  });

  it('only requests the part of a new page that is not already cached', async () => {
    const source = createItems(100);
    const onRequest = vi.fn(respondFrom(source));
    const { result } = renderHook(() => useItems<Item>({ onRequest, initialLimit: 20 }));
    await waitFor(() => expect(result.current.total).toBe(100));
    onRequest.mockClear();

    act(() => { result.current.request({ offset: 10, limit: 20 }); });

    await waitFor(() => expect(result.current.items).toEqual(source.slice(10, 30)));
    const requestedPaginations = onRequest.mock.calls.map(([request]) => request.pagination);
    expect(requestedPaginations).toEqual([{ offset: 20, limit: 30 }]);
  });

  it('surfaces an error and clears the items when the request fails', async () => {
    const onRequest = vi.fn(async (): Promise<void> => { throw new globalThis.Error('Server unavailable'); });
    const { result } = renderHook(() => useItems<Item>({ onRequest }));

    await waitFor(() => expect(result.current.error).toBeDefined());
    expect(result.current.error).toBeInstanceOf(CommonError);
    expect(result.current.error?.message).toBe('Server unavailable');
    expect(result.current.isLoading).toBe(false);
    expect(result.current.total).toBe(0);
    expect(result.current.items).toEqual([]);
  });

  it('ignores a response that arrives after a newer request has been made', async () => {
    const pendingResponses: (() => void)[] = [];
    const source = createItems(100);
    const onRequest = vi.fn(async ({ requestId, pagination: { offset = 0, limit } }: UseDataRequest, respond: Respond): Promise<void> => {
      pendingResponses.push(() => respond({ requestId, items: source.slice(offset, offset + limit), total: source.length }));
    });
    const { result } = renderHook(() => useItems<Item>({ onRequest, initialLimit: 10 }));
    await waitFor(() => expect(pendingResponses).toHaveLength(1));
    act(() => { pendingResponses[0](); });
    await waitFor(() => expect(result.current.total).toBe(100));

    act(() => { result.current.request({ offset: 40, limit: 10 }); });
    act(() => { result.current.request({ offset: 80, limit: 10 }); });
    expect(pendingResponses).toHaveLength(3);

    // the response to the superseded request (offset 40) must not replace the page the latest request is showing
    act(() => { pendingResponses[1](); });
    // let the debounced re-render run (act flushes it) before checking the page shown
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 60)); });
    expect(result.current.offset).toBe(80);

    act(() => { pendingResponses[2](); });
    await waitFor(() => expect(result.current.items).toEqual(source.slice(80, 90)));
    expect(result.current.offset).toBe(80);
  });

  it('refresh() drops the cache and requests the current page again', async () => {
    const source = createItems(10);
    const onRequest = vi.fn(respondFrom(source));
    let actions: UseItemsActions | undefined;
    const setActions = (newActions: UseItemsActions) => { actions = newActions; };
    const { result } = renderHook(() => useItems<Item>({ onRequest, actions: setActions }));
    await waitFor(() => expect(result.current.total).toBe(10));
    onRequest.mockClear();

    act(() => { actions?.refresh(); });

    await waitFor(() => expect(onRequest).toHaveBeenCalledTimes(1));
    const requestedPagination: DataPagination = onRequest.mock.calls[0][0].pagination;
    // with the total forgotten, it reads ahead one block past the current page
    expect(requestedPagination).toEqual({ offset: 0, limit: 40 });
  });
});
