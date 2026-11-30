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

  it('does not mutate the input array', () => {
    const selectedIds = ['window', 'handle'];
    processSelectedItemsWithSections(selectedIds, 5, items);
    expect(selectedIds).toEqual(['window', 'handle']);
  });
});
