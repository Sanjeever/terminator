import {
  MOONRISE_ALTITUDE,
  SUNRISE_ALTITUDE,
  dayLengthMinutes,
  findCrossings,
  lunarAltitude,
  moonPosition,
  solarAltitude,
  solarHourAngle,
  sunPosition,
} from './astro';
import {
  addCalendarDays,
  calendarKey,
  localDayWindow,
  zonedTimeToUtc,
  type CalendarParts,
} from './time';
import type { City } from '../types';

export const YEAR_HALF = 182;
export const YEAR_DAYS = YEAR_HALF * 2 + 1;

export type LightPhaseKey = 'day' | 'civil' | 'nautical' | 'astronomical' | 'night';

export function lightPhase(altitude: number): LightPhaseKey {
  if (altitude > SUNRISE_ALTITUDE) return 'day';
  if (altitude > -6) return 'civil';
  if (altitude > -12) return 'nautical';
  if (altitude > -18) return 'astronomical';
  return 'night';
}

export interface TwilightWindow {
  dawn: number | null;
  dusk: number | null;
}

export interface DayAlmanac {
  calendar: CalendarParts;
  startMs: number;
  endMs: number;
  sunrise: number | null;
  sunset: number | null;
  solarNoonMs: number;
  solarNoonAltitude: number;
  dayLengthMin: number;
  deltaYesterdayMs: number;
  civil: TwilightWindow;
  nautical: TwilightWindow;
  astronomical: TwilightWindow;
  moonrise: number | null;
  moonset: number | null;
  polarDay: boolean;
  polarNight: boolean;
}

function solarNoonUtc(city: City, calendar: CalendarParts): number {
  let t = zonedTimeToUtc(calendar, 12, city.tz).getTime();
  for (let i = 0; i < 4; i++) {
    const sun = sunPosition(new Date(t));
    const H = solarHourAngle(sun, city.lon);
    t -= (H / 15) * 3_600_000;
  }
  return t;
}

function analyticDayLengthAtNoon(city: City, calendar: CalendarParts): number {
  const noon = zonedTimeToUtc(calendar, 12, city.tz);
  const sun = sunPosition(noon);
  return dayLengthMinutes(city.lat, sun.declination);
}

export function buildDayAlmanac(city: City, date: Date): DayAlmanac {
  const { date: calendar, startMs, endMs } = localDayWindow(date, city.tz);
  const noonMs = solarNoonUtc(city, calendar);
  const noonSun = sunPosition(new Date(noonMs));
  const noonAltitude = solarAltitude(city.lat, city.lon, noonSun);
  const dayLengthMin = dayLengthMinutes(city.lat, noonSun.declination);
  const yesterdayLength = analyticDayLengthAtNoon(city, addCalendarDays(calendar, -1));

  const sunAltAt = (ms: number): number => solarAltitude(city.lat, city.lon, sunPosition(new Date(ms)));
  const riseSet = findCrossings(sunAltAt, SUNRISE_ALTITUDE, startMs, endMs);
  const civil = findCrossings(sunAltAt, -6, startMs, endMs);
  const nautical = findCrossings(sunAltAt, -12, startMs, endMs);
  const astronomical = findCrossings(sunAltAt, -18, startMs, endMs);

  const moonAltAt = (ms: number): number => lunarAltitude(city.lat, city.lon, moonPosition(new Date(ms)));
  const moonRiseSet = findCrossings(moonAltAt, MOONRISE_ALTITUDE, startMs, endMs);

  const polarDay = dayLengthMin >= 1439.5;
  const polarNight = dayLengthMin <= 0.5;
  return {
    calendar,
    startMs,
    endMs,
    sunrise: riseSet.up,
    sunset: riseSet.down,
    solarNoonMs: noonMs,
    solarNoonAltitude: noonAltitude,
    dayLengthMin,
    deltaYesterdayMs: (dayLengthMin - yesterdayLength) * 60_000,
    civil: { dawn: civil.up, dusk: civil.down },
    nautical: { dawn: nautical.up, dusk: nautical.down },
    astronomical: { dawn: astronomical.up, dusk: astronomical.down },
    moonrise: moonRiseSet.up,
    moonset: moonRiseSet.down,
    polarDay,
    polarNight,
  };
}

