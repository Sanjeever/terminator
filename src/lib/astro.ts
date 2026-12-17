// Low-precision solar and lunar ephemerides, computed in the browser.
// Solar equations follow the NOAA Solar Calculator (Meeus, Astronomical
// Algorithms). Lunar series follow Meeus chapter 47, truncated where the
// omitted terms are well below the resolution of this atlas.

export const DEG = Math.PI / 180;
export const RAD = 180 / Math.PI;
/** Standard altitude of the Sun's centre at rise and set, including refraction. */
export const SUNRISE_ALTITUDE = -0.833;
/** Standard altitude of the Moon's centre at rise and set. */
export const MOONRISE_ALTITUDE = 0.125;
export const SYNODIC_MONTH_DAYS = 29.530588853;
export const AXIAL_TILT = 23.436;

export function norm360(x: number): number {
  const v = x % 360;
  return v < 0 ? v + 360 : v;
}

export function norm180(x: number): number {
  const v = norm360(x + 180) - 180;
  return v === -180 ? 180 : v;
}

export interface GeoPoint {
  lat: number;
  lon: number;
}

export function julianDay(date: Date): number {
  return date.getTime() / 86_400_000 + 2_440_587.5;
}

function utcHours(date: Date): number {
  return (date.getTime() - Math.floor(date.getTime() / 86_400_000) * 86_400_000) / 3_600_000;
}

export interface SunPosition {
  /** Apparent ecliptic longitude, degrees. */
  eclipticLongitude: number;
  /** Right ascension, degrees. */
  rightAscension: number;
  /** Declination, degrees. */
  declination: number;
  /** Apparent minus mean solar time, minutes. */
  equationOfTimeMin: number;
  /** Earth–Sun distance, astronomical units. */
  distanceAu: number;
  /** Latitude where the Sun is directly overhead, degrees. */
  subsolarLat: number;
  /** Longitude where the Sun is directly overhead, degrees east. */
  subsolarLon: number;
}

export function sunPosition(date: Date): SunPosition {
  const jd = julianDay(date);
  const T = (jd - 2_451_545.0) / 36_525.0;
  const L0 = norm360(280.46646 + T * (36_000.76983 + 0.0003032 * T));
  const M = norm360(357.52911 + T * (35_999.05029 - 0.0001537 * T));
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const Mrad = M * DEG;
  const C =
    Math.sin(Mrad) * (1.914602 - T * (0.004817 + 0.000014 * T)) +
    Math.sin(2 * Mrad) * (0.019993 - 0.000101 * T) +
    Math.sin(3 * Mrad) * 0.000289;
  const trueLong = L0 + C;
  const trueAnomaly = M + C;
  const omega = 125.04 - 1934.136 * T;
  const lambda = trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG);
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(omega * DEG);
  const sinLambda = Math.sin(lambda * DEG);
  const declination = Math.asin(Math.sin(eps * DEG) * sinLambda) * RAD;
  const rightAscension = norm360(
    Math.atan2(Math.cos(eps * DEG) * sinLambda, Math.cos(lambda * DEG)) * RAD,
  );
  const y = Math.tan((eps * DEG) / 2) ** 2;
  const L0rad = L0 * DEG;
  const equationOfTimeMin =
    (4 *
      (y * Math.sin(2 * L0rad) -
        2 * e * Math.sin(Mrad) +
        4 * e * y * Math.sin(Mrad) * Math.cos(2 * L0rad) -
        0.5 * y * y * Math.sin(4 * L0rad) -
        1.25 * e * e * Math.sin(2 * Mrad))) /
    DEG;
  const distanceAu = (1.000001018 * (1 - e * e)) / (1 + e * Math.cos(trueAnomaly * DEG));
  const subsolarLon = norm180(15 * (12 - utcHours(date) - equationOfTimeMin / 60));
  return {
    eclipticLongitude: norm360(lambda),
    rightAscension,
    declination,
    equationOfTimeMin,
    distanceAu,
    subsolarLat: declination,
    subsolarLon,
  };
}

/** Local hour angle of the Sun, degrees east-positive (negative before noon). */
export function solarHourAngle(sun: SunPosition, lon: number): number {
  return norm180(lon - sun.subsolarLon);
}

export function altitudeFromDeclination(lat: number, dec: number, hourAngle: number): number {
  const phi = lat * DEG;
  const delta = dec * DEG;
  const h = hourAngle * DEG;
  const sinAlt = Math.sin(phi) * Math.sin(delta) + Math.cos(phi) * Math.cos(delta) * Math.cos(h);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * RAD;
}

