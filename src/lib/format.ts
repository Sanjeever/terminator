import { zonedParts, type CalendarParts } from './time';
import type { Locale } from '../types';

export const LOCALE_TAG: Record<Locale, string> = { en: 'en-GB', zh: 'zh-CN' };

const regionNames = new Map<string, Intl.DisplayNames | null>();

export function countryName(cc: string, locale: Locale): string {
  let dn = regionNames.get(locale);
  if (dn === undefined) {
    try {
      dn = new Intl.DisplayNames([LOCALE_TAG[locale]], { type: 'region' });
    } catch {
      dn = null;
    }
    regionNames.set(locale, dn);
  }
  try {
    return dn?.of(cc) ?? cc;
  } catch {
    return cc;
  }
}

export interface ClockParts {
  hour: string;
  minute: string;
  second: string;
}

export function clockParts(date: Date, timeZone: string): ClockParts {
  const p = zonedParts(date, timeZone);
  return {
    hour: String(p.hour).padStart(2, '0'),
    minute: String(p.minute).padStart(2, '0'),
    second: String(p.second).padStart(2, '0'),
  };
}

export function formatClock(date: Date, timeZone: string, withSeconds = false): string {
  const p = clockParts(date, timeZone);
  return withSeconds ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`;
}

export function formatTimeMs(ms: number | null, timeZone: string): string {
  if (ms === null) return '—';
  return formatClock(new Date(ms), timeZone);
}

export function formatDateLong(date: Date, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    timeZone,
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatDateMedium(date: Date, timeZone: string, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function formatCalendarShort(calendar: CalendarParts, locale: Locale): string {
  return new Intl.DateTimeFormat(LOCALE_TAG[locale], {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(Date.UTC(calendar.year, calendar.month - 1, calendar.day, 12)));
}

export function formatMonthShort(calendar: CalendarParts, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'en' ? 'en-US' : 'zh-CN', {
    timeZone: 'UTC',
    month: 'short',
  }).format(new Date(Date.UTC(calendar.year, calendar.month - 1, calendar.day, 12)));
}

export function formatUtc(date: Date, locale: Locale): { date: string; clock: string } {
  const tag = LOCALE_TAG[locale];
  return {
    date: new Intl.DateTimeFormat(tag, {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date),
    clock: formatClock(date, 'UTC', true),
  };
}

export function timeZoneLabel(date: Date, timeZone: string, locale: Locale): string {
  try {
    const parts = new Intl.DateTimeFormat(LOCALE_TAG[locale], {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    return parts.find((p) => p.type === 'timeZoneName')?.value ?? '';
  } catch {
    return '';
  }
}

export function coordString(lat: number, lon: number, locale: Locale, digits = 2): string {
  const ns = lat >= 0 ? (locale === 'zh' ? '北纬' : 'N') : locale === 'zh' ? '南纬' : 'S';
  const ew = lon >= 0 ? (locale === 'zh' ? '东经' : 'E') : locale === 'zh' ? '西经' : 'W';
  const la = `${Math.abs(lat).toFixed(digits)}°`;
  const lo = `${Math.abs(lon).toFixed(digits)}°`;
  if (locale === 'zh') return `${ns} ${la}，${ew} ${lo}`;
  return `${la} ${ns}, ${lo} ${ew}`;
}

/** Human duration such as "9h 25m" or "9小时25分". Rounds to the nearest minute below one day. */
export function formatDuration(ms: number, locale: Locale): string {
  const totalMin = Math.round(ms / 60_000);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (totalMin === 0) return locale === 'zh' ? '0时' : '0h';
  if (h === 0) return locale === 'zh' ? `${m}分` : `${m}m`;
  if (m === 0) return locale === 'zh' ? `${h}时` : `${h}h`;
  return locale === 'zh' ? `${h}时${String(m).padStart(2, '0')}分` : `${h}h ${m}m`;
}

/** Short signed duration for day length comparisons, e.g. "+18s", "−4m 12s". */
export function formatDelta(ms: number, locale: Locale): string {
  const totalSec = Math.round(ms / 1000);
  const sign = totalSec > 0 ? '+' : totalSec < 0 ? '−' : '±';
  let s = Math.abs(totalSec);
  const h = Math.floor(s / 3600);
  s -= h * 3600;
  const m = Math.floor(s / 60);
  s -= m * 60;
  const parts: string[] = [];
  if (h) parts.push(locale === 'zh' ? `${h}小时` : `${h}h`);
  if (m) parts.push(locale === 'zh' ? `${m}分` : `${m}m`);
  if (s || parts.length === 0) parts.push(locale === 'zh' ? `${s}秒` : `${s}s`);
  const body = locale === 'zh' ? parts.join('') : parts.join(' ');
  return `${sign}${body}`;
}
