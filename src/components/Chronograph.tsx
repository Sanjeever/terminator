import type { DayAlmanac, DayBandSample, DayCurve } from '../lib/almanac';
import { formatDateMedium, formatDuration } from '../lib/format';
import type { Palette } from '../lib/palette';
import { fill, type Dictionary } from '../i18n';
import { DayRibbon } from './DayRibbon';
import { YearRibbon } from './YearRibbon';
import type { City, Locale } from '../types';

interface ChronographProps {
  city: City;
  viewTime: Date;
  almanac: DayAlmanac;
  samples: DayBandSample[];
  curve: DayCurve;
  dayOffset: number;
  locale: Locale;
  palette: Palette;
  t: Dictionary;
  onPickMinute: (minute: number) => void;
  onPickDay: (offset: number) => void;
}

export function Chronograph({
  city,
  viewTime,
  almanac,
  samples,
  curve,
  dayOffset,
  locale,
  palette,
  t,
  onPickMinute,
  onPickDay,
}: ChronographProps) {
  const dayMeta = formatDateMedium(viewTime, city.tz, locale);
  const yearMeta = fill(t.yearMeta, {
    min: formatDuration(curve.minMinutes * 60_000, locale),
    max: formatDuration(curve.maxMinutes * 60_000, locale),
  });

  return (
    <section className="chrono" aria-label={t.dayTitle + ' / ' + t.yearTitle}>
      <div className="chrono__half">
        <div className="chrono__head">
          <h2 className="chrono__title">{t.dayTitle}</h2>
          <span className="chrono__meta">{dayMeta}</span>
        </div>
        <DayRibbon
          city={city}
          viewTime={viewTime}
          samples={samples}
          almanac={almanac}
          locale={locale}
          palette={palette}
          t={t}
          onPickMinute={onPickMinute}
        />
      </div>
      <div className="chrono__half">
        <div className="chrono__head">
          <h2 className="chrono__title">{t.yearTitle}</h2>
          <span className="chrono__meta">{yearMeta}</span>
        </div>
        <YearRibbon
          curve={curve}
          dayOffset={dayOffset}
          viewTime={viewTime}
          city={city}
          locale={locale}
          t={t}
          onPickDay={onPickDay}
        />
      </div>
    </section>
  );
}
