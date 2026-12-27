<p align="center">
  <img src="internal/web/static/img/web-app-manifest-512x512-any.png" alt="Shifts Logo" style="width: 120px;" />
</p>

# Shifts - Collaborative Shift Planning

**Jump to:** [Features](#features) · [Installation](#installation) · [Docker](#docker) · [Configuration](#configuration)

The Shifts shift planning web application enables the collaborative coordination of shift cover for an event in real time. Organisers simply need to share a URL with participants. Participants can then easily sign up using a nickname of their choice. Organisers always have a clear overview of how many shifts have already been filled. They are also supported with complex shift allocations. The application also offers exports in various formats as well as printable PDFs.

The application was developed out of frustration that existing tools were either too complicated for participants to use (login, email, etc.) or simply could not handle more complex events with numerous shifts and shift types.

The application has two fundamental goals:

- **For volunteers:** A user-friendly, clear interface. Signing up for shifts should be as simple and frictionless as possible, which is why there is deliberately no login or similar. Depending on their needs, the shift plan can be displayed as a timetable or as a list. Additional information, such as experience level, can be requested directly.
- **For organisers:** The backend of every shift plan offers extensive reporting as well as powerful tools for complex shift allocation scenarios.

> [!WARNING]
> **LLM Disclaimer.** This tool is the result of an experiment designed to investigate the potential applications of Vibe/Agentic Coding. The architecture was specified by humans. Nevertheless, it is likely that this code will contain the usual problems and errors associated with LLM coding agents. Use is therefore at your own risk, and you must carry out your own risk assessment. Apart from a freely chosen nickname, the tool does not store any user data.


## Showcase

A full list of features can be found [below](#features).

<table>
  <tr>
    <td align="center" width="50%">
      <img src="opt/showcase-01.png" alt="Create a new shift plan." width="100%" />
      <br /><em>Create a new shift plan.</em>
    </td>
    <td align="center" width="50%">
      <img src="opt/showcase-02.png" alt="Grouped list view." width="100%" />
      <br /><em>Grouped list view.</em>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="opt/showcase-03.png" alt="Timeline view." width="100%" />
      <br /><em>Timeline view.</em>
    </td>
    <td align="center" width="50%">
      <img src="opt/showcase-04.png" alt="Timetable view with organiser tools." width="100%" />
      <br /><em>Timetable view with organiser tools to add and edit shifts.</em>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="opt/showcase-05.png" alt="Statistics view." width="100%" />
      <br /><em>View statistics.</em>
    </td>
    <td align="center" width="50%">
      <img src="opt/showcase-06.png" alt="Coordination view" width="100%" />
      <br /><em>Coordination tool for complex shift allocation scenarios.</em>
    </td>
  </tr>
</table>


## Features

### Deployment

- **Docker:** Images for linux/amd64 and linux/arm64 are published with every release, a `docker-compose.yml` is included, and the whole configuration works via environment variables (see [Docker](#docker)).
- **Behind a login proxy:** The whole app can run behind oauth2-proxy (or a similar proxy). The user name is suggested as nickname, and the navigation offers a logout (see [Behind oauth2-proxy](#behind-oauth2-proxy)).
- **Activity log (admins, behind a login proxy):** Admins see which proxy user signed up, removed or assigned whom, who locked a shift and who changed its time, per shift and for the whole plan. Hovering a name shows who signed that person up. Participants never see it.
- **Planning data at a name (admins, with coordination):** A click on a name in any view shows what is stored about that person: attendance, target hours, preference and person fields.
- **Single binary deployment:** Written in Go, with SQLite as the database backend. Deployment requires just a single binary.
- **Unlimited shift plans per instance:** A single Shifts instance manages any number of independent shift schedules. No login is required to create them.

### Participant Experience

- **No login required for sign up:** Participants need only the link to the shift schedule and can sign up using a nickname of their choice. No account, login, or email address is needed.
- **Bilingual support:** Shift schedules can be created in a single language or in two languages simultaneously (currently German and English).
- **List, chronological, timetable and timeline views:** Four complementary views are available: a grouped list well suited to small screens, a chronological list that shows all shifts of all areas in order of time, a table/timetable view that provides a convenient overview of many shifts at once, and a timeline with all days on one continuous time axis (one row per shift type, day jump bar, current-time marker, zoomable time scale on desktop with one-click reset, a detail/overview switch on phones, the count of signed-up/needed people on every bar, fill state readable without colour; clicking a shift opens a small popover at the bar with sign-up and admin actions; the timetable uses the same popover, on phones as a bottom sheet). Your own shifts are marked in all four views (the name last entered in this browser, behind a login proxy the login name). Short handovers between two shifts of one type (up to 20 minutes) are drawn one after the other with a mark on the seam and raise no double booking warning. Empty stretches of four hours or more within a day are collapsed to a thin band (click to show), so there is less scrolling. A toolbar above every view offers the view switcher, name search and filter panel. The timetable has a day jump bar, a current-time line, type colours, a sticky day label, two snapping columns on phones, a compact density switch, and for admins a column menu plus click-into-an-empty-spot to create a shift.
- **Event day:** An optional plan setting shows the event day ("Day 3") next to the dates in the plan views.
- **Light and dark mode:** Both light and dark modes are supported.
- **Live updates:** Changes by other people (sign-ups, shifts, types, settings, locks, deletion) appear in an open shift plan within about a second, without reloading. A warning appears when the connection drops, and the plan header shows a viewer counter (also in the info window) with how many tabs of the plan are open. Changed shifts are briefly highlighted, open sign-up dialogs warn when a shift became full or was deleted, and the statistics page updates too. Can be switched off with `realtime_enabled` in `config.toml`.

### Shift Planning

- **Flexible shift configuration with Markdown support:** Each shift schedule comprises a description (Markdown supported), shift types, and individual shifts. The number of required participants is configurable per shift; an unlimited headcount is also supported. A shift with 0 participants is a placeholder: greyed out, without sign-ups, for information that matters for the planning.
- **Event links and info button:** Up to eight labelled links per plan (German and English labels; `http`, `https`, `mailto` or `tel`), for example to a site map or the volunteer chat. An info button next to the plan title opens a window with the full title and dates, the links, the description, the collaborative-mode note and the viewer count; on desktop the links are also shown as a row next to the dates. Admins edit them in the settings dialog (tab "Links") or with `links` in the plan API.
- **Compact phone layout:** On phones a slim top bar (owl, title, short dates, info button) and a "More" sheet (language, light/dark, help, organiser sign-in) replace navbar and header lines.
- **Shift links:** Admins can add a link to a shift with an optional button label (German and English). Participants see a button that opens the link in a new tab. Without a label the button reads "Open link" / "Link öffnen". Available in the shift form and in the API (`link_url`, `link_label_de`, `link_label_en`).
- **Collaborative and controlled planning mode:** Designed for scenarios where a significantly larger number of people are interested in shifts, or where organisers wish to retain control over the final allocation. Participants *apply* for shifts; organisers then confirm selections and lock the shift against further changes by non-admins.
- **Time zone per shift plan:** Each plan has its own time zone, chosen when the plan is created and fixed afterwards. Shift times are local times of the event and look the same on every device, regardless of the browser's time zone.
- **Shift length by duration or end time:** The shift form has both fields side by side; enter either one and the other follows, also over midnight.
- **Create several shifts at once:** Write shifts as text, one line for several days, times and shift types (`1-3 10-14, 14-18 2 @Bar`), including series with overlap. Syntax highlighting, completion of shift types and a live preview by day; all or nothing, up to 100 shifts.
- **Change several shifts at once (admins):** "Change shifts" in the "Manage" menu gives every shift in the chronological list a short text field (`+30m`, `end 14`, `3`, `+1p`, `@Bar`, `|+ note`) with a live result and warnings; filters and day tabs choose the shifts, rows can be marked for deletion, and saving can be undone (except deletions). Up to 100 shifts at once.
- **Change times in the timeline (admins, desktop):** An "Edit times" button lets organisers move shifts and change their start or end by dragging the bars (mouse or pen) or with the arrow keys, and add shifts by dragging across a free spot. The changes stay a draft until "Save" (which lists them first if people are signed up) or "Cancel"; Ctrl/Cmd+Z undoes a step.
- **Easy application for multiple shifts:** The interface is designed to make signing up for several shifts as effortless as possible.

### Organiser Tools

- **Admin-only mode:** The administration panel is secured with an admin password, which is displayed once immediately after the schedule has been created.
- **Multi-dimensional filter:** Shifts can be filtered along four independent dimensions — shift type, day, occupancy status, and participant name — applied in combination. Shift types that are not selected disappear from all views; the other filters dim shifts in timetable and timeline. The occupancy status filter distinguishes five levels: *empty* (no participants), *critical* (fewer than 50 % of required slots filled), *not full* (at least one vacancy remaining), *full* (exactly at capacity), and *overbooked* (more participants than required slots). The participant search performs a case-insensitive substring match across all enrolled names. Active filters carry through to both the list and timetable views as well as to CSV and PDF exports.
- **Statistics:** Four tabs for coverage (key figures including filled of required spots and hours, per day and area, staffing heatmap by day or by area with missing places per hour), a sortable people table with overlap, rest and load warnings (CSV export for admins), the sign-up history with a forecast, and a recap with highlights that can be copied as text. Area and day filters apply to all tabs and are kept in the URL. Unlimited shifts do not count into demand.
- **Experience at a glance:** Admins see each participant's experience level as a small pie next to the name in the plan.
- **Coordination tools:** An admin page for hard allocation decisions: popular shifts with more interested people than places, and groups with a work assignment. Sign-ups get a status (signed up, assigned, not selected; not selected ones stay on record for fairness and can be hidden from participants), a ranked list of candidates with a reason for each position (experience need, fairness over popular shifts, load factor, breaks, attendance, lot), moving people between overlapping shifts, and an auto-distribution with preview and undo. People can be imported from CSV including their field values. The people table sorts by every column, has quick filters for warnings, hours below target and missing details, changes experience, target hours or a person field of several people at once (with undo) or deletes their details, and the person dialog steps through the list. Person fields (choice, number, yes/no, text), attendance and working time rules are configurable per plan; fields filled in by the coordination can be hidden from participants or shown to them read-only. Coordination is switched on per plan in the plan settings (off for new plans). It shows the shifts that overlap the selected one, flags experienced people who are needed in a parallel shift, and offers a timeline by area and a people-by-time view on desktop screens, with resizable panels. On desktop screens, the Lab tab tries out assignments on a day grid, saves several named variants per plan and applies one of them.
- **Program:** Organisers enter talks, acts and other program items or import them from a table or one line per item, with a preview and optional deletion of items missing in a new version. The list is grouped by day, shows where no shift or only part of the time is covered, adds the missing shift from there, and moves, retypes or deletes several items at once. It also works with coordination switched off. The timeline draws the program as thin lines per shift type (hideable per device), the timetable can show it as lines at the edge of the columns (off by default), both list views show the number of program items on a shift and list them when expanded, and the shift popover in timeline and timetable lists what runs during the shift, with details, description and up to two links; organisers edit and delete items right there.
- **Integrated documentation system:** A built-in documentation system powers the application's help pages.
- **Export to JSON, CSV or PDF:** Shift plans can be exported as JSON, CSV or a text list of open shifts. Eight print-ready PDF layouts are built in the browser (German or English, black-and-white friendly, no server-side tools needed): the poster (one A4 sheet per shift type and day, signed-up names pre-printed, write lines for more; enables the transition to a paper-based schedule during the event), an open-shifts call with an optional QR code to the plan, a shift list (grouped by time or by shift type), a personal plan (A5, per person), a person list, an area × day matrix (with totals) and an occupancy heatmap (per day, shift type × time) for the coordination (A4/A3) and a timeline overview (one bar per shift on a time axis, optional names, own or common axis for all days, A4/A3). Participants can download their own personal plan without the admin password ("My shifts as PDF" in the toolbar, the name is selectable).


### Export & Integration

- **REST API with reference page and batch operations:** A REST API is available with a reference page and support for batch operations on shifts (creation, partial updates, and deletion). The reference is accessible at `/api-docs` once the server is running.
- **Prometheus-compatible metrics endpoint:** An optional metrics endpoint exposes performance and business metrics in a Prometheus-compatible format on a configurable dedicated port (`metrics_port` in `config.toml`).


## Installation

Every [GitHub release](https://github.com/72nd/shifts/releases) contains binaries for Linux on **amd64** (`shifts-linux-amd64`) and **arm64** (`shifts-linux-arm64`, e.g. a Raspberry Pi with a 64-bit system). They are statically linked, so they run on any distribution (including Alpine) without further libraries. For all other platforms (including macOS, Windows and 32-bit ARM) the binary must be compiled locally as described in the [Build](#build) section below.

To install a release, download the binary for your architecture, optionally verify it against `SHA256SUMS` from the same release, rename it and make it executable.

```bash
sha256sum --check --ignore-missing SHA256SUMS
mv shifts-linux-amd64 shifts
chmod +x shifts
```

Then create a configuration file in your working directory (see [Configuration](#configuration)):

```bash
cp config.template.toml config.toml
```

Run the application:

```bash
./shifts
```


## Docker

```bash
docker compose up -d
```

starts the released image `ghcr.io/72nd/shifts` on port 8080 (platforms linux/amd64 and linux/arm64). The tags are the release version (`0.20.0`), the minor version (`0.20`) and `latest`; pin one of the version tags in `docker-compose.yml` if updates should be a deliberate step. Update with `docker compose pull && docker compose up -d`. To build the image from the checked out sources instead, run `docker compose up -d --build`.

The database lives in the volume `shifts-data` (mounted at `/data`); back it up with the volume snapshot or `sqlite3 shifts.db ".backup ..."`, not by copying the file while the app runs. Run exactly one instance per database.

Configure through the `environment:` block of `docker-compose.yml`; all options and the `SHIFTS_*` naming are described under [Configuration](#configuration). The image presets `SHIFTS_HOST=0.0.0.0` and `SHIFTS_DB_PATH=/data/shifts.db`. The app does not speak TLS itself, so put a reverse proxy with TLS in front; what it has to pass through unbuffered is described under [Live Updates: Notes for Operators](#live-updates-notes-for-operators). Do not publish the metrics port; set `SHIFTS_METRICS_ENABLED=true` and `SHIFTS_METRICS_HOST=0.0.0.0` and let Prometheus scrape it inside the Docker network.

## Build

### Requirements

- [Go 1.26](https://go.dev/dl/) or higher
- SQLite3 development headers (required because the Go SQLite driver uses CGo)
- [Task](https://taskfile.dev/installation/) (a Makefile alternative) for Option A. Option B works without it.

### Option A — Using the Taskfile (recommended)

1. Install the SQLite development headers:
   - **Debian / Ubuntu:** `sudo apt install libsqlite3-dev`
   - **Fedora / RHEL:** `sudo dnf install sqlite-devel`
   - **Arch Linux:** `sudo pacman -S sqlite`
   - **macOS (Homebrew):** `brew install sqlite`
   - **Windows:** headers are bundled with the driver; no separate installation is needed.

2. Clone the repository:
   ```bash
   git clone https://github.com/72nd/shifts.git
   cd shifts
   ```

3. Create and adjust the configuration file (see [Configuration](#configuration) for all available options):
   ```bash
   cp config.template.toml config.toml
   ```

4. Build the application:
   ```bash
   task install
   ```

5. Run the application:
   ```bash
   ./shifts
   ```

Run `task` to see all available tasks. `task run` starts the application directly from the sources without building a binary.

### Option B — Manual

1. Install the SQLite development headers (see platform list in Option A above).

2. Clone the repository:
   ```bash
   git clone https://github.com/72nd/shifts.git
   cd shifts
   ```

3. Install Go dependencies:
   ```bash
   go mod download
   ```

4. Create and adjust the configuration file (see [Configuration](#configuration) for all available options):
   ```bash
   cp config.template.toml config.toml
   ```

7. Build the binary:
   ```bash
   CGO_ENABLED=1 go build -o shifts cmd/shifts/main.go
   ```

8. Run the application:
   ```bash
   ./shifts
   ```


### Styles (Tailwind)

The stylesheet `internal/web/static/css/tailwind.css` is generated with the [Tailwind standalone CLI](https://tailwindcss.com/blog/standalone-cli), so neither building nor running Shifts needs Node.js or npm. The generated file is committed and embedded in the binary; you only need to regenerate it after changing Tailwind classes in the templates or scripts:

```bash
task css          # one-off; downloads the pinned CLI into bin/ on first use
task css:watch    # regenerate on every change while developing
```

Commit the regenerated `tailwind.css` together with the change.


## Releases

GitHub Actions builds everything that is shipped. Every push to `main` or `v2` and every pull request runs the tests and builds the binaries and the image (`.github/workflows/ci.yml`). Pushing a tag `vX.Y.Z` that matches `internal/web/version.go` publishes the image to `ghcr.io` and creates a draft release with the binaries and their checksums; its text is the section of that version in `CHANGELOG.md` (`.github/workflows/release.yml`). The draft is then published by hand.

`task dist` builds the same static binaries locally into `dist/`. It needs a Linux host (amd64) with the cross compiler for arm64 (Debian / Ubuntu: `sudo apt install gcc-aarch64-linux-gnu libc6-dev-arm64-cross`).


## Updating

Docker installations are updated as described under [Docker](#docker), installations from a release binary by replacing the binary. To update a source checkout to the latest release, run:

```bash
task all
```

This fetches the latest release tag, recompiles the binary in one step. To update to the latest development branch instead:

```bash
task update MODE=dev && task install
```

The database schema is upgraded automatically on startup. Before the first migration on an existing database, Shifts writes a backup next to it (`<db_path>.<timestamp>.pre-migration.bak`). A database that was migrated by a newer version is not opened by an older binary; restore the backup to go back. The data directory and the database files are created readable for the owner only. Backups are not deleted automatically: remove old `*.pre-migration.bak` files once the new version has proven itself.


## Configuration

**Sources.** Shifts reads its settings from three sources. Later sources override earlier ones:

1. built-in defaults,
2. the TOML file `config.toml`,
3. environment variables.

**Config file.** Shifts looks for `config.toml` in the current working directory. If there is none, it starts without it. `--config /path/to/file.toml` names another file. That file must exist, otherwise the start fails.

**Environment variables.** Every option has a variable named `SHIFTS_` plus the option name in upper case: `db_path` becomes `SHIFTS_DB_PATH`. The tables below list every name. An empty variable counts as unset, so it cannot clear a value set in the file. Booleans accept `true`/`false` (also `1`/`0`, `t`/`f`, `TRUE`/`FALSE`). In `docker-compose.yml`, quote booleans and numbers (`"true"`, `"9090"`).

**Docker.** The image needs no config file. It presets `SHIFTS_HOST=0.0.0.0` and `SHIFTS_DB_PATH=/data/shifts.db`. Set everything else in the `environment:` block of `docker-compose.yml` (see [below](#environment-variables-for-docker) and [Docker](#docker)).

**Invalid values.** These stop the start with an error:

- a config file that cannot be parsed, or a `--config` file that does not exist,
- an environment variable that is not a valid number or boolean (e.g. `SHIFTS_PORT=abc`),
- an unknown `default_view` or `timezone`.

An unknown `log_level` does not stop the start: Shifts logs a warning and uses `info`. Unknown keys in the TOML file are ignored silently, so check the spelling.

### Options

Production-relevant settings are marked **Production**.

**Server**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `host` | `SHIFTS_HOST` | `localhost` | Address the web server listens on. Use `0.0.0.0` to accept connections from other hosts or containers (preset in the Docker image). |
| `port` | `SHIFTS_PORT` | `8080` | Port of the web server. The app speaks plain HTTP; **Production:** put a reverse proxy with TLS in front. |

**Database**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `db_path` | `SHIFTS_DB_PATH` | `data/shifts.db` | Path of the SQLite database file, relative to the working directory or absolute. The directory is created if missing (owner-only permissions). Docker: `/data/shifts.db` (preset). |

**Logging**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `log_level` | `SHIFTS_LOG_LEVEL` | `info` | Minimum level written to stdout: `debug`, `info`, `warn` or `error`. Use `debug` only for troubleshooting. |

**Behaviour and defaults**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `default_view` | `SHIFTS_DEFAULT_VIEW` | `timetable` | View a shift plan opens in when the URL has no `?view=` and the visitor has no saved choice: `timetable`, `chrono`, `timeline` or `list`. |
| `timezone` | `SHIFTS_TIMEZONE` | `Europe/Berlin` | IANA time zone preselected for new plans. Each plan stores its own zone, so changing this does not affect existing plans. It was also used once to convert existing plans during the migration to v0.6.0. |
| `realtime_enabled` | `SHIFTS_REALTIME_ENABLED` | `true` | Live updates via Server-Sent Events (`GET /api/plans/{token}/events`). With `false` the endpoint returns 404 and pages show changes only after a reload. See [Live Updates: Notes for Operators](#live-updates-notes-for-operators). |

**Abuse protection**

The limits apply to the open endpoints (plan creation, sign-ups) and to the failed admin password count. They are counted per client address.

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `client_ip_header` | `SHIFTS_CLIENT_IP_HEADER` | empty (connection address) | Request header that carries the client address, e.g. `X-Real-IP` or `X-Forwarded-For` (last entry is used). **Production:** set it behind a reverse proxy, otherwise all visitors count as one client and share the limits. Set it only if the app is reachable exclusively through that proxy, otherwise clients can forge their address. |
| `plans_per_hour` | `SHIFTS_PLANS_PER_HOUR` | `30` | Plans one client address may create per hour. `0` = unlimited. |
| `joins_per_minute` | `SHIFTS_JOINS_PER_MINUTE` | `120` | Sign-ups one client address may make per minute. `0` = unlimited. |

**API**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `api_docs_enabled` | `SHIFTS_API_DOCS_ENABLED` | `true` | Serve the API reference at `/api-docs`. **Production:** set `false` on public instances if you do not want to publish the API shape. |
| `cors_allow_origin` | `SHIFTS_CORS_ALLOW_ORIGIN` | empty (no CORS headers) | Value of `Access-Control-Allow-Origin` on the API: `*` or one origin such as `https://tools.example.org`. Only needed for browser-based API clients on another origin; the web UI needs no CORS. |

**Metrics**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `metrics_enabled` | `SHIFTS_METRICS_ENABLED` | `false` | Serve Prometheus metrics at `/metrics` on a separate port (see [Metrics](#metrics)). |
| `metrics_host` | `SHIFTS_METRICS_HOST` | `localhost` | Address the metrics server listens on. In a container use `0.0.0.0` so Prometheus can scrape it from the Docker network. |
| `metrics_port` | `SHIFTS_METRICS_PORT` | `9090` | Port of the metrics server. **Production:** never make it public; it has no authentication and is not behind an auth proxy. |

**Auth proxy**

| TOML key | Environment variable | Default | Description |
|---|---|---|---|
| `auth_proxy_enabled` | `SHIFTS_AUTH_PROXY_ENABLED` | `false` | The whole app runs behind an authenticating proxy such as oauth2-proxy, see [Behind oauth2-proxy](#behind-oauth2-proxy). **Production:** the app trusts the user header, so it must be reachable only through the proxy. |
| `auth_proxy_user_header` | `SHIFTS_AUTH_PROXY_USER_HEADER` | `X-Forwarded-Preferred-Username` | Request header with the user name; it is suggested as nickname. With oauth2-proxy also `X-Forwarded-User` or `X-Forwarded-Email` (cut at the `@`), depending on the provider. |
| `auth_proxy_logout_url` | `SHIFTS_AUTH_PROXY_LOGOUT_URL` | `/oauth2/sign_out` | Target of the logout link in the navigation. |
| `auth_proxy_activity_days` | `SHIFTS_AUTH_PROXY_ACTIVITY_DAYS` | `60` | Days the activity log keeps its entries (it is written whenever `auth_proxy_enabled` is on); `0` = until the plan is deleted. |
| `auth_proxy_dev_user` | `SHIFTS_AUTH_PROXY_DEV_USER` | empty | **Development only:** user name used when a request carries no user header, to try the auth proxy features without a proxy (with `auth_proxy_enabled`). A real header wins. **Production:** leave empty, otherwise every request without header counts as this user. |

### Environment Variables for Docker

All variables with their defaults, in the order of `docker-compose.yml`. Uncomment what you change.

```yaml
    environment:
      SHIFTS_LOG_LEVEL: info
      SHIFTS_TIMEZONE: Europe/Berlin
      # SHIFTS_DEFAULT_VIEW: timetable
      # SHIFTS_REALTIME_ENABLED: "true"

      # Abuse protection: behind a reverse proxy set the header with the client address
      # SHIFTS_CLIENT_IP_HEADER: X-Real-IP
      # SHIFTS_PLANS_PER_HOUR: "30"
      # SHIFTS_JOINS_PER_MINUTE: "120"

      # SHIFTS_API_DOCS_ENABLED: "true"
      # SHIFTS_CORS_ALLOW_ORIGIN: ""

      # Prometheus metrics (default off); reachable from other containers only, do not publish the port
      # SHIFTS_METRICS_ENABLED: "true"
      # SHIFTS_METRICS_HOST: 0.0.0.0
      # SHIFTS_METRICS_PORT: "9090"

      # Behind oauth2-proxy (then remove "ports:", only the proxy is public)
      # SHIFTS_AUTH_PROXY_ENABLED: "true"
      # SHIFTS_AUTH_PROXY_USER_HEADER: X-Forwarded-Preferred-Username
      # SHIFTS_AUTH_PROXY_LOGOUT_URL: /oauth2/sign_out

      # Preset by the image, normally left alone
      # SHIFTS_HOST: 0.0.0.0
      # SHIFTS_DB_PATH: /data/shifts.db
      # SHIFTS_PORT: "8080"
```

### Configuration File

[`config.template.toml`](config.template.toml) lists every option with a comment. Copy it and adjust:

```bash
cp config.template.toml config.toml
```

Note: the template enables metrics (`metrics_enabled = true`, on `localhost`), unlike the built-in default. You may also keep only the keys you change; everything else uses the defaults. A typical production file behind a reverse proxy:

```toml
host = "127.0.0.1"
port = 8080
db_path = "/var/lib/shifts/shifts.db"
client_ip_header = "X-Real-IP"
api_docs_enabled = false
```

### Behind oauth2-proxy

Shifts has no login of its own. If only certain people may use the instance at all, put [oauth2-proxy](https://oauth2-proxy.github.io/oauth2-proxy/) (or another authenticating proxy) in front of the **whole** app. Who may log in is decided in the proxy (`--email-domain`, `--allowed-group`, ...). Participants still sign up with a nickname, and the admin passwords of the plans stay as they are.

```
SHIFTS_AUTH_PROXY_ENABLED=true
```

With `auth_proxy_enabled` the app

- suggests the user name from the header `auth_proxy_user_header` as nickname in the join form (an e-mail address is cut at the `@`, the result is shortened to 20 characters; it wins over a nickname used before in this browser and can be changed),
- shows the logged-in user name (the full header value) in the meta line of the plan header, next to the viewer counter,
- shows a logout link in the navigation (`auth_proxy_logout_url`, the oauth2-proxy endpoint `/oauth2/sign_out`),
- records an activity log for admins: which proxy user signed up, removed or assigned whom, who locked a shift and who changed its time (kept `auth_proxy_activity_days` days). The user names are personal data of your users: mention the log in your privacy notice,
- reloads the page when the proxy session has expired (an API call is answered with a redirect to the login), which leads to the login instead of an error.

Notes:

- **Reachable only through the proxy.** The app trusts the header without checking it. Do not publish the port of the app (in Docker: no `ports:` for the app, only the proxy is public).
- **Header.** oauth2-proxy passes `X-Forwarded-User`, `X-Forwarded-Email` and `X-Forwarded-Preferred-Username` to the upstream (`--pass-user-headers`, on by default). Which of them is filled depends on the provider; set `auth_proxy_user_header` accordingly. In `auth_request` mode (nginx, Traefik) the proxy needs `--set-xauthrequest` and the web server must pass the headers on.
- **Do not set `--api-routes`** for `/api/`: the page recognises an expired session by the redirect, a 401 would be indistinguishable from a wrong admin password.
- **Event stream.** The proxy chain must not buffer `/api/plans/{token}/events`, see below.
- **Metrics.** The metrics port is separate and not behind the login; do not publish it.
- **Scripts.** `scripts/scenarios/scenario.py` and `scripts/import-export/import.py` take `--bearer-token` (or `SHIFTS_BEARER_TOKEN`), `--cookie` (or `SHIFTS_COOKIE`) and repeatable `--header 'Name: value'`, or `--curl-file FILE` with a request copied as cURL from the browser dev tools (its Authorization, Cookie and X-* headers are used). A token works with oauth2-proxy's `--skip-jwt-bearer-tokens` (OIDC); otherwise copy the session cookie (`_oauth2_proxy`) from the browser. Alternatively run the scripts against the app inside the internal network, bypassing the proxy.

Example `docker-compose.yml` (OIDC, shortened):

```yaml
services:
  shifts:
    image: ghcr.io/72nd/shifts:latest
    environment:
      SHIFTS_AUTH_PROXY_ENABLED: "true"
    volumes:
      - shifts-data:/data
  oauth2-proxy:
    image: quay.io/oauth2-proxy/oauth2-proxy:latest
    ports:
      - "4180:4180"
    environment:
      OAUTH2_PROXY_HTTP_ADDRESS: 0.0.0.0:4180
      OAUTH2_PROXY_UPSTREAMS: http://shifts:8080
      OAUTH2_PROXY_PROVIDER: oidc
      OAUTH2_PROXY_OIDC_ISSUER_URL: https://idp.example.org
      OAUTH2_PROXY_CLIENT_ID: shifts
      OAUTH2_PROXY_CLIENT_SECRET: change-me
      OAUTH2_PROXY_COOKIE_SECRET: change-me-32-bytes
      OAUTH2_PROXY_EMAIL_DOMAINS: example.org
      OAUTH2_PROXY_SKIP_JWT_BEARER_TOKENS: "true"
volumes:
  shifts-data:
```

### Live Updates: Notes for Operators

Live updates are sent over Server-Sent Events. Please check the following when you run Shifts behind a reverse proxy or in a multi-instance setup:

- **Do not buffer the event stream.** The proxy must pass `text/event-stream` responses through without buffering, otherwise updates arrive late or not at all. Shifts already sends the `X-Accel-Buffering: no` header, which nginx honours. For nginx, also set `proxy_buffering off;` for the Shifts location, and set `proxy_read_timeout` to more than 30 seconds (the server sends a keep-alive ping every 25 seconds). Other proxies need the equivalent settings.
- **Connection limit in browsers.** Over HTTP/1.1, browsers allow only six connections per domain. Each open shift plan tab holds one event stream, so many plan tabs on the same host can exhaust the limit. HTTP/2 avoids this.
- **Single process.** Updates are distributed in memory. Run exactly one Shifts process per database. Several instances behind a load balancer do not see each other's changes.
- **Switching off.** Set `realtime_enabled = false` in `config.toml` to disable the endpoint. The rest of the application keeps working; changes then appear only after a page reload.

## API Documentation

The API reference is a hand-written Markdown page, `internal/web/docs/api-en.md`, served at `http://localhost:8080/api-docs` (switch off with `api_docs_enabled = false`). Update it when you add or change an endpoint.

## Metrics

When `metrics_enabled = true` is set in `config.toml`, the application exposes a Prometheus-compatible `/metrics` endpoint on a dedicated port (default: 9090). Five groups of metrics are collected:

- **HTTP**: request count, latency histograms, and current in-flight requests — labelled by method, path, and status code.
- **Database**: query count and duration per operation and table; errors categorised by type (lock contention, constraint violations, schema errors).
- **Business**: counters for shift plans, shifts, and participant operations (joins, removals, and failures with failure reason).
- **Exports & Authentication**: generation count, duration, and errors per export format; admin login attempt count and duration.
- **Live updates**: open event streams (`shifts_realtime_connections`) and events sent (`shifts_realtime_events_total`).

The endpoint is designed to be scraped by a Prometheus instance and is fully compatible with standard dashboarding tools such as Grafana.
