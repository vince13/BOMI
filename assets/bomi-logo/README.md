# BOMI logo assets

Canonical library for the BOMI identity mark, app icon, and wordmark.

## Concept

- **B** — central BOMI identity.
- **Orbital sweep** — connected operations and continuity (copper `#c4622d`).
- **Four-part symbol** — operational domains working together.
- **Navy** — `#0e1a24` (trust, existing product chrome).

The dimensional concept artwork lives in `source/`. Production UI favicons use the **flat vector mark** in `mark/bomi-logo-mark.svg` for legibility at 16×16.

## Layout

| Path | Use |
|------|-----|
| `source/bomi-logo-concept-source.png` | Approved concept reference (squircle app icon) |
| `app-icon/bomi-logo-app-icon-512.png` | PWA / install icon (concept, navy field) |
| `mark/bomi-logo-mark.svg` | Flat standalone symbol (preferred for UI + small raster) |
| `mark/bomi-logo-mark-transparent.png` | Concept mark with navy field removed |
| `mark/bomi-logo-mark-flat-*.png` | Rasterized flat mark |
| `wordmark/bomi-logo-wordmark-horizontal.svg` | Mark + BOMI name |
| `exports/` | favicon, Apple touch, and manifest PNG sizes |

## Regenerate

```bash
# 1. Rasterize SVG (flat mark), if SVG changed:
cd mark && npx @resvg/resvg-js-cli bomi-logo-mark.svg bomi-logo-mark-flat-64.png --fit-width 64

# 2. All PNG exports + sync to apps/web:
python3 scripts/generate-bomi-logo-assets.py
```

Runtime copies are written to `apps/web/public/brand/bomi/`, `apps/web/public/favicon.ico`, and Next metadata files `apps/web/src/app/icon.png` / `apple-icon.png`.