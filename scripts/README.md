# Scripts

Helper tools for developing and operating Shifts. None of them is part of the app or of `task build`. All commands below are run from the repository root.

| I want to ... | Use | Needs |
|---------------|-----|-------|
| fill a test instance with a realistic plan | [`scenarios/scenario.py`](#test-plans-scenarios) | Python 3, a running instance |
| move a plan to another instance or reuse an old plan | [`import-export/import.py`](#move-or-copy-a-plan-import-export) | Python 3, a running instance, a JSON export |
| take screenshots of the app | [`screenshot/shot.sh`](#screenshots-screenshot) | Go, Python 3, Node 22+, Chrome or Chromium |
| check the PDF layouts | [`export-preview/run.sh`](#preview-pdf-layouts-export-preview) | Node, `pdftoppm`, ImageMagick |
| run the browser helper tests | [`js-tests/`](#javascript-tests-js-tests) | Node 22+ |
| rebuild the owl icons | [`icons/`](#icons-icons) | Python 3, `rsvg-convert`, ImageMagick |
| reach an instance behind a login proxy | [Login proxy](#instance-behind-a-login-proxy) | |

The Python scripts need no packages. On macOS the tools for the PDF and icon scripts come from `brew install poppler imagemagick librsvg`.

## Test plans (`scenarios/`)

Creates a complete plan with shift types, shifts, sign-ups, people and person fields on a running instance. Good for trying the coordination pages or for screenshots.

```
scripts/scenarios/scenario.py                                   # list the scenarios
scripts/scenarios/scenario.py summer-festival                   # start: next Saturday
scripts/scenarios/scenario.py summer-festival --start 2026-07-18 --host http://127.0.0.1:8080
scripts/scenarios/scenario.py summer-festival --dry-run         # send nothing
```

The script prints the plan URL and the admin password. Without `--host` it uses `http://127.0.0.1:8080`, so start the app first with `task run`.

| Scenario | For |
|----------|-----|
| `summer-festival` | Large two-day plan (59 shifts, 154 sign-ups) with experience levels, absences and targets. Several ready-made test cases for the coordination page. |
| `coordination-lab` | Small one-day plan for trying the distribution of people on overlapping shifts. |

Your own scenario: copy a file in `scenarios/definitions/`. The format and the test cases of `summer-festival` are described in [`scenarios/README.md`](scenarios/README.md).

## Move or copy a plan (`import-export/`)

Creates a **new** plan from a JSON export. The original plan stays as it is.

1. Export the plan as JSON (admin menu of the plan, or `GET /api/plans/{token}/export?format=json` with the admin password).
2. Run the import against the target instance:

```
scripts/import-export/import.py export.json --host https://shifts.example.org
scripts/import-export/import.py export.json --shift-days 14     # move all dates 14 days later
scripts/import-export/import.py export.json --dry-run           # send nothing, only count
```

The script prints the new plan URL and a **new admin password**. The old links do not work on the new instance, so send the new link to the participants.

What comes along: plan texts and settings, person fields (including the experience field), person records (availability, target, field values), shift types, shifts with locks and overrides, and sign-ups with their status. Shift type passwords and coordination drafts do not.

Use `--shift-days` to reuse an old plan: it moves shifts, plan dates and the availability of people by whole days. Details: [`import-export/README.md`](import-export/README.md).

## Screenshots (`screenshot/`)

Builds the current sources, starts a throwaway instance with its own database, creates a test plan, takes the shots with headless Chrome and cleans up. Your `config.toml` and `data/` stay untouched.

```
scripts/screenshot/shot.sh --admin --path /coordinate --full-page coord.png
scripts/screenshot/shot.sh --viewport mobile --lang en --path "?view=timeline" timeline.png
scripts/screenshot/shot.sh --root-path /help --clip main help.png
scripts/screenshot/shot.sh --help                               # all options
```

Several shots on one plan: write a batch file with one shot per line (`NAME.png [options]`, `#` starts a comment) and run `scripts/screenshot/shot.sh --batch FILE`:

```
# shots.txt
timeline-mobile.png --admin --viewport mobile --lang en --path "?view=timeline"
coord.png --admin --path /coordinate --full-page
```

Relative file names land next to the batch file. Errors and warnings from the browser console are printed at the end. Chrome does not start in every restricted environment (for example a sandbox). Then run the command in a normal terminal.

## Preview PDF layouts (`export-preview/`)

The PDFs are built in the browser. This script builds them with fixed example data, so you can look at a layout without a running instance.

```
scripts/export-preview/run.sh                  # all layouts
scripts/export-preview/run.sh poster open      # only these layouts
scripts/export-preview/run.sh poster/names     # only one example case
scripts/export-preview/help-images.sh          # update the example images of the in-app help
```

Result: `scripts/export-preview/out/<layout>/<case>.pdf` and a `.png` overview of all pages. Run `help-images.sh` after visible layout changes and commit the images. Rules for the layouts: `.claude/rules/pdf-export.md`.

## JavaScript tests (`js-tests/`)

Tests for the date and layout helpers of the browser code, with Node's built-in test runner (no npm).

```
task test-js
```

The date tests must give the same result in every time zone; `task test-js` runs them in four.

## Icons (`icons/`)

Builds favicon, Apple and PWA icons, social preview and navbar logo from the palette at the top of `icons/build.py`.

```
task icons             # build into scripts/icons/out, preview in out/test.html
task icons:install     # build and copy the files the app uses to internal/web/static/img
```

Afterwards check `static/site.webmanifest` and `templates/layouts/base.html` by hand. Details: [`icons/README.md`](icons/README.md).

## Instance behind a login proxy

If the instance sits behind oauth2-proxy or a similar proxy, `scenario.py` and `import.py` need credentials. Choose one:

| Option | Use when |
|--------|----------|
| `--curl-file FILE` | Easiest. Open the instance in the browser, open the dev tools (Network tab), right click any request, "Copy as cURL", save it into `FILE`. With `-` the script reads stdin, so you can paste into a here-document and nothing stays on disk. |
| `--bearer-token TOKEN` or `SHIFTS_BEARER_TOKEN` | The proxy accepts bearer tokens (`--skip-jwt-bearer-tokens`). |
| `--cookie '_oauth2_proxy=...'` or `SHIFTS_COOKIE` | You copy the session cookie from the browser. |
| `--header 'Name: value'` | Any further header, repeatable, for example a service token. |

```
scripts/import-export/import.py export.json --host https://shifts.example.org --curl-file - <<'EOF'
curl 'https://shifts.example.org/api/plans' -H 'cookie: _oauth2_proxy=...'
EOF
```

From a copied cURL command only the `Authorization`, `Cookie` and `X-*` headers are used. The explicit options above win over it. The `--host` option is still needed. If the proxy answers with a redirect to its login page, the script says so: the credentials are missing or expired (session cookies run out, copy a fresh request). The shared code is in `proxy_auth.py`; more about running behind a proxy is in the main README, section "Behind oauth2-proxy".
