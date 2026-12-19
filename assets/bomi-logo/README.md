# BOMI logo assets

All production assets are generated from **`Bomi_Logo.png`** at the repository root. No alternate vector marks are used in the product.

## Variants

| Variant | File | Use |
|---------|------|-----|
| **Icon (squircle)** | `app-icon/bomi-logo-icon-*.png` | Favicon, PWA, sidebar, login — navy squircle preserved |
| **Mark (clear field)** | `mark/bomi-logo-mark-clear*.png` | Same artwork with navy fill removed only |
| **Source** | `source/bomi-logo-concept-source.png` | Archival copy of the master PNG |

## Regenerate

```bash
python3 assets/bomi-logo/scripts/generate-bomi-logo-assets.py
```

This refreshes `exports/` and syncs runtime files under `apps/web/public/brand/bomi/` and Next `icon.png` / `apple-icon.png`.

## Processing notes

- Outer **black matte** is flood-removed so the squircle matches the master on a transparent canvas.
- **Favicons** use the full squircle icon (with navy rounded background) so white parts of the B stay visible on light browser tabs.
- **Mark-clear** removes only navy/vignette pixels; white and copper logo geometry is unchanged from the master.