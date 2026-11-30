import { act, render } from '@testing-library/react';
import { ReadOnlyValue } from './ReadOnlyValue';

function getValueText(container: HTMLElement): string | null | undefined {
  return container.querySelector('read-only-value')?.textContent;
}

describe('ReadOnlyValue', () => {
  it('formats a currency value with the default locale', () => {
    const { container } = render(<ReadOnlyValue type="currency" value={1234.5} />);
    expect(getValueText(container)).toBe('$1,234.50');
  });

  it('falls back to the default value, then zero, for a missing currency value', () => {
    const { container, rerender } = render(<ReadOnlyValue type="currency" defaultValue={7} />);
    expect(getValueText(container)).toBe('$7.00');
    rerender(<ReadOnlyValue type="currency" />);
    expect(getValueText(container)).toBe('$0.00');
  });

  it('rounds a number value to the given decimal places', () => {
    const { container, rerender } = render(<ReadOnlyValue type="number" value={3.14159} decimalPlaces={2} />);
    expect(getValueText(container)).toBe('3.14');
    rerender(<ReadOnlyValue type="number" value={3.6} />);
    expect(getValueText(container)).toBe('4');
  });

  it('uses the default value for a missing number value', () => {
    const { container } = render(<ReadOnlyValue type="number" defaultValue={12} />);
    expect(getValueText(container)).toBe('12');
  });

  it('shows the resolved value of a promise once it settles', async () => {
    let resolveValue: (value: number) => void = () => void 0;
    const value = new Promise<number>(resolve => { resolveValue = resolve; });
    const { container } = render(<ReadOnlyValue type="number" value={value} />);
    await act(async () => {
      resolveValue(42);
      await value;
    });
    expect(getValueText(container)).toBe('42');
  });
});
