import type { CalendarEntryRecord, CalendarEntrySummariser } from './CalendarModels';

const endOf = ({ startDate, endDate }: CalendarEntryRecord): number => (endDate ?? startDate).getTime();

/** Timed entries in start order, split into runs that overlap on one day. */
function groupOverlapping(entries: readonly CalendarEntryRecord[]): CalendarEntryRecord[][] {
  const sorted = [...entries].sort((first, second) => first.startDate.getTime() - second.startDate.getTime());
  const groups: CalendarEntryRecord[][] = [];
  let groupEnd = 0;
  sorted.forEach(entry => {
    const group = groups[groups.length - 1];
    const start = entry.startDate.getTime();
    if (group != null && start < groupEnd && group[0]!.startDate.toDateString() === entry.startDate.toDateString()) {
      group.push(entry);
      groupEnd = Math.max(groupEnd, endOf(entry));
      return;
    }
    groups.push([entry]);
    groupEnd = endOf(entry);
  });
  return groups;
}

/** Replaces each set of overlapping entries with the one entry `summarise` writes for it. */
export function summariseOverlappingEntries(entries: readonly CalendarEntryRecord[], summarise: CalendarEntrySummariser): CalendarEntryRecord[] {
  const allDay = entries.filter(({ isAllDay }) => isAllDay === true);
  const timed = groupOverlapping(entries.filter(({ isAllDay }) => isAllDay !== true)).flatMap(group => {
    const summary = group.length > 1 ? summarise(group) : undefined;
    if (summary == null) return group;
    return [{
      ...summary,
      id: `summary-${group.map(({ id }) => id).join('-')}`,
      startDate: group[0]!.startDate,
      endDate: new Date(Math.max(...group.map(endOf))),
      groupedEntries: group,
    }];
  });
  return [...allDay, ...timed];
}
