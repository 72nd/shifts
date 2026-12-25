# Test scenarios

Creates complete shift plans (types, shifts, sign-ups, people, fields, program items) on a running instance via the API. Python 3 only, no packages.

```
./scenario.py                                  # list scenarios
./scenario.py summer-festival                  # next Saturday as start
./scenario.py summer-festival --start 2026-07-18 --host http://127.0.0.1:8080
./scenario.py summer-festival --dry-run        # send nothing
```

It prints the plan URL and the admin password.

## Instance behind a login proxy

If the instance sits behind oauth2-proxy, pass credentials with `--bearer-token TOKEN` (or `SHIFTS_BEARER_TOKEN`), `--cookie '_oauth2_proxy=...'` (or `SHIFTS_COOKIE`) or `--header 'Name: value'` (repeatable). Instead you can paste a request copied in the browser dev tools (Network tab, right click, "Copy as cURL") into a file and pass it with `--curl-file FILE` (`-` reads stdin, e.g. with a here-document): its `Authorization`, `Cookie` and `X-*` headers are used, the flags above win. See `scripts/proxy_auth.py` and the README section "Behind oauth2-proxy".

## Scenarios

| Name | Content |
|------|---------|
| `summer-festival` | Two-day volunteer festival made for trying the coordination (switched on, day boundary 04:00, attendance by participants, default target 6 h). 8 types, 63 shifts, 160 sign-ups, 20 program items (stage acts for Stage Crew and Stage Tech, workshops for the Workshop Tent), one locked shift, five shifts with links (three with DE/EN labels, one with a long label, one with "&"). Required select field "Experience" (New / Experienced / Pro; the option order is the level) is the experience field; 34 of 36 people with a record have a level, everyone else shows "Experience missing". **Bar** (1x Experienced; 2x on Sat 18:00 as per-shift override) and **Stage Tech** (popular, 1x Experienced) need experience. Load factors: Cleanup 2, Bar 1.5, Stage Tech 1.2. Bar shifts are overbooked (10 wishes for 4 places). Targets: Emma 600, Jonas 480, Hannah 240, Tariq 120 min. Absent: Mike/Tom/Yusuf leave Sat 18:00, Omar/Zoe arrive Sun 08:00, Elif/Ravi Sun 08:00-18:00, Lena/Rosa/Sven/Tilda/Uwe leave Sun 12:00. |
| `coordination-lab` | One-day plan for the coordination lab (1 day, 7 shifts, 18 sign-ups). Bar A and Bar B run at the same time, so Anna and Cem have two wishes there. Stage Tech 12:00 is very popular (5 wishes for 2 places, automatic level 2) and overlaps both Bars. Ben has overlapping wishes in Bar C and Stage Tech 16:00. Bar C has Dora assigned. The required field "Experience" (New/Experienced/Pro) is set for six of the eleven people (Anna, Ben, Cem, Dora, Eli, Gus); the others have no record and show "Experience missing". Bars need one experienced person. |
| `handover` | One day, three types, for the drawing of short overlaps: handovers of 15 and 20 minutes, a chain, a locked and an empty shift, one person in both shifts of a handover (no warning), and a 45 minute overlap that stays in two lanes. |
| `program` | Two days (day boundary 04:00) made for checking the program UI: 6 types, 29 program items, some with links and link labels. Cases below. |

## Adding a scenario

Copy a file in `definitions/`. All days are offsets from the plan start (`0` = first day), `weekday` (0 = Monday) picks the default start. In the plan title and description `{{year}}`, `{{dates_de}}` and `{{dates_en}}` are replaced by the real dates. The `plan` block may have an optional `links` array (max 8 entries, each `{"label_de", "label_en", "url"}`; `url` may use http, https, mailto or tel); without it the plan gets no links. Person fields are referenced by their index in `fields`.

