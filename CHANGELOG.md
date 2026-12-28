# Changelog Shifts

## v0.5.0 – 39c3 Release

This release was prepared for 39c3 and now contains (hopefully) all features necessary for Congress.

- **Feature: (Open) API Documentation** The API is now documented and can be accessed via `YOUR_DOMAIN/swagger/index.html` and `YOUR_DOMAIN/swagger/doc.json`.
- **Feature: API Batch Operations** The API now supports batch operations for the creation, (partial) updating and deletion of shifts.
- **Feature: Export Shifts as CSV** Shifts can now be exported to CSV files.
- **Feature: Metrics Endpoint** The application now exposes a Prometheus metrics endpoint at `YOUR_DOMAIN:METRICS_PORT/metrics`. This provides insight into both the performance and business metrics of the application.
- **Feature: Validation of Shift Date and Time** Shifts can now only be created within the start and end date of the shift plan.
- **Enhancement: Transactional DB Operations** All database operations are now wrapped in a transaction. This should make the database layer more robust.
- **Enhancement: Table View** Shifts with descriptions that overflow the cell height are now handled much better. The description is always rendered as markdown and the expanding/collapsing is now much more stable.
- **Enhancement: Shift Type Modal Now Shows ID** The settings modal of a shift type now shows the database ID of the shift type. This is useful for API operations.
- **Enhancement: Table View is Now Default View for New Users** The table view is now the default view for new users.
- **Development: Load Testing with Locust** The repository now contains a load testing script using Locust.
- **Development: Makefile for Deployment** A makefile provides a convenient way to deploy and update the application from a local repository for systems with Go installed.
- **Refactor: Data Model** Previously, the data structure definitions were scattered throughout the codebase. Now, (almost) all data structure definitions have been moved to the `internal/model` package. This greatly enhances the API documentation. No models from the database package are any longer exposed to the API.
- **Refactor: DB Error Handling** The handling of errors in the database layer has been refactored to use a more consistent and reusable approach, using typed sentinel errors instead of string-based error matching.
- **Refactor: Validation** Previously, the validation logic was scattered throughout the codebase. Now it is centralised in the `internal/validation` package.
- **Refactor: HTTP Handler** Code repetition within the HTTP handlers has been substantially reduced by introducing helper methods for common functionality.
- **Fix: AlpineJS Template Directive** Bug in the frontend code.
- **Fix: Database Deadlock** A deadlock in the database layer when updating the settings for a shift plan has been fixed.


## v0.5.1 – Quality of life features

- **Feature: Overbooked shifts filter** The shift view filters now include a "overbooked" filter. This filter shows shifts that have more participants than the required number of participants.
- **Feature: Collision detection** The shift view now shows a warning icon if a participant has joined two shifts that overlap in time.


## v0.5.2 – Bug fixes

- **Fix: Text overflow for shifts with a lot of participants** The text overflow for shifts with a lot of participants has been fixed.
- **Fix: Z-Index** Th z-index of the filter and the mobile admin menu has been fixed. They do not obscure the header of the table view anymore.


## v0.5.3 – Statistics view enhancements

- **Feature: Daily participant statistics** The statistics view now includes a new section showing participant shifts per day, grouped by shift type with counts. Includes participant name filtering for quick overview.
- **Enhancement: Collapsible helper rankings** The helper rankings table in the statistics view is now collapsible and collapsed by default, showing only the top 5 entries when collapsed.


## v0.5.4 – Daily statistics improvements

- **Enhancement: Collapsible days in daily participant statistics** Each day section in the daily participant statistics view can now be collapsed or expanded individually, making it easier to focus on specific days.
- **Enhancement: Sortable columns in daily participant statistics** All columns in the daily participant statistics tables are now sortable (name, shifts, shift types, total hours), with visual indicators showing the current sort direction.


## v0.5.5 – Bug fixes

- **Fix: Collision detection** Collision detection now only checks shifts on the same day, preventing false positives for shifts that span across day boundaries.


## v0.5.6 – Timetable performance improvements

- **Feature: Configurable default view** The default view for shift plans can now be configured in the `config.toml` file.
- **Enhancement: Default view preference reset** When the configured default view changes, previously saved per-plan view preferences in the browser are cleared so the new default applies.
- **Enhancement: Timetable view performance** Large shift plans load faster: background grid lines are drawn with CSS instead of hundreds of DOM nodes, overflow detection runs in one batched pass, list view uses pre-grouped shifts by date, and day sections use `content-visibility` so off-screen content is skipped during layout.


## v0.5.7 – Documentation and installation improvements

- **Enhancement: Landing page rewritten for clarity** The start page was simplified and de-cluttered.
- **Enhancement: README rewritten** The README has been completely revised to be clearer and more organized.
- **Enhancement: Installation section added to README** Pre-built Linux binaries (amd64/arm64) are linked from GitHub Releases; all other platforms require a manual build due to CGo (SQLite).
- Enhancement: Older changelog entries were improved for better clarity and understanding.
- **Development: `make dist` target** The Makefile now includes a `dist` target that cross-compiles the application for Linux and Windows on both amd64 and arm64. Binaries are written to a `dist/` folder with names indicating the target platform and architecture (e.g. `shifts-linux-arm64`). `make clean` also removes the `dist/` folder.


## v0.6.0 – Time zones, migrations and new statistics

- **Feature: Automatic database migrations** The database schema is now versioned and upgraded automatically on startup, so existing databases keep working across updates. Before the first migration of an existing database, a backup is written next to it (`<db_path>.<timestamp>.pre-migration.bak`). Databases from before v0.6.0 are recognised and brought up to date without data loss. A database migrated by a newer version is not opened by an older binary.
- **Development: Migration files** The schema is defined by numbered SQL files in `internal/db/migrations/sqlite/` instead of inline `CREATE TABLE` statements. Rules for agents and contributors are in `.claude/rules/db-migrations.md`.
- **Feature: Time zone per shift plan** Each shift plan has its own IANA time zone. It is chosen in the form for creating a plan (preselected with the `timezone` option) and cannot be changed afterwards.
- **Feature: `timezone` option in `config.toml`** Default `Europe/Berlin`. It preselects the time zone for new plans and is the zone used to convert existing plans during migration. An invalid zone stops the server at startup.
- **Fix: Times independent of the browser time zone** Shift times are shown as local event time on every device. Before, browsers in another time zone showed times shifted by the offset, for example Firefox with `privacy.resistFingerprinting`, which reports UTC.
- **Fix: PDF and text exports show local event time** PDF exports and the text export of open shifts showed UTC times, which were 1 to 2 hours early in Germany. The day boundary is now applied to local times in exports and statistics, so day filters and day groups match.
- **Fix: Shifts on the last day of a plan** Shifts on the last day of a plan were rejected. Plan dates are now calendar days. A shift is valid if its logical day (respecting the day boundary) lies within the plan period. A shift may end after the plan's end date, for example a night shift.
- **Enhancement: API date and time format** `start_time` is a local time without offset (`2024-12-20T09:00:00`). Plan dates `start_date` and `end_date` are `YYYY-MM-DD`. Plans return `time_zone`. Requests with an offset or `Z` are rejected with HTTP 400. Browser tabs open during the update must be reloaded.
- **Development: Migration 0002 converts stored times** Migration `0002_local_times` adds `shift_plans.time_zone` and converts existing shift times and plan dates to local event time, using the configured `timezone` for all existing plans. Before the migration runs, a backup is written as `<db_path>.<timestamp>.pre-migration.bak`. If the event took place in another time zone, set `timezone` before the first start.
- **Feature: New statistics page** The statistics page (control bar "Statistics", now opens in the same tab with a link back to the plan) has four tabs: Overview (filled percentage, open spots, people, hours, bars per day and area, staffing heatmap per hour), Gaps (open spots, next 24 hours first, each with "Show in plan"), People (sortable, searchable table with per-person shifts, timeline and warnings for overlaps, less than 8 h rest and more than 10 h per day) and History (sign-up curve with forecast, distribution of hours, quick facts). Filters for area and day apply to all tabs and are kept in the URL.
- **Feature: CSV download of the people table** Admins can download the people table of the statistics page as CSV.
- **Enhancement: Plan view reads filters from the URL** `/plans/{token}` accepts `type`, `day`, `status=open`, `q` and `shift` as query parameters on load, used by the links from the statistics page.
- **Enhancement: Sign-up time in the API** Participants in `GET /api/plans/{token}/types` include `created_at` (RFC3339, UTC).
- **Fix: Statistics with unlimited and overfilled shifts** Unlimited shifts no longer count as −1 required spots, and overfilled shifts no longer push the filled percentage above 100 %, in the web UI and in `GET /api/plans/{token}/stats`. Names that differ only in case or spaces count as one person.
- **Development: Pinned swag version** `make tools` installs the swag CLI in the version from `go.mod` and reinstalls it when it was built with another Go version, which previously made `make docs` fail on newer Go.
- **Fix: Dark mode toggle** Clicking the sun/moon icon itself now switches the theme. Before, only a click on the ring around the icon worked, because the icon click toggled the theme twice.
- **Fix: Collision warning only on conflicting shifts** The orange warning icon is now shown only on the sign-ups that actually overlap, not on every shift of a person with a collision. Shifts with overlaps are also highlighted in the list and timetable views.
- **Fix: Locked shifts in the timetable** Clicking a name in a locked shift no longer opens the removal dialog for visitors who are not logged in as admin.
- **Fix: Admins on locked shifts** Admins can now remove participants from and add participants to locked shifts. Before, these actions failed with "admin permissions required" because the admin token was not sent.
- **Fix: Timetable with larger browser font** Shift cards in the timetable now scale with the browser font size. Names are truncated with an ellipsis instead of overlapping other content, and the card header wraps.


## v0.7.0 – Live updates

- **Feature: Live Updates** Changes by other people (sign-ups, shifts, shift types, plan settings, locks and plan deletion) appear in an open shift plan within about a second, without reloading. A status dot in the control bar shows Live, Connecting or Offline, and a counter shows how many tabs of the plan are open. Changed shifts are briefly highlighted, open sign-up dialogs warn when a shift became full or was deleted, and the statistics page updates too. Operators can switch this off with `realtime_enabled` in `config.toml`; reverse proxies must not buffer `text/event-stream`.


