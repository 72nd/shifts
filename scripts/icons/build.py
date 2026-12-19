#!/usr/bin/env python3
"""Builds the owl icon set and a test page from the tokens below.

Usage:
  ./build.py                build into ./out (gitignored) and write out/test.html
  ./build.py --install      same, then copy the files the app uses into
                            internal/web/static/img (commit the result)
  ./build.py --no-png       SVGs and test page only (no rsvg-convert/magick needed)

Everything you want to tweak (colours, detail levels, sizes) sits in the
configuration block. SVGs come from the standard library only. PNG and ICO
output needs `rsvg-convert` and ImageMagick (`magick`).

Files and where the app uses them (see templates/layouts/base.html and
static/site.webmanifest):
  favicon.svg                          simple, follows light/dark by itself
  favicon-96x96.png, favicon.ico       simple, light (16/32/48 in the ICO)
  apple-touch-icon.png                 180 px, full-bleed (iOS rounds the corners)
  web-app-manifest-{192,512}.png       maskable: full-bleed, owl inside the safe zone
  web-app-manifest-{192,512}-any.png   purpose "any": rounded tile, transparent corners
  og-image.png                         1200 x 630 social preview
  owl-hero.html                        Go partial "owl-hero" for the start page hero (installed into
                                       templates/partials, not static/img): dark palette, no tile,
                                       pupils as a separate group for the page's Alpine code
  logo-nav.svg                         navbar logo: light and dark palette via [data-theme], preview only
  brand-logo.html                      Go partial "brand-logo" (the same logo; navbar and plan bar), installed
                                       into templates/partials. Argument: suffix for the clipPath id
  owl-{full,simple}-{light,dark}.svg   preview only, not installed
"""
import argparse
import html
import shutil
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATIC_IMG = HERE.parents[1] / "internal" / "web" / "static" / "img"

# --------------------------------------------------------------------------
# Configuration
# --------------------------------------------------------------------------

# Colour tokens per mode. Light: indigo owl on a pale ground. Dark: pale owl on
# a deep ground. "eye_ring" is a stroke around the eyes ("none" = no ring).
PALETTES = {
    "light": {
        "bg": "#eeeaff",
        "body": "#9c8cf0", "b1": "#6a52e6", "b2": "#422ad5", "b3": "#1d1450",
        "eye": "#ffffff", "eye_ring": "none", "pupil": "#1d1450", "hl": "#ffffff",
        "beak": "#ffc13b", "beak_line": "#1d1450",
    },
    "dark": {
        "bg": "#1d1450",
        "body": "#d9d2fb", "b1": "#a99bf3", "b2": "#6a52e6", "b3": "#422ad5",
        "eye": "#fff6dc", "eye_ring": "#1d1450", "pupil": "#1d1450", "hl": "#ffffff",
        "beak": "#ffc13b", "beak_line": "#1d1450",
    },
}

# Detail levels. "full" for big sizes, "simple" for favicon sizes: bigger eyes
# and beak, a single wave band, no highlights or outlines, owl fills the tile.
DETAILS = {
    "full": dict(
        bands=["b1", "b2", "b3"], band_y=[300, 360, 420],
        eyes=[(196, 208), (316, 208)], eye_r=56, pupil_r=24, highlight=True,
        beak="M236 244 L276 244 L256 290Z", beak_line=8, eye_ring_w=8,
        owl_scale=1.0,
    ),
    "simple": dict(
        bands=["b2"], band_y=[318],
        eyes=[(194, 210), (318, 210)], eye_r=58, pupil_r=30, highlight=False,
        beak="M230 250 L282 250 L256 308Z", beak_line=0, eye_ring_w=8,
        owl_scale=1.18,
    ),
}

# Owl silhouette (ears, head, body) in a 512 x 512 box.
OWL = ("M130 160 L168 86 L222 140 Q256 128 290 140 L344 86 L382 160 "
       "Q404 250 376 350 Q344 444 256 452 Q168 444 136 350 Q108 250 130 160Z")
OWL_CENTER = (256, 269)  # scale is applied around this point
TILE_RADIUS = 112        # corner radius of the rounded tile (512 box)

# Maskable PWA icons: Android crops to a circle of 80 % of the width, so the owl
# has to stay inside it. The "any" icons use a rounded tile instead.
MASKABLE_OWL_SCALE = 0.72
OG_OWL_SCALE = 1.3       # owl on the 1200 x 630 social preview

