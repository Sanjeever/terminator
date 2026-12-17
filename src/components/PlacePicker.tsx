import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { cityDisplayName } from '../data/cityNames';
import { countryName, formatClock } from '../lib/format';
import type { Dictionary } from '../i18n';
import type { City, Locale } from '../types';

interface PlacePickerProps {
  cities: City[];
  city: City;
  viewTime: Date;
  locale: Locale;
  t: Dictionary;
  onSelect: (id: string) => void;
}

const FEATURED_NAMES = [
  'Longyearbyen',
  'Tromsø',
  'Reykjavík',
  'Ushuaia',
  'Nuuk',
  'McMurdo Station',
  'Quito',
  'Nairobi',
  'Tokyo',
  'Sydney',
  'New York City',
  'London',
];

function fold(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function PlacePicker({ cities, city, viewTime, locale, t, onSelect }: PlacePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLUListElement | null>(null);

  const featured = useMemo(() => {
    const out: City[] = [];
    for (const name of FEATURED_NAMES) {
      const c = cities.find((x) => x.name === name);
      if (c) out.push(c);
    }
    return out;
  }, [cities]);

  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return featured;
    const scored: { city: City; score: number }[] = [];
    for (const c of cities) {
      const name = fold(c.name);
      const zh = fold(cityDisplayName(c.name, 'zh'));
      const country = fold(countryName(c.cc, locale));
      const hay = `${name} ${zh} ${country} ${c.cc.toLowerCase()}`;
      if (!hay.includes(q)) continue;
      let score = 0;
      if (name === q || zh === q) score = 3;
      else if (name.startsWith(q) || zh.startsWith(q)) score = 2;
      else score = 1;
      scored.push({ city: c, score });
    }
    scored.sort((a, b) => b.score - a.score || b.city.pop - a.city.pop);
    return scored.slice(0, 40).map((s) => s.city);
  }, [cities, featured, locale, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const el = listRef.current?.querySelector<HTMLElement>('[data-active="true"]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const close = (): void => {
    setOpen(false);
    setQuery('');
  };

  const choose = (c: City): void => {
    onSelect(c.id);
    close();
    inputRef.current?.blur();
  };

  const listboxId = 'place-listbox';
  const activeCity = open ? results[activeIndex] : undefined;

  return (
    <div className="picker" ref={rootRef}>
      <label className="picker__label" htmlFor="place-search">
        {t.placeLabel}
      </label>
      <div className={`picker__field${open ? ' picker__field--open' : ''}`}>
        <Search className="picker__icon" size={15} strokeWidth={1.8} aria-hidden="true" />
        <input
          ref={inputRef}
          id="place-search"
          className="picker__input"
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeCity ? `place-opt-${activeCity.id}` : undefined}
          aria-label={t.searchAria}
          autoComplete="off"
          spellCheck={false}
          placeholder={t.searchPlaceholder}
          value={open ? query : cityDisplayName(city.name, locale)}
          onFocus={(e) => {
            setOpen(true);
            setQuery('');
            e.currentTarget.select();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) setOpen(true);
              else if (results.length) setActiveIndex((i) => Math.min(results.length - 1, i + 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              if (results.length) setActiveIndex((i) => Math.max(0, i - 1));
            } else if (e.key === 'Enter') {
              if (open && activeCity) {
                e.preventDefault();
                choose(activeCity);
              }
            } else if (e.key === 'Escape') {
              if (open) {
                e.preventDefault();
                close();
              }
            } else if (e.key === 'Tab') {
              close();
            }
          }}
          onBlur={(e) => {
            if (!rootRef.current?.contains(e.relatedTarget as Node | null)) close();
          }}
        />
        {open && query && (
          <button
            type="button"
            className="picker__clear"
            aria-label={t.clear}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
          >
            <X size={14} strokeWidth={1.8} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && (
        <ul className="picker__list" id={listboxId} role="listbox" aria-label={t.placeLabel} ref={listRef}>
          {results.length === 0 && (
            <li className="picker__empty" role="presentation">
              {t.noPlaces}
            </li>
          )}
          {results.map((c, i) => (
            <li
              key={c.id}
              id={`place-opt-${c.id}`}
              role="option"
              aria-selected={c.id === city.id}
              data-active={i === activeIndex}
              className={`picker__option${i === activeIndex ? ' picker__option--active' : ''}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActiveIndex(i)}
              onClick={() => choose(c)}
            >
              <span className="picker__names">
                <span className="picker__city">{cityDisplayName(c.name, locale)}</span>
                <span className="picker__country">{countryName(c.cc, locale)}</span>
              </span>
              <span className="picker__time">{formatClock(viewTime, c.tz)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