Optional keys: a shift may have `assigned` (names from its participants that get status "assigned") and the overrides `load_factor`, `popularity`, `exp_needs`. `exp_needs` (also on types) is a list of `{"level", "count"}`: at least `count` people with that level or higher, each person counting once. A shift may have a link: `link_url` (http/https) with optional `link_label_de` and `link_label_en` (both or neither, max 60 characters each). The choice field value of a person and `level` in `exp_needs` are option indices (0 = lowest level). `coordination` holds the plan's coordination settings, the field with `"experience": true` becomes the experience field. People need no record: without one they have no field values.

The optional top-level `program` array holds program items: `day`, `time`, `duration` (minutes), `title_de`, `title_en`, `description_de`, `description_en` (Markdown, may be empty), `link_url` (may be empty), optionally `link_label_de` and `link_label_en` (button labels, both or neither, max 60 characters each, only with a `link_url`) and `types`, the English titles of the linked shift types (at most 500 items).

Not part of a scenario: shift type passwords.

## Test cases in `summer-festival`

Times are for the default start (Sat/Sun), look at the coordination page, tab Distribute.

| Case | Where | What to see |
|------|-------|-------------|
| Bottleneck "needed elsewhere" | Sat 22:00 Bar vs. Sat 22:00 Stage Tech | Lena is assigned to the Bar, so its need is met. **Jonas** is the only experienced person who is free for Stage Tech, so in the Bar he carries the hint "needed in Stage Tech". |
| Auto-distribute, smaller pool | Sun 18:00 Bar vs. Sun 20:00 Stage Tech | Both need one experienced person, **Omar** wants both. Zoe could do the Bar only (she works Sun 22:00), so auto-distribute gives Omar to Stage Tech and Zoe to the Bar. Elif and Ravi are away at that time. |
| Plenty of experienced people | Sun 14:00 Bar and Stage Tech | Five experienced people free (Elif, Jonas, Omar, Ravi, Zoe), no hint. |
| Need already met | Sat 14:00 Stage Tech (Sven assigned), Sat 22:00 Bar (Lena assigned) | No experience warning. |
| Overlapping wishes | Jonas (Bar and Stage Tech Sat 22:00), Omar (Bar Sun 18:00, Stage Tech Sun 20:00) | Wishes that overlap in time. |
| Absence | people view: Mike, Tom, Yusuf, Omar, Zoe, Elif, Ravi, Lena, Rosa, Sven, Tilda, Uwe | Unavailable bars/columns. |
| Across the day boundary | Sat 22:00 Bar/Stage Tech (past midnight), Sun 02:00-05:00 Stage Tech (over 04:00) | Timeline across midnight and across the logical day change. |
| Missing field | people tab: Emma, Tariq | "Experience missing" (the field is required, no value stored). |
| Not leveled | people without a record, e.g. everyone not listed above | Level "no information". |

## Test cases in `program`

Day 1 is the plan start. Item counts are for shifts of Main Stage Crew.

| Case | Where | What to see |
|------|-------|-------------|
| 0, 1, 3, 5, 8 items in a shift | Day 1 08:00, 10:00, 12:00, 15:00, 18:00 | Shift popovers with no, few and many items. |
| Short items (5-15 min) | Day 1 12:00 Opening, 15:00 announcement, 16:00 Changeover and group photo | Narrow blocks. |
| Very long item | Day 1 09:00-21:00 Exhibition (Info Desk) | Spans several shifts. |
| Overlapping items on one type | Day 1 18:15-23:00 Main Stage Crew; 11:00/11:30 Workshops | Parallel items. |
| Several types | Opening, Headliner, DJ set, Closing concert | One item in several columns. |
| Across midnight | Day 1 23:30-00:45 DJ set | |
| Partly covered | Day 1 11:00 Morning pint (Bar from 12:00), 17:00 Screen printing (Workshops until 18:00) | |
| Linked type, no shift | Day 1 20:00 light painting (Workshops), Day 2 12:30 Sunday Choir | |
| No type | Face painting, group photo, brunch speech | |
| Empty stretch | Day 2 11:00-16:00 has no shift; Sunday Choir and the brunch speech lie in it | |
| Long texts | 16:15 panel (title), 22:00 Headliner and Exhibition (Markdown), Info Desk (type name) | Wrapping and truncation. |
| Without items | type Cleanup; several shifts on day 2 | Nothing extra shown. |