# Start page hero owl: the pale owl (dark palette) on the primary colour, no tile, the main
# element of the hero. Pupils move by CSS variables --owl-dx/--owl-dy (user units, set by the
# page). Default (no JS): looking straight at the viewer.
HERO_PALETTE = "dark"
HERO_VIEWBOX = "104 78 304 380"   # owl bounding box plus a little air
HERO_LOOK_DEFAULT = (0, 2)        # pupil offset without script
HERO_PUPIL_TRAVEL = 16            # max pupil offset; the page's Alpine code uses the same value

FAVICON_PNG_SIZE = 96
ICO_SIZES = [16, 32, 48]
APPLE_SIZE = 180
PWA_SIZES = [192, 512]
OG_SIZE = (1200, 630)

# What the app needs: file -> expected pixel size (None = no check) and whether
# `--install` copies it. Checked after every build.
EXPECTED = {
    "favicon.svg": (None, True),
    "favicon.ico": (ICO_SIZES, True),
    f"favicon-{FAVICON_PNG_SIZE}x{FAVICON_PNG_SIZE}.png": ((FAVICON_PNG_SIZE,) * 2, True),
    "apple-touch-icon.png": ((APPLE_SIZE,) * 2, True),
    "og-image.png": (OG_SIZE, True),
    "logo-nav.svg": (None, False),   # inline in base.html, not copied automatically
}
# Go partials the script writes; `--install` copies them to the templates, not to static/img.
PARTIALS_DIR = HERE.parents[1] / "internal" / "web" / "templates" / "partials"
PARTIALS = ["owl-hero.html", "brand-logo.html"]
for _s in PWA_SIZES:
    EXPECTED[f"web-app-manifest-{_s}x{_s}.png"] = ((_s, _s), True)
    EXPECTED[f"web-app-manifest-{_s}x{_s}-any.png"] = ((_s, _s), True)

# --------------------------------------------------------------------------
# SVG
# --------------------------------------------------------------------------


def css_rules(pal):
    """CSS rules for one palette; the owl uses class names only."""
    return "".join([
        f".bg{{fill:{pal['bg']}}}",
        f".body{{fill:{pal['body']}}}",
        f".b1{{fill:{pal['b1']}}}", f".b2{{fill:{pal['b2']}}}", f".b3{{fill:{pal['b3']}}}",
        f".eye{{fill:{pal['eye']};stroke:{pal['eye_ring']}}}",
        f".pupil{{fill:{pal['pupil']}}}",
        f".hl{{fill:{pal['hl']}}}",
        f".beak{{fill:{pal['beak']};stroke:{pal['beak_line']}}}",
    ])


def style_block(light, dark=None):
    css = css_rules(light)
    if dark:
        css += "@media (prefers-color-scheme:dark){" + css_rules(dark) + "}"
    return f"<style>{css}</style>"


def owl_svg(light, dark, detail, *, bleed=False, owl_scale=None, canvas=(512, 512)):
    """One SVG. With `dark` set the file switches by prefers-color-scheme.
    bleed=True: square, full-bleed ground (maskable, Apple, og-image).
    The owl is centred on the canvas."""
    d = DETAILS[detail]
    w, h = canvas
    s = owl_scale if owl_scale is not None else d["owl_scale"]
    cx, cy = OWL_CENTER
    radius = 0 if bleed else TILE_RADIUS
    bands = "".join(
        f'<path class="{tok}" d="M0 {y} C90 {y-50} 170 {y-50} 256 {y} '
        f'S420 {y+50} 512 {y-10} V512 H0Z"/>'
        for tok, y in zip(d["bands"], d["band_y"]))
    eyes = ""
    for x, y in d["eyes"]:
        eyes += f'<circle class="eye" cx="{x}" cy="{y}" r="{d["eye_r"]}" stroke-width="{d["eye_ring_w"]}"/>'
        eyes += f'<circle class="pupil" cx="{x}" cy="{y}" r="{d["pupil_r"]}"/>'
        if d["highlight"]:
            eyes += f'<circle class="hl" cx="{x+8}" cy="{y-8}" r="7"/>'
    # Inline style beats the class rule when the outline is switched off.
    beak_w = f' stroke-width="{d["beak_line"]}" stroke-linejoin="round"' if d["beak_line"] else ' style="stroke:none"'
    beak = f'<path class="beak" d="{d["beak"]}"{beak_w}/>'
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}">'
        f'{style_block(light, dark)}'
        f'<defs><clipPath id="owl"><path d="{OWL}"/></clipPath>'
        f'<clipPath id="tile"><rect width="{w}" height="{h}" rx="{radius}"/></clipPath></defs>'
        '<g clip-path="url(#tile)">'
        f'<rect class="bg" width="{w}" height="{h}"/>'
        f'<g transform="translate({w/2:g} {h/2:g}) scale({s}) translate({-cx} {-cy})">'
        f'<g clip-path="url(#owl)"><rect class="body" width="512" height="512"/>{bands}</g>'
        f'{beak}{eyes}</g></g></svg>\n'
    )