export function azimuthFromHourAngle(lat: number, dec: number, hourAngle: number): number {
  const phi = lat * DEG;
  const delta = dec * DEG;
  const h = hourAngle * DEG;
  const az =
    Math.atan2(
      Math.sin(h),
      Math.cos(h) * Math.sin(phi) - Math.tan(delta) * Math.cos(phi),
    ) *
      RAD +
    180;
  return norm360(az);
}

export function solarAltitude(lat: number, lon: number, sun: SunPosition): number {
  return altitudeFromDeclination(lat, sun.declination, solarHourAngle(sun, lon));
}

export function solarAzimuth(lat: number, lon: number, sun: SunPosition): number {
  return azimuthFromHourAngle(lat, sun.declination, solarHourAngle(sun, lon));
}

/** Day length in minutes from the standard sunrise altitude. */
export function dayLengthMinutes(lat: number, dec: number, altitude = SUNRISE_ALTITUDE): number {
  const cosH =
    (Math.sin(altitude * DEG) - Math.sin(lat * DEG) * Math.sin(dec * DEG)) /
    (Math.cos(lat * DEG) * Math.cos(dec * DEG));
  if (!Number.isFinite(cosH) || cosH >= 1) {
    if (Math.abs(lat) > 89.5) return lat * dec > 0 ? 1440 : 0;
    return cosH >= 1 ? 0 : 1440;
  }
  if (cosH <= -1) return 1440;
  return (2 * Math.acos(cosH) * RAD * 60) / 15;
}

// ---------------------------------------------------------------------------
// Moon (Meeus chapter 47)
// ---------------------------------------------------------------------------

// [D, M, M', F, Σl coefficient in 1e-6 degrees]
const MOON_LON_TERMS: readonly [number, number, number, number, number][] = [
  [0, 0, 1, 0, 6288774], [2, 0, -1, 0, 1274027], [2, 0, 0, 0, 658314],
  [0, 0, 2, 0, 213618], [0, 1, 0, 0, -185116], [0, 0, 0, 2, -114332],
  [2, 0, -2, 0, 58793], [2, -1, -1, 0, 57066], [2, 0, 1, 0, 53322],
  [2, -1, 0, 0, 45758], [0, 1, -1, 0, -40923], [1, 0, 0, 0, -34720],
  [0, 1, 1, 0, -30383], [2, 0, 0, -2, 15327], [0, 0, 1, 2, -12528],
  [0, 0, 1, -2, 10980], [4, 0, -1, 0, 10675], [0, 0, 3, 0, 10034],
  [4, 0, -2, 0, 8548], [2, 1, -1, 0, -7888], [2, 1, 0, 0, -6766],
  [1, 0, -1, 0, -5163], [1, 1, 0, 0, 4987], [2, -1, 1, 0, 4036],
  [2, 0, 2, 0, 3994], [4, 0, 0, 0, 3861], [2, 0, -3, 0, 3665],
  [0, 1, -2, 0, -2689], [2, 0, -1, 2, -2602], [2, -1, -2, 0, 2390],
  [1, 0, 1, 0, -2348], [2, -2, 0, 0, 2236], [0, 1, 2, 0, -2120],
  [0, 2, 0, 0, -2069], [2, -2, -1, 0, 2048], [2, 0, 1, -2, -1773],
  [2, 0, 0, 2, -1595], [4, -1, -1, 0, 1215], [0, 0, 2, 2, -1110],
  [3, 0, -1, 0, -892], [2, 1, 1, 0, -810], [4, -1, -2, 0, 759],
  [0, 2, -1, 0, -713], [2, 2, -1, 0, -700], [2, 1, -2, 0, 691],
  [2, -1, 0, -2, 596], [4, 0, 1, 0, 549], [0, 0, 4, 0, 537],
  [4, -1, 0, 0, 520], [1, 0, -2, 0, -487], [2, 1, 0, -2, -399],
  [0, 0, 2, -2, -381], [1, 1, 1, 0, 351], [3, 0, -2, 0, -340],
  [4, 0, -3, 0, 330], [2, -1, 2, 0, 327], [0, 2, 1, 0, -323],
  [1, 1, -1, 0, 299], [2, 0, 3, 0, 294], [2, 0, -1, -2, 0],
];

