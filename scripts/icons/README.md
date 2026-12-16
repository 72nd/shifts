# Icon build

Builds the owl icon set (favicon, Apple/PWA icons, social preview, navbar logo) from palette and detail tokens at the top of `build.py`. Python 3 only; PNG/ICO output needs `rsvg-convert` and ImageMagick (`brew install librsvg imagemagick`). Not part of `task build`.

```
task icons             # build into scripts/icons/out and write out/test.html
task icons:install     # same, then copy the files the app uses to internal/web/static/img
```

Colours (light and dark palette) and the two detail levels (`full`, `simple` for favicon sizes) are the variation points. The script checks after every build that all files the app needs exist with the right pixel sizes. After `icons:install` check `static/site.webmanifest` (theme colours, icon list) and `templates/layouts/base.html` by hand. Design explorations that led to the owl are in `prj/icons/`.