def owl_hero_svg():
    """Inline owl for the start page hero. Colours are presentation attributes (the hero
    is the primary colour in both themes), so the file needs no style block. Ids are prefixed
    `owl-hero-` and unique per page. Decorative: aria-hidden."""
    pal, d = PALETTES[HERO_PALETTE], DETAILS["full"]
    bands = "".join(
        f'<path fill="{pal[tok]}" d="M0 {y} C90 {y-50} 170 {y-50} 256 {y} '
        f'S420 {y+50} 512 {y-10} V512 H0Z"/>'
        for tok, y in zip(d["bands"], d["band_y"]))
    dx, dy = HERO_LOOK_DEFAULT
    pupil_style = (f"transform:translate(calc(var(--owl-dx,{dx})*1px),calc(var(--owl-dy,{dy})*1px));"
                   "transition:transform .12s ease-out")
    defs = f'<clipPath id="owl-hero-silhouette"><path d="{OWL}"/></clipPath>'
    eyes = ""
    for x, y in d["eyes"]:
        r = d["eye_r"]
        eyes += (
            f'<circle fill="{pal["eye"]}" stroke="{pal["eye_ring"]}" stroke-width="{d["eye_ring_w"]}" cx="{x}" cy="{y}" r="{r}"/>'
            f'<g style="{pupil_style}"><circle fill="{pal["pupil"]}" cx="{x}" cy="{y}" r="{d["pupil_r"]}"/>'
            f'<circle fill="{pal["hl"]}" cx="{x+8}" cy="{y-8}" r="7"/></g>')
    beak = (f'<path fill="{pal["beak"]}" stroke="{pal["beak_line"]}" stroke-width="{d["beak_line"]}" '
            f'stroke-linejoin="round" d="{d["beak"]}"/>')
    return (
        f'<svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="{HERO_VIEWBOX}">'
        f'<defs>{defs}</defs>'
        f'<g clip-path="url(#owl-hero-silhouette)"><rect fill="{pal["body"]}" width="512" height="512"/>{bands}</g>'
        f'{beak}{eyes}</svg>'
    )


def owl_hero_partial():
    """The Go partial: the SVG with a class argument, like the icon partials."""
    svg = owl_hero_svg().replace("<svg ", '<svg class="{{ . }}" ', 1)
    return ("{{/* Generated by scripts/icons/build.py (task icons:install). Do not edit by hand. "
            "Start page hero owl; argument: extra classes (pass \"\" for none). Pupils are "
            "driven by the page: --owl-dx, --owl-dy. */}}\n"
            f'{{{{ define "owl-hero" }}}}{svg}{{{{ end }}}}\n')


NAV_BG = "oklch(var(--b3))"  # navbar background (bg-base-300, daisyUI)


