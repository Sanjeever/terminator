import { describe, expect, it } from 'vitest';
import {
  altitudeFromDeclination,
  dayLengthMinutes,
  lunarAltitude,
  moonPhase,
  moonPosition,
  solarAltitude,
  solarAzimuth,
  sunPosition,
} from './astro';
import { buildDayAlmanac, buildYearCurve, lightPhase, sampleDayAltitudes } from './almanac';
import { zonedTimeToUtc } from './time';
import type { City } from '../types';

// Reference values come from PyEphem 4.x with pressure = 0 and tzdata,
// computed independently of this implementation.

function city(id: string, name: string, lat: number, lon: number, tz: string): City {
  return { id, name, cc: '', lat, lon, tz, pop: 0 };
}

const at = (iso: string) => new Date(iso);
function expectIsoClose(actual: number | null, expectedIso: string, toleranceSec = 45) {
  expect(actual).not.toBeNull();
  const diff = Math.abs((actual as number) - Date.parse(expectedIso + 'Z'));
  expect(diff).toBeLessThanOrEqual(toleranceSec * 1000);
}

describe('solar position', () => {
  const cases = [
    { iso: '2026-12-17T12:00:00Z', dec: -23.363, lon: -0.976 },
    { iso: '2026-06-21T06:30:00Z', dec: 23.438, lon: 82.942 },
    { iso: '2026-03-20T12:00:00Z', dec: -0.045, lon: 1.859 },
    { iso: '2026-09-23T00:00:00Z', dec: 0.001, lon: 178.137 },
    { iso: '2026-01-15T18:45:00Z', dec: -21.016, lon: -98.877 },
  ];
  for (const c of cases) {
    it(`matches the almanac at ${c.iso}`, () => {
      const s = sunPosition(at(c.iso));
      expect(s.declination).toBeCloseTo(c.dec, 2);
      expect(s.subsolarLon).toBeCloseTo(c.lon, 2);
    });
  }

  it('keeps apparent noon near 12:00 UT in Greenwich on the December solstice', () => {
    const s = sunPosition(at('2026-12-21T12:00:00Z'));
    expect(Math.abs(s.equationOfTimeMin)).toBeLessThan(5);
    const alt = solarAltitude(51.4769, 0, s);
    expect(alt).toBeCloseTo(15.09, 1);
  });

  it('computes azimuth from north through east', () => {
    const sun = sunPosition(at('2026-06-21T12:10:00Z'));
    // Just after local noon in London the Sun stands south-south-west.
    const az = solarAzimuth(51.5074, -0.1278, sun);
    expect(az).toBeGreaterThan(180);
    expect(az).toBeLessThan(215);
    // Pre-dawn in Sydney: the Sun is somewhere in the east.
    const sun2 = sunPosition(at('2026-01-15T19:30:00Z'));
    const alt = solarAltitude(-33.8688, 151.2093, sun2);
    expect(alt).toBeGreaterThan(0);
    const az2 = solarAzimuth(-33.8688, 151.2093, sun2);
    expect(az2).toBeGreaterThan(90);
    expect(az2).toBeLessThan(135);
  });
});

describe('moon position and phase', () => {
  const cases = [
    { iso: '2026-12-17T12:00:00Z', dec: 2.239, lon: 91.398, illumination: 0.527, phase: 'firstQuarter' as const },
    { iso: '2026-06-21T06:30:00Z', dec: 1.457, lon: 165.2, illumination: 0.433, phase: 'firstQuarter' as const },
    { iso: '2026-09-23T00:00:00Z', dec: -17.343, lon: -43.331, illumination: 0.858, phase: 'waxingGibbous' as const },
    { iso: '2026-03-20T12:00:00Z', dec: 10.498, lon: 18.059, illumination: 0.028, phase: 'new' as const },
  ];
  for (const c of cases) {
    it(`matches the almanac at ${c.iso}`, () => {
      const date = at(c.iso);
      const sun = sunPosition(date);
      const moon = moonPosition(date);
      const phase = moonPhase(date, sun, moon);
      expect(moon.declination).toBeCloseTo(c.dec, 2);
      expect(((moon.sublunarLon - c.lon + 540) % 360) - 180).toBeCloseTo(0, 1);
      expect(phase.illumination).toBeCloseTo(c.illumination, 2);
      expect(phase.key).toBe(c.phase);
    });
  }
});

