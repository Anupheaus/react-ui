import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReCaptchaProps, ReCaptchaWrapperProps } from './Recaptcha';
import type { GReCaptcha } from './RecaptchaModels';
import { useRecaptcha } from './useRecaptcha';

interface RenderOptions {
  sitekey: string;
  theme: string;
  size: string;
  badge: string;
  callback(token: string): void;
  'expired-callback'(): void;
  'error-callback'(): void;
}

const WIDGET_ID = 7;

const { grecaptchaRef } = vi.hoisted(() => ({ grecaptchaRef: { current: undefined as GReCaptcha | undefined } }));

// The real wrapper injects `grecaptcha` once Google's script has loaded; here it is supplied directly.
vi.mock('./RecaptchaWrapper', async () => {
  const { ReCaptcha } = await import('./Recaptcha');
  return {
    ReCaptchaWrapper: (props: ReCaptchaWrapperProps) => <ReCaptcha {...props} grecaptcha={grecaptchaRef.current as GReCaptcha} />,
  };
});

function createGrecaptcha() {
  let options: RenderOptions | undefined;
  let nextToken = 'token-1';
  const grecaptcha = {
    enterprise: {
      render: vi.fn((_container: HTMLElement, renderOptions: object) => { options = renderOptions as RenderOptions; return WIDGET_ID; }),
      execute: vi.fn(() => { options?.callback(nextToken); }),
      getResponse: vi.fn(() => nextToken),
    },
  };
  return {
    grecaptcha,
    getOptions: () => options,
    setNextToken: (token: string) => { nextToken = token; },
  };
}

function renderRecaptcha(props: Partial<ReCaptchaProps> = {}) {
  const hook = renderHook(() => useRecaptcha());
  const { ReCaptcha } = hook.result.current;
  const view = render(<ReCaptcha sitekey="site-key" className="captcha" {...props} />);
  return { ...hook, ...view };
}

afterEach(() => {
  grecaptchaRef.current = undefined;
});

describe('useRecaptcha', () => {
  it('renders the widget with the site key and default options', () => {
    const { grecaptcha, getOptions } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;

    const { container } = renderRecaptcha();

    expect(grecaptcha.enterprise.render).toHaveBeenCalledTimes(1);
    expect(getOptions()).toMatchObject({ sitekey: 'site-key', theme: 'light', size: 'normal', badge: 'bottomright' });
    expect(container.querySelector('.captcha')).not.toBeNull();
  });

  it('resolves execute() with the token and reports it through onChange', async () => {
    const { grecaptcha } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    const onChange = vi.fn();
    const { result } = renderRecaptcha({ onChange });

    let token: string | undefined;
    await act(async () => { token = await result.current.execute(); });

    expect(grecaptcha.enterprise.execute).toHaveBeenCalledWith(WIDGET_ID);
    expect(token).toBe('token-1');
    expect(onChange).toHaveBeenCalledWith('token-1');
  });

  it('runs an execute() requested before the widget mounted once it has mounted', async () => {
    const { grecaptcha } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    const { result } = renderHook(() => useRecaptcha());

    const tokenPromise = result.current.execute();
    expect(grecaptcha.enterprise.execute).not.toHaveBeenCalled();

    const { ReCaptcha } = result.current;
    render(<ReCaptcha sitekey="site-key" />);

    await expect(tokenPromise).resolves.toBe('token-1');
    expect(grecaptcha.enterprise.execute).toHaveBeenCalledWith(WIDGET_ID);
  });

  it('gives the widget id and current response once rendered', () => {
    const { grecaptcha } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    const { result } = renderHook(() => useRecaptcha());
    expect(result.current.getWidgetId()).toBeNull();
    expect(result.current.getValue()).toBeNull();

    const { ReCaptcha } = result.current;
    render(<ReCaptcha sitekey="site-key" />);

    expect(result.current.getWidgetId()).toBe(WIDGET_ID);
    expect(result.current.getValue()).toBe('token-1');
    expect(grecaptcha.enterprise.getResponse).toHaveBeenCalledWith(WIDGET_ID);
  });

  it('rejects the pending token and clears the value when the token expires', async () => {
    const { grecaptcha, getOptions } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    grecaptcha.enterprise.execute.mockImplementation(() => void 0);
    const onChange = vi.fn();
    const onExpired = vi.fn();
    const { result } = renderRecaptcha({ onChange, onExpired });

    const tokenPromise = result.current.execute();
    act(() => { getOptions()?.['expired-callback'](); });

    await expect(tokenPromise).rejects.toThrow('Token expired.');
    expect(onExpired).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(undefined);
  });

  it('rejects the pending token when the widget errors', async () => {
    const { grecaptcha, getOptions } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    grecaptcha.enterprise.execute.mockImplementation(() => void 0);
    const onErrored = vi.fn();
    const { result } = renderRecaptcha({ onErrored });

    const tokenPromise = result.current.execute();
    act(() => { getOptions()?.['error-callback'](); });

    await expect(tokenPromise).rejects.toThrow('Token errored.');
    expect(onErrored).toHaveBeenCalledTimes(1);
  });

  it('reset() gives a fresh promise so the next execute() resolves with the new token', async () => {
    const { grecaptcha, setNextToken } = createGrecaptcha();
    grecaptchaRef.current = grecaptcha;
    const { result } = renderRecaptcha();
    await expect(result.current.execute()).resolves.toBe('token-1');

    act(() => { result.current.reset(); });
    setNextToken('token-2');

    await expect(result.current.execute()).resolves.toBe('token-2');
  });

  it('renders nothing and rejects execute() when grecaptcha has not loaded', async () => {
    const { result, container } = renderRecaptcha();

    expect(container.innerHTML).toBe('');
    expect(result.current.getValue()).toBeNull();
    await expect(result.current.execute()).rejects.toThrow('grecaptcha not loaded yet.');
  });

  it('renders the reCAPTCHA notice with links to the privacy policy and terms', () => {
    const { result } = renderHook(() => useRecaptcha());
    const { ReCaptchaNotice } = result.current;

    render(<ReCaptchaNotice />);

    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy');
    expect(screen.getByRole('link', { name: 'Terms of Service' })).toHaveAttribute('href', 'https://policies.google.com/terms');
  });
});
