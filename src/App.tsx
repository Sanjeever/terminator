import { useCallback, useEffect, useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import atlasRaw from './data/atlas.json?raw';
import citiesRaw from './data/cities.json?raw';
import { AboutDialog } from './components/AboutDialog';
import { Chronograph } from './components/Chronograph';
import { Globe } from './components/Globe';
import { Ledger } from './components/Ledger';
import { ThemeControl } from './components/ThemeControl';
import { cityDisplayName } from './data/cityNames';
import { dict, fill } from './i18n';
import { cachedDayAlmanac, cachedDaySamples, cachedYearCurve } from './lib/almanac';
import { moonPhase, moonPosition, sunPosition } from './lib/astro';
import { coordString, formatClock, formatUtc } from './lib/format';
import { readPalette } from './lib/palette';
import { localDateOf, zonedParts } from './lib/time';
import type { Atlas, City, Locale, ResolvedTheme, ThemeSetting } from './types';

const ATLAS = JSON.parse(atlasRaw) as Atlas;
const CITIES = JSON.parse(citiesRaw) as City[];

const THEME_KEY = 'terminator.theme';
const LANG_KEY = 'terminator.lang';
const CITY_KEY = 'terminator.city';

function readStored(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStored(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage may be blocked; the session still works.
  }
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = (): void => setMatches(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, [query]);
  return matches;
}

function applyMetaScheme(setting: ThemeSetting): void {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', setting === 'system' ? 'light dark' : setting);
  const root = document.documentElement;
  if (setting === 'system') root.removeAttribute('data-preferred-theme');
  else root.setAttribute('data-preferred-theme', setting);
}

/** Theme forced by a host such as the Artifact viewer, if any. */
function useRootThemeAttribute(): ResolvedTheme | null {
  const read = (): ResolvedTheme | null => {
    const value = document.documentElement.dataset.theme;
    return value === 'light' || value === 'dark' ? value : null;
  };
  const [value, setValue] = useState<ResolvedTheme | null>(read);
  useEffect(() => {
    const root = document.documentElement;
    const update = (): void => setValue(read());
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);
  return value;
}

function initialCityId(): string {
  const stored = readStored(CITY_KEY);
  if (stored && CITIES.some((c) => c.id === stored)) return stored;
  let tz = '';
  try {
    tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    tz = '';
  }
  const match = CITIES.find((c) => c.tz === tz);
  if (match) return match.id;
  return (CITIES.find((c) => c.name === 'London') ?? CITIES[0]).id;
}

function initialLocale(): Locale {
  const stored = readStored(LANG_KEY);
  if (stored === 'en' || stored === 'zh') return stored;
  const nav = (navigator.languages?.[0] ?? navigator.language ?? 'en').toLowerCase();
  return nav.startsWith('zh') ? 'zh' : 'en';
}

function initialTheme(): ThemeSetting {
  const stored = readStored(THEME_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

export function App() {
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const [themeSetting, setThemeSetting] = useState<ThemeSetting>(initialTheme);
  const [cityId, setCityId] = useState<string>(initialCityId);
  const [focusNonce, setFocusNonce] = useState(0);
  const [now, setNow] = useState<Date>(() => new Date());
  const [hourOffsetMin, setHourOffsetMin] = useState(0);
  const [dayOffset, setDayOffset] = useState(0);

  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  const hostTheme = useRootThemeAttribute();
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const resolvedTheme: ResolvedTheme =
    themeSetting === 'system' ? (hostTheme ?? (systemDark ? 'dark' : 'light')) : themeSetting;
  const t = dict(locale);

  // Live clock.
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    const onVisible = (): void => {
      if (!document.hidden) setNow(new Date());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Language reflected in the document.
  useEffect(() => {
    document.documentElement.lang = t.htmlLang;
    document.title = t.documentTitle;
  }, [locale, t]);

  // Keep the browser chrome in step with the resolved palette.
  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolvedTheme === 'dark' ? '#060a0f' : '#ece7dc');
  }, [resolvedTheme]);

  // Keep tabs in sync with stored preferences.
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === THEME_KEY) {
        const next: ThemeSetting = e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'system';
        applyMetaScheme(next);
        setThemeSetting(next);
      } else if (e.key === LANG_KEY && (e.newValue === 'en' || e.newValue === 'zh')) {
        setLocale(e.newValue);
      } else if (e.key === CITY_KEY && e.newValue && CITIES.some((c) => c.id === e.newValue)) {
        setCityId(e.newValue);
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const changeTheme = useCallback((next: ThemeSetting) => {
    applyMetaScheme(next);
    writeStored(THEME_KEY, next === 'system' ? null : next);
    setThemeSetting(next);
  }, []);

  const toggleLocale = useCallback(() => {
    setLocale((prev) => {
      const next: Locale = prev === 'en' ? 'zh' : 'en';
      writeStored(LANG_KEY, next);
      return next;
    });
  }, []);

  const selectCity = useCallback((id: string) => {
    if (!CITIES.some((c) => c.id === id)) return;
    setCityId(id);
    writeStored(CITY_KEY, id);
    setFocusNonce((n) => n + 1);
  }, []);

  const city = useMemo(() => CITIES.find((c) => c.id === cityId) ?? CITIES[0], [cityId]);
  const palette = useMemo(() => readPalette(resolvedTheme), [resolvedTheme]);

  const viewTime = useMemo(
    () => new Date(now.getTime() + hourOffsetMin * 60_000 + dayOffset * 86_400_000),
    [now, hourOffsetMin, dayOffset],
  );
  const sun = useMemo(() => sunPosition(viewTime), [viewTime]);
  const moon = useMemo(() => moonPosition(viewTime), [viewTime]);
  const phase = useMemo(() => moonPhase(viewTime, sun, moon), [viewTime, sun, moon]);
  const almanac = cachedDayAlmanac(city, viewTime);
  const todayCal = localDateOf(now, city.tz);
  const yearCurve = cachedYearCurve(city, todayCal);
  const daySamples = cachedDaySamples(city, viewTime);

  const offsetActive = hourOffsetMin !== 0 || dayOffset !== 0;
  const utc = formatUtc(viewTime, locale);

  const resetNow = useCallback(() => {
    setHourOffsetMin(0);
    setDayOffset(0);
  }, []);

  const handlePickMinute = useCallback(
    (minute: number) => {
      const p = zonedParts(new Date(), city.tz);
      const realSec = p.hour * 3600 + p.minute * 60 + p.second;
      const targetSec = minute * 60;
      const diffRaw = (((targetSec - realSec + 43_200) % 86_400) + 86_400) % 86_400;
      const diff = diffRaw - 43_200;
      let mins = Math.round(diff / 300) * 5;
      if (Math.abs(diff) <= 150) mins = 0;
      setHourOffsetMin(Math.max(-720, Math.min(720, mins)));
    },
    [city.tz],
  );

  const handlePickDay = useCallback((offset: number) => {
    setDayOffset(Math.max(-182, Math.min(182, Math.round(offset))));
  }, []);

  const globeAria = fill(t.globeAria, {
    time: formatClock(viewTime, 'UTC', true),
    city: cityDisplayName(city.name, locale),
    sunPos: coordString(sun.subsolarLat, sun.subsolarLon, locale),
  });

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <svg className="brand__mark" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="9.3" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <g transform="rotate(-20 12 12)">
              <path d="M12 2.7 A9.3 9.3 0 0 1 12 21.3 C 6.6 17.2 6.6 6.8 12 2.7 Z" fill="var(--accent)" />
            </g>
          </svg>
          <span className="brand__name">{t.brand}</span>
        </div>

        <div className={`moment${offsetActive ? ' moment--shifted' : ''}`}>
          <span className="moment__date">{utc.date}</span>
          <span className="moment__time">{utc.clock}</span>
          <span className="moment__zone">UTC</span>
          {offsetActive && (
            <button type="button" className="moment__reset" onClick={resetNow} title={t.returnToNow}>
              <RotateCcw size={12} strokeWidth={2.1} aria-hidden="true" />
              <span>{t.returnToNow}</span>
            </button>
          )}
        </div>

        <div className="topbar__controls">
          <ThemeControl
            setting={themeSetting}
            systemTheme={systemDark ? 'dark' : 'light'}
            t={t}
            onChange={changeTheme}
          />
          <button type="button" className="pillbtn" onClick={toggleLocale} aria-label={t.langTitle} title={t.langTitle}>
            {t.langButton}
          </button>
          <AboutDialog t={t} />
        </div>
      </header>

      <main className="layout">
        <section className="stage">
          <Globe
            atlas={ATLAS}
            cities={CITIES}
            city={city}
            focusNonce={focusNonce}
            viewTime={viewTime}
            sun={sun}
            moon={moon}
            locale={locale}
            theme={resolvedTheme}
            palette={palette}
            reducedMotion={reducedMotion}
            t={t}
            ariaLabel={globeAria}
            onSelectCity={selectCity}
          />
        </section>
        <aside className="panel">
          <Ledger
            cities={CITIES}
            city={city}
            viewTime={viewTime}
            sun={sun}
            phase={phase}
            almanac={almanac}
            locale={locale}
            t={t}
            onSelectCity={selectCity}
          />
        </aside>
      </main>

      <Chronograph
        city={city}
        viewTime={viewTime}
        almanac={almanac}
        samples={daySamples}
        curve={yearCurve}
        dayOffset={dayOffset}
        locale={locale}
        palette={palette}
        t={t}
        onPickMinute={handlePickMinute}
        onPickDay={handlePickDay}
      />

      <footer className="footer">
        <span>{t.footerLocal}</span>
        <span className="footer__credits">
          <span>
            {t.footerBoundaries}{' '}
            <a href="https://www.naturalearthdata.com/" target="_blank" rel="noreferrer">
              Natural Earth
            </a>
          </span>
          <span>
            {t.footerPlaces}{' '}
            <a href="https://www.geonames.org/" target="_blank" rel="noreferrer">
              GeoNames
            </a>{' '}
            (CC BY 4.0)
          </span>
        </span>
      </footer>
    </div>
  );
}
