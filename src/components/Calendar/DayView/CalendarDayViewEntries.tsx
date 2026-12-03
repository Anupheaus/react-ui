import { useMemo } from 'react';
import { createComponent } from '../../Component';
import { Flex } from '../../Flex';
import type { CalendarEntryRecord } from '../CalendarModels';
import { createStyles } from '../../../theme';
import { DateTime } from 'luxon';
import { calendarDayUtils } from './CalendarDayUtils';
import { layoutDayViewEntries, clipEntryToDay } from './CalendarDayViewLayout';
import { Icon } from '../../Icon';
import { useBound } from '../../../hooks';
import { useCalendarEntryHighlighting } from '../CalenderEntryHighlightProvider';
import { useCalendarEntryExpand } from '../useCalendarEntryExpand';

const useStyles = createStyles(({ surface: { shadows } }, { applyTransition }) => ({
  entries: {
    position: 'absolute',
    inset: 0,
    right: 30,
  },
  entriesFillColumn: {
    position: 'absolute',
    inset: 0,
  },
  entry: {
    position: 'absolute',
    left: 0,
    right: 0,
    ...applyTransition('opacity'),
  },
  // As the month view fades the others while one entry is under the pointer.
  isDehighlighted: {
    opacity: 0.3,
  },
  entryContent: {
    ...shadows.light,
    position: 'absolute',
    top: 0,
    left: 2,
    right: 2,
    bottom: 0,
    border: '1px solid rgba(0 0 0 / 20%)',
    borderRadius: 8,
    padding: '1px 2px',
    overflow: 'hidden',
    display: 'flex',
    alignItems: 'flex-start',
    gap: 4,
  },
  entryTitleWrapper: {
    flex: '1 1 auto',
    minWidth: 0,
    overflow: 'hidden',
    fontSize: 11,
    lineHeight: 1.3,
  },
}));

/** A CSS image of a colour or a gradient. */
const toImage = (value: string) => (value.includes('gradient(') ? value : `linear-gradient(${value}, ${value})`);

interface DayEntryProps {
  entry: CalendarEntryRecord;
  color: string;
  top: number;
  height: number;
  left: string;
  width: string;
  testId: string;
  onSelect(entry: CalendarEntryRecord): void;
}

const CalendarDayViewEntry = createComponent('CalendarDayViewEntry', ({
  entry, color, top, height, left, width, testId, onSelect,
}: DayEntryProps) => {
  const { css, join, useInlineStyle } = useStyles();
  const { highlight, dehighlight, isDehighlighted } = useCalendarEntryHighlighting(entry.id);
  const contentStyle = useInlineStyle(() => ({
    // `background`, so either colour may be a gradient; the accent is a strip painted over the left edge.
    background: entry.accentColor == null ? color : `${toImage(entry.accentColor)} left top / 7px 100% no-repeat border-box, ${color}`,
    ...(entry.accentColor != null ? { paddingLeft: 11 } : {}),
  }), [color, entry.accentColor]);
  const handleSelect = useBound(() => onSelect(entry));
  const { target, onMouseEnter, onMouseLeave, onClick, overlay } = useCalendarEntryExpand({
    content: entry.expandedTitle ?? entry.title, color, onSelect: handleSelect, isSummary: entry.expandedTitle != null, maxWidth: entry.expandedMaxWidth,
  });
  return (
    <Flex
      tagName="calendar-day-view-entry"
      className={join(css.entry, isDehighlighted && css.isDehighlighted)}
      style={{ top, height, left, width }}
      // On the element that holds the overlay too, so moving into the expanded entry is not leaving it.
      onMouseEnter={highlight}
      onMouseLeave={dehighlight}
    >
      <Flex
        tagName="calendar-day-view-entry-content"
        className={css.entryContent}
        style={contentStyle}
        testId={testId}
        ref={target}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
        onClickCapture={onClick}
      >
        {entry.icon != null && <Icon name={entry.icon} size="small" />}
        <Flex tagName="calendar-day-view-entry-title-wrapper" className={css.entryTitleWrapper}>
          {entry.title}
        </Flex>
      </Flex>
      {overlay}
    </Flex>
  );
});

interface Props {
  date: Date;
  startHour: number;
  endHour: number;
  entries: readonly CalendarEntryRecord[];
  hourHeight: number;
  fillColumn?: boolean;
  onSelect(entry: CalendarEntryRecord): void;
}

export const CalendarDayViewEntries = createComponent('CalendarDayViewEntries', ({
  date,
  startHour,
  entries,
  hourHeight,
  fillColumn = false,
  onSelect,
}: Props) => {
  const { css, theme, join } = useStyles();

  const renderedEntries = useMemo(() => {
    const luxonDate = DateTime.fromJSDate(date);
    const startOfDay = luxonDate.startOf('day').toJSDate();
    const endOfDay = luxonDate.endOf('day').toJSDate();
    const dayEntries = entries
      .map(entry => clipEntryToDay(entry, startOfDay, endOfDay))
      .filter((entry): entry is CalendarEntryRecord => entry != null);
    const laidOutSegments = layoutDayViewEntries(dayEntries);

    return laidOutSegments.map((laidOutSegment, index) => {
      const top = calendarDayUtils.getOffset(laidOutSegment.segmentStart, hourHeight, startHour);
      const height = calendarDayUtils.getOffset(laidOutSegment.segmentEnd, hourHeight, startHour) - top;
      const left = `${laidOutSegment.leftPercent}%`;
      const width = `${laidOutSegment.widthPercent}%`;
      const color = laidOutSegment.entry.color ?? theme.paletteColours[index % theme.paletteColours.length]!;
      return (
        <CalendarDayViewEntry
          key={`${laidOutSegment.entry.id}-${laidOutSegment.segmentStart.getTime()}`}
          entry={laidOutSegment.entry}
          color={color}
          top={top}
          height={height}
          left={left}
          width={width}
          testId={`calendar-day-view-entry-${index}`}
          onSelect={onSelect}
        />
      );
    });
  }, [entries, date, startHour, hourHeight, onSelect, theme.paletteColours]);

  return (
    <Flex tagName="calendar-day-view-entries" className={join(fillColumn ? css.entriesFillColumn : css.entries)}>
      {renderedEntries}
    </Flex>
  );
});