describe('day almanac', () => {
  it('Lisbon, 17 December 2026', () => {
    const c = city('lisbon', 'Lisbon', 38.7251, -9.1498, 'Europe/Lisbon');
    const a = buildDayAlmanac(c, zonedTimeToUtc({ year: 2026, month: 12, day: 17 }, 12, c.tz));
    expectIsoClose(a.sunrise, '2026-12-17T07:48:24');
    expectIsoClose(a.sunset, '2026-12-17T17:16:18');
    expectIsoClose(a.civil.dawn, '2026-12-17T07:18:19');
    expectIsoClose(a.civil.dusk, '2026-12-17T17:46:23');
    expectIsoClose(a.nautical.dawn, '2026-12-17T06:45:12');
    expectIsoClose(a.astronomical.dusk, '2026-12-17T18:52:42');
    expectIsoClose(a.solarNoonMs, '2026-12-17T12:32:09');
    expectIsoClose(a.moonrise, '2026-12-17T12:36:11', 60);
    expect(a.dayLengthMin).toBeGreaterThan(567);
    expect(a.dayLengthMin).toBeLessThan(570);
    expect(a.polarDay).toBe(false);
    expect(a.polarNight).toBe(false);
  });

  it('Longyearbyen has midnight sun in June and polar night in December', () => {
    const c = city('lyr', 'Longyearbyen', 78.2233, 15.6469, 'Arctic/Longyearbyen');
    const june = buildDayAlmanac(c, zonedTimeToUtc({ year: 2026, month: 6, day: 21 }, 12, c.tz));
    expect(june.polarDay).toBe(true);
    expect(june.sunrise).toBeNull();
    expect(june.sunset).toBeNull();
    expect(june.dayLengthMin).toBe(1440);
    const dec = buildDayAlmanac(c, zonedTimeToUtc({ year: 2026, month: 12, day: 17 }, 12, c.tz));
    expect(dec.polarNight).toBe(true);
    expect(dec.sunrise).toBeNull();
    expect(dec.civil.dawn).toBeNull();
    expectIsoClose(dec.nautical.dawn, '2026-12-17T09:50:28');
    expectIsoClose(dec.nautical.dusk, '2026-12-17T11:56:44');
    expectIsoClose(dec.moonrise, '2026-12-17T10:27:24', 60);
  });

  it('handles Ushuaia in southern summer', () => {
    const c = city('ush', 'Ushuaia', -54.8108, -68.3159, 'America/Argentina/Ushuaia');
    const a = buildDayAlmanac(c, zonedTimeToUtc({ year: 2026, month: 12, day: 17 }, 12, c.tz));
    expectIsoClose(a.sunrise, '2026-12-17T07:50:21');
    expectIsoClose(a.sunset, '2026-12-18T01:08:55');
    expectIsoClose(a.civil.dawn, '2026-12-17T06:52:52');
    expect(a.moonrise).not.toBeNull();
    expect(a.moonset).not.toBeNull();
  });

  it('handles the 25-hour DST fall-back day in New York', () => {
    const c = city('nyc', 'New York City', 40.7128, -74.006, 'America/New_York');
    const date = zonedTimeToUtc({ year: 2026, month: 11, day: 1 }, 12, c.tz);
    const a = buildDayAlmanac(c, date);
    expect((a.endMs - a.startMs) / 3_600_000).toBe(25);
    expectIsoClose(a.sunrise, '2026-11-01T11:26:09');
    expectIsoClose(a.sunset, '2026-11-01T21:52:05');
  });

  it('classifies light phases at the standard thresholds', () => {
    expect(lightPhase(0.5)).toBe('day');
    expect(lightPhase(-0.9)).toBe('civil');
    expect(lightPhase(-5.9)).toBe('civil');
    expect(lightPhase(-6.1)).toBe('nautical');
    expect(lightPhase(-12.1)).toBe('astronomical');
    expect(lightPhase(-18.1)).toBe('night');
  });
});

describe('daylight helpers', () => {
  it('reports zero length through polar night and full length through midnight sun', () => {
    expect(dayLengthMinutes(78.2, -23.4)).toBe(0);
    expect(dayLengthMinutes(78.2, 23.4)).toBe(1440);
    const eq = dayLengthMinutes(0, 0);
    // Refraction stretches an equatorial day to about 12 h 7 m.
    expect(eq).toBeGreaterThan(725);
    expect(eq).toBeLessThan(728);
  });

  it('year curve peaks at the June solstice in the north and dips at the December solstice', () => {
    const c = city('oslo', 'Oslo', 59.9139, 10.7522, 'Europe/Oslo');
    const curve = buildYearCurve(c, { year: 2026, month: 12, day: 17 });
    const peak = curve.days.reduce((a, b) => (a.minutes > b.minutes ? a : b));
    const trough = curve.days.reduce((a, b) => (a.minutes < b.minutes ? a : b));
    expect(peak.date.month).toBe(6);
    expect(peak.date.day).toBeGreaterThanOrEqual(19);
    expect(peak.date.day).toBeLessThanOrEqual(23);
    expect(trough.date.month).toBe(12);
    expect(trough.minutes).toBeLessThan(370);
    expect(peak.minutes).toBeGreaterThan(1120);
    expect(curve.days).toHaveLength(365);
    expect(curve.ticks.length).toBeGreaterThanOrEqual(11);
  });

  it('samples a uniform local day at five-minute resolution', () => {
    const c = city('tokyo', 'Tokyo', 35.6895, 139.6917, 'Asia/Tokyo');
    const date = zonedTimeToUtc({ year: 2026, month: 12, day: 17 }, 12, c.tz);
    const samples = sampleDayAltitudes(c, date);
    expect(samples).toHaveLength(288);
    const max = samples.reduce((a, b) => (a.altitude > b.altitude ? a : b));
    // Solar noon in Tokyo is around 11:37 local time.
    expect(max.minutes).toBeGreaterThan(11 * 60 + 25);
    expect(max.minutes).toBeLessThan(11 * 60 + 55);
    expect(max.altitude).toBeGreaterThan(30);
    expect(samples[0].altitude).toBeLessThan(-30);
  });

  it('altitude formula is symmetric about the observer latitude', () => {
    const a = altitudeFromDeclination(23.4, 23.4, 0);
    expect(a).toBeGreaterThan(89);
    const b = altitudeFromDeclination(-23.4, 23.4, 0);
    expect(b).toBeCloseTo(43.2, 0);
  });

  it('lunar altitude is highest when the Moon is near the zenith', () => {
    const date = at('2026-12-17T12:00:00Z');
    const moon = moonPosition(date);
    const alt = lunarAltitude(moon.sublunarLat, moon.sublunarLon, moon);
    expect(alt).toBeGreaterThan(89.5);
  });
});
