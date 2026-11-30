import { act, render } from '@testing-library/react';
import { UIState } from '../../providers/UIStateProvider';
import { Markdown } from './Markdown';

// The preview renders raw HTML (rehype-raw), so markdown that carries an iframe, a script, an event handler or a
// javascript: link would run same-origin. Callers sanitise what they pass in, but the component is a second barrier.

const HOSTILE_MARKDOWN = [
  '<iframe srcdoc="<script>parent.hacked = true</script>"></iframe>',
  '',
  '<script>window.hacked = true;</script>',
  '',
  '<img src="x" onerror="window.hacked = true">',
  '',
  '[click me](javascript:alert(1))',
].join('\n');

const TERMS_MARKDOWN = [
  '# Terms and conditions',
  '',
  '## Payment',
  '',
  '- A **deposit** is due on acceptance.',
  '- The balance is due on fitting.',
  '',
  'Read more at [our website](https://example.com/terms), [email us](mailto:office@example.com) or [call us](tel:01234567890).',
].join('\n');

class IntersectionObserverStub {
  observe() { return undefined; }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

function renderMarkdown(value: string, isReadOnly: boolean): HTMLElement {
  const { container } = render(
    <UIState isReadOnly={isReadOnly}>
      <Markdown value={value} />
    </UIState>,
  );
  return container;
}

describe('Markdown', () => {
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe.each([
    { mode: 'read-only', isReadOnly: true },
    { mode: 'live preview', isReadOnly: false },
  ])('$mode', ({ isReadOnly }) => {
    it('renders no iframe, script, event handler or javascript: link', () => {
      const container = renderMarkdown(HOSTILE_MARKDOWN, isReadOnly);
      const preview = container.querySelector('.wmde-markdown');

      expect(preview).not.toBeNull();
      expect(preview?.querySelector('iframe')).toBeNull();
      expect(preview?.querySelector('script')).toBeNull();
      expect(preview?.querySelector('[onerror]')).toBeNull();
      expect(preview?.querySelector('a[href^="javascript:"]')).toBeNull();
    });

    it('still renders headings, lists, bold and https, mailto and tel links', () => {
      const container = renderMarkdown(TERMS_MARKDOWN, isReadOnly);
      const preview = container.querySelector('.wmde-markdown');

      expect(preview?.querySelector('h1')?.textContent).toContain('Terms and conditions');
      expect(preview?.querySelector('h2')?.textContent).toContain('Payment');
      expect(preview?.querySelectorAll('ul > li')).toHaveLength(2);
      expect(preview?.querySelector('strong')?.textContent).toBe('deposit');
      expect(preview?.querySelector('a[href="https://example.com/terms"]')?.textContent).toBe('our website');
      expect(preview?.querySelector('a[href="mailto:office@example.com"]')?.textContent).toBe('email us');
      expect(preview?.querySelector('a[href="tel:01234567890"]')?.textContent).toBe('call us');
    });
  });
});

// The preview watches a sentinel at its top and bottom: a shadow shows on each edge with more content beyond it, and
// reaching the bottom calls onScrolledToBottom (once) and, when a scroll prompt is shown, removes the prompt.

interface ObservedSentinels {
  callback: IntersectionObserverCallback;
  targets: Element[];
}

let observed: ObservedSentinels | undefined;

class RecordingIntersectionObserver {
  constructor(callback: IntersectionObserverCallback) { observed = { callback, targets: [] }; }
  observe(target: Element) { observed?.targets.push(target); }
  unobserve() { return undefined; }
  disconnect() { return undefined; }
}

interface SentinelVisibility {
  isTopVisible: boolean;
  isBottomVisible: boolean;
}

/** Tell the preview whether its top and bottom sentinels are in view. */
function reportSentinels({ isTopVisible, isBottomVisible }: SentinelVisibility) {
  if (observed == null) throw new Error('The preview is not observing its sentinels');
  const [topSentinel, bottomSentinel] = observed.targets;
  const entries = [
    { target: topSentinel, isIntersecting: isTopVisible },
    { target: bottomSentinel, isIntersecting: isBottomVisible },
  ] as IntersectionObserverEntry[];
  act(() => { observed?.callback(entries, {} as IntersectionObserver); });
}

/** The elements drawn after the editor: the top shadow, the bottom shadow and, when shown, the scroll prompt. */
function getOverlays(container: HTMLElement): Element[] {
  const wrapper = container.querySelector('.w-md-editor')?.parentElement;
  return Array.from(wrapper?.children ?? []).slice(1);
}

describe('Markdown scroll tracking', () => {
  beforeEach(() => {
    observed = undefined;
    vi.stubGlobal('IntersectionObserver', RecordingIntersectionObserver);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows a shadow on each edge with more content beyond it', () => {
    const { container } = render(<UIState isReadOnly><Markdown value={TERMS_MARKDOWN} /></UIState>);
    const [topShadow, bottomShadow] = getOverlays(container);
    expect(topShadow).not.toHaveClass('is-visible');
    expect(bottomShadow).not.toHaveClass('is-visible');

    reportSentinels({ isTopVisible: false, isBottomVisible: false });
    expect(topShadow).toHaveClass('is-visible');
    expect(bottomShadow).toHaveClass('is-visible');

    reportSentinels({ isTopVisible: true, isBottomVisible: true });
    expect(topShadow).not.toHaveClass('is-visible');
    expect(bottomShadow).not.toHaveClass('is-visible');
  });

  it('calls onScrolledToBottom once the bottom is reached, and only once', () => {
    const onScrolledToBottom = vi.fn();
    render(<UIState isReadOnly><Markdown value={TERMS_MARKDOWN} onScrolledToBottom={onScrolledToBottom} /></UIState>);

    reportSentinels({ isTopVisible: true, isBottomVisible: false });
    expect(onScrolledToBottom).not.toHaveBeenCalled();

    reportSentinels({ isTopVisible: false, isBottomVisible: true });
    reportSentinels({ isTopVisible: false, isBottomVisible: false });
    reportSentinels({ isTopVisible: false, isBottomVisible: true });
    expect(onScrolledToBottom).toHaveBeenCalledTimes(1);
  });

  it('asks the reader to scroll to the bottom until they have', () => {
    const { container } = render(<UIState isReadOnly><Markdown value={TERMS_MARKDOWN} showScrollPrompt label="Terms" /></UIState>);
    const scrollPrompt = getOverlays(container)[2];
    expect(scrollPrompt?.children).toHaveLength(2);

    reportSentinels({ isTopVisible: false, isBottomVisible: true });

    expect(getOverlays(container)).toHaveLength(2);
    expect(scrollPrompt?.isConnected).toBe(false);
  });
});
