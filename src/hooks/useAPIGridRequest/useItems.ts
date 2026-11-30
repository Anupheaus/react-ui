import type { DataPagination, DeferredPromise} from '@anupheaus/common';
import { Error, is } from '@anupheaus/common';
import type { UseDataRequest, UseDataResponse } from '../../extensions';
import { useLayoutEffect, useMemo, useRef } from 'react';
import { breakDownRequests } from './breakDownRequests';
import { prepareItems } from './prepareItems';
import type { FullPagination } from './UseItemsModels';
import { saveItems } from './saveItems';
import { useForceUpdate } from '../useForceUpdate';
import { useDebounce } from '../useDebounce';
import type { UseActions } from '../useActions';
import { useOnRequest } from './useOnRequest';
import type { ListItemType } from '../../models';

export interface UseItemsActions {
  refresh(): void;
}

interface State<T extends ListItemType> {
  items: (T | DeferredPromise<T>)[];
  isLoading: boolean;
  total?: number;
  limit: number;
  offset: number;
  error?: Error;
}

interface Props<T extends ListItemType> {
  initialLimit?: number;
  items?: T[];
  actions?: UseActions<UseItemsActions>;
  onRequest?(request: UseDataRequest, response: (response: UseDataResponse<T>) => void): Promise<void>;
}

export function useItems<T extends ListItemType>({ initialLimit = 20, items, actions, onRequest }: Props<T>) {
  const cachedItems = useRef<(DeferredPromise<T> | T)[]>([]).current;
  const refresh = () => {
    cachedItems.clear();
    stateRef.current.total = undefined;
    makeRequest(lastPaginationRequestRef.current);
  };
  // Called every render so hook order never depends on onRequest; the items-change refresh only applies when it serves the requests.
  const defaultRequest = useOnRequest(items, () => { if (onRequest == null) refresh(); });
  const request = onRequest ?? defaultRequest;
  const asyncRequests = useRef(new Set<string>()).current;
  const currentRequestIdRef = useRef<string>('');
  const lastPaginationRequestRef = useRef<FullPagination>({ offset: 0, limit: initialLimit });
  actions?.({
    refresh,
  });
  const stateRef = useRef<State<T>>({ items: [], isLoading: true, total: initialLimit, ...lastPaginationRequestRef.current });
  const doDebouncedUpdate = useDebounce(useForceUpdate(), 25, 150);

  const makeRequest = (pagination: DataPagination, doUpdate = true) => {
    const fullPagination = lastPaginationRequestRef.current = { offset: 0, ...pagination } as FullPagination;
    // Requests from this call still awaiting a response. onRequest may respond synchronously (before its first await), in
    // which case the response arrives before the state below is set, so loading is derived from what is still pending.
    const pendingRequestIds = new Set<string>();
    const currentRequestId = currentRequestIdRef.current = Math.uniqueId();
    breakDownRequests({ offset: 0, ...pagination, total: stateRef.current.total, cachedItems }).map(async requestedPagination => {
      prepareItems(cachedItems, requestedPagination);
      const requestId = Math.uniqueId();
      asyncRequests.add(requestId);
      pendingRequestIds.add(requestId);
      try {
        await request({ requestId, pagination: requestedPagination }, ({ requestId: responseRequestId, items: responseItems, total }) => {
          asyncRequests.delete(responseRequestId);
          pendingRequestIds.delete(requestId);
          cachedItems.length = total;
          saveItems(cachedItems, responseItems, requestedPagination);
          if (currentRequestId !== currentRequestIdRef.current) return; // a new request has been made
          stateRef.current = {
            items: cachedItems?.slice(fullPagination.offset, fullPagination.offset + fullPagination.limit) ?? [],
            isLoading: asyncRequests.size !== 0,
            total,
            ...fullPagination,
          };
          doDebouncedUpdate();
        });
      } catch (e) {
        asyncRequests.delete(requestId);
        pendingRequestIds.delete(requestId);
        if (asyncRequests.size === 0 && stateRef.current.isLoading === true) {
          stateRef.current.isLoading = false;
          stateRef.current.total = 0;
          stateRef.current.items = [];
          if (is.errorLike(e)) stateRef.current.error = new Error(e);
          cachedItems.clear();
          doDebouncedUpdate();

        }
        //throw e;
      }
    });
    stateRef.current = {
      ...stateRef.current,
      items: cachedItems.slice(fullPagination.offset, fullPagination.offset + fullPagination.limit) ?? [],
      isLoading: pendingRequestIds.size > 0,
      ...fullPagination,
    };
    if (doUpdate) doDebouncedUpdate();
  };


  useMemo(() => {
    if (onRequest != null) return;
    makeRequest(lastPaginationRequestRef.current, false); // synchronous request and asynchronous prepare request
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the initial request is made once, on mount
  }, []);

  useLayoutEffect(() => {
    if (onRequest != null) {
      cachedItems.clear(); // clear out any synchronous preparations
      makeRequest(lastPaginationRequestRef.current, false); // asynchronous request
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the initial request is made once, on mount
  }, []);

  return {
    ...stateRef.current,
    request: (pagination: DataPagination) => makeRequest(pagination, true),
  };
}