export type RGB = [number, number, number];

function parseCssColor(value: string): RGB {
  const m = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (m) return [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255];
  const srgb = value.match(/color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/i);
  if (srgb) return [Number(srgb[1]), Number(srgb[2]), Number(srgb[3])];
  return [0, 0, 0];
}

export interface Palette {
  bg: RGB;
  oceanDay: RGB;
  landDay: RGB;
  oceanNight: RGB;
  landNight: RGB;
  coastDay: RGB;
  coastNight: RGB;
  gridDay: RGB;
  gridNight: RGB;
  specialDay: RGB;
  specialNight: RGB;
  spec: RGB;
  dusk: RGB;
  rose: RGB;
  sky: RGB;
  dotDay: RGB;
  dotNight: RGB;
  ink: RGB;
  accent: RGB;
  cool: RGB;
  bandNight: RGB;
  bandAstro: RGB;
  bandNautical: RGB;
  bandCivil: RGB;
  bandDay: RGB;
  line: string;
  bgCss: string;
  inkCss: string;
  accentCss: string;
  coolCss: string;
  isDark: boolean;
}

let probe: HTMLDivElement | null = null;

function readVar(name: string): string {
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
  }
  probe.style.color = `var(${name})`;
  return getComputedStyle(probe).color;
}

/** Reads the resolved globe palette from CSS custom properties, respecting the active theme. */
export function readPalette(resolvedTheme: 'light' | 'dark'): Palette {
  const c = (name: string): RGB => parseCssColor(readVar(name));
  const isDark = resolvedTheme === 'dark';
  return {
    bg: c('--g-bg'),
    oceanDay: c('--g-ocean-day'),
    landDay: c('--g-land-day'),
    oceanNight: c('--g-ocean-night'),
    landNight: c('--g-land-night'),
    coastDay: c('--g-coast-day'),
    coastNight: c('--g-coast-night'),
    gridDay: c('--g-grid-day'),
    gridNight: c('--g-grid-night'),
    specialDay: c('--g-special-day'),
    specialNight: c('--g-special-night'),
    spec: c('--g-spec'),
    dusk: c('--g-dusk'),
    rose: c('--g-rose'),
    sky: c('--g-sky'),
    dotDay: c('--o-dot-day'),
    dotNight: c('--o-dot-night'),
    ink: c('--ink'),
    accent: c('--accent'),
    cool: c('--cool'),
    bandNight: c('--band-night'),
    bandAstro: c('--band-astro'),
    bandNautical: c('--band-nautical'),
    bandCivil: c('--band-civil'),
    bandDay: c('--band-day'),
    line: readVar('--line-strong'),
    bgCss: readVar('--bg'),
    inkCss: readVar('--ink'),
    accentCss: readVar('--accent'),
    coolCss: readVar('--cool'),
    isDark,
  };
}

export function rgbCss(c: RGB, alpha = 1): string {
  return `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${alpha})`;
}
