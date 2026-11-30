import { describe, it, expect } from 'vitest';
import { processSelectedItemsWithSections } from './processSelectedItemsWithSections';
import type { SelectorItem } from './selector-models';

const items: SelectorItem[] = [
  { id: 'furniture', text: 'Furniture', subItems: [{ id: 'window', text: 'Window' }, { id: 'door', text: 'Door' }] },
  { id: 'fittings', text: 'Fittings', subItems: [{ id: 'handle', text: 'Handle' }] },
];

describe('processSelectedItemsWithSections', () => {
  it('drops ids that do not belong to any section', () => {
    expect(processSelectedItemsWithSections(['window', 'unknown', 'handle'], 5, items)).toEqual(['window', 'handle']);
  });

  it('preserves the original order of the ids it keeps', () => {
    expect(processSelectedItemsWithSections(['handle', 'door', 'window'], 5, items)).toEqual(['handle', 'door', 'window']);
  });

  it('keeps every selection within a single section when the limit is one', () => {
    expect(processSelectedItemsWithSections(['window', 'door'], 1, items)).toEqual(['window', 'door']);
  });

  it('keeps the newest selection and drops selections from other sections once the limit is reached', () => {
    expect(processSelectedItemsWithSections(['window', 'handle'], 1, items)).toEqual(['handle']);
  });

  it('keeps ids from an already-counted section after the limit is reached', () => {
    expect(processSelectedItemsWithSections(['window', 'handle', 'door'], 1, items)).toEqual(['window', 'door']);
  });

  it('keeps selections from as many sections as the limit allows', () => {
    expect(processSelectedItemsWithSections(['window', 'handle'], 2, items)).toEqual(['window', 'handle']);
  });

  it('does not mutate the input array', () => {
    const selectedIds = ['window', 'handle'];
    processSelectedItemsWithSections(selectedIds, 5, items);
    expect(selectedIds).toEqual(['window', 'handle']);
  });
});
