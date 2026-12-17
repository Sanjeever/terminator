import { useEffect, useRef } from 'react';
import { SUNRISE_ALTITUDE } from '../lib/astro';
import type { DayAlmanac, DayBandSample } from '../lib/almanac';
import { formatClock } from '../lib/format';
import { rgbCss, type Palette, type RGB } from '../lib/palette';
import { zonedParts } from '../lib/time';
import { cityDisplayName } from '../data/cityNames';
import { fill, type Dictionary } from '../i18n';
import type { City, Locale } from '../types';

interface DayRibbonProps {
  city: City;
  viewTime: Date;
  samples: DayBandSample[];
  almanac: DayAlmanac;
  locale: Locale;
  palette: Palette;
  t: Dictionary;
  onPickMinute: (minute: number) => void;
}

const clamp = (x: number, a: number, b: number): number => Math.max(a, Math.min(b, x));
const mix = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

function bandColor(alt: number, pal: Palette): RGB {
  if (alt <= -18) return pal.bandNight;
  if (alt <= -12) return mix(pal.bandNight, pal.bandAstro, (alt + 18) / 6);
  if (alt <= -6) return mix(pal.bandAstro, pal.bandNautical, (alt + 12) / 6);
  if (alt <= SUNRISE_ALTITUDE) return mix(pal.bandNautical, pal.bandCivil, (alt + 6) / (6 + SUNRISE_ALTITUDE));
  if (alt <= 8) {
    const t = (alt - SUNRISE_ALTITUDE) / (8 - SUNRISE_ALTITUDE);
    return mix(pal.bandCivil, pal.bandDay, t * t * (3 - 2 * t));
  }
  return pal.bandDay;
}

function localFraction(ms: number, tz: string): number {
  const p = zonedParts(new Date(ms), tz);
  return clamp((p.hour * 3600 + p.minute * 60 + p.second) / 86_400, 0, 1);
}

export function DayRibbon({ city, viewTime, samples, almanac, locale, palette, t, onPickMinute }: DayRibbonProps) {
  const plotRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const plot = plotRef.current;
    const canvas = canvasRef.current;
    if (!plot || !canvas) return;
    const draw = (): void => {
      const rect = plot.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = samples.length;
      for (let x = 0; x < w; x++) {
        const pos = (x / Math.max(1, w - 1)) * (n - 1);
        const i0 = Math.floor(pos);
        const i1 = Math.min(n - 1, i0 + 1);
        const alt = samples[i0].altitude + (samples[i1].altitude - samples[i0].altitude) * (pos - i0);
        ctx.fillStyle = rgbCss(bandColor(alt, palette));
        ctx.fillRect(x, 0, 1.5, h);
      }
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(plot);
    return () => observer.disconnect();
  }, [samples, palette]);

  const p = zonedParts(viewTime, city.tz);
  const localMinute = p.hour * 60 + p.minute + p.second / 60;
  const handlePercent = clamp((localMinute / 1440) * 100, 0, 100);
  const sliderValue = clamp(Math.round(localMinute / 5) * 5, 0, 1435);
  const name = cityDisplayName(city.name, locale);
  const timeText = formatClock(viewTime, city.tz);

  const risePct = almanac.sunrise === null ? null : localFraction(almanac.sunrise, city.tz) * 100;
  const setPct = almanac.sunset === null ? null : localFraction(almanac.sunset, city.tz) * 100;

  return (
    <div className="ribbon day">
      <div className="ribbon__plot day__plot" ref={plotRef}>
        <canvas ref={canvasRef} className="day__canvas" aria-hidden="true" />
        {risePct !== null && <span className="day__mark" style={{ left: `${risePct}%` }} aria-hidden="true" />}
        {setPct !== null && <span className="day__mark" style={{ left: `${setPct}%` }} aria-hidden="true" />}
        <div className="ribbon__handle" style={{ left: `${handlePercent}%` }} aria-hidden="true">
          <span className="ribbon__knob" />
        </div>
        <input
          className="ribbon__range"
          type="range"
          min={0}
          max={1435}
          step={5}
          value={sliderValue}
          aria-label={fill(t.dayRangeAria, { city: name })}
          aria-valuetext={fill(t.dayValueAria, { time: timeText })}
          onChange={(e) => onPickMinute(Number(e.target.value))}
        />
      </div>
      <div className="day__axis" aria-hidden="true">
        {['00', '06', '12', '18', '24'].map((label, i) => (
          <span
            key={label}
            className="day__tick"
            style={{
              left: `${i * 25}%`,
              transform: i === 0 ? undefined : i === 4 ? 'translateX(-100%)' : 'translateX(-50%)',
            }}
          >
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
