// Time-zone arithmetic built on Intl. No date library.

export interface CalendarParts {
  year: number;
  month: number; // 1–12
  day: number; // 1–31
}

export interface ZonedParts extends CalendarParts {
  hour: number;
  minute: number;
  second: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = partsFormatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    partsFormatters.set(timeZone, f);
  }
  return f;
}

function readParts(date: Date, timeZone: string): ZonedParts {
  const parts = partsFormatter(timeZone).formatToParts(date);
  const num = (type: Intl.DateTimeFormatPartTypes): number => {
    const part = parts.find((p) => p.type === type);
    return part ? Number(part.value) : 0;
  };
  const hour = num('hour');
  return {
    year: num('year'),
    month: num('month'),
    day: num('day'),
    hour: hour === 24 ? 0 : hour,
    minute: num('minute'),
    second: num('second'),
  };
}

export function zonedParts(date: Date, timeZone: string): ZonedParts {
  return readParts(date, timeZone);
}

export function localDateOf(date: Date, timeZone: string): CalendarParts {
  const p = readParts(date, timeZone);
  return { year: p.year, month: p.month, day: p.day };
}

/** Offset of the zone from UTC at an instant, in milliseconds (east positive). */
export function tzOffsetMs(date: Date, timeZone: string): number {
  const p = readParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const wholeSecond = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - wholeSecond;
}

/** Convert a wall-clock time in a time zone to the corresponding UTC instant. */
export function zonedTimeToUtc(date: CalendarParts, hour: number, timeZone: string, minute = 0, second = 0): Date {
  const guess = Date.UTC(date.year, date.month - 1, date.day, hour, minute, second);
  let ts = guess - tzOffsetMs(new Date(guess), timeZone);
  ts = guess - tzOffsetMs(new Date(ts), timeZone);
  return new Date(ts);
}

export function addCalendarDays(date: CalendarParts, days: number): CalendarParts {
  const d = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function compareCalendar(a: CalendarParts, b: CalendarParts): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function calendarKey(date: CalendarParts): string {
  return `${date.year}-${String(date.month).padStart(2, '0')}-${String(date.day).padStart(2, '0')}`;
}

/** UTC instants bounding the local calendar day that contains `date`. */
export function localDayWindow(date: Date, timeZone: string): { date: CalendarParts; startMs: number; endMs: number } {
  const calendar = localDateOf(date, timeZone);
  const next = addCalendarDays(calendar, 1);
  const startMs = zonedTimeToUtc(calendar, 0, timeZone).getTime();
  const endMs = zonedTimeToUtc(next, 0, timeZone).getTime();
  return { date: calendar, startMs, endMs };
}

export function localMinutesOfDay(parts: ZonedParts): number {
  return parts.hour * 60 + parts.minute + parts.second / 60;
}
