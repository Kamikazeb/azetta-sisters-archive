# Tarakna Sisters logo

![Logo, mark and icons](preview.png)

The logo was redrawn as vectors from the supplied images in `source/`, so it stays sharp at any size and can take any colour.

| File (in `public/brand/`) | Use |
|---|---|
| `tarakna-sisters-logo.svg` / `.png` | Full logo, terracotta (`#b95828`), for light backgrounds |
| `tarakna-sisters-logo-white.svg` / `.png` | Full logo, white, for dark backgrounds and photos |
| `tarakna-sisters-mark.svg` / `.png`, `tarakna-sisters-mark-white.svg` | Round mark on its own (social profile pictures, stamps, labels) |
| `tarakna-sisters-logo-email.png` | Small logo at the top of order emails |

Browser icons are in `public/`: `favicon.svg` (switches to white in dark browser themes), `favicon.ico`, `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png`.

On the website the logo is drawn by `src/components/Logo.tsx` in the current text colour: terracotta in the header, light on the dark footer. To change its colour somewhere, set `color` in CSS.

"SISTERS" is set in League Gothic (SIL Open Font License), converted to outlines.
