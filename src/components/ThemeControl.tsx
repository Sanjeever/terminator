import { Monitor, Moon, Sun } from 'lucide-react';
import type { Dictionary } from '../i18n';
import type { ResolvedTheme, ThemeSetting } from '../types';

interface ThemeControlProps {
  setting: ThemeSetting;
  systemTheme: ResolvedTheme;
  t: Dictionary;
  onChange: (setting: ThemeSetting) => void;
}

const OPTIONS: { value: ThemeSetting; icon: typeof Monitor; key: 'themeSystem' | 'themeLight' | 'themeDark' }[] = [
  { value: 'system', icon: Monitor, key: 'themeSystem' },
  { value: 'light', icon: Sun, key: 'themeLight' },
  { value: 'dark', icon: Moon, key: 'themeDark' },
];

export function ThemeControl({ setting, systemTheme, t, onChange }: ThemeControlProps) {
  return (
    <div className="theme" role="group" aria-label={t.themeGroup}>
      {OPTIONS.map(({ value, icon: Icon, key }) => (
        <button
          key={value}
          type="button"
          className="theme__button"
          aria-pressed={setting === value}
          aria-label={t[key]}
          title={value === 'system' ? `${t[key]} (${systemTheme === 'dark' ? t.themeDark : t.themeLight})` : t[key]}
          onClick={() => onChange(value)}
        >
          <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
