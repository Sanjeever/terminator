import { DEG, type MoonPhase } from '../lib/astro';

interface MoonGlyphProps {
  phase: MoonPhase;
  size?: number;
}

/** Draws the illuminated portion of the Moon for the given phase. */
export function MoonGlyph({ phase, size = 44 }: MoonGlyphProps) {
  const R = 20;
  const e = phase.elongation * DEG;
  const cosE = Math.cos(e);
  const b = Math.max(Math.abs(cosE) * R, 0.001);
  const sweep = cosE > 0 ? 0 : 1;
  const path = `M 0 ${-R} A ${R} ${R} 0 0 1 0 ${R} A ${b.toFixed(2)} ${R} 0 0 ${sweep} 0 ${-R} Z`;
  return (
    <svg className="moon-glyph" width={size} height={size} viewBox="-24 -24 48 48" aria-hidden="true">
      <circle r={R} className="moon-glyph__dark" />
      <path d={path} className="moon-glyph__lit" transform={phase.waxing ? undefined : 'scale(-1 1)'} />
      <circle r={R} className="moon-glyph__rim" />
    </svg>
  );
}
