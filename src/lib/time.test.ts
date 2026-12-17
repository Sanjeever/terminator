import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  localDateOf,
  localDayWindow,
  zonedParts,
  zonedTimeToUtc,
} from './time';
import {
  coordString,
  formatClock,
  formatDelta,
  formatDuration,
  formatUtc,
} from './format';
import { yearPosition, YEAR_DAYS, YEAR_HALF } from './almanac';

describe('time zone arithmetic', () => {
  it('converts wall-clock times to UTC across offsets and DST', () => {
    const winter = zonedTimeToUtc({ year: 2026, month: 1, day: 15 }, 12, 'America/New_York');
    expect(winter.toISOString()).toBe('2026-01-15T17:00:00.000Z');
    const summer = zonedTimeToUtc({ year: 2026, month: 7, day: 15 }, 12, 'America/New_York');
    expect(summer.toISOString()).toBe('2026-07-15T16:00:00.000Z');
    const kathmandu = zonedTimeToUtc({ year: 2026, month: 12, day: 17 }, 12, 'Asia/Kathmandu');
    expect(kathmandu.toISOString()).toBe('2026-12-17T06:15:00.000Z');
  });

  it('sees a 23-hour local day when clocks spring forward', () => {
    const noon = zonedTimeToUtc({ year: 2026, month: 3, day: 8 }, 12, 'America/New_York');
    const { startMs, endMs } = localDayWindow(noon, 'America/New_York');
    expect((endMs - startMs) / 3_600_000).toBe(23);
  });

  it('reads local calendar parts and advances dates over month ends', () => {
    const instant = new Date('2026-12-31T23:30:00Z');
    expect(localDateOf(instant, 'Asia/Shanghai')).toEqual({ year: 2027, month: 1, day: 1 });
    expect(localDateOf(instant, 'America/Los_Angeles')).toEqual({ year: 2026, month: 12, day: 31 });
    expect(addCalendarDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(zonedParts(new Date('2026-06-01T00:00:00Z'), 'Asia/Kolkata')).toMatchObject({ hour: 5, minute: 30 });
  });

  it('wraps the year ribbon around its centre', () => {
    expect(yearPosition(0)).toBeCloseTo(0.5, 6);
    expect(yearPosition(-YEAR_HALF)).toBeGreaterThan(0);
    expect(yearPosition(YEAR_HALF)).toBeLessThan(1);
    expect(YEAR_DAYS).toBe(365);
  });
});

describe('formatting', () => {
  it('formats clocks and UTC instants', () => {
    const d = new Date('2026-12-17T08:05:09Z');
    expect(formatClock(d, 'UTC', true)).toBe('08:05:09');
    expect(formatClock(d, 'Asia/Shanghai')).toBe('16:05');
    expect(formatUtc(d, 'en')).toEqual({ date: '17 Dec 2026', clock: '08:05:09' });
  });

  it('formats durations compactly in both languages', () => {
    expect(formatDuration(0, 'en')).toBe('0h');
    expect(formatDuration(0, 'zh')).toBe('0时');
    expect(formatDuration(1440 * 60_000, 'zh')).toBe('24时');
    expect(formatDuration((9 * 60 + 5) * 60_000, 'en')).toBe('9h 5m');
    expect(formatDuration((9 * 60 + 5) * 60_000, 'zh')).toBe('9时05分');
    expect(formatDuration(25 * 60_000, 'en')).toBe('25m');
    expect(formatDelta(41_000, 'zh')).toBe('+41秒');
    expect(formatDelta(-252_000, 'en')).toBe('−4m 12s');
    expect(formatDelta(0, 'en')).toBe('±0s');
  });

  it('formats coordinates for each language', () => {
    expect(coordString(31.2304, 121.4737, 'en')).toBe('31.23° N, 121.47° E');
    expect(coordString(-54.8108, -68.3159, 'zh')).toBe('南纬 54.81°，西经 68.32°');
  });
});