## v0.8.0 – Coordination

- **Feature: Coordination page** Admins open "Coordination" in the control bar of a plan (`/plans/{token}/coordinate`). The tab "Distribute" shows the shifts on the left, ranked candidates with the reason for every position in the middle and a person overview (hours, load, popular shifts received, declined wishes, warnings) on the right. It helps to decide who gets a popular shift and how a group with a work assignment is distributed fairly. See the new help section "Coordination".
- **Feature: Sign-up status** A sign-up is now signed up, assigned or not selected. People who are not selected are kept (they count for fairness) instead of being deleted; they are hidden in the plan view and shown with the new filter "Show not selected". Only admins can remove them, and the person cannot sign up for that shift again. The new plan setting "Hide not selected sign-ups from participants" (default on) decides whether participants receive them from the API at all.
- **Feature: Move people between overlapping shifts** In the coordination page, a person who is already assigned in an overlapping shift can be moved. The old sign-up becomes "not selected" (or is removed if the coordination had added it).
- **Feature: Auto-distribution** Fills the shifts of the current filter step by step, treats breaks, maximum hours per day, attendance and overlaps as hard rules and always shows a preview first. It never changes existing assignments or declines. "Undo" takes the last change back while the page is open.
- **Feature: Person fields, attendance and experience** Admins define person fields (choice, number, yes/no, text) that participants or only the coordination fill in, choose which choice field means "experience" and can ask for attendance (from/until). Shift types and shifts get a load factor, a popularity setting and an experience need ("at least N people from level X"); shifts override the type in the new "Coordination" section of the dialogs.
- **Feature: Two-step sign-up** If a plan asks participants for details, the sign-up dialog has a second step "Your details". People who are known and complete sign up in one step as before; "Change details" opens the second step.
- **Feature: Working time rules** Target hours per person, minimum break and maximum hours per day can be set per plan (tab "Fields & rules"). The statistics page uses the break and day values for its warnings instead of the fixed 8 and 10 hours.
- **Enhancement: Statistics count assignments** Hours per person count only assignments, not open wishes in popular shifts, and never not selected sign-ups.
- **Enhancement: Exports with status** The CSV export has a column `participants_status` and counts occupied places without not selected sign-ups; the JSON export has `status` for every participant. PDF exports do not list not selected sign-ups.
- **Enhancement: API for coordination** New endpoints for person fields (`/fields`), people (`/people`, `/people/import`, `/people/rename`, `/people/lookup`) and atomic status changes (`/coordination/apply`, max. 2000 operations, all or nothing). Participants, shift types, shifts and the plan carry the new settings; see the Swagger documentation.
- **Development: Migration 0003 adds the coordination schema** New tables `plan_fields` and `plan_people` and new columns on plans, shift types, shifts and participants. An automatic backup is created before the first migration of an existing database.
- **Development: Test scenarios** `scripts/scenarios/scenario.py` creates a complete test plan (shift types, shifts, sign-ups, people, person fields) on a running instance via the API, e.g. `./scenario.py summer-festival --start 2026-07-18`. It prints the plan URL and the admin password; `--dry-run` sends nothing. The scenario `summer-festival` is built for trying the coordination; more scenarios are JSON files in `scripts/scenarios/definitions/`.


## v0.9.0 – Statistics recap and timetable

- **Feature: Statistics recap** The new tab "Recap" on the statistics page shows totals (people, hours, shifts, sign-ups), converts the hours into days around the clock and working days, and lists highlights with names: most shifts, most days, longest shift, early bird, most night hours, most areas, dream team (most shifts together), first sign-up, shift filled fastest, last-minute sign-ups and busiest sign-up day. "Copy as text" copies everything for a thank-you, a speech or a post. The quick facts moved here from "History".
- **Enhancement: Heatmap by area** The heatmap "Staffing across the day" on the statistics overview has the tabs "By days | By areas" below its heading. With "By areas" each row is a shift type and one day is shown at a time, changed with ‹ ›; the choice is kept in the URL (`rows=types`). In both modes every hour cell shows the highest number of places missing at the same time (e.g. "−2").
- **Enhancement: Gaps tab removed** The statistics tab "Gaps" is gone; missing places are shown in the heatmap, and the plan filter "Open places" lists the shifts. Old links with `?tab=gaps` open the overview.
- **Enhancement: Recap shows all names and a top 3** In the recap, "+n more" is now a button that shows the names of everyone with the same value (for the dream team all tied pairs). "Most shifts" and "Most night hours" list the top 3; people with the same value share a place, so a tie is never cut.
- **Enhancement: Empty time collapsed in the timetable** Stretches of a day without any shift (four hours or more, also before the first and after the last shift) are collapsed to a dashed band such as "5 h without shifts (01:00–06:00)". A click on the band shows the time, another click hides it again. The time rail now shows the real clock time when a day boundary other than 00:00 is set.


## v0.10.0 – Coordination refinement

- **Feature: Coordination switch per plan** Coordination is switched on or off in the plan settings with "Use coordination". New plans start with it off. When it is off, the coordination link and sections are hidden and sign-up no longer asks for person fields or attendance. Switching it off keeps all stored data.
- **Feature: Areas table in coordination setup** The tab "Setup" (formerly "Fields & rules") has a table "Areas" with load factor, popularity and experience need for every shift type. Each row saves on its own. Single shifts can still deviate in the shift dialog.
- **Feature: Concurrent shifts and needed-in hint** The distribution view shows a bar "At the same time" with the shifts that overlap the selected one, including their coverage and open experience needs. An experienced candidate who is needed for an overlapping shift shows "Needed in {shift}". The hint does not block an assignment; the ranking puts these candidates lower and auto-distribution uses them last.
- **Feature: Timeline and people views** On desktop screens (from about 1024 px) the distribution view can switch to "Timeline" (rows are areas, bars are shifts with coverage and experience status) and "People" (rows are people, bars their assignments and open wishes, the selected shift is highlighted). Both show one day at a time. Smartphones keep the list.
- **Feature: Experience level in lists and people tab** The experience level is shown for every candidate and in the person column, which can be sorted by experience. The People tab sets the level inline per row. The level is global per person, not per area.
- **Enhancement: Underlined tabs** The tabs of the coordination and statistics pages are underlined and sized to their labels instead of full-width buttons.
- **Development: Migration 0004 adds the coordination switch** New column `shift_plans.coordination_enabled` (default off). Plans that already hold coordination data are switched on by the migration. Before the first pending migration of an existing database, an automatic backup is written next to it (`<db_path>.<timestamp>.pre-migration.bak`).
- **Feature: Chronological view** A third view "Chronological" lists all shifts of all areas in one sequence by start time, with one table and a sticky heading per day. Every row has the same controls as in the grouped list and a column for the shift type. Select it with the view switcher, `?view=chrono` or `default_view = "chrono"` in `config.toml`.
- **Enhancement: View switcher as dropdown** The view switcher is a dropdown that shows the current view and lists all views. It is one partial for desktop and phone and stays narrow in the control bar, also for admins.


## v0.11.0 – Compact layouts and precompiled CSS

