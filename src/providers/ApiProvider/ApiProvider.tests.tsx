import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { MapOf } from '@anupheaus/common';
import { ApiProvider } from './ApiProvider';
import { useApi } from './useApi';
import { ApiFilterOperators } from './ApiProviderModels';

const TOKEN_STORAGE_KEY = 'api.auth.token';

interface Record {
  id: string;
  name: string;
}

interface WrapperProps {
  authToken?: string;
  tokenHeaderName?: string;
  headers?: MapOf<string>;
}

function createWrapper(props: WrapperProps = {}) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <ApiProvider {...props}>{children}</ApiProvider>;
  };
}

function jsonResponse(body: unknown, status = 200, headers: MapOf<string> = {}): Response {
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

const fetchMock = vi.fn<typeof fetch>();

// A Response body can only be read once, so every fetch gets a fresh one.
function respondWith(body: unknown, status = 200): void {
  fetchMock.mockImplementation(async () => jsonResponse(body, status));
}

function lastRequest(): { url: string; init: RequestInit; headers: MapOf<string> } {
  const [url, init = {}] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1];
  return { url: url as string, init, headers: init.headers as MapOf<string> };
}

beforeEach(() => {
  window.localStorage.clear();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useApi', () => {
  it('throws when used outside an ApiProvider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => void 0);
    expect(() => renderHook(() => useApi())).toThrow('ApiProvider is not valid');
    vi.mocked(console.error).mockRestore();
  });
});

describe('ApiProvider — requests', () => {
  it('get() sends a GET with JSON headers and returns the parsed body', async () => {
    respondWith({ id: '1', name: 'Alpha' });
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    const record = await result.current.get<Record>('/records/1');

    expect(record).toEqual({ id: '1', name: 'Alpha' });
    const { url, init, headers } = lastRequest();
    expect(url).toBe('/records/1');
    expect(init.method).toBe('GET');
    expect(headers['Content-Type']).toBe('application/json');
  });

  it('post() sends the data as a JSON body', async () => {
    respondWith({ id: '2', name: 'Beta' });
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    const created = await result.current.post<Record>('/records', { name: 'Beta' });

    expect(created).toEqual({ id: '2', name: 'Beta' });
    const { init } = lastRequest();
    expect(init.method).toBe('POST');
    expect(init.body).toBe(JSON.stringify({ name: 'Beta' }));
  });

  it('remove() sends a DELETE and resolves to undefined for a 204', async () => {
    respondWith(undefined, 204);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    await expect(result.current.remove('/records/1')).resolves.toBeUndefined();
    expect(lastRequest().init.method).toBe('DELETE');
  });

  it('query() sends a SEARCH with the request as its body', async () => {
    const response = { records: [{ id: '1', name: 'Alpha' }], totalRecordCount: 1 };
    respondWith(response);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });
    const request = { pagination: { offset: 0, limit: 10 } };

    await expect(result.current.query<Record>('/records', request)).resolves.toEqual(response);
    const { init } = lastRequest();
    expect(init.method).toBe('SEARCH');
    expect(init.body).toBe(JSON.stringify(request));
  });

  it('throws the message from an error response body', async () => {
    respondWith({ message: 'Record not found' }, 404);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    await expect(result.current.get('/records/missing')).rejects.toThrow('Record not found');
  });

  it('throws a status error when an error response has no message', async () => {
    respondWith({ detail: 'nope' }, 500);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    await expect(result.current.get('/records')).rejects.toThrow('Unexpected response status: 500');
  });
});