// [D, M, M', F, Σb coefficient in 1e-6 degrees]
const MOON_LAT_TERMS: readonly [number, number, number, number, number][] = [
  [0, 0, 0, 1, 5128122], [0, 0, 1, 1, 280602], [0, 0, 1, -1, 277693],
  [2, 0, 0, -1, 173237], [2, 0, -1, 1, 55413], [2, 0, -1, -1, 46271],
  [2, 0, 0, 1, 32573], [0, 0, 2, 1, 17198], [2, 0, 1, -1, 9266],
  [0, 0, 2, -1, 8822], [2, -1, 0, -1, 8216], [2, 0, -2, -1, 4324],
  [2, 0, 1, 1, 4200], [2, 1, 0, -1, -3359], [2, -1, -1, 1, 2463],
  [2, -1, 0, 1, 2211], [2, -1, -1, -1, 2065], [0, 1, -1, -1, -1870],
  [4, 0, -1, -1, 1828], [0, 1, 0, 1, -1794], [0, 0, 0, 3, -1749],
  [0, 1, -1, 1, -1565], [1, 0, 0, 1, -1491], [0, 1, 1, 1, -1475],
  [0, 1, 1, -1, -1410], [0, 1, 0, -1, -1344], [1, 0, 0, -1, -1335],
  [0, 0, 3, 1, 1107], [4, 0, 0, -1, 1021], [4, 0, -1, 1, 833],
  [0, 0, 1, -3, 777], [4, 0, -2, 1, 671], [2, 0, 0, -3, 607],
  [2, 0, 2, -1, 596], [2, -1, 1, -1, 491], [2, 0, -2, 1, -451],
  [0, 0, 3, -1, 439], [2, 0, 2, 1, 422], [2, 0, -3, -1, 421],
  [2, 1, -1, 1, -366], [2, 1, 0, 1, -351], [4, 0, 0, 1, 331],
  [2, -1, 1, 1, 315], [2, -2, 0, -1, 302], [0, 0, 1, 3, -283],
  [2, 1, 1, -1, -229], [1, 1, 0, -1, 223], [1, 1, 0, 1, 223],
  [0, 1, -2, -1, -220], [2, 1, -1, -1, -220], [1, 0, 1, 1, -185],
  [2, -1, -2, -1, 181], [0, 1, 2, 1, -177], [4, 0, -2, -1, 176],
  [4, -1, -1, -1, 166], [1, 0, 1, -1, -164], [4, 0, 1, -1, 132],
  [1, 0, -1, -1, -119], [4, -1, 0, -1, 115], [2, -2, 0, 1, 107],
];

function eclipticTermSum(
  terms: readonly [number, number, number, number, number][],
  D: number,
  M: number,
  Mp: number,
  F: number,
  E: number,
): number {
  let sum = 0;
  for (const [cD, cM, cMp, cF, coeff] of terms) {
    if (coeff === 0) continue;
    const arg = (cD * D + cM * M + cMp * Mp + cF * F) * DEG;
    const eFactor = Math.abs(cM) === 1 ? E : Math.abs(cM) === 2 ? E * E : 1;
    sum += coeff * eFactor * Math.sin(arg);
  }
  return sum;
}

export interface MoonPosition {
  /** Apparent ecliptic longitude, degrees. */
  eclipticLongitude: number;
  rightAscension: number;
  declination: number;
  distanceKm: number;
  sublunarLat: number;
  sublunarLon: number;
}

export function moonPosition(date: Date): MoonPosition {
  const jd = julianDay(date);
  const T = (jd - 2_451_545.0) / 36_525.0;
  const T2 = T * T;
  const T3 = T2 * T;
  const T4 = T3 * T;
  const Lp = norm360(
    218.3164477 + 481267.88123421 * T - 0.0015786 * T2 + T3 / 538_841 - T4 / 65_194_000,
  );
  const D = norm360(
    297.8501921 + 445267.1114034 * T - 0.0018819 * T2 + T3 / 545_868 - T4 / 113_065_000,
  );
  const M = norm360(357.5291092 + 35_999.0502909 * T - 0.0001536 * T2 + T3 / 24_490_000);
  const Mp = norm360(
    134.9633964 + 477198.8675055 * T + 0.0087414 * T2 + T3 / 69_699 - T4 / 14_712_000,
  );
  const F = norm360(
    93.272095 + 483202.0175233 * T - 0.0036539 * T2 - T3 / 3_526_000 + T4 / 863_310_000,
  );
  const E = 1 - 0.002516 * T - 0.0000074 * T2;

  const sigmaL = eclipticTermSum(MOON_LON_TERMS, D, M, Mp, F, E);
  const sigmaB = eclipticTermSum(MOON_LAT_TERMS, D, M, Mp, F, E);
  const A1 = norm360(119.75 + 131.849 * T) * DEG;
  const A2 = norm360(53.09 + 479_264.29 * T) * DEG;
  const lambda = norm360(Lp + sigmaL / 1_000_000 + 0.003958 * Math.sin(A1) + 0.000196 * Math.sin((Lp - F) * DEG) + 0.000318 * Math.sin(A2));
  const beta = (sigmaB / 1_000_000) * DEG;
  const distanceKm = 385_000.56 - 20_905.355 * Math.cos(Mp * DEG) - 3_699.111 * Math.cos((2 * D - Mp) * DEG) - 2_955.968 * Math.cos(2 * D * DEG);

  const eps = (23.439291 - 0.0130042 * T) * DEG;
  const x = Math.cos(beta) * Math.cos(lambda * DEG);
  const y = Math.cos(beta) * Math.sin(lambda * DEG) * Math.cos(eps) - Math.sin(beta) * Math.sin(eps);
  const z = Math.cos(beta) * Math.sin(lambda * DEG) * Math.sin(eps) + Math.sin(beta) * Math.cos(eps);
  const rightAscension = norm360(Math.atan2(y, x) * RAD);
  const declination = Math.asin(z) * RAD;
  const gmst = norm360(
    280.46061837 +
      360.98564736629 * (jd - 2_451_545.0) +
      0.000387933 * T2 -
      T3 / 38_710_000,
  );
  const sublunarLon = norm180(rightAscension - gmst);
  return {
    eclipticLongitude: lambda,
    rightAscension,
    declination,
    distanceKm,
    sublunarLat: declination,
    sublunarLon,
  };
}

