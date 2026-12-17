import {
  solarAltitude,
  solarAzimuth,
  type MoonPhase,
  type SunPosition,
} from '../lib/astro';
import { lightPhase, type DayAlmanac } from '../lib/almanac';
import {
  clockParts,
  coordString,
  countryName,
  formatClock,
  formatDateLong,
  formatDelta,
  formatDuration,
  formatTimeMs,
  timeZoneLabel,
} from '../lib/format';
import { cityDisplayName } from '../data/cityNames';
import { PHASE_KEY, STATUS_KEY, fill, type Dictionary } from '../i18n';
import { MoonGlyph } from './MoonGlyph';
import { PlacePicker } from './PlacePicker';
import type { City, Locale } from '../types';

interface LedgerProps {
  cities: City[];
  city: City;
  viewTime: Date;
  sun: SunPosition;
  phase: MoonPhase;
  almanac: DayAlmanac;
  locale: Locale;
  t: Dictionary;
  onSelectCity: (id: string) => void;
}

export function Ledger({
  cities,
  city,
  viewTime,
  sun,
  phase,
  almanac,
  locale,
  t,
  onSelectCity,
}: LedgerProps) {
  const altitude = solarAltitude(city.lat, city.lon, sun);
  const azimuth = Math.round(solarAzimuth(city.lat, city.lon, sun)) % 360;
  const phaseKey = lightPhase(altitude);
  const statusLabel = t[STATUS_KEY[phaseKey]];
  const sunLine =
    altitude >= 0
      ? fill(t.sunAbove, { deg: Math.abs(altitude).toFixed(1), az: azimuth })
      : fill(t.sunBelow, { deg: Math.abs(altitude).toFixed(1), az: azimuth });

  const clock = clockParts(viewTime, city.tz);
  const zone = timeZoneLabel(viewTime, city.tz, locale);
  const tz = city.tz;
  const displayName = cityDisplayName(city.name, locale);
  const country = countryName(city.cc, locale);

  const deltaText = fill(t.deltaYesterday, { delta: formatDelta(almanac.deltaYesterdayMs, locale) });
  const phaseName = t[PHASE_KEY[phase.key]];
  const litText = fill(t.illuminated, { percent: Math.round(phase.illumination * 100) });
  const dash = '—';

  const twilightRows: { label: string; dawn: number | null; dusk: number | null }[] = [
    { label: t.twilightCivil, dawn: almanac.civil.dawn, dusk: almanac.civil.dusk },
    { label: t.twilightNautical, dawn: almanac.nautical.dawn, dusk: almanac.nautical.dusk },
    { label: t.twilightAstronomical, dawn: almanac.astronomical.dawn, dusk: almanac.astronomical.dusk },
  ];

  return (
    <div className="ledger">
      <PlacePicker
        cities={cities}
        city={city}
        viewTime={viewTime}
        locale={locale}
        t={t}
        onSelect={onSelectCity}
      />

      <div className="ledger__place">
        <p className="ledger__moment">
          <span className={`ledger__status ledger__status--${phaseKey}`}>{statusLabel}</span>
          <span className="ledger__sunline">{sunLine}</span>
        </p>
        <h1 className="ledger__city">{displayName}</h1>
        <p className="ledger__where">
          <span>{country}</span>
          <span className="ledger__coords">{coordString(city.lat, city.lon, locale)}</span>
        </p>
        <p className="ledger__clock" aria-label={formatClock(viewTime, tz, true)}>
          <span className="ledger__hm">
            {clock.hour}:{clock.minute}
          </span>
          <span className="ledger__sec">:{clock.second}</span>
          {zone && <span className="ledger__zone">{zone}</span>}
        </p>
        <p className="ledger__date">{formatDateLong(viewTime, tz, locale)}</p>
      </div>

      <section className="ledger__section" aria-labelledby="sec-sun">
        <h2 className="ledger__heading" id="sec-sun">
          {t.sunSection}
        </h2>
        <dl className="ledger__grid">
          <div className="ledger__cell">
            <dt>{t.sunrise}</dt>
            <dd>{formatTimeMs(almanac.sunrise, tz)}</dd>
          </div>
          <div className="ledger__cell">
            <dt>{t.solarNoon}</dt>
            <dd>{formatTimeMs(almanac.solarNoonMs, tz)}</dd>
          </div>
          <div className="ledger__cell">
            <dt>{t.sunset}</dt>
            <dd>{formatTimeMs(almanac.sunset, tz)}</dd>
          </div>
          <div className="ledger__cell">
            <dt>{t.dayLength}</dt>
            <dd>{formatDuration(almanac.dayLengthMin * 60_000, locale)}</dd>
          </div>
        </dl>
        <p className="ledger__note">
          {almanac.polarDay ? t.polarDayNote : almanac.polarNight ? t.polarNightNote : deltaText}
        </p>
      </section>

      <section className="ledger__section" aria-labelledby="sec-twilight">
        <h2 className="ledger__heading" id="sec-twilight">
          {t.twilightSection}
        </h2>
        <div className="ledger__twilight" role="table" aria-label={t.twilightSection}>
          <div className="ledger__trow ledger__trow--head" role="row">
            <span role="columnheader" />
            <span role="columnheader">{t.dawn}</span>
            <span role="columnheader">{t.dusk}</span>
          </div>
          {twilightRows.map((row) => (
            <div className="ledger__trow" role="row" key={row.label}>
              <span role="rowheader">{row.label}</span>
              <span role="cell" className={`ledger__tval${row.dawn === null ? ' ledger__tval--empty' : ''}`}>
                {row.dawn === null ? dash : formatTimeMs(row.dawn, tz)}
              </span>
              <span role="cell" className={`ledger__tval${row.dusk === null ? ' ledger__tval--empty' : ''}`}>
                {row.dusk === null ? dash : formatTimeMs(row.dusk, tz)}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section className="ledger__section ledger__section--moon" aria-labelledby="sec-moon">
        <h2 className="ledger__heading" id="sec-moon">
          {t.moonSection}
        </h2>
        <div className="ledger__moon">
          <MoonGlyph phase={phase} size={46} />
          <div className="ledger__mooninfo">
            <p className="ledger__phasename">{phaseName}</p>
            <p className="ledger__illum">{litText}</p>
          </div>
          <dl className="ledger__moontimes">
            <div>
              <dt>{t.moonrise}</dt>
              <dd>{formatTimeMs(almanac.moonrise, tz)}</dd>
            </div>
            <div>
              <dt>{t.moonset}</dt>
              <dd>{formatTimeMs(almanac.moonset, tz)}</dd>
            </div>
          </dl>
        </div>
      </section>
    </div>
  );
}