- **Enhancement: Coordination Uses the Full Window Width** On wide screens the coordination page is no longer capped to the container width; the side columns of the distribute tab grow with it.
- **Enhancement: Compact Distribute Tab** Filters, view switcher, the action buttons of a shift and the "At the same time" chips take far less height on desktop. Touch sizes on small screens are unchanged.
- **Enhancement: Set Experience in the Person Column** The experience level can now be changed directly in the person list of the distribute tab.
- **Fix: Coordination Settings Layout** The area table headers no longer overlap, and the disabled sort buttons for person fields are small and unobtrusive. The settings sections are separated by lines and use more width.
- **Fix: Version in the Footer** The footer showed v0.9.0 because `internal/web/version.go` had not been updated in the last releases. It now shows the current version, and `task build` fails if `version.go` and the newest `CHANGELOG.md` heading differ (`task check-version`).
- **Fix: Plan Page Loaded Its Data Twice** The plan page started its initialisation twice, so the plan and shift types were fetched twice and two realtime connections were opened per tab. It now loads once.
- **Development: Tailwind Standalone CLI** The page no longer compiles Tailwind in the browser. `task css` generates `internal/web/static/css/tailwind.css` with the Tailwind standalone CLI (pinned in `Taskfile.yml`, downloaded to `bin/`, no npm) and the file is committed. Run it after changing Tailwind classes; `task css:watch` regenerates on every change. The browser script `vendor/tailwind.min.js` is gone.
- **Development: Taskfile Replaces the Makefile** Build and deploy tasks now live in `Taskfile.yml` and are run with [Task](https://taskfile.dev/installation/): `task install`, `task all`, `task update MODE=dev`, `task dist`. `task` lists all tasks. Operators who built with `make` need to install Task.
- **Fix: Timetable Cells of Midnight Shifts** A shift that continues after midnight is drawn on two days. Expanding the description of one part no longer expands the other, and an expanded cell is no longer cut off at the end of its day.
- **Refactor: Timetable View** The timetable code moved out of `shift-plan-view.js` into `timetable-view-state.js`, and the shift cell is its own partial `timetable-shift.html`. The timetable model is now built once per change instead of once per template expression. The edit, duplicate, lock and delete buttons of a cell are translated, and the unused admin right-click handler is gone.
- **Enhancement: Compact Filter Bar** The filters of the plan view are now a single row on desktop and a two-column grid on phones; the labels moved into the controls and the per-field clear buttons are gone ("Clear filters" and a × in the search field remain). On phones the filters still collapse behind the "Filters" header. The shift type dropdown now opens above the sticky day headings and matches the width of its field.


## v0.12.0 – Coordination Lab

- **Enhancement: Coordination Lab** The new tab "Lab" (from 1024 px wide) tries out assignments on a day grid with all shifts and person chips before anything changes. People are moved by drag and drop or with the keyboard (Enter picks up, Enter on "Here" drops, Esc cancels). The side panel shows hours and load before and after the changes, per person and day. "Apply" writes the changes in one step, and "Undo" is offered while the page stays open.
- **Feature: Named Lab Variants** Lab drafts can be saved on the server as named variants (up to 50 per plan, "Save" in the lab bar). Variants can be renamed, deleted or saved as new ones, and are applied to the current state of the plan.
- **Feature: Very Popular Shifts** A second popularity level "Very popular" (★★) counts 2 in fairness; "Popular" (★) counts 1. Under "Automatic", a shift is very popular once it has at least twice as many interested people as places. Set it per shift type in the Setup tab or per shift in the shift dialog.
- **Feature: Double Wishes** A person who signs up for two overlapping shifts is a candidate in both. Once assigned to one of them, the other shows the person as "Not available" and can move them there. Declined sign-ups of people assigned at the same time no longer count as declined wishes. The plan view and the statistics are unchanged.
- **Enhancement: Ties Decided by Lot on Request** The coordination no longer draws lots silently. A tie across the last free places shows the block "Draw lots"; the drawn lot lasts until the page is reloaded and is not stored. Auto-distribution draws a fresh lot on each run and says so in its dialog. The "Reshuffle" button in the distribute header is removed.
- **Enhancement: Compact Candidate and Person Rows** From `lg`, candidate, assigned and person rows take 32 px instead of up to 84 px. Their reasons are small badges in the same row.
- **Feature: Person Search and Jump** The distribute tab has a "Search person" field that filters the People view and the person column; Enter highlights a single match. A jump icon in the candidate, assigned and person rows opens that person in the People view.
- **Development: Migration 0005 Adds Coordination Drafts** New table `coordination_drafts` for the lab variants. Before the first pending migration of an existing database, an automatic backup is written next to it (`<db_path>.<timestamp>.pre-migration.bak`).
- **Enhancement: Load Factor Everywhere in Coordination** The person tables of the distribute tab, the People tab and the lab show the average load factor ("Ø", load per hour) next to hours and load, and the lab uses the same short headers and column order as the distribute tab. Every shift label, list row, timeline bar and lab box shows its load factor (e.g. ×1.5). In the lab, the shift type name and a pencil button on each shift open the shift type and shift dialogs. With a timeline, the scroll area with candidates and persons is taller.


## v0.13.0 – PDF export in the browser

- **Enhancement: GitHub Link in Footer** The footer now links to the project on GitHub, next to the version number.
- **Feature: PDF Export in the Browser** The PDFs are now built in the browser with pdfmake (German or English, black-and-white friendly, footer with document type, event, page and export time). The export dialog offers the poster (one A4 landscape sheet per shift type and day, signed-up names pre-printed, locked places hatched, optional QR code), an open shifts call (A4, QR code on by default), a shift list (grouped by time or by shift type), a personal plan (A5, one person or all) and, for the coordination, a person list, an area × day matrix with totals and an occupancy heatmap (A4 or A3 landscape), plus a timeline overview of all shifts per day with optional names (A4 or A3 landscape).
- **Feature: Download Your Own Plan** Participants can load their personal plan as PDF without the admin password with the button "Download my plan as PDF" in the plan view. The new public endpoint `GET /api/plans/{token}/personal?name=` returns only the shifts of that nickname.
- **Refactor: Typst Removed** The `timetable`, `report` and server-side `poster` export formats are gone, and so is the `typst` dependency: the server no longer needs the `typst` binary or fonts for exports. The shift list with grouping "by shift type" replaces the report. `GET /api/plans/{token}/export` now serves `json`, `csv` and `vacancies` only. Operators can uninstall Typst.
- **Enhancement: Export Help** The in-app help describes every export format; the placeholder texts are gone.
- **Enhancement: Redesigned Export Dialog** The export dialog is wider and replaces the format dropdown by a picker grouped by purpose (post & share, coordination, data) with a short description per format. Options sit in two columns, "only filtered shifts" appears only while filters are active, and the last used format and settings are remembered in the browser. The open shifts call is now called "Open shifts (notice)".


## v0.14.0 – Timeline view and timetable rework

- **Development: Dependency Update** Updated `go-sqlite3` (1.14.24 to 1.14.55, includes a newer SQLite engine), `gomarkdown/markdown`, `BurntSushi/toml` and `golang.org/x/text`. The minimum Go version for building is now 1.26 (`go.mod`, `README.md`).
- **Development: Frontend Dependency Update** Updated the vendored Alpine.js (3.14.8 to 3.15.12), its sort plugin (to 3.15.12) and the i18n plugin (2.5.2 to 2.5.3), and the Tailwind standalone CLI (3.4.17 to 3.4.19; `tailwind.css` regenerated). daisyUI stays on 4.7.2 because version 5 requires Tailwind 4.
- **Enhancement: Example Images in the Export Help** The help shows an example image of the PDF for each layout in the export section (poster, open shifts call, shift list, personal plan, person list, matrix, heatmap, timeline), in German and English. A click opens the full-size image. `scripts/export-preview/help-images.sh` renders the images from the preview data.
- **Enhancement: Completed In-App Help** The help now explains signing up and leaving shifts, filtering, creating a plan, creating and editing shift types and shifts, and the plan settings, in German and English.
- **Feature: Timeline View** A fourth view "Timeline" in the view menu shows all days on one continuous time axis, one row per shift type, with a day jump bar and a marker for the current time. Bars show the fill (red dashed: empty, yellow: partly filled, grey: full). A click on a bar opens a small toolbox at the bar to join, leave and, for admins, edit, duplicate, lock and delete the shift. `default_view` in `config.toml` accepts `"timeline"`.
- **Enhancement: Compact Plan Header** The "Download my plan as PDF" button now sits in the control bar next to the view menu (icon only on phones) instead of on its own line, and on phones the admin login is an icon button next to the view menu instead of a menu with a single entry. The login uses a key icon, as the lock already marks locked shifts.
- **Enhancement: Plan Info Card** The date range is shown on one line with a proper en dash ("Sa., 19. – So., 20. Dezember 2026"), title and description are hyphenated, the title is smaller on phones, and the expand button for the description is easier to see. `<html lang>` now follows the selected language.
- **Development: Import Script for JSON Exports** `scripts/import-export/import.py` creates a new plan on a running instance from a JSON export (plan settings, shift types, shifts, sign-ups with status, locks). `--shift-days N` moves all dates, `--dry-run` sends nothing. Person fields and person records are not part of the export and are not restored.
- **Enhancement: Compact Timetable Cards** Shift cards in the timetable are now compact and read-only: time, lock, fill count and the names as running text (the line count follows the duration), plus one comment line from 90 minutes on. Empty shifts get a dashed frame. Cards no longer expand in place, so they cannot cover the day bar or the type headers anymore, and the hover buttons and the `+` on the card are gone.
- **Enhancement: Shift Popover in Timetable and Timeline** Clicking a shift opens the same popover in both views, with all names, the full comment, "Join", and for admins edit, duplicate, lock and delete. On phones it is a bottom sheet. Cards are buttons with an accessible label, and the focus returns to the card when the popover closes.
- **Refactor: Shared Shift Popover** The timeline toolbox became the shared `shift-popover` partial with its own state module `shift-popover-state.js`. The overflow detection and the expand logic of the timetable cards and the CSS that went with them are removed.
- **Enhancement: Timetable Type Headers and Colours** All columns share one grid with the headers (at least 144 px wide), long titles are shortened with a tooltip. Admins get a menu (three dots) per header with "New shift" and "Edit shift type" instead of the pencil. Each shift type has a colour edge from the theme colours on its header and, thinner, on its cards. A type without any shift now shows its empty hint once, with a button for admins (the text was missing before).
- **Enhancement: Timetable Orientation** The days at the top are tabs with the current one highlighted, the weekday of the day stays at the left edge of the time rail while scrolling, and a red line marks the current time. The sticky offsets are measured instead of fixed pixel values.
- **Enhancement: Timetable on Phones and Compact Density** On phones two columns fit across and snap into place, and the time rail is slimmer. On larger screens the switch "Compact" shortens the time grid so more fits on screen; the choice is remembered in the browser.
- **Feature: Create Shifts by Click in the Timetable** With the switch "Add shifts by click" (admins, off by default, remembered in the browser) a click into an empty spot of a column opens the shift dialog with the type, day and time (15 minute steps) filled in. With a mouse a dashed one-hour frame shows where the shift would start.
- **Fix: Names and Collisions on Timetable Cards** A name and its icons no longer break apart or leave a space before the comma. A collision is shown by the warning icon in the card header and at the person instead of tinting the whole card.
- **Development: Screenshot Tool for Agents** `scripts/screenshot/shot.sh` builds the current sources, starts a throwaway instance with its own database, creates a test plan from `scripts/scenarios/` and takes screenshots with headless Chrome (admin login, language, theme, phone or desktop viewport, clicks, element or full-page capture). `--batch FILE` takes many shots in one run. Agents write the batch file and hand the command to the user, because Chrome cannot start in the agent sandbox. It needs Node 22 or newer and Google Chrome or Chromium, no npm packages.


## v0.15.0 – Security hardening and UI refinement

- **Enhancement: Longer admin passphrases** New plans get an admin password of two adjectives, two nouns and two digits (about 48 bit instead of 38). Existing passwords keep working.
- **Enhancement: Secure random numbers** Plan tokens and admin passwords are now drawn from `crypto/rand` instead of `math/rand`.
- **Enhancement: Salted password hashes** Admin passwords are stored as bcrypt hashes instead of unsalted SHA-256. Hashes of existing plans are upgraded automatically the next time their admin password is used; no migration and no backup are needed.
- **Enhancement: Rate limit for admin password attempts** After 10 wrong admin passwords for a plan within a minute, further admin requests for that plan are answered with `429 Too Many Requests` until the minute is over, and the login dialog says so. Wrong attempts are logged as `wrong admin password`.
- **Fix: UI quick fixes** Tooltips and the help button are translated, shift and sort dialogs no longer open twice, the history chart in the statistics shows its time marks and zero line, and the footer of the shift dialog stacks on phones.
- **Enhancement: Uniform control size** Buttons, fields and dropdowns share one height (32 px, 44 px on touch screens) and one small corner radius.
- **Refactor: Icons as partials** Icons come from one set with one size and stroke width instead of copied inline graphics.
- **Enhancement: Fill pill and muted type colours** Every view shows the fill level of a shift as the same "n/m" pill (red for empty, yellow for partly filled). Shift types are marked by a muted colour in the column or row header only, shifts have no coloured edge or dashed border any more.
- **Enhancement: One toolbar for all views** The plan page has a flat header and one sticky toolbar with view switch, search, filter and a management menu. Filters for days and status allow several values, a focus mode hides the page chrome, and a shift row offers join, edit and a menu with the other actions.
- **Enhancement: Uniform dialogs** All dialogs share one layout for titles, fields, footer and width. The settings are grouped, and "Delete plan" is separated from "Save".
- **Enhancement: Neutral light theme** The light theme now uses white surfaces with thin borders on cards, dialogs and the top bar instead of grey fills. The brand colour and the dark theme are unchanged.
- **Enhancement: Timeline markers and collision edge** Lock and collision icons of a timeline bar sit in its corner and are no longer cut off on short shifts. The fill pill stays at the top left, also on shifts without participants. Shifts with a collision get an orange edge in the timetable and the timeline, in addition to the warning icon.
- **Enhancement: Shift type menu with icons** The menu in the timetable column header shows an icon per entry and no longer wraps or leaves extra space.
- **Fix: Empty timetable text** The message for a plan without shifts was missing in both languages.
- **Enhancement: One scroll area in timetable and timeline** Both views fill the screen below the toolbar and are the only thing that scrolls, so there is no second scrollbar next to the page's and no stray page scrolling in "Only shifts" mode. The timeline header stays visible when many shift types scroll vertically. The footer is hidden there; "Create a new shift plan" moves into the management menu.
- **Enhancement: Filters keep the time context in timetable and timeline** With an active filter, both views keep all types, days and times in place. Shifts that do not match are dimmed, matching shifts get a soft halo in the brand colour. The shift list still shows only matching shifts.
- **Enhancement: Clearer "Reset filters" button** The button under the toolbar now has the brand colour and a cross icon, so it reads as an action and no longer as a label.
- **Enhancement: Type colours in the list views** The grouped list shows the shift type colour as a small dot before the type name, the chronological list as a thin bar in the type column (a dot before the type name on phones). The shift type dialog shows the colour next to its title, a new type already with the colour it will get.
- **Enhancement: Type colours in the statistics** The bars by shift type, the type rows of the heatmap and the shifts listed under a person in the statistics show the type colour as a small dot before the type name.


## v0.16.0 – Docker, proxy operation and a new start page

- **Feature: Docker deployment** The repository contains a `Dockerfile` and a `docker-compose.yml`. The image runs as a non-root user and keeps the database in the volume `/data`.
- **Enhancement: Configuration via environment variables** Every `config.toml` key can be set with `SHIFTS_<KEY>` (e.g. `SHIFTS_DB_PATH`); the environment wins over the file. `config.toml` is now optional: without `--config` and without a file in the working directory, defaults and environment are used. An explicitly given `--config` file must exist.
- **Enhancement: Metrics host** The new key `metrics_host` (default `localhost`) sets the address of the metrics endpoint, so it can be reached from other containers.
- **Enhancement: Graceful shutdown** On SIGINT/SIGTERM (e.g. `docker stop`) the server finishes running requests (up to 10 seconds) before it exits.
- **Feature: Operation behind oauth2-proxy** With `auth_proxy_enabled` (`SHIFTS_AUTH_PROXY_ENABLED`) the whole app can sit behind an authenticating proxy. The join form suggests the user name from the header `auth_proxy_user_header` as nickname, the navigation shows a logout link (`auth_proxy_logout_url`), and the page reloads into the login when the proxy session has expired. See the README section "Behind oauth2-proxy".
- **Enhancement: Scripts behind a login proxy** `scenario.py` and `import.py` accept `--bearer-token`, `--cookie` and `--header`, and report a redirect to a login page as such.
- **Fix: Language menu checkmark** The language menu in the navigation now shows a checkmark next to the active language. It was never shown before.
- **Enhancement: New start page** The start page has a bold hero with the "Create New Plan" button and a slideshow of five plan views (timeline, timetable, grouped list, statistics, coordination). The slides cross-fade by themselves and pause while the pointer is on them; a caption names the current view. The four steps are numbered in the shift type colours, and "Good to know" is reduced to four points. The sections "Two ways to look at your plan" and "Joining an Existing Plan?" are gone; a short hint under the button covers the latter.
- **Enhancement: Reworked help page** The help follows the language chosen in the navigation menu (the language buttons are gone) and the navigation stays in view while reading. The contents are a compact column that highlights the section being read and opens the subsections only for that section; on phones a bar below the navigation shows the current section and opens the contents. The export layouts have their own main section "Export", and the intro screenshot comes in a desktop and a phone version.
- **Fix: Colour of shift types on the coordination page** The shift type dialog on the coordination page now shows the colour of its type; before, the page logged an error in the browser console instead.
- **Fix: Singular in the coordination tie hint** The hint above the suggestion now reads "1 place open by tie" (German: "1 Platz per Gleichstand offen") instead of "1 places".
- **Feature: Event day next to dates** A new plan setting "Show the event day next to dates" (`show_event_day` in the plan API, off by default) puts "Day 3 ·" in front of the dates in the list, timetable and timeline views, the day bar and the day filter. Day 1 is the plan's start date. Schema change (migration 0006); an automatic backup is created before it runs.
- **Enhancement: Type colour as a dot in the chronological list** The type column of the chronological list now shows the type colour as a small dot before the type name, like on phones and in the other views. The thin bar at the cell edge is gone.
- **Refactor: API reference replaces Swagger** The API is now documented on a plain page at `/api-docs` (English, `internal/web/docs/api-en.md`) instead of Swagger UI under `/swagger/`; the machine-readable `doc.json` is gone. The `config.toml` key `swagger_enabled` is now `api_docs_enabled`. Building no longer needs the `swag` tool (`task docs` and `task tools` are removed).
- **Feature: Limits for open endpoints** Creating plans (`plans_per_hour`, default 30) and signing up (`joins_per_minute`, default 120) are limited per client address and answer 429 beyond that; `0` switches a limit off. Behind a reverse proxy set `client_ip_header` (e.g. `X-Real-IP`), otherwise all visitors count as one client.
- **Enhancement: Admin lock-out only for the guessing client** Wrong admin passwords are counted per client address (10 per minute) and, with a higher limit, per plan. Before, anyone with the plan link could lock the admin out by sending ten wrong passwords.
- **Enhancement: Request size limit and security headers** Request bodies are capped at 4 MiB, requests with data after the JSON value are rejected, and the server sets header timeouts and a header size limit. Responses carry `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and a CSP that blocks framing. A panic in a handler is logged and answered with a 500.
- **Fix: Admin password no longer in the address bar** After creating a plan the link and password travel in the URL fragment (`/plans/success#url=...`), which is not sent to the server, proxies or other sites. The page keeps them for the tab (session storage, so a reload works) and removes them from the address bar and the history entry. It only accepts a plan path as link. Old success links with `?password=` no longer work.
- **Fix: CSV export neutralises formulas** Nicknames, comments and titles that start with `=`, `+`, `-` or `@` get a leading `'`, so a spreadsheet no longer runs them as a formula.
- **Fix: No `javascript:` links in Markdown** Links in descriptions and comments only keep `http`, `https`, `mailto`, `tel` and relative targets; anything else becomes a dead link.
- **Fix: Nicknames are compared as one name** "Anna" and "anna" (also other spacing, full-width letters, ligatures, ß/ss, a long s or invisible joiner characters) are the same person when signing up, for the declined check, in the coordination and in the personal plan. Look-alike letters from other scripts are not recognised. Nicknames with invisible or direction-changing characters are rejected, and the 20 character limit counts characters, not bytes.
- **Enhancement: Length limits** Descriptions are limited to 5000, locations to 200, comments to 2000 characters, shifts to 31 days and 10000 people.
- **Fix: Locked shifts are checked when saving** Signing up or removing someone from a shift that was locked a moment earlier is refused (403) instead of slipping through.
- **Enhancement: Sturdier database settings** Foreign keys, WAL and timeouts apply to every database connection, deleting a plan also removes its coordination data explicitly, and the data directory, database and backup files are readable for the owner only (`0700`/`0600`). Old `*.pre-migration.bak` files are not deleted automatically.
- **Enhancement: Live updates drop stalled clients** A browser that stops reading the live stream is disconnected after 10 seconds instead of holding a connection slot forever.
- **Enhancement: Tokens out of logs and metrics** The request log and the Prometheus metrics use the route (`/api/plans/{token}/types`) instead of the path, and the metrics label `plan_token` is now `plan_id`; adjust dashboards and alerts that use it.
- **Enhancement: API documentation and CORS configurable** `api_docs_enabled` (default true) switches the API reference under `/api-docs` off. CORS headers are only sent with `cors_allow_origin` (default empty), because the web interface needs none; set it if a browser app on another origin uses the API.
- **Development: Vulnerability check, load test and vendor list** `task vuln` runs `govulncheck`. `task tailwind:install` verifies the downloaded Tailwind CLI against its official SHA-256 and aborts on a mismatch. The load test script no longer defaults to a production host and its `quick`, `stress` and `report` modes work again. `internal/web/static/vendor/VENDOR.md` lists version and checksum of each vendored file. Built binaries and `.DS_Store` files are ignored.
- **Enhancement: Clear messages for new refusals** The sign-up dialog says when there were too many sign-ups, when the shift was locked in the meantime and when the name has unusable characters. Creating a plan says when the plan limit is reached.
- **Fix: Unknown pages answer with status 404** The "Page not found" page was sent with status 200.
- **Refactor: Shift type password removed** The never enforced `password` field of shift types is gone from the API and the code. The unused database column stays.
- **Development: Person keys recomputed (migration 0007)** The key that identifies a person in `plan_people` now ignores invisible characters, compatibility forms and case in more cases. The migration recomputes the keys of existing people; if two people of a plan now share a key, the one with the lower ID is kept and the other is merged away (logged as a warning). An automatic backup (`<db_path>.<timestamp>.pre-migration.bak`) is created before. "İvan" and "ivan" are now different people.
- **Enhancement: Content Security Policy** The browser only runs scripts from the app itself: inline scripts, scripts from other sites and event handler attributes are blocked, as is framing of the app. The theme, translation and proxy-session scripts moved from the base layout into `static/js/theme-init.js`, `i18n-init.js` and `auth-proxy.js`. Alpine.js still needs `'unsafe-eval'`. A reverse proxy that injects its own script into the pages (for example analytics) is blocked now.
- **Fix: Console error in the timetable** Creating or deleting a shift could log `Cannot read properties of null (reading 'row')` in the browser console from the "add here" frame.
- **Fix: Console errors when closing panels and dialogs** The shift popover, the shift type dialog and the coordination panels (distribution, lab, preview, move dialog) no longer log `Cannot read properties of null` when their content is closed or the shift disappears.
- **Enhancement: Content security policy without inline scripts** The scripts of the base layout (theme, translations, proxy session) moved to `static/js`. Responses carry a `Content-Security-Policy` that allows scripts only from the app itself (plus `unsafe-eval` for Alpine.js) and blocks framing.
- **Fix: Console errors when closing popovers and frames** Closing a popover, leaving the timetable add frame, or deleting a shift or discarding a preview no longer logs "Cannot read properties of null" in the browser console.
- **Enhancement: Stricter person identity** Nicknames that differ only in look-alike spellings (Unicode forms, invisible characters, letter case) count as one person. Schema change (migration 0007); an automatic backup is created before it runs, and people who now share a key are merged.
- **Fix: Unknown pages answer 404** Unknown paths return status 404 instead of 200.
- **Enhancement: Clearer refusal messages** The sign-up dialog explains rate limits, a shift locked in the meantime and unusable name characters; plan creation explains its limit.
- **Refactor: Shift type password removed** The password of a shift type was never enforced and is gone.
- **Enhancement: Start page feature overview** The "Good to know" card on the start page is replaced by a feature overview with the poster export, name chips, language badges and the statistics heat map.


## v0.17.0 – Tests, bug fixes and creating several shifts at once

- **Development: Go tests** `task test` runs unit tests for validation, date and time handling, passwords and the database layer, plus API integration tests (plan, shifts, sign-up, locking, export) on a temporary SQLite database. `internal/web/testhelper_test.go` provides the test server. `task test-js` tests `datetime.js` with Node (no npm) in four process time zones.
- **Fix: Length limits count typed characters** Titles, descriptions, comments and locations were measured in bytes of the HTML-escaped text, so `a & b` or an umlaut could be refused although the limit was not reached.
- **Fix: No blank left behind by removed tags** Leading and trailing whitespace is now removed after HTML tags are stripped, so `<b> </b>Plan` is stored as `Plan`.
- **Fix: German title of single-language plans** The optional German title is now sanitised and checked against the length limit even when the plan is not multilingual.
- **Fix: No backup for a new database** The automatic `.pre-migration.bak` was also written when a fresh database was created.
- **Fix: Coordination switch is enforced** With `coordination_enabled` off, applying changes and saving variants through the API now answer 409 `coordination_disabled`; before, only the page hid them.
- **Fix: Variants only accept shifts of their plan** Saving a variant with a shift of another plan or a missing shift answers 400; before, it was stored and failed only when applied.
- **Feature: Create several shifts at once** The dialog for a new shift has a button "Create several shifts". It opens a list of rows with date, time, duration and participants (-1 for unlimited), or takes one shift per line as pasted text (`23.5. 10:00 - 12:00 3`; syntax and example are shown in the dialog), also with short dates and spaces around the dash. All shifts are created in one request through `POST /shifts/batch`: if one is invalid, none is created. This replaces the field "Count" for consecutive shifts.
- **Enhancement: Timetable card icons** In the timetable, the icons for locked, comment and overlap now sit in the bottom right corner of a shift card and no longer overlap the time or the fill pill on narrow cards.
- **Enhancement: Overlap note in the shift popover** Like "Locked", the popover of a shift now names an overlap of participants in its header and explains it in one line.


## v0.18.0 – Accessibility and first-visit hint

- **Enhancement: First-visit hint for the views** When someone opens a plan for the first time, the page dims and a bubble points at the view switcher with the available views as buttons to try right away. It closes with a click, the ✕ or Esc and does not return in that browser.
- **Fix: Green pill for full shifts** The fill pill ("n/m") of a shift that has all its participants is green again in the list, chronological, timetable and timeline views. It had turned neutral grey.
- **Enhancement: Accessibility for screen readers and keyboard** Form fields are linked to their labels and their inline error messages, dialogs have a name, icon-only buttons are labelled, menu entries are real buttons, heading levels no longer skip, and a "Skip to content" link appears on the first Tab press. The admin menu and the view switcher report whether they are open.
- **Enhancement: Text contrast meets WCAG AA** Grey hints and the error, warning, info and success texts now reach a contrast of 4.5:1 against their background in both themes.
- **Enhancement: Sort shift types with the keyboard** Every row in the sort dialog has move up and move down buttons next to the drag handle. A screen reader announces the new position.
- **Development: Slimmer Dockerfile** The Dockerfile no longer installs the Swagger tooling, which the project dropped earlier.


## v0.19.0 – New owl icon and start page

- **Enhancement: New owl icon** The app has a new icon: an owl in layered indigo waves. It shows up as favicon (with a light and a dark variant that follows the system setting), as home screen and app icon, as link preview image and, in tonal colours of the theme, as logo in the navigation bar.
- **Development: Icon build script** `task icons` builds the icon set from palette and detail tokens into `scripts/icons/out/` together with a test page; `task icons:install` copies the files the app uses to `internal/web/static/img/`. It is not part of `task build`.
- **Enhancement: Owl on the start page** The hero of the start page now shows the owl as its main element. Its pupils follow the mouse pointer. It stands large and cropped at the bottom edge next to the headline from 1024 px width and as a smaller corner owl on narrower screens. On touch devices and with reduced motion enabled it looks straight ahead.
- **Enhancement: Plan views slideshow in the feature grid** The slideshow of the five plan views moved from the hero into the first tile of the feature grid below, with a short text next to it. Its behaviour is unchanged.
- **Development: Hero owl from the icon script** `task icons:install` now also writes the template `internal/web/templates/partials/owl-hero.html`, so the hero owl comes from the same colour and shape tokens as the icons.


## v0.20.0 – Docker images and static binaries

Releases are now built and published automatically with GitHub Actions: a Docker image for linux/amd64 and linux/arm64 on `ghcr.io/72nd/shifts` and statically linked Linux binaries with a `SHA256SUMS` file. `docker-compose.yml` now pulls the published image, so run `docker compose pull && docker compose up -d` to update (`docker compose up -d --build` still builds from the sources). In the app, the name search and the active view label in the toolbar now stay visible on tablets (from 768 px).

- **Enhancement: Wider toolbar on tablets** The name search and the label of the active view now stay visible from a window width of 768 px instead of 1024 px and 1280 px.
- **Feature: Published Docker images** Every release publishes an image for linux/amd64 and linux/arm64 to `ghcr.io/72nd/shifts`. `docker-compose.yml` uses it; `docker compose up -d --build` still builds from the sources.
- **Enhancement: Static release binaries** The binaries of a release are statically linked and therefore run on any Linux distribution. They come with a `SHA256SUMS` file.
- **Development: GitHub Actions** Pushes and pull requests are tested and built automatically; a release tag creates a draft release with the changelog section and the binaries.
- **Enhancement: Complete `docker-compose.yml` and clearer configuration docs** The compose file now lists every option as `SHIFTS_*` variable with its default, including the abuse protection (`SHIFTS_CLIENT_IP_HEADER`), API and CORS settings. The Configuration section of the README is restructured as a reference table with the environment variable name of every option, and the README has a quick navigation at the top.


## v0.21.0 – Personal PDF in the toolbar and proxy user display

The personal PDF sheet is now the toolbar button "My shifts as PDF", which opens a dialog where you choose your name. Behind an auth proxy the plan header shows the logged-in user, and the new option `auth_proxy_dev_user` lets you try this without a proxy (development only, leave it empty in production). The web app manifest is now fetched with credentials, which fixes 403 errors behind access protection. No action is needed when updating.

- **Fix: Web app manifest behind access protection** The manifest link now sends credentials with its request. Before, a reverse proxy with access protection could answer the manifest request with 403, because browsers fetch it without credentials by default.
- **Enhancement: Simulate the proxy user in development** The new option `auth_proxy_dev_user` supplies a user name when the request has no user header, so the nickname suggestion and the logged-in user display can be tried without a proxy. A real header always wins; the app logs a warning at start while the option is set.
- **Enhancement: Logged-in user in the plan header** With `auth_proxy_enabled` the plan header shows a user icon and the user name from the proxy header next to the viewer counter, so you can see which account you are using.
- **Enhancement: "My shifts as PDF" in the toolbar** The personal PDF sheet for participants moved from its own row in the plan header to a toolbar button. It opens a small dialog where you choose the name (preset with the name chosen for this plan, else the proxy user name, else the name you signed up with last), see your shifts and hours, and download the sheet. The plan header is one row shorter.
- **Enhancement: Combobox with dropdown arrow** The person field of the personal plan export and the name field of "My shifts" now share one combobox component. It shows a dropdown arrow, filters while you type and works with the arrow keys, Enter and Esc.
- **Enhancement: Menu rows as high as form controls** Rows of menus and dropdown lists now have the height of form controls (32 px, 44 px on touch devices) instead of 36 px, so a list row is as high as the field that opens it.


## v0.22.0 – Activity log, timeline zoom and richer exports

Admins behind a login proxy get an activity log that shows who signed up, removed or assigned whom. The timeline can be zoomed and shows staffing, fill state and your own sign-ups on every bar. The JSON export and import now carry person data, and Markdown in shift comments no longer shows up in PDFs. Updating runs the new migration `0008_activity_log.sql` automatically (a backup is created first); no other action is needed.

- **Enhancement: Person data in the JSON export and import** The JSON export of a plan now includes the person fields and the stored person records (attendance, target, field values). `scripts/import-export/import.py` recreates them, including the experience field and the experience levels, when it creates the plan on another instance.
- **Fix: Markdown in PDF comments** Shift comments in the PDF exports (shift list, open shifts, poster, personal plan) no longer show Markdown codes. Formatting is dropped, list items become "•" and links keep their text.
- **Feature: Activity log behind a login proxy** With `auth_proxy_enabled`, admins can see which proxy user signed up, removed or assigned a person, locked or unlocked a shift, applied the coordination or deleted a shift. Open it per shift (clock button in the shift's window, "Activity log" in the ⋮ menu) or for the whole plan ("Manage" menu, page `/plans/{token}/activity`) with search, filter by kind and "only changes for others". In the timetable and the list, hovering a name shows who signed that person up. Participants never see it. Entries are deleted after `auth_proxy_activity_days` days (default 60, `0` = with the plan), new endpoint `GET /api/plans/{token}/activity`. New migration `0008_activity_log.sql` (an automatic backup is created before it runs).
- **Fix: Shifts over midnight in the timeline** A shift that runs past midnight now looks like one bar: the two parts meet without a gap, only the first shows the fill and names, and the selection frame surrounds both. The second part keeps the lane of the first, so overlapping shifts of the same type no longer jump between rows.
- **Enhancement: Zoom in the timeline** On desktop, "−" and "+" above the timeline scale the time axis in four steps (71, 100, 143 and 200 %). The button in the middle shows the current step and resets it to 100 % with one click (key `0`); it is highlighted while the scale is changed. Ctrl/Cmd + mouse wheel and the keys `+` and `-` work as well. The viewed time stays in place, and the step is remembered in the browser. The "Compact" switch of the timetable now also makes the timeline rows lower.
- **Enhancement: Staffing and own sign-ups on the timeline bars** Every bar shows "people/needed", short bars as a stacked fraction. The state reads without colour: an empty shift has a dashed border, a strip along the bottom edge shows the share of places taken, an overbooked shift gets a "+". Shifts you are signed up for have a thick edge in the brand colour and a person icon (behind an auth proxy this is the proxy user name, else the name you last used in the plan). Names and the time range appear on bars wide enough for them, which now depends on the zoom step. The help text of the timeline no longer describes bar colours that do not exist.
- **Enhancement: Easier to read the time in the timeline** Every 6th hour (00, 06, 12, 18) has a stronger grid line and a bold label in the ruler, so the time of a bar in a lower row can be counted off. The shift under the pointer, in keyboard focus or open in its window is marked by a band in the ruler.
- **Fix: Join dialog and parallel shifts in the timetable** In the sign-up dialog the "change details" button now sits on its own row under a divider and no longer wraps awkwardly. In the timetable, only shifts that really overlap share a column; before, one overlap made every shift of that day narrow.
- **Development: Credentials from a copied cURL command** The scripts `scenarios/scenario.py` and `import-export/import.py` take `--curl-file FILE` (`-` for stdin) to read the proxy credentials (Authorization, Cookie, X-* headers) from a request copied as cURL in the browser dev tools.


## v0.23.0 – Timeline polish

This release polishes the timeline and the fill indicators. The page footer is visible again below the timetable and timeline, shifts over midnight show their details on the longer part, and overbooked shifts are shown in light green. The day change in the timeline is easier to spot. No action is needed when updating.

- **Fix: Footer in timetable and timeline** The page footer stays visible below the timetable and the timeline instead of being hidden; the "New shift plan" entry in the admin menu is gone again as the footer link is back.
- **Fix: Shifts over midnight in the timeline** Count, time and names of a shift that runs over midnight are shown on its longer part, so a short part before midnight no longer hides them.
- **Enhancement: Overbooked shifts in light green** A shift with more sign-ups than places now shows its count in light green instead of orange in the grouped list, chronological list, timetable and timeline, clearly apart from the dark green of a full shift.
- **Enhancement: Clearer day separator in the timeline** The line between two days in the timeline is now drawn in the brand colour, and the lines at 00:00, 06:00, 12:00 and 18:00 are lighter, so the day change is no longer mistaken for an hour line.


## v0.24.0 – Scrolling and phone layout

The timetable and the timeline now scroll with the page, with their headers sticking below the toolbar, and they get more room on phones. They start at the current time while the event is on, and the statistics heatmap marks overbooked hours. Several smaller fixes cover "My shifts", the personal PDF on phones and the English date format. No action is needed when updating.

- **Fix: Locked shifts in "My shifts"** The "My shifts" dialog and the personal PDF no longer show fixed (locked) shifts as open wishes in collaborative plans.
- **Enhancement: Personal PDF opens in a new tab on phones** On touch devices the personal PDF is shown in a new browser tab instead of being saved as a file, which is hard to find on iOS.
- **Enhancement: Event day in PDF exports** If "Show the event day next to dates" is active in the plan settings, the day headings of the shift list, open shifts, timeline, heatmap, poster and personal plan PDFs start with "Day N ·".
- **Fix: No keyboard popping up in "My shifts"** Opening the "My shifts" dialog no longer focuses the name field, so the on-screen keyboard on phones stays closed until the name field is tapped.
- **Fix: Timetable and timeline scroll with the page again** The timetable and the timeline no longer have their own vertical scroll area: they grow with their content and the page scrolls as usual. Only sideways, when there are more shift types or hours than fit, the table scrolls inside its frame. The day tabs, the shift type headers and the hour ruler stay visible below the toolbar while the page scrolls, and follow the sideways scrolling. The page footer with version and GitHub link is visible again.
- **Fix: Timetable header while scrolling sideways** The day tabs and their switches stay visible when the timetable is scrolled horizontally, and the time corner cell no longer moves.
- **Fix: View dropdown on narrow phones** The arrow of the view dropdown no longer wraps onto a second line.
- **Fix: Date range in the English UI** The plan dates in the header read "Sat 19 December – Sun 20 December 2026", with the same format for both days.
- **Enhancement: Overbooked hours in the statistics heatmap** Hours with more sign-ups than places are shown in orange with a double border and "+n" (the highest number of extra sign-ups at the same time). The legend and the help explain the new mark.
- **Enhancement: More room for the shifts on phones** The navigation bar is lower, the spacing around the table is smaller, and the timetable and timeline use the full screen width without a frame. The timetable shows slightly less than two columns, so the next column peeks out, and its type headers are thinner for participants. The timeline no longer repeats the day name above the hours (the active day tab shows it).
- **Enhancement: Timetable and timeline start at the current time** While the event is on, the timetable scrolls to the current time and the timeline starts one hour before it. Before and after the event they start at the beginning as before.
- **Enhancement: Tighter plan title on phones** The plan title sits closer to the navigation bar and the date line, and the header uses less height on phones.
- **Enhancement: Start time on short timeline bars** Timeline bars narrower than 5 rem show their start time (for example "07:00") below the count instead of only "0/2". For shifts over midnight it is the real start.


## v0.25.0 – Batch sign-ups and phone views

The API gets batch sign-ups and per-shift overrides in batch shift creation. On phones, the timeline has a detail/overview switch and the timetable a compact button, and the day tabs are flatter. The timeline zoom now has five steps, and a zoom stored by an earlier version resets to 100 %. No action is needed when updating.

- **Enhancement: Overrides in batch shift creation** `POST /api/plans/{token}/shifts/batch` now accepts the per-shift overrides `load_factor`, `popularity`, `exp_min_count` and `exp_min_level` (they were silently ignored before) and returns them in the response.
- **Feature: Batch sign-ups in the API** `POST /api/plans/{token}/participants/batch` (admin) signs up to 100 people for shifts in one request. Items that cannot be added (shift full, name already taken, declined, unknown shift) are reported in `failed` while the others succeed. Locked shifts accept admin sign-ups.
- **Enhancement: Zoom steps in the timeline** The desktop zoom now has five steps (75, 100, 125, 150 and 200 %) instead of 71, 100, 143 and 200 %. A step stored in the browser by an earlier version falls back to 100 %.
- **Enhancement: Overview switch for the timeline on phones** A button with two arrows next to the day tabs switches the timeline between the detail view and an overview with about 1.5 times as many hours on the screen. The overview labels every second hour; the choice is remembered in the browser.
- **Enhancement: Compact button for the timetable on phones** The timetable has the same button as the timeline on phones: it makes the slots lower and shows about three columns at once.
- **Enhancement: "Add shifts by click" is desktop only** The switch is no longer shown on phones, and a stored "on" has no effect there.
- **Enhancement: Flatter day tabs in the timetable and timeline** The day bar is white now (like the toolbar) and the days are flat tabs without boxes or dividing lines; the active day is bold, with its date in a muted brand colour. On phones the date sits above the event day, the scrollbar is hidden, and the compact button is a flat segment at the end of the bar. The timetable also scrolls the active day into view.


## v0.26.0 – Event links, shift links and a compact phone header

Plans can carry up to eight event links and shifts get an optional link, both editable in the UI and the API. On phones the plan page has a slim top bar with an info window, and the settings dialog is split into tabs. The "Shifts only" button is gone. Two database migrations (`0009`, `0010`) run on first start, each with an automatic backup beforehand; no other action is needed when updating.

- **Fix: Comment line on compact timetable cards (phones)** With the compact button on, a card now shows its comment line only from 105 minutes on (otherwise from 90), so the comment no longer covers the participants. Shorter cards show the comment icon instead.
- **Fix: View dropdown text on phones** The entries of the view dropdown (and other menus) are vertically centred in their 44 px rows; the text sat at the top before.
- **Fix: Timetable header column widths on iPhones** The type headers could end up narrower than the columns below on a real iPhone. Header and columns now use the same fixed width on phones.
- **Feature: Shift links** Admins can give a shift a link (`http` or `https`, at most 2048 characters) and an optional button label in German and English (at most 60 characters each, both or neither). Participants see a button that opens the link in a new tab. Without a label the button reads "Open link" / "Link öffnen". Set in the shift form or with the fields `link_url`, `link_label_de` and `link_label_en` in the shift API, including the batch update. The database gets three new columns (migration `0009`); an automatic backup is created before it runs.
- **Fix: Fill pill covering the time on narrow timetable cards** On narrow cards (simultaneous shifts of one type) the fill pill ("1/4") covered the end of the time range. The pill now moves to a second line below the time, right-aligned.
- **Feature: Event links** A plan can carry up to eight labelled links (label in German and English, at most 60 characters; address `http`, `https`, `mailto` or `tel`, at most 2048 characters). Field `links` in `GET`, `POST` and `PUT /api/plans/{token}` (omitted in `PUT` = unchanged, `[]` = remove all), included in the JSON export as `plan.links`; the import and scenario scripts carry them along. The database gets a new table (migration `0010`); an automatic backup is created before it runs.
- **Enhancement: Compact top bar on phones** On phones (and touch devices in landscape) the plan page now has a slim bar instead of navbar, title row and info lines: owl, title (up to two lines), short dates, info button and a "More" menu. This brings the shifts about 100 px closer to the top of the screen. The "More" menu is a bottom sheet with the organiser sign-in, language, light/dark, help, "Create a new shift plan" and GitHub. Desktop is unchanged.
- **Feature: Info button and info window** An info button next to the plan title opens a window with the full title and dates, the event links, the description, the note on collaborative planning and the viewer count (a bottom sheet on phones). It has a coloured frame while links are set and is hidden when there is nothing to show. The expand arrow next to the title is gone; the viewer counter also stays in the desktop header.
- **Fix: Light/dark switch after starting dark** The light/dark switch in the navbar could not switch back to light after the page had been loaded in dark mode.
- **Fix: Wording "Create a new shift plan"** The German link text now reads "Neuen Schichtplan erstellen".
- **Enhancement: Settings dialog in tabs** The plan settings are split into the tabs "Plan" (title, description, dates, day boundary), "Links" and "Options" (switches and deleting the plan). The dialog has a fixed height: tab bar and the buttons "Cancel" and "Save" stay in view, only the content scrolls. A field error in another tab jumps to that tab and marks it with a warning sign. Before, a required field in a hidden section could stop saving without a message.
- **Feature: Edit event links in the settings dialog** The tab "Links" edits the links of a plan: label (German and English in bilingual plans), address, order (arrows) and removing a row, up to eight links. Errors show per row. Nothing changes before "Save".
- **Fix: Hidden elements on phones were visible** Tailwind's `max-sm`, `max-md` and `max-lg` variants were missing from the stylesheet, so desktop-only controls (the "Compact" switch and zoom buttons in the timetable and timeline day bar) showed up on phones. They are generated again.
- **Enhancement: Event links in their own header row** On wide screens the event links sit as buttons in a row of their own below the date line instead of wrapping inside it.
- **Enhancement: Count in the "My shifts as PDF" button** The count badge is gone. On wide screens the count is part of the label ("My 3 shifts as PDF"); narrow screens show "PDF".
- **Enhancement: More names per line on compact timetable cards** Cards with a comment line no longer keep room for the status icons on every name line, so two names fit side by side.
- **Enhancement: Fixed header in the info window** Title, dates and the close button stay visible while the content scrolls.
- **Enhancement: "Shifts only" removed** The toolbar button is gone; the plan header is low enough to scroll out of the way.
- **Enhancement: Calmer plan header** On wide screens the event links are plain text links in the brand colour instead of bordered buttons, so they no longer look like the toolbar buttons below. The gap above the title is smaller, and the toolbar has a line only at its bottom edge.


## v0.27.0 – People import, own shifts and handovers

All plan views now mark your own shifts, and shifts of one type that overlap by at most 20 minutes are shown as handovers without a double booking warning. In coordination, people can be imported from CSV with their details (replaces "Paste names"), and selected coordination fields can be made visible to participants. One database migration (`0011`) runs on first start with an automatic backup beforehand; no other action is needed when updating.

- **Fix: Day label in the timetable time rail** When a day starts with a collapsed empty stretch, the day label no longer covers the stretch's text in the time column.
- **Fix: Focus ring in the plan info window on iPhone** Opening the plan info window no longer shows a focus border on the close button; the initial focus now sits on the title.
- **Fix: Names on short timetable cards** Cards too short for names now hide them instead of cutting them off, mainly on phones.
- **Enhancement: Handovers in timetable and timeline** Two shifts of one type that overlap by at most 20 minutes now follow each other in one lane, with a "⇄ 15′" mark on the seam, instead of standing side by side.
- **Enhancement: No double booking warning for handovers** Overlaps of at most 20 minutes no longer count as a double booking in the plan views, statistics and coordination.
- **Enhancement: Own shifts marked in all views** Grouped list, chronological view and timetable now mark your shifts like the timeline does, with an edge in the brand colour on the left; your name is bold. In the lists the blue and orange left edges for locked shifts and collisions are gone, the lock icon, warning icon and row tint remain.
- **Enhancement: Login name decides which shifts are yours** Behind an authenticating proxy the login name now also sets the count in "My shifts as PDF" and the preset of that dialog; without a proxy it is the name last entered in the browser.
- **Fix: Filter halo on own shifts in the timeline** Shifts you are signed up for now get the halo of a filter match too.
- **Enhancement: Join form suggests the login name** Behind an authenticating proxy the join form is now prefilled with the login name, even if another name was used before in this browser. The field stays editable.
- **Feature: Coordination fields visible to participants** A person field filled in by the coordination can now be set to "Coordination, visible to participants" (Coordination → Setup → person fields). Participants see the value under "My shifts as PDF" and when signing up, but cannot change it; anyone who knows the nickname can read it. API: `visible_to_participants` on person fields. The database schema changes; a backup is created automatically.
- **Feature: Import people from CSV** "Import people" (Coordination → People) replaces "Paste names". It reads a CSV file or pasted text, matches columns to person fields, target hours and attendance, shows a preview and creates or updates up to 500 people at once. API: `POST /api/plans/{token}/people/import` also accepts `people` with details and reports `updated`.


## v0.28.0 – Program and timeline editing

Organisers can enter or import the event program, which appears in the timeline, the shift popover and the PDFs, and can change shift times by dragging bars in the timeline. Several shifts are now created from text (the old line syntax is no longer read), and several people can be changed at once in the coordination. Large plans with many simultaneous sign-ups react faster. Operators need no configuration changes: the database is updated on start after an automatic backup.

- **Fix: Comment preview showed Markdown marks** In the grouped list and the chronological view, the one-line comment preview of a collapsed shift now shows plain text without Markdown marks such as `**` or `_`.
- **Enhancement: Several shifts as text** "Create several shifts" is now a text input with syntax highlighting, shift type completion and a live preview, replacing the rows and "Paste as text". One line can cover several days, times, series and shift types (`1-3 10-14, 14-18 2 @Bar | comment`). Shift type and participants above the text are the defaults; a default line such as `[2 @Bar]` or an entry in the line overrides them. The old line syntax (`23.5. 10:00 120 3`) is no longer read.
- **Enhancement: Browsers keep the app files** Scripts, styles, translations and images are no longer downloaded again on every page view. The browser asks whether a file changed (`ETag`), so a new release still shows up at once, including changed help images.
- **Fix: Filters did nothing in the grouped list** The day, status and name filters now hide the shifts that do not match in the grouped list too; days without a match are left out.
- **Enhancement: Clearer people table** (Coordination → People) Rows are denser, every column can be sorted, hours and target share a column next to the difference, warnings are merged and sorted by severity, and quick filters show how many people they match. Head and name stay visible while scrolling.
- **Feature: Change several people at once** (Coordination → People) Pick rows to set experience, target hours or a person field, or to delete their details; changes can be undone. The person dialog steps to the previous or next person of the list and saves on the way. API: `POST /api/plans/{token}/people/delete`, and `reset_target` in the people import.
- **Feature: Program in the API** Talks, acts and other program items can be stored per plan and linked to shift types, one by one or up to 500 at once (`/api/plans/{token}/program`). The JSON export contains them. The database is backed up automatically before the update.
- **Feature: Program tab** (Coordination → Program) Manage talks, acts and other program items in a list grouped by day, with search and filters. It shows where a shift is missing and adds it from there, moves, retypes or deletes several items at once with undo, and imports a table or one line per item with a preview. It also works with coordination switched off and then has its own entry in the admin menu.
- **Fix: "1 people"** Texts about one person or one item use the singular.
- **Fix: German link labels** Saving a shift from the coordination page no longer drops the German link label in bilingual plans.
- **Enhancement: Preview in the export dialog** PDF layouts show a small example page in the chosen export language; a click opens it at full size.
- **Fix: Export dialog labels and buttons** Long format names no longer push the badge out of the button on phones, and shorter names replace the ones that were cut off.
- **Fix: Oversized file fields** The file fields of the people and program import are now as high as the other form fields, and their button is no longer set in capitals.
- **Enhancement: Denser shift list** (Coordination → Distribute) On desktop screens the rows of the shift list are lower, so more shifts fit on screen. Phones and tablets below that width keep the larger rows.
- **Enhancement: Resizable panels** (Coordination → Distribute) On desktop screens the handles between the panels change the width of the shift list and the person column and the height of the timeline and the people view. The sizes are remembered in the browser; a double-click resets one.
- **Feature: Program in the plan view** The timeline shows the program items of a shift type as thin lines in its caption line; tapping one opens time, duration, description and link, and the "Program" switch (ticket button on phones) hides them per device. The shift popover in timeline and timetable lists what runs during the shift. Organisers edit and delete items there and add a missing shift from a line.
- **Feature: Link label for program items** The link of a program item can have its own button text in German and English, also as import columns and in the API (`link_label_de`, `link_label_en`); empty shows "Open link".
- **Fix: Small admin buttons in the shift popover** On touch devices they are 44 px high again.
- **Enhancement: Program in the PDFs** The personal plan lists next to each shift what runs during it (start, end, title and duration), and the timeline overview shows the program above the bars of each shift type. API: `GET /api/plans/{token}/personal` now contains `program`.
- **Feature: Edit shift times in the timeline** Organisers click "Edit times" above the timeline (desktop, mouse or pen) and drag a bar to move a shift or one of its ends to change start or end; arrow keys work too. The changes stay a draft until "Save" (which lists them first if people are signed up) or "Cancel"; Ctrl/Cmd+Z undoes a step.
- **Enhancement: Time changes in the activity log** Behind an authenticating proxy the activity log now records who changed the time of a shift. The database schema changes; a backup is created automatically.
- **Enhancement: Many sign-ups at once** When many people have a plan open and sign up at the same time, the server now computes the shift list once per change instead of once per browser. Changes by others are bundled and appear after about one second.
- **Enhancement: Lighter plan view** Large plans react faster, especially on phones: the grouped list is only built while it is shown. Switching back to it closes expanded shift details and descriptions; collapsed shift types stay collapsed.
- **Fix: Own name listed twice** After signing up, the name could briefly appear twice in the shift.


## v0.29.0 – Experience levels and program in the timetable

Shifts and shift types can require several experience levels at once, the timetable can show the event program, and a program item can have a second link. On iPhone, the "My shifts" PDF can now be saved or shared properly and the empty space below the footer is gone. Operators need no configuration changes: the database is updated on start after an automatic backup, but API clients and scripts must switch from `exp_min_count` and `exp_min_level` to `exp_needs`.

- **Feature: Second link for program items** A program item can have a second link with its own button text, in the item dialog, the import columns and the API (`link2_url`, `link2_label_de`, `link2_label_en`). The database is backed up automatically before the update.
- **Fix: Empty space below the footer on iPhone** When a page was only slightly longer than the screen, for example the timeline with few shift types, Safari on iOS showed a blank area under the footer.
- **Fix: "My shifts" PDF on phones** Instead of opening the PDF in a new tab, where iOS could only offer a nameless download, phones now have two steps: "Create PDF", then "Share or save PDF", which opens the system menu to save, print or send the file.
- **Feature: Experience needs for several levels** A shift type or a single shift can require people of more than one experience level at once, for example one very experienced and one intermediate person; each person counts only once. In the API and the JSON export, `exp_needs` replaces `exp_min_count` and `exp_min_level`. The database is backed up automatically before the update and existing needs are kept.
- **Enhancement: Program without shifts in the timeline** The timeline also shows shift types, days and hours that have program items but no shifts yet.
- **Feature: Program in the timetable** The timetable can show the program as vertical lines at the left edge of its columns, off until switched on with "Program" (ticket button on phones). On desktop a click on a line opens its details.
- **Fix: Empty plan reported as a filter without matches** In the chronological view and the timeline, a plan without shifts now says so instead of "No shifts match these filters". The card in timeline and timetable has the normal page width.


## v0.30.0 – Adding shifts in the timeline

Organisers can now add shifts by dragging on a free spot in the timeline edit mode. On phones, the "My shifts" PDF is downloaded or shared with one tap, and the first-visit view hint offers a choice between German and English. The join dialog no longer mixes up details when the pre-filled name is changed. Operators have nothing to do.

- **Enhancement: Add shifts by dragging in the timeline** While "Edit times" is on, drag across a free spot of a row (or click it for one hour) to open the dialog for a new shift with shift type, start and duration filled in.
- **Enhancement: "My shifts" PDF on phones in one tap** The two steps "Create PDF" and "Share or save PDF" are replaced by two buttons, "Download PDF" and "Share PDF". The PDF is prepared as soon as a name is chosen.
- **Fix: Join dialog keeps details with the right name** After changing the pre-filled name, the dialog no longer shows the details of the previous name, and it no longer asks a known person for details that are already saved.
- **Enhancement: Language switch in the first-visit hint** The hint about the views shown on a first visit now has buttons for German and English; the switch in the menu cannot be reached while the hint is open.


## v0.31.0 – Planning data at a name and program in the lists

With coordination switched on, admins can now click a name in any view to see what is stored about that person, and the grouped and chronological lists show the program of each shift. The statistics show filled spots and shift hours of the total, and "Create several shifts" explains its syntax and names likely typos. Fixes cover shifts appearing out of time order in the chronological view and empty progress bars at 0 %. Operators have nothing to do.

- **Feature: Planning data at a name** With coordination switched on, admins click a name in any view to see what is stored about that person (attendance, target hours, preference and person fields), with a link that opens the person for editing in the coordination. In timetable and timeline it opens inside the shift popover, where removing now has its own cross next to the name.
- **Fix: No focus frame on the menu's close button** On phones the three-dot menu no longer opens with a border around its close button.
- **Enhancement: Easier to read popover subtitle** In the shift and program popovers of timetable and timeline, the date names the month ("27 Dec" instead of "27/12"), and time and duration stand closer together than the other details.
- **Enhancement: Totals in the statistics** The overview tab of the statistics shows filled of all spots and planned of all required shift hours. "Hours planned" now includes hours already done; overbooking and unlimited shifts do not count.
- **Fix: Empty bars at 0 %** In the statistics and on the shift type cards, a bar at 0 % is now empty instead of showing a moving "loading" segment.
- **Enhancement: Syntax help for several shifts** "Create several shifts" shows the syntax with examples next to the empty text field, and names likely typos such as "1, 3", "Uhr" or "10h-14h". The help has its own section for it.
- **Feature: Program in the list views** In the grouped and the chronological list, a shift with program items shows their number next to a ticket icon. Tapping it expands the shift and lists the items; tapping an item opens its details.
- **Fix: Order in the chronological view** After a change to the list (a filter, a live update) shifts could stay in their old place and appear out of time order.


## v0.32.0 – Handover display can be switched off

The plan settings have a new option to switch off the handover display, so that timetable and timeline show shifts with a short overlap side by side again. It is on by default, and overlap warnings behave as before. One database migration (`0017`) runs on first start; no other action is needed when updating.

- **Enhancement: Handovers can be switched off** The plan settings have a new option "Show handovers one after the other" (on by default). Switched off, timetable and timeline show shifts with a short overlap side by side again. One database migration (`0017`) runs on first start.


## v0.33.0 – Changing several shifts at once

Admins can now change several shifts in different ways and save them together via "Manage" → "Change shifts". A shift with 0 participants serves as a placeholder, the shift dialog accepts an end time instead of a duration, and admins see each participant's experience level next to the name. Batch API requests are now all or nothing and a batch update rejects more invalid changes; operators do not need to do anything when updating.

- **Feature: Placeholder shifts** A shift can now have 0 participants. It is shown greyed out in all views and PDF exports, nobody can sign up or be assigned to it, and it does not count in statistics or occupancy filters. Use it for deliveries, changeovers and other information around the shift plan.

- **Enhancement: Shift length by end time** The shift dialog has an end time next to the duration. Enter either one, the other follows.

- **Enhancement: Experience level at a glance** With coordination and an experience field, admins see a small pie in front of each participant name in the lists and the shift popover: an empty ring is the lowest level, a full circle the highest.

- **Fix: Creating, saving or deleting several shifts is all or nothing** If one shift in a batch request (`POST` / `PUT` / `DELETE /api/plans/{token}/shifts/batch`) failed in the database, the others could still be created, saved or deleted. Now nothing is changed in that case. A batch update also rejects fewer places than the experience needs of a shift, and a placeholder for a shift with sign-ups; deletions of several shifts now show up in the activity log.

- **Feature: Change several shifts at once** "Manage" → "Change shifts" gives every shift in the chronological list its own text field, for example `+30m`, `10-14`, `3`, `+1p`, `@Bar` or `|+ note`, so that different shifts can be changed differently and saved together. The result and warnings show under each field, shifts can be marked for deletion, and changed values can be undone; up to 100 shifts per save.


## v0.34.0 – Shift length in the popover

The popover of a shift in timetable and timeline now shows how long the shift lasts, next to its time. Operators do not need to do anything when updating.

- **Enhancement: Duration in the shift popover** The popover of a shift in timetable and timeline shows its length next to the time.


## v0.35.0 – Clearer type filter and overlap warnings

Shift types that are not selected in the filter now disappear from timetable and timeline too, and overlaps of 20 minutes or less between shifts of different types raise the overlap warning again. With coordination switched on, admins see the fixed and total signed-up hours of a person in the person details and in "Distribute". Operators do not need to do anything when updating.

- **Fix: Missing overlap warning between shift types** A person signed up for two shifts of different types that overlap by 20 minutes or less now gets the overlap warning. Only shifts of one type count as a handover.
- **Enhancement: Type filter hides shift types** With shift types selected in the filter, timetable and timeline no longer draw the other types as dimmed columns and rows but leave them out, as the list views already did.
- **Enhancement: Fixed and signed-up hours** With coordination switched on, admins see the fixed and the total signed-up hours of a person in the person details and next to assigned people and candidates in "Distribute".


## v0.36.0 – Shift numbers per person and calmer type filter

With coordination switched on, the person details and "Distribute" now show how many shifts a person has fixed and still open, and the day filter in "Distribute" names the event day. Filtering by shift type alone no longer highlights shifts in timetable and timeline, it only hides the other types. Operators do not need to do anything when updating.

- **Enhancement: Shift numbers of a person** With coordination switched on, the person details and "Distribute" show how many shifts a person has fixed, open on that day and open in total, for the shift type and for all types.
- **Enhancement: Event day in the day filter** The day dropdown in "Distribute" shows the event day in front of each date, e.g. "Day 3".
- **Enhancement: Type filter no longer highlights** With only shift types selected, timetable and timeline just hide the other types and no longer highlight the remaining shifts. The filter button and chips still show the active filter.
