export interface City {
  id: string;
  name: string;
  cc: string;
  lat: number;
  lon: number;
  tz: string;
  pop: number;
}

export interface Atlas {
  /** Polygons: each polygon is an array of rings; each ring is [lon, lat, ...]. */
  land: number[][][];
  lakes: number[][][];
  /** Border lines: flat [lon, lat, ...] arrays. */
  borders: number[][];
}

export type Locale = 'en' | 'zh';
export type ThemeSetting = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