export interface DayCurvePoint {
  date: CalendarParts;
  offsetDays: number;
  minutes: number;
}

export interface DayCurveTick {
  position: number; // 0..1 along the ribbon
  date: CalendarParts;
}

export interface DayCurve {
  today: CalendarParts;
  days: DayCurvePoint[];
  ticks: DayCurveTick[];
  minMinutes: number;
  maxMinutes: number;
}

/** Daylight duration for each of the 365 days centred on today. */
export function buildYearCurve(city: City, today: CalendarParts): DayCurve {
  const days: DayCurvePoint[] = [];
  const ticks: DayCurveTick[] = [];
  let minMinutes = Infinity;
  let maxMinutes = -Infinity;
  for (let offset = -YEAR_HALF; offset <= YEAR_HALF; offset++) {
    const calendar = addCalendarDays(today, offset);
    if (calendar.day === 1 && offset !== -YEAR_HALF) {
      ticks.push({ position: (offset + YEAR_HALF) / YEAR_DAYS, date: calendar });
    }
    const noon = zonedTimeToUtc(calendar, 12, city.tz);
    const minutes = dayLengthMinutes(city.lat, sunPosition(noon).declination);
    if (minutes < minMinutes) minMinutes = minutes;
    if (minutes > maxMinutes) maxMinutes = minutes;
    days.push({ date: calendar, offsetDays: offset, minutes });
  }
  return { today, days, ticks, minMinutes, maxMinutes };
}

/** Fraction 0..1 of the year ribbon where a given day offset sits. */
export function yearPosition(offsetDays: number): number {
  return (offsetDays + YEAR_HALF + 0.5) / YEAR_DAYS;
}

export interface DayBandSample {
  /** Local clock minutes, 0..1440. */
  minutes: number;
  altitude: number;
}

/** Solar altitude through the local calendar day, sampled every 5 local minutes. */
export function sampleDayAltitudes(city: City, date: Date, count = 288): DayBandSample[] {
  const { date: calendar, startMs, endMs } = localDayWindow(date, city.tz);
  const samples: DayBandSample[] = [];
  const uniform = Math.abs(endMs - startMs - 86_400_000) < 1000;
  for (let i = 0; i < count; i++) {
    const minutes = (i / count) * 1440;
    let ms: number;
    if (uniform) {
      ms = startMs + (i / count) * (endMs - startMs);
    } else {
      const h = Math.floor(minutes / 60);
      const m = Math.floor(minutes % 60);
      ms = zonedTimeToUtc(calendar, h, city.tz, m).getTime();
    }
    samples.push({ minutes, altitude: solarAltitude(city.lat, city.lon, sunPosition(new Date(ms))) });
  }
  return samples;
}

const dayAlmanacCache = new Map<string, DayAlmanac>();
const DAY_CACHE_LIMIT = 64;

export function cachedDayAlmanac(city: City, date: Date): DayAlmanac {
  const { date: calendar } = localDayWindow(date, city.tz);
  const key = `${city.id}|${calendarKey(calendar)}`;
  let value = dayAlmanacCache.get(key);
  if (!value) {
    if (dayAlmanacCache.size >= DAY_CACHE_LIMIT) {
      const oldest = dayAlmanacCache.keys().next().value;
      if (oldest !== undefined) dayAlmanacCache.delete(oldest);
    }
    value = buildDayAlmanac(city, date);
    dayAlmanacCache.set(key, value);
  }
  return value;
}

const samplesCache = new Map<string, DayBandSample[]>();
const curveCache = new Map<string, DayCurve>();

function remember<T>(cache: Map<string, T>, key: string, value: T, limit: number): T {
  if (cache.size >= limit) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
  return value;
}

export function cachedDaySamples(city: City, date: Date): DayBandSample[] {
  const { date: calendar } = localDayWindow(date, city.tz);
  const key = `${city.id}|${calendarKey(calendar)}`;
  return samplesCache.get(key) ?? remember(samplesCache, key, sampleDayAltitudes(city, date), 12);
}

export function cachedYearCurve(city: City, today: CalendarParts): DayCurve {
  const key = `${city.id}|${calendarKey(today)}`;
  return curveCache.get(key) ?? remember(curveCache, key, buildYearCurve(city, today), 8);
}
