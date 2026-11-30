import { useLayoutEffect, useState } from 'react';
import { createComponent } from '../Component';
import { DateTime } from 'luxon';
import { Flex } from '../Flex';

const aSecond = 1000;
const aMinute = 60 * aSecond;

/** Formats a count with its unit, using the singular for exactly one (e.g. "1 day", "2 days"). */
function formatUnit(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

interface Props {
  className?: string;
  to: DateTime;
  showSeconds?: boolean;
  showDays?: boolean;
  asReadable?: boolean;
}

export const Countdown = createComponent('Countdown', ({
  className,
  to,
  showSeconds = false,
  showDays = false,
  asReadable = false,
}: Props) => {
  const [content, setContent] = useState<string>('');

  useLayoutEffect(() => {
    const updateContent = () => {
      const now = DateTime.local();
      const diff = to.diff(now);
      const duration = diff.shiftTo('days', 'hours', 'minutes', 'seconds');
      const format = `${showDays ? 'd: ' : ''}hh:mm${showSeconds ? ':ss' : ''}`;
      if (asReadable) {
        const days = showDays ? formatUnit(duration.days, 'day') : '';
        const hoursAsNumber = duration.hours + (showDays ? 0 : duration.days * 24);
        const hours = hoursAsNumber === 0 && !showDays ? '' : formatUnit(hoursAsNumber, 'hour');
        const minutes = formatUnit(duration.minutes, 'minute');
        // The shift leaves any milliseconds in the seconds unit, so drop the fraction rather than show "1.5 seconds".
        const seconds = showSeconds ? formatUnit(Math.floor(duration.seconds), 'second') : '';
        setContent([days, hours, minutes, seconds].filter(v => v.trim().length > 0).join(', ').replace(/,([^,]*)$/, ' and$1'));
      } else {
        setContent(duration.toFormat(format));
      }
    };
    const intervalId = setInterval(updateContent, showSeconds ? aSecond : aMinute);
    updateContent();
    return () => clearInterval(intervalId);
  }, [to, showDays, showSeconds, asReadable]);

  return (
    <Flex tagName="countdown" className={className}>
      {content}
    </Flex>
  );
});
