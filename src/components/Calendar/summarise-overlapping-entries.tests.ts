import { summariseOverlappingEntries } from './summarise-overlapping-entries';

const at = (id: string, from: string, to: string) => ({ id, startDate: new Date(`2026-06-15T${from}:00`), endDate: new Date(`2026-06-15T${to}:00`) });
const summarise = () => ({ title: 'summary' });

describe('summariseOverlappingEntries', () => {
  it('replaces overlapping entries with one spanning them all', () => {
    const [summary, ...rest] = summariseOverlappingEntries([at('b', '10:00', '11:00'), at('a', '09:00', '12:00')], summarise);

    expect(rest).toHaveLength(0);
    expect(summary).toMatchObject({ title: 'summary', startDate: at('a', '09:00', '12:00').startDate, endDate: at('a', '09:00', '12:00').endDate });
    expect(summary!.groupedEntries?.map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('leaves entries that only touch as they are', () => {
    const result = summariseOverlappingEntries([at('a', '09:00', '10:00'), at('b', '10:00', '11:00')], summarise);

    expect(result.map(({ id }) => id)).toEqual(['a', 'b']);
  });

  it('keeps a group separate when no summary is given', () => {
    const result = summariseOverlappingEntries([at('a', '09:00', '11:00'), at('b', '10:00', '11:00')], () => undefined);

    expect(result.map(({ id }) => id)).toEqual(['a', 'b']);
  });
});
