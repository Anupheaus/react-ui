import type { DataFilterValueTypes } from '@anupheaus/common';
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { TableCellValue } from './TableCellValue';
import { UIState } from '../../providers/UIStateProvider/UIState';

const LOADABLE_TYPES: (DataFilterValueTypes | undefined)[] = ['date', 'currency', 'number', 'string', undefined];

describe('TableCellValue', () => {
  it('formats a Date value for date columns', () => {
    const { container } = render(<TableCellValue type="date" value={new Date(2024, 0, 15, 12)} />);
    expect(container.textContent).toBe('1/15/2024');
  });

  it('formats an ISO date string for date columns', () => {
    const { container } = render(<TableCellValue type="date" value="2024-03-05T10:00:00.000Z" />);
    expect(container.textContent).toMatch(/^3\/5\/2024$/);
  });

  it('shows an error icon when a date column has an invalid value', () => {
    const { container } = render(<TableCellValue type="date" value="not a date" />);
    expect(container.querySelector('[data-icon-type="error"]')).not.toBeNull();
  });

  it('shows a tick for true and a cross for anything else in boolean columns', () => {
    const { container: trueContainer } = render(<TableCellValue type="boolean" value />);
    expect(trueContainer.querySelector('[data-icon-type="tick"]')).not.toBeNull();

    const { container: falseContainer } = render(<TableCellValue type="boolean" value="yes" />);
    expect(falseContainer.querySelector('[data-icon-type="cross"]')).not.toBeNull();
  });

  it('formats currency values using the locale', () => {
    const { container } = render(<TableCellValue type="currency" value="1234.5" />);
    expect(container.textContent).toBe('$1,234.50');
  });

  it('renders number and untyped values as-is', () => {
    expect(render(<TableCellValue type="number" value={42} />).container.textContent).toBe('42');
    expect(render(<TableCellValue value="plain text" />).container.textContent).toBe('plain text');
  });

  it.each(LOADABLE_TYPES)('renders a text skeleton instead of the value while loading (type %s)', type => {
    const { container } = render(
      <UIState isLoading>
        <TableCellValue type={type} value="2024-03-05T10:00:00.000Z" />
      </UIState>,
    );
    expect(container.querySelector('skeleton')).not.toBeNull();
    expect(container.textContent).not.toContain('2024');
  });

  it('renders a circular skeleton for boolean columns while loading', () => {
    const { container } = render(
      <UIState isLoading>
        <TableCellValue type="boolean" value />
      </UIState>,
    );
    expect(container.querySelector('skeleton')).not.toBeNull();
    expect(container.querySelector('[data-icon-type="tick"]')).toBeNull();
  });
});