def logo_nav_svg(clip_id="owl", svg_attrs=""):
    """Navbar logo, inlined in base.html. Default (dark theme): colours of the dark
    palette; `[data-theme="light"]` rules switch to the light palette. Eyes are
    drawn, not cut out, so they read the same way in both themes."""
    d = DETAILS["full"]
    dk, lt = PALETTES["dark"], PALETTES["light"]
    toks = ["body", "b1", "b2", "b3"]
    bands = "".join(
        f'<path class="brand-l{i}" d="M0 {y} C90 {y-50} 170 {y-50} 256 {y} S420 {y+50} 512 {y-10} V512 H0Z"/>'
        for i, y in enumerate(d["band_y"], 1))
    eyes = ""
    for x, y in d["eyes"]:
        eyes += (f'<circle class="brand-eye" cx="{x}" cy="{y}" r="{d["eye_r"]}"/>'
                 f'<circle class="brand-pupil" cx="{x}" cy="{y}" r="{d["pupil_r"]}"/>'
                 f'<circle class="brand-hl" cx="{x+8}" cy="{y-8}" r="7"/>')

    def rules(pal, prefix, eye_fill, eye_ring):
        r = "".join(f'{prefix}.brand-l{i}{{fill:{pal[t]}}}' for i, t in enumerate(toks))
        r += f'{prefix}.brand-eye{{fill:{eye_fill};stroke:{eye_ring};stroke-width:7}}'
        r += f'{prefix}.brand-pupil{{fill:{pal["pupil"]}}}{prefix}.brand-hl{{fill:{pal["hl"]}}}'
        return r
    # Light theme: the eye is the navbar colour (a "hole"), no ring needed.
    css = (rules(dk, "", dk["eye"], dk["eye_ring"])
           + rules(lt, '[data-theme="light"] ', NAV_BG, "none")
           + f'[data-theme="light"] .brand-hl{{fill:{NAV_BG}}}')
    return (
        f'<svg{svg_attrs} xmlns="http://www.w3.org/2000/svg" viewBox="62 76 388 388">'
        f'<style>{css}</style>'
        f'<defs><clipPath id="{clip_id}"><path d="{OWL}"/></clipPath></defs>'
        f'<g clip-path="url(#{clip_id})">'
        f'<rect class="brand-l0" width="512" height="512"/>{bands}</g>'
        f'<path d="{d["beak"]}" fill="{dk["beak"]}" stroke="{dk["beak_line"]}" stroke-width="8" stroke-linejoin="round"/>'
        f'{eyes}</svg>\n'
    )


def brand_logo_partial():
    """Go partial "brand-logo" (navbar logo, also used in the plan bar). Argument: a string that makes the
    clipPath id unique, because one page can hold several logos. The caller sizes it with a wrapper element."""
    svg = logo_nav_svg(clip_id="brand-logo-{{ . }}", svg_attrs=' class="h-full w-full" aria-hidden="true"').strip()
    return f'{{{{ define "brand-logo" }}}}{svg}{{{{ end }}}}\n'


# --------------------------------------------------------------------------
# Rasterising and checking
# --------------------------------------------------------------------------

def have_raster_tools():
    return shutil.which("rsvg-convert") is not None and shutil.which("magick") is not None


def render_png(svg, png, w, h=None):
    h = h or w
    subprocess.run(["rsvg-convert", "-w", str(w), "-h", str(h), str(svg), "-o", str(png)], check=True)


def png_size(path):
    data = path.read_bytes()[:24]
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return struct.unpack(">II", data[16:24])


def ico_sizes(path):
    data = path.read_bytes()
    if data[:4] != b"\x00\x00\x01\x00":
        return None
    n = struct.unpack("<H", data[4:6])[0]
    return sorted((data[6 + 16 * i] or 256) for i in range(n))


def verify(out, png_ok):
    """Every file the app needs exists and has the right pixel size."""
    problems = []
    for name, (size, _) in EXPECTED.items():
        p = out / name
        if name.endswith(".png") and not png_ok:
            continue
        if name == "favicon.ico" and not png_ok:
            continue
        if not p.exists():
            problems.append(f"missing: {name}")
        elif name.endswith(".png") and png_size(p) != size:
            problems.append(f"{name}: size {png_size(p)}, expected {size}")
        elif name.endswith(".ico") and ico_sizes(p) != sorted(size):
            problems.append(f"{name}: sizes {ico_sizes(p)}, expected {size}")
    for name in PARTIALS:
        if not (out / name).exists():
            problems.append(f"missing: {name}")
    return problems


# --------------------------------------------------------------------------
# test.html
# --------------------------------------------------------------------------

