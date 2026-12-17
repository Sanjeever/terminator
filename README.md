# Terminator

[![Deploy to GitHub Pages](https://github.com/Sanjeever/terminator/actions/workflows/pages.yml/badge.svg)](https://github.com/Sanjeever/terminator/actions/workflows/pages.yml)

[Live atlas](https://sanjeever.github.io/terminator/) · [简体中文](README.zh-CN.md)

A live atlas of the line between day and night on Earth.

![Terminator in dark theme, showing the terminator across Asia and Australia](docs/preview-dark.png)

*Light theme: [docs/preview-light.png](docs/preview-light.png)*

Open the [live atlas](https://sanjeever.github.io/terminator/), or build locally and open `dist/index.html` in a current browser.

## What it does

- Draws the real-time terminator on an interactive orthographic globe with coastlines, borders, the tropics, polar circles and city lights.
- Choose any of 533 places to read its local time, solar altitude, sunrise, sunset, solar noon, day length, twilight stages and Moon phase.
- Drag the two sliders under the globe to move through the local day and through the six months on either side of today; the globe, almanac and day-length curve follow.
- Stays on one screen across browser zoom levels: landscape viewports from 640 × 350 CSS pixels upward use height-aware tiers, and oversized screens centre a framed instrument.
- Works in English and Simplified Chinese, with System, Light and Dark appearance. Preferences stay in this browser.
- Everything runs on the device, with no accounts, network requests or telemetry.

## Run

```sh
pnpm install
pnpm dev        # development server
pnpm verify     # lint, unit tests and production build
pnpm build      # single-file bundle at dist/index.html
pnpm prepare-data  # optional: re-download Natural Earth + GeoNames and rebuild src/data
```

`prepare-data` needs network access and `unzip`. The generated files in `src/data` are committed, so the app and its tests need neither.

## Controls

- Drag the globe, or focus it and use the arrow keys. Click a city dot to choose it. Double-click or press `Home` to return to the chosen place.
- Both ribbons under the globe use a native range input: click or drag, or use the arrow keys, `Home` and `End`.
- When the clock shows a moment other than now, **Return to now** restores the live view.

## Accuracy

Solar and lunar positions are computed in the browser from the NOAA solar equations and Meeus chapter 47. Rise, set, twilight and Moon times agree with PyEphem to within about half a minute in the test cases; positions agree to a few hundredths of a degree. Times use the IANA time zone of each place, including daylight saving. Values are for the centre of each place and assume a sea-level horizon with standard refraction.

## Publishing

Every push to `main` runs lint, tests and the production build, then deploys the single-file bundle to GitHub Pages through `.github/workflows/pages.yml`.

## Credits

- Coastlines, lakes and borders: [Natural Earth](https://www.naturalearthdata.com/), 1:50m.
- Place names, coordinates and time zones: [GeoNames](https://www.geonames.org/), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Typefaces: Geist, Geist Mono and Instrument Serif via Fontsource (SIL Open Font License).
