# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Live edition on GitHub Pages, built, tested and deployed by `.github/workflows/pages.yml` on every push to `main`.

### Changed

- Keep the whole instrument on one screen across browser zoom levels: landscape viewports from 640 × 350 CSS pixels upward now use a five-tier compact studio layout, and oversized viewports centre a framed instrument instead of stretching it.

## [1.0.0] - 2026-12-17

### Added

- Interactive WebGL globe showing the real-time terminator, graticule, tropics, polar circles, borders, city lights and the sub-solar and sub-lunar points.
- Place almanac for 533 places with local time, solar altitude and bearing, sunrise, solar noon, sunset, day length compared with yesterday, civil, nautical and astronomical twilight, and Moon phase, rise and set.
- Day and year ribbons for moving through the local day and the six months around today, with a daylight gradient and a day-length curve that update as the city, theme or moment changes.
- Searchable place picker in English and Simplified Chinese, with localized place and country names.
- System, Light and Dark appearance with a dedicated palette for every globe, chart and surface, plus persisted language, theme and place preferences.
- Keyboard operation for the globe and both time ribbons, native modal dialog, reduced-motion handling and a WebGL 2 fallback message.