def test_html(png_ok):
    sizes = [192, 96, 48, 32, 16]

    def row(mode):
        cells = ""
        for detail in ("full", "simple"):
            name = f"owl-{detail}-{mode}.svg"
            imgs = "".join(
                f'<figure><img src="{name}" width="{s}" height="{s}"><figcaption>{s}</figcaption></figure>'
                for s in sizes)
            zoom = (f'<figure><img class="zoom" src="{name}" width="16" height="16">'
                    f'<figcaption>16 px × 8</figcaption></figure>')
            cells += f'<div class="cell"><h3>{detail}</h3><div class="strip">{imgs}{zoom}</div></div>'
        return f'<section class="panel {mode}"><h2>{mode} palette</h2>{cells}</section>'

    tabs = "".join(
        f'<div class="tab {m}"><img src="owl-simple-{m}.svg" width="16" height="16">'
        f'<span>Shifts – Collaborative Shift Planning</span></div>' for m in ("light", "dark"))

    def nav(fg, bg, theme, b3):
        logos = "".join(logo_nav_svg().replace('<svg ', f'<svg width="{n}" height="{n}" ', 1) for n in (28, 36, 48))
        return f'<span class="mono" data-theme="{theme}" style="color:{fg};background:{bg};--b3:{b3}">{logos}<b>Shifts</b></span>'

    hero = owl_hero_svg()
    exports = ""
    if png_ok:
        def fig(img, cap, extra=""):
            return f'<figure>{extra or img}<figcaption>{cap}</figcaption></figure>'
        exports = f"""
<h2>Files the app uses</h2>
<div class="row">
  {fig('<img src="favicon.ico" width="32" height="32">', "favicon.ico (16/32/48)")}
  {fig(f'<img src="favicon-{FAVICON_PNG_SIZE}x{FAVICON_PNG_SIZE}.png" width="96">', "favicon-96x96.png")}
  {fig(f'<img src="apple-touch-icon.png" width="{APPLE_SIZE}">', "apple-touch-icon.png (iOS rounds it)")}
  {fig('<img src="web-app-manifest-192x192-any.png" width="96">', 'manifest 192, purpose "any"')}
  {fig('<div class="mask"><img src="web-app-manifest-512x512.png" width="192"></div>', "manifest 512, maskable, circular crop")}
</div>
<h3>og-image.png (1200 × 630)</h3>
<img src="og-image.png" style="max-width:100%;width:600px;border-radius:8px">
<h3>owl-hero.html (start page hero on the primary colour: default look, pupils at the travel limit)</h3>
<div class="row" style="background:#422ad5;padding:16px;border-radius:8px">
  <div style="width:200px">{hero}</div>
  <div style="width:200px;--owl-dx:{HERO_PUPIL_TRAVEL};--owl-dy:-{HERO_PUPIL_TRAVEL}">{hero}</div>
</div>
<h3>logo-nav.svg (navbar, inlined, switches with data-theme)</h3>
<div class="row">
  {nav("#422ad5", "#e5e7eb", "light", "0.9 0.004 250")}
  {nav("#e5e7eb", "#1d232a", "dark", "0.27 0.02 250")}
</div>
<p class="note">Light and dark palette; the span sets data-theme as the app does. In the app the SVG is pasted inline into base.html (h-9 w-9).</p>"""

    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Owl icon test</title>