export function moonHourAngle(moon: MoonPosition, lon: number): number {
  return norm180(lon - moon.sublunarLon);
}

export function lunarAltitude(lat: number, lon: number, moon: MoonPosition): number {
  return altitudeFromDeclination(lat, moon.declination, moonHourAngle(moon, lon));
}

export function lunarAzimuth(lat: number, lon: number, moon: MoonPosition): number {
  return azimuthFromHourAngle(lat, moon.declination, moonHourAngle(moon, lon));
}

export type MoonPhaseKey =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

export interface MoonPhase {
  key: MoonPhaseKey;
  /** Elapsed synodic angle from new moon, 0..360 degrees. */
  elongation: number;
  /** Fraction of the disc illuminated, 0..1. */
  illumination: number;
  ageDays: number;
  waxing: boolean;
}

const PHASE_KEYS: readonly MoonPhaseKey[] = [
  'new',
  'waxingCrescent',
  'firstQuarter',
  'waxingGibbous',
  'full',
  'waningGibbous',
  'lastQuarter',
  'waningCrescent',
];

export function moonPhase(date: Date, sun = sunPosition(date), moon = moonPosition(date)): MoonPhase {
  const elong = norm360(moon.eclipticLongitude - sun.eclipticLongitude);
  const dSun = sun.declination * DEG;
  const dMoon = moon.declination * DEG;
  const dRa = (sun.rightAscension - moon.rightAscension) * DEG;
  const cosPsi = Math.sin(dSun) * Math.sin(dMoon) + Math.cos(dSun) * Math.cos(dMoon) * Math.cos(dRa);
  const illumination = Math.max(0, Math.min(1, (1 - cosPsi) / 2));
  const index = Math.floor(norm360(elong + 22.5) / 45) % 8;
  return {
    key: PHASE_KEYS[index],
    elongation: elong,
    illumination,
    ageDays: (elong / 360) * SYNODIC_MONTH_DAYS,
    waxing: elong < 180,
  };
}

// ---------------------------------------------------------------------------
// Circular sampling helpers
// ---------------------------------------------------------------------------

/**
 * Signed value of f(t) − threshold. Upward crossing = dawn / rise,
 * downward crossing = dusk / set.
 */
export interface Crossings {
  up: number | null;
  down: number | null;
}

export function findCrossings(
  f: (ms: number) => number,
  threshold: number,
  startMs: number,
  endMs: number,
  stepMs = 120_000,
): Crossings {
  let up: number | null = null;
  let down: number | null = null;
  let prevT = startMs;
  let prevV = f(startMs) - threshold;
  for (let t = startMs + stepMs; ; t += stepMs) {
    const cur = Math.min(t, endMs);
    const v = f(cur) - threshold;
    const gotUp = prevV < 0 && v >= 0;
    const gotDown = prevV >= 0 && v < 0;
    if (gotUp && up === null) up = bisect(f, threshold, prevT, cur);
    if (gotDown && down === null) down = bisect(f, threshold, prevT, cur);
    if (cur >= endMs) break;
    prevT = cur;
    prevV = v;
  }
  return { up, down };
}

function bisect(f: (ms: number) => number, threshold: number, lo: number, hi: number): number {
  let a = lo;
  let b = hi;
  let fa = f(a) - threshold;
  for (let i = 0; i < 24; i++) {
    const mid = (a + b) / 2;
    const fm = f(mid) - threshold;
    if ((fa < 0 && fm >= 0) || (fa >= 0 && fm < 0)) {
      b = mid;
    } else {
      a = mid;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

/** Great-circle distance in kilometres. */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = (b.lat - a.lat) * DEG;
  const dLon = (b.lon - a.lon) * DEG;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));
}
