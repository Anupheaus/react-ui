import type { SelectorItem } from './selector-models';

/**
 * Limits the selection to at most `maxSectionsWithSelectableItems` distinct sections. The newest selections win: ids are
 * walked newest-first, a new section is counted only while the limit allows, and ids from an already-counted section are always kept.
 */
export function processSelectedItemsWithSections(selectedIds: string[], maxSectionsWithSelectableItems: number, items: SelectorItem[]): string[] {
  const sectionIds = new Set<string>();
  return selectedIds
    .slice()
    .reverse()
    .filter(id => {
      const section = items.find(sectionItem => sectionItem.id === id || sectionItem.subItems.findById(id) != null);
      if (section == null) return false;
      if (sectionIds.has(section.id)) return true;
      if (sectionIds.size >= maxSectionsWithSelectableItems) return false;
      sectionIds.add(section.id);
      return true;
    })
    .reverse();
}