<link rel="icon" type="image/svg+xml" href="favicon.svg">
<style>
:root{{color-scheme:light dark}}
body{{font:15px system-ui;margin:24px;max-width:1000px}}
h1{{font-size:22px}} h2{{font-size:17px;margin:28px 0 8px}} h3{{font-size:13px;margin:12px 0 4px;text-transform:uppercase;letter-spacing:.05em;opacity:.7}}
.panel{{border-radius:14px;padding:4px 18px 14px}}
.panel.light{{background:#fff;color:#222;border:1px solid #8884}}
.panel.dark{{background:#121212;color:#eee}}
.strip,.row{{display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap}}
figure{{margin:0;display:flex;flex-direction:column;align-items:center;gap:4px}}
figcaption{{font-size:12px;opacity:.7;text-align:center;max-width:180px}}
.zoom{{width:128px;height:128px;image-rendering:pixelated}}
.tabs{{display:flex;gap:16px;flex-wrap:wrap}}
.tab{{display:flex;gap:8px;align-items:center;padding:8px 14px;border-radius:10px 10px 0 0;font-size:13px;min-width:260px}}
.tab.light{{background:#dee1e6;color:#222}} .tab.dark{{background:#35363a;color:#eee}}
.mask img{{border-radius:50%;display:block}}
.row figure img{{background:repeating-conic-gradient(#8882 0 25%,transparent 0 50%) 0 0/16px 16px}}
.mono{{display:inline-flex;gap:8px;align-items:center;gap:12px;padding:10px 16px;border-radius:8px;font-weight:600;border:1px solid #8884}}
.note{{font-size:12px;opacity:.6}}
</style></head><body>
<h1>Owl icon – test page</h1>
<p>Generated by <code>scripts/icons/build.py</code>. The tab icon of this page is <code>favicon.svg</code> and follows the system light/dark setting.</p>

<h2>Browser tab (16 px, simple version)</h2>
<div class="tabs">{tabs}</div>

<h2>Full vs. simple, per palette</h2>
{row("light")}
<div style="height:14px"></div>
{row("dark")}
{exports}
<p class="note" style="margin-top:28px">palettes: {html.escape(', '.join(PALETTES))} · detail levels: {html.escape(', '.join(DETAILS))}</p>
</body></html>
"""


# --------------------------------------------------------------------------
# Main
# --------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--out", type=Path, default=HERE / "out", help="output directory (default: ./out)")
    ap.add_argument("--no-png", action="store_true", help="SVGs and test page only")
    ap.add_argument("--install", action="store_true",
                    help=f"copy the files the app uses into {STATIC_IMG.relative_to(HERE.parents[1])}")
    args = ap.parse_args()
    if args.install and args.no_png:
        ap.error("--install needs the PNG output; drop --no-png")

    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    light, dark = PALETTES["light"], PALETTES["dark"]

    for detail in DETAILS:
        for mode, pal in PALETTES.items():
            (out / f"owl-{detail}-{mode}.svg").write_text(owl_svg(pal, None, detail))
    (out / "favicon.svg").write_text(owl_svg(light, dark, "simple"))
    (out / "logo-nav.svg").write_text(logo_nav_svg())
    (out / "owl-hero.html").write_text(owl_hero_partial())
    (out / "brand-logo.html").write_text(brand_logo_partial())

    # Intermediate SVGs for the raster exports (kept so the PNG step is reproducible).
    src = {
        "apple": owl_svg(light, None, "full", bleed=True),
        "maskable": owl_svg(light, None, "full", bleed=True, owl_scale=MASKABLE_OWL_SCALE),
        "any": owl_svg(light, None, "full"),
        "og": owl_svg(light, None, "full", bleed=True, owl_scale=OG_OWL_SCALE, canvas=OG_SIZE),
    }
    for key, text in src.items():
        (out / f"_{key}.svg").write_text(text)

    png_ok = False
    if not args.no_png:
        if have_raster_tools():
            png_ok = True
            render_png(out / "owl-simple-light.svg", out / f"favicon-{FAVICON_PNG_SIZE}x{FAVICON_PNG_SIZE}.png", FAVICON_PNG_SIZE)
            for s in ICO_SIZES:
                render_png(out / "owl-simple-light.svg", out / f"_ico-{s}.png", s)
            subprocess.run(["magick"] + [str(out / f"_ico-{s}.png") for s in ICO_SIZES]
                           + [str(out / "favicon.ico")], check=True)
            render_png(out / "_apple.svg", out / "apple-touch-icon.png", APPLE_SIZE)
            for s in PWA_SIZES:
                render_png(out / "_maskable.svg", out / f"web-app-manifest-{s}x{s}.png", s)
                render_png(out / "_any.svg", out / f"web-app-manifest-{s}x{s}-any.png", s)
            render_png(out / "_og.svg", out / "og-image.png", *OG_SIZE)
        else:
            print("rsvg-convert or magick not found: SVG output only", file=sys.stderr)

    (out / "test.html").write_text(test_html(png_ok))

    problems = verify(out, png_ok)
    if problems:
        print("\n".join(problems), file=sys.stderr)
        sys.exit(1)
    print(f"wrote {out} (open {out / 'test.html'})")

    if args.install:
        STATIC_IMG.mkdir(parents=True, exist_ok=True)
        for name, (_, install) in EXPECTED.items():
            if install:
                shutil.copy2(out / name, STATIC_IMG / name)
                print(f"installed {name}")
        for name in PARTIALS:
            shutil.copy2(out / name, PARTIALS_DIR / name)
            print(f"installed {name} -> {PARTIALS_DIR.relative_to(HERE.parents[1])}")
        print("Remember: site.webmanifest and base.html reference these files; check theme colours and icon list.")


if __name__ == "__main__":
    main()
