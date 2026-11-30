import { act, render, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { useContext } from 'react';
import { createSubscription } from './createSubscription';
import { getSubscriptionContext } from './subscriptionInternals';
import { useSubscription } from './useSubscription';
import { useSubscriptionProvider } from './useSubscriptionProvider';
import { LoggerProvider } from '../LoggerProvider/LoggerProvider';

interface SubscribePayload {
  topic: string;
}

type Invoke = (payload: string, groupId?: string) => Promise<void>;
type SubscriptionApi = ReturnType<typeof useSubscription<SubscribePayload, string>>;
type OnSubscribed = (id: string, payload: SubscribePayload, callback: (payload: string) => void, groupId?: string, groupCreated?: boolean, debug?: boolean) => void;
type OnUnsubscribed = (id: string, groupId?: string, groupDestroyed?: boolean, debug?: boolean) => void;

interface HarnessProps {
  subscription: ReturnType<typeof createSubscription<SubscribePayload, string>>;
  onInvoke(invoke: Invoke): void;
  onSubscribed?: OnSubscribed;
  onUnsubscribed?: OnUnsubscribed;
  children: ReactNode;
}

function Harness({ subscription, onInvoke, onSubscribed, onUnsubscribed, children }: HarnessProps) {
  const { invoke, Provider } = useSubscriptionProvider(subscription);
  onInvoke(invoke);
  return (
    <LoggerProvider loggerName="tests" logger={undefined}>
      <Provider onSubscribed={onSubscribed} onUnsubscribed={onUnsubscribed}>{children}</Provider>
    </LoggerProvider>
  );
}

interface SubscriberProps {
  subscription: ReturnType<typeof createSubscription<SubscribePayload, string>>;
  onApi(api: SubscriptionApi): void;
  onReceive(payload: string): void;
}

function Subscriber({ subscription, onApi, onReceive }: SubscriberProps) {
  onApi(useSubscription(subscription, onReceive));
  return null;
}

function setup(props: { onSubscribed?: OnSubscribed; onUnsubscribed?: OnUnsubscribed; config?: Parameters<typeof createSubscription>[0] } = {}) {
  const subscription = createSubscription<SubscribePayload, string>(props.config);
  const refs: { invoke?: Invoke; first?: SubscriptionApi; second?: SubscriptionApi } = {};
  const firstReceived = vi.fn();
  const secondReceived = vi.fn();
  const view = render(
    <Harness subscription={subscription} onInvoke={invoke => { refs.invoke = invoke; }} onSubscribed={props.onSubscribed} onUnsubscribed={props.onUnsubscribed}>
      <Subscriber subscription={subscription} onApi={api => { refs.first = api; }} onReceive={firstReceived} />
      <Subscriber subscription={subscription} onApi={api => { refs.second = api; }} onReceive={secondReceived} />
    </Harness>,
  );
  return { ...view, refs, firstReceived, secondReceived };
}

describe('SubscriptionProvider — groups', () => {
  it('only calls the subscribers of the group that is invoked', async () => {
    const { refs, firstReceived, secondReceived } = setup();
    await act(async () => {
      await refs.first?.subscribe({ topic: 'a' }, 'group-a');
      await refs.second?.subscribe({ topic: 'b' }, 'group-b');
    });

    await act(async () => { await refs.invoke?.('for group a', 'group-a'); });

    expect(firstReceived).toHaveBeenCalledWith('for group a');
    expect(secondReceived).not.toHaveBeenCalled();
  });

  it('calls nobody when invoking a group that has no subscribers', async () => {
    const { refs, firstReceived, secondReceived } = setup();
    await act(async () => { await refs.first?.subscribe({ topic: 'a' }, 'group-a'); });

    await act(async () => { await refs.invoke?.('for nobody', 'empty-group'); });

    expect(firstReceived).not.toHaveBeenCalled();
    expect(secondReceived).not.toHaveBeenCalled();
  });

  it('tells onSubscribed about the payload and whether the subscription created the group', async () => {
    const onSubscribed = vi.fn<OnSubscribed>();
    const { refs } = setup({ onSubscribed });

    await act(async () => {
      await refs.first?.subscribe({ topic: 'a' }, 'group-a');
      await refs.second?.subscribe({ topic: 'a' }, 'group-a');
    });

    expect(onSubscribed).toHaveBeenNthCalledWith(1, expect.any(String), { topic: 'a' }, expect.any(Function), 'group-a', true, undefined);
    expect(onSubscribed).toHaveBeenNthCalledWith(2, expect.any(String), { topic: 'a' }, expect.any(Function), 'group-a', undefined, undefined);
  });

  it('tells onUnsubscribed when the last subscriber leaves and the group is destroyed', async () => {
    const onUnsubscribed = vi.fn<OnUnsubscribed>();
    const { refs } = setup({ onUnsubscribed });
    await act(async () => {
      await refs.first?.subscribe({ topic: 'a' }, 'group-a');
      await refs.second?.subscribe({ topic: 'a' }, 'group-a');
    });

    act(() => { refs.first?.unsubscribe(); });
    expect(onUnsubscribed).toHaveBeenLastCalledWith(expect.any(String), 'group-a', undefined, undefined);

    act(() => { refs.second?.unsubscribe(); });
    expect(onUnsubscribed).toHaveBeenLastCalledWith(expect.any(String), 'group-a', true, undefined);
  });

  it('moves a subscriber to a new group when it subscribes again with a different group', async () => {
    const onUnsubscribed = vi.fn<OnUnsubscribed>();
    const { refs, firstReceived } = setup({ onUnsubscribed });
    await act(async () => { await refs.first?.subscribe({ topic: 'a' }, 'group-a'); });

    await act(async () => { await refs.first?.subscribe({ topic: 'b' }, 'group-b'); });

    expect(onUnsubscribed).toHaveBeenCalledWith(expect.any(String), 'group-a', true, undefined);
    await act(async () => { await refs.invoke?.('old group', 'group-a'); });
    expect(firstReceived).not.toHaveBeenCalled();
    await act(async () => { await refs.invoke?.('new group', 'group-b'); });
    expect(firstReceived).toHaveBeenCalledWith('new group');
  });

  it('gives a late subscriber the last payload sent to its group when configured to', async () => {
    const { refs, secondReceived } = setup({ config: { onSubscribingCallbackAction: 'callWithLastPayload' } });
    await act(async () => { await refs.first?.subscribe({ topic: 'a' }, 'group-a'); });
    await act(async () => { await refs.invoke?.('latest news', 'group-a'); });

    await act(async () => { await refs.second?.subscribe({ topic: 'a' }, 'group-a'); });

    expect(secondReceived).toHaveBeenCalledWith('latest news');
  });

  it('calls the callback set with onCallback as well as the one given to the hook', async () => {
    const { refs, firstReceived } = setup();
    const extraCallback = vi.fn();
    act(() => { refs.first?.onCallback(extraCallback); });
    await act(async () => { await refs.first?.subscribe({ topic: 'a' }); });

    await act(async () => { await refs.invoke?.('to everyone'); });

    expect(firstReceived).toHaveBeenCalledWith('to everyone');
    expect(extraCallback).toHaveBeenCalledWith('to everyone');
  });
});

describe('createSubscription — without a provider', () => {
  it('has a default context whose subscribe and unsubscribe throw', () => {
    const subscription = createSubscription<SubscribePayload, string>();
    const context = getSubscriptionContext(subscription);
    if (context == null) throw new Error('expected createSubscription to register a context');
    const { result } = renderHook(() => useContext(context));

    expect(result.current.isValid).toBe(false);
    expect(() => result.current.subscribe('id', { topic: 'a' }, () => void 0)).toThrow('SubscriptionProvider not found');
    expect(() => result.current.unsubscribe('id')).toThrow('SubscriptionProvider not found');
  });
});
