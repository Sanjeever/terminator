import { useMemo } from 'react';
import { YEAR_HALF, yearPosition, type DayCurve } from '../lib/almanac';
import { formatCalendarShort, formatMonthShort } from '../lib/format';
import { localDateOf } from '../lib/time';
import { fill, type Dictionary } from '../i18n';
import type { City, Locale } from '../types';

interface YearRibbonProps {
  curve: DayCurve;
  dayOffset: number;
  viewTime: Date;
  city: City;
  locale: Locale;
  t: Dictionary;
  onPickDay: (offset: number) => void;
}

const VB_W = 1000;
const VB_H = 100;
const TOP = 6;
const SPAN = 88;

export function YearRibbon({ curve, dayOffset, viewTime, city, locale, t, onPickDay }: YearRibbonProps) {
  const { path, area, currentY } = useMemo(() => {
    const range = curve.maxMinutes - curve.minMinutes;
    const pad = Math.max(range * 0.16, 9);
    let lo = Math.max(0, curve.minMinutes - pad);
    let hi = Math.min(1440, curve.maxMinutes + pad);
    if (hi - lo < 24) {
      const mid = (lo + hi) / 2;
      lo = Math.max(0, mid - 12);
      hi = Math.min(1440, mid + 12);
    }
    const yOf = (min: number): number => TOP + (1 - (min - lo) / (hi - lo)) * SPAN;
    const parts: string[] = [];
    curve.days.forEach((d, i) => {
      const x = ((i + 0.5) / curve.days.length) * VB_W;
      parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${yOf(d.minutes).toFixed(2)}`);
    });
    const line = parts.join(' ');
    const areaPath = `${line} L${VB_W} ${VB_H} L0 ${VB_H} Z`;
    const idx = Math.max(0, Math.min(curve.days.length - 1, dayOffset + YEAR_HALF));
    return {
      path: line,
      area: areaPath,
      currentY: yOf(curve.days[idx].minutes),
    };
  }, [curve, dayOffset]);

  const handleLeft = yearPosition(dayOffset) * 100;
  const currentDate = localDateOf(viewTime, city.tz);

  return (
    <div className="ribbon year">
      <div className="ribbon__plot year__plot">
        <svg
          className="year__chart"
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id="year-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="year__stop year__stop--top" />
              <stop offset="100%" className="year__stop year__stop--bottom" />
            </linearGradient>
          </defs>
          <line x1="0" x2={VB_W} y1={TOP + SPAN} y2={TOP + SPAN} className="year__baseline" vectorEffect="non-scaling-stroke" />
          <path d={area} className="year__area" />
          <path d={path} className="year__line" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="ribbon__handle" style={{ left: `${handleLeft}%` }} aria-hidden="true">
          <span className="ribbon__knob year__knob" style={{ top: `${currentY}%` }} />
        </div>
        <input
          className="ribbon__range"
          type="range"
          min={-YEAR_HALF}
          max={YEAR_HALF}
          step={1}
          value={dayOffset}
          aria-label={t.yearRangeAria}
          aria-valuetext={fill(t.yearValueAria, { date: formatCalendarShort(currentDate, locale) })}
          onChange={(e) => onPickDay(Number(e.target.value))}
        />
      </div>
      <div className="year__axis" aria-hidden="true">
        {curve.ticks.map((tick) => (
          <span
            key={`${tick.date.year}-${tick.date.month}`}
            className="year__tick"
            style={{
              left: `${tick.position * 100}%`,
              transform:
                tick.position < 0.03 ? undefined : tick.position > 0.97 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
          >
            {formatMonthShort(tick.date, locale)}
          </span>
        ))}
      </div>
    </div>
  );
}