describe('ApiProvider — headers and auth token', () => {
  it('sends the provided auth token and headers', async () => {
    respondWith({});
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper({ authToken: 'abc', headers: { 'X-App': 'tests' } }) });

    await result.current.get('/records');

    expect(lastRequest().headers).toMatchObject({ 'Api-Token': 'abc', 'X-App': 'tests' });
  });

  it('uses a custom token header name', async () => {
    respondWith({});
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper({ authToken: 'abc', tokenHeaderName: 'X-Token' }) });

    await result.current.get('/records');

    expect(lastRequest().headers['X-Token']).toBe('abc');
    expect(lastRequest().headers['Api-Token']).toBeUndefined();
  });

  it('takes the auth token from the headers prop when no authToken is given', async () => {
    respondWith({});
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper({ headers: { authToken: 'from-headers' } }) });

    await result.current.get('/records');

    expect(lastRequest().headers['Api-Token']).toBe('from-headers');
  });

  it('adds, lists and removes context headers', async () => {
    respondWith({});
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    act(() => { result.current.addToHeaders('X-Tenant', 'acme'); });
    expect(result.current.getHeaders()).toEqual({ 'X-Tenant': 'acme' });
    await result.current.get('/records');
    expect(lastRequest().headers['X-Tenant']).toBe('acme');

    act(() => { result.current.removeFromHeaders('X-Tenant'); });
    expect(result.current.getHeaders()).toEqual({});
    await result.current.get('/records');
    expect(lastRequest().headers['X-Tenant']).toBeUndefined();
  });

  it('stores a token sent back by the server and uses it on later requests', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({}, 200, { 'Api-Token': 'renewed' }));
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    await act(async () => { await result.current.get('/login'); });

    expect(JSON.parse(window.localStorage.getItem(TOKEN_STORAGE_KEY) ?? 'null')).toBe('renewed');
    fetchMock.mockResolvedValueOnce(jsonResponse({}));
    await result.current.get('/records');
    expect(lastRequest().headers['Api-Token']).toBe('renewed');
  });

  it('setAuthToken() replaces the token sent with requests', async () => {
    respondWith({});
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper({ authToken: 'old' }) });

    act(() => { result.current.setAuthToken('new'); });
    await result.current.get('/records');

    expect(lastRequest().headers['Api-Token']).toBe('new');
  });
});

describe('ApiProvider — status code handlers', () => {
  it('calls the handler for a matching status and returns undefined when it reports it handled the response', async () => {
    respondWith({ message: 'Unauthorised' }, 401);
    const handler = vi.fn(() => true);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    act(() => { result.current.onStatusCode(401, handler); });

    await expect(result.current.get('/secure')).resolves.toBeUndefined();
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ status: 401 }));
  });

  it('carries on with normal handling when the handler does not claim the response', async () => {
    respondWith({ message: 'Unauthorised' }, 401);
    const handler = vi.fn(() => undefined);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    act(() => { result.current.onStatusCode(401, handler); });

    await expect(result.current.get('/secure')).rejects.toThrow('Unauthorised');
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('ignores handlers registered for other status codes', async () => {
    respondWith({ ok: true });
    const handler = vi.fn(() => true);
    const { result } = renderHook(() => useApi(), { wrapper: createWrapper() });

    act(() => { result.current.onStatusCode(401, handler); });

    await expect(result.current.get('/records')).resolves.toEqual({ ok: true });
    expect(handler).not.toHaveBeenCalled();
  });

  it('unregisters the handler when the caller unmounts', async () => {
    respondWith({ message: 'Unauthorised' }, 401);
    const handler = vi.fn(() => true);
    const wrapper = createWrapper();
    const { result: other } = renderHook(() => useApi(), { wrapper });
    const { result, unmount } = renderHook(() => useApi(), { wrapper });
    act(() => { result.current.onStatusCode(401, handler); });
    const { get } = result.current;

    unmount();

    await expect(get('/secure')).rejects.toThrow('Unauthorised');
    expect(handler).not.toHaveBeenCalled();
    expect(other.current.get).toBeDefined();
  });
});

describe('ApiFilterOperators', () => {
  it('gives the SQL symbol for an operator', () => {
    expect(ApiFilterOperators.getSymbolFor('equals')).toBe('=');
    expect(ApiFilterOperators.getSymbolFor('greaterThanOrEqualTo')).toBe('>=');
    expect(ApiFilterOperators.getSymbolFor('contains')).toBe('LIKE');
  });

  it('wraps the value in wildcards for contains and leaves other operators unchanged', () => {
    expect(ApiFilterOperators.applyValueModificationUsing('contains', 'abc')).toBe('%abc%');
    expect(ApiFilterOperators.applyValueModificationUsing('equals', 'abc')).toBe('abc');
    expect(ApiFilterOperators.applyValueModificationUsing('notEquals', 3)).toBe(3);
    expect(ApiFilterOperators.applyValueModificationUsing('greaterThan', 3)).toBe(3);
    expect(ApiFilterOperators.applyValueModificationUsing('lessThan', 3)).toBe(3);
    expect(ApiFilterOperators.applyValueModificationUsing('lessThanOrEqualTo', 3)).toBe(3);
    expect(ApiFilterOperators.applyValueModificationUsing('greaterThanOrEqualTo', 3)).toBe(3);
  });
});
