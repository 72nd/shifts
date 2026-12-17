# Shifts (schipla)

Collaborative shift planning web app (Go module `github.com/72nd/shifts`). Participants sign up with just a link and a nickname (no login, no email); organisers manage a plan via an admin password. One instance hosts any number of independent shift plans, each reachable via a non-guessable token URL. Branch `v2` is the development branch; releases are git tags.

The original design brief is `opt/v2-grundprompt.txt` (German). Read it before making architectural decisions; the points below are its essence.

## Design principles (keep these)

- **KISS.** The feature set is essentially final. No speculative abstractions; code must stay quickly understandable for humans.
- **Fixed stack:** Go, `gorilla/mux`, `go-sqlite3` (needs CGO), `bluemonday` for sanitising, `slog` for logging, config in `config.toml` (`config.template.toml` is the reference; `config.toml` is gitignored).
- **Frontend:** Alpine.js stays in charge of rendering via HTML templating; JS models hold state and client/server communication. Tailwind + daisyUI. **No npm**, neither for development nor operation; third-party assets are vendored in `internal/web/static/vendor/`. Tailwind is compiled by its standalone CLI (`task css`) into the committed `internal/web/static/css/tailwind.css`; run it after adding or changing Tailwind classes and commit the result. Reusable UI pieces are Go `html/template` partials. Use semantic HTML elements or ARIA for accessibility. UI rules are in `.claude/rules/ui.md`; plan new pages and larger components with the `ui-plan` skill first.
- **i18n:** Alpine i18n plugin with flat JSON files `internal/web/static/i18n/{de,en}.json` (keep them flat). User-entered fields that need both languages (e.g. titles) must be filled in both.
- **Language:** code, comments, log output, commit messages and the changelog are English. German UI text uses gender-neutral wording, otherwise a colon (`Teilnehmer:innen`), and addresses the user informally with "Du".

## Layout and conventions

- `cmd/shifts/main.go`: entry point. `internal/`: `config`, `db`, `export` (JSON/CSV/text export; PDFs are built in the browser, see below), `model`, `util`, `validation`, `web`.
- All data structures live in `internal/model`; DB types are never exposed through the API.
- DB errors are typed sentinel errors in `internal/db/errors.go`, not string matching. All DB operations run in a transaction.
- Schema changes only via a new numbered file in `internal/db/migrations/sqlite/` (never edit existing ones, no inline `CREATE TABLE`); rules in `.claude/rules/db-migrations.md`.
- Dates and times: floating local event time, see `.claude/rules/datetime.md`.
- Validation is centralised in `internal/validation`. Shared HTTP handler logic belongs in `internal/web/helpers.go`.
- The API is documented by hand in `internal/web/docs/api-en.md` (served at `/api-docs`); update it with every endpoint change.
- PDF exports are built in the browser with pdfmake, rules in `.claude/rules/pdf-export.md`; `scripts/export-preview/` renders the layouts with fixed example data (`./run.sh`).
- `scripts/scenarios/`: creates test plans on a running instance via the API (`./scenario.py NAME --start DATE`), see its README.
- `scripts/import-export/`: creates a new plan from a JSON export (`./import.py export.json [--shift-days N]`), see its README.
- `scripts/screenshot/`: screenshots of the app via headless Chrome (`scripts/screenshot/shot.sh`, `--help` lists the options). It builds the current sources, starts a throwaway instance with its own DB, creates a test plan via `scenarios/` and cleans up. Chrome cannot start in the agent sandbox, so **agents do not run it themselves**: write a batch file into the scratchpad (one shot per line: `NAME.png [options]`, e.g. `timeline-mobile.png --admin --viewport mobile --lang en --path "?view=timeline"`, `coord.png --admin --path /coordinate --full-page`, `help.png --root-path /help --clip main`; `#` comments, relative names land next to the batch file), then give the user the command `! scripts/screenshot/shot.sh --batch /absolute/path/shots.txt` (optional `--scenario NAME --start DATE`) to run in the session, and Read the PNGs afterwards. Page console errors and warnings are printed by the script.
- `scripts/icons/`: builds the icon set (favicon, Apple/PWA icons, og-image, navbar logo) from palette tokens, `task icons` (preview in `scripts/icons/out/test.html`) and `task icons:install` (copies to `internal/web/static/img`); not part of `task build`, see its README.
- `prj/`: project notes and data (`todo.md` backlog, `testdata/` example imports, `archive/` old notes).
- In-app help is Markdown in `internal/web/docs/help-{de,en}.md` (change both languages together); see `prj/archive/DOCUMENTATION_SYSTEM.md`. When adding user-visible features, update the feature list in `README.md` too.

## Commands

- `task` lists tasks (`Taskfile.yml`). `task install` and `task build` build (`CGO_ENABLED=1`); `task run` starts the app from the sources; `task css` regenerates the Tailwind stylesheet; `task dist` cross-compiles the static Linux release binaries (amd64, arm64; needs cross compilers).
- `go vet ./...` for static checks.
- Read files with `Read`/`Grep`, not with `sed`/`cat`/`head` in Bash. Bash commands use literal paths only, no variables or command substitution in paths (they cannot be checked against the working directory and trigger permission prompts).
- Tests: `task test` (`go test ./...`, standard library only, no frameworks). `internal/web/testhelper_test.go` provides `newTestEnv` (server on a temporary SQLite DB, requests straight to the router) for API integration tests; unit tests sit next to the code (`internal/validation`, `internal/model`, `internal/db`). Write a failing test first for every bug fix. `task test-js` runs `scripts/js-tests/` (Node's built-in test runner, no npm) for `datetime.js` in four process time zones. Not tested on purpose: Alpine components and PDF layouts (`scripts/export-preview/`). `load-test/` holds a Locust script. Verify changes with `go vet ./...`, `task test`, `task build` and by running `./shifts` (port from `config.toml`) and exercising the feature.

## Do not touch / do not read

- `v1/`: legacy implementation, reference only.
- `data/`, `local/`, `SECRET.txt`, `12w-deploy.md`: private runtime data, secrets and deployment notes. Do not read or print them.
- `opt/`: design assets and notes. `opt/specStory.md` is a ~400 KB chat log; do not read it.

## Releases

A pushed tag `vX.Y.Z` makes GitHub Actions (`.github/workflows/`) publish the Docker image and create a draft release (text: the version's `CHANGELOG.md` section) with the binaries (built by `task dist`; the image packages those binaries via `Dockerfile.release`; `Dockerfile` is the self-contained build for local use). Changelog format and the finalize/bump workflow are in `.claude/rules/changelog-publish.md`. Never bump the version, tag or push unless asked.
