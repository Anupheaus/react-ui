import { act, fireEvent, render, screen } from '@testing-library/react';
import { Icon } from '../Icon';
import { Button } from './Button';

const button = () => screen.getByRole('button');
const layers = () => Array.from(button().querySelectorAll('[data-label-layer]'));
const shownLabels = () => layers().filter(layer => !layer.hasAttribute('aria-hidden')).map(layer => layer.textContent);

describe('ButtonLabel layout', () => {
  it('keeps leading and trailing icons outside the labels, even inside a fragment', () => {
    render(<Button busyLabel="Sending..."><><Icon name="drawer-close" />Send<Icon name="drawer-close" /></></Button>);
    const children = Array.from(button().children).map(child => child.tagName.toLowerCase()).filter(tagName => tagName !== 'ui-ripple');
    const stackIndex = children.indexOf('span');
    expect(children.slice(0, stackIndex)).toHaveLength(1);
    expect(children[stackIndex + 1]).toBe(children[stackIndex - 1]);
    expect(layers().map(layer => layer.textContent)).toEqual(['Send', 'Sending...']);
  });

  it('adds no label layers to an icon-only button', () => {
    render(<Button busyLabel="Sending..."><Icon name="drawer-close" /></Button>);
    expect(layers()).toHaveLength(0);
  });
});

describe('Button outcome edge cases', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('drops the previous outcome at once when pressed again, and times the new one from its own end', async () => {
    let finish: () => void = () => undefined;
    const onSelect = () => new Promise<void>(resolve => { finish = resolve; });
    render(<Button onSelect={onSelect} busyLabel="Sending..." successLabel="Sent">Send</Button>);

    await act(async () => { fireEvent.click(button()); });
    await act(async () => { finish(); });
    expect(shownLabels()).toEqual(['Sent']);
    await act(async () => { vi.advanceTimersByTime(1_000); });

    await act(async () => { fireEvent.click(button()); });
    expect(button()).not.toHaveAttribute('data-flash');
    expect(shownLabels()).toEqual(['Sending...']);

    // The first outcome's timer must not cut the second one short
    await act(async () => { finish(); });
    await act(async () => { vi.advanceTimersByTime(1_000); });
    expect(button()).toHaveAttribute('data-flash', 'success');
  });

  it('leaves no timer behind when removed while showing an outcome', async () => {
    const { unmount } = render(<Button onSelect={() => Promise.resolve()}>Send</Button>);
    await act(async () => { fireEvent.click(button()); });
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
