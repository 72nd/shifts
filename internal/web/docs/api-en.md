Everything the web interface does is also available as a JSON API under `/api`. This page lists all endpoints. The exact fields of every request and response are defined by the structs in `internal/model` (field comments and `json` tags).

## Basics

- **Base path:** `/api`. Requests and responses are JSON (`Content-Type: application/json`) unless noted.
- **Plan token:** `{token}` is the non-guessable token from the plan URL.
- **Admin endpoints** need the admin password in the header `X-Admin-Token`. The password is returned once when the plan is created. `POST /plans/{token}/verify-admin` checks a password.
- **Dates and times** are floating local event time without offset: dates as `YYYY-MM-DD`, date and time as `YYYY-MM-DDTHH:MM[:SS]`.
- **Errors** return a plain-text message with the HTTP status: 400 invalid input, 401 missing or wrong admin token, 403 shift locked (admin needed), 404 unknown plan or object, 409 conflict (for example a full shift), 429 rate limit, 500 server error.
- **Limits:** request bodies are capped at 4 MiB, and data after the JSON value is rejected (400). Batch requests take up to 100 items (program: 500), coordination requests up to 2000 operations.
- **Rate limits** answer 429. They count per client address (see `client_ip_header` in `config.toml`; behind a reverse proxy without it all visitors share one address):
  - `POST /plans`: `plans_per_hour` (default 30).
  - Sign-ups: `joins_per_minute` (default 120).
  - Wrong admin passwords: 10 per minute per client address and plan, 100 per minute for the plan as a whole. This applies to every endpoint that checks the admin token, also when the header is sent to an open endpoint. While blocked, even the right password gets 429.
  - A limit set to `0` is off (not for wrong passwords).
- **CORS** headers are only sent if `cors_allow_origin` is set in `config.toml`.
- **Text input** is stripped of HTML. Maximum lengths (bytes after sanitising): titles 150, descriptions 5000, locations 200, shift comments 2000, link URLs 2048, link labels 60. A shift lasts at most 44640 minutes (31 days) and needs at most 10000 people (`required`). Longer values are answered with 400. Descriptions and comments may use Markdown; links keep only `http`, `https`, `mailto`, `tel` and relative targets.

## Plans

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans` | open | Create a plan. Returns token, URL and admin password. 429 beyond `plans_per_hour`. |
| `GET /plans/{token}` | open | Plan details, including `links`. |
| `PUT /plans/{token}` | admin | Update the plan (titles, description, links, dates, languages, coordination settings). |
| `DELETE /plans/{token}` | admin | Delete the plan with all its data. |
| `POST /plans/{token}/verify-admin` | open | Check the admin password. Body `{"password": "..."}`, returns `{"token": "..."}`. |
| `GET /plans/{token}/stats` | open | Statistics (overview, helpers, types, days). Meant for API clients; the web UI computes its own. |
| `GET /plans/{token}/export` | admin | Export as JSON, CSV or text list of open shifts, see below. |
| `GET /plans/{token}/activity` | admin | Activity log, only behind an auth proxy (otherwise 404), see below. |
| `GET /plans/{token}/personal?name=` | open | The export structure reduced to one person: only that person's shifts and entry, plus the whole `program`. The nickname is matched as a normalised name (see Participants). |
| `GET /plans/{token}/events` | open | Server-Sent Events stream with live changes, see below. |

Example, create a plan:

```sh
curl -X POST https://example.org/api/plans -H 'Content-Type: application/json' -d '{
  "title_en": "Summer Festival",
  "description_en": "Helpers wanted",
  "start_date": "2026-07-03",
  "end_date": "2026-07-05",
  "is_multilingual": false,
  "day_boundary_time": "00:00",
  "collaborative_mode": true
}'
```

`PUT /plans/{token}` also takes `show_handovers` (boolean, default `true`, missing or `null` leaves it unchanged): whether the web UI draws short handovers (at most 20 minutes) one after the other in timetable and timeline. Plan responses always contain it.

### Event links

`POST /plans` and `PUT /plans/{token}` take an optional `links` array, and plan responses and the JSON export (`plan.links`) always contain it. In `PUT`, a missing or `null` field leaves the links unchanged, an array replaces the whole list, `[]` removes all links. Rules:

- At most 8 links. The array order is the display order.
- `label_en` is required (it is the label of single-language plans); `label_de` is required when `is_multilingual` is true and ignored otherwise. Labels are plain text, at most 60 characters.
- `url` is at most 2048 characters, without spaces, and one of: an absolute `http` or `https` URL, `mailto:` plus an address (`mailto:orga@example.org`, optionally with `?subject=...`), or `tel:` plus 3 to 32 characters from `0-9 + - . ( )` (`+` only at the start). Anything else is rejected with 400. Participants see only the label.

```sh
curl -X PUT https://example.org/api/plans/TOKEN -H 'X-Admin-Token: …' -H 'Content-Type: application/json' -d '{
  "title_en": "Summer Festival", "start_date": "2026-07-03", "end_date": "2026-07-05",
  "is_multilingual": false, "day_boundary_time": "00:00", "collaborative_mode": true,
  "links": [
    {"label_en": "Site map", "url": "https://example.org/map"},
    {"label_en": "Emergency hotline", "url": "tel:+4930123456"}
  ]
}'
```

### Export

### Activity log

`GET /plans/{token}/activity` (admin) lists who did what, newest first. It exists only when the app runs behind an auth proxy (`auth_proxy_enabled`); without one the endpoint answers 404 and nothing is recorded. Recorded are sign-ups, removals, assignments and declines of the coordination, locking and unlocking, coordination runs, deleted shifts and time changes of shifts. A time change (`shift_time`) is recorded for both ways of updating a shift (single and batch `PUT`), one entry per shift and only when the start or the duration really changed; it carries `old_start`, `old_duration`, `new_start` and `new_duration` (times as in a shift, durations in minutes), and `shift_start` is the new start. The actor is the user name the proxy delivered (empty if it delivered none). Entries are deleted after `auth_proxy_activity_days` days (0 = with the plan).

Query parameters, all optional: `shift` (ID, only this shift; the single changes of a coordination run are then listed as normal entries), `kind` (`signups`, `removals`, `decisions`, `locks`, `coordination`, `edits` for deleted shifts and time changes), `q` (search in person and user name), `others=1` (hide changes the user made for themselves), `before` (entry ID, returns older entries) and `limit` (default 50, at most 200).

Response: `{"entries": [...], "next_before": 123 | null, "recorded_since": "<instant>" | null}`. Pass `next_before` as `before` to load the next page. An entry has `id`, `at` (instant, UTC), `actor`, `actor_short` (e-mail address cut at the `@`), `as_admin` (done with the admin password), `action`, `shift_id`, `shift_title_de`, `shift_title_en`, `shift_start` (snapshot, the shift may be deleted: `shift_deleted`), `name` (the person concerned), `self`, and for a coordination run `count` and `children`.

Admin responses of `GET /plans/{token}/types` carry `added_by` on a participant when somebody else signed that person up (behind an auth proxy only). Participants never receive actor names, neither in the plan data nor in live updates or exports.

`GET /plans/{token}/export` takes these query parameters, all optional:

- `format`: `json` (default), `csv` or `vacancies` (text list of open shifts). PDFs are built in the browser from the JSON export. In the CSV, a text cell that starts with `=`, `+`, `-` or `@` (or a tab or carriage return) gets a leading `'`, so spreadsheet programs do not run it as a formula.
- `day`: comma-separated days (`YYYY-MM-DD`), any of them.
- `status`: comma-separated, any of `empty`, `critical`, `not_full`, `full`, `overbooked`.
- `type_ids`: comma-separated shift type IDs.
- `search`: search text.

The JSON export of the whole plan (without `day`, `status`, `type_ids` and `search`) also contains `fields` (the person fields with their option IDs) and `people` (the stored person records: attendance, target, field values). `scripts/import-export/import.py` uses them to move a plan to another instance. The personal plan never contains them.

### Live updates

`GET /plans/{token}/events` is a Server-Sent Events stream (404 if realtime is disabled). Events:

- `hello`: `{instance, rev, viewers}`, sent first.
- `change`: `{rev, scope, viewers}`. `scope` is `participants`, `shifts`, `types`, `program`, `plan` or `deleted`. Clients reload the affected data. Changes in quick succession arrive as one event: `program` together with another scope is sent as `plan`, so a client must also reload the program on `plan`.
- `presence`: `{viewers}`.

## Shift types

| Method and path | Auth | Description |
|---|---|---|
| `GET /plans/{token}/types` | open | All types of the plan including their shifts. |
| `POST /plans/{token}/types` | admin | Create a type. |
| `PUT /plans/{token}/types/{typeId}` | admin | Update a type. |
| `DELETE /plans/{token}/types/{typeId}` | admin | Delete a type and all its shifts. |
| `PUT /plans/{token}/types/order` | admin | Set the display order of the types. |

Types and shifts take `exp_needs`, the experienced people a shift needs: a list of `{"level", "count"}`, at most one entry per level. `level` is an option ID of the plan's experience field, `count` the number of people with that level or a higher one. Each person covers only one need, so `[{"level": HIGH, "count": 1}, {"level": MID, "count": 1}]` asks for two people.

- Types: the list applies to all their shifts, entries with `count` 0 are dropped. On update an omitted `exp_needs` stays unchanged and `[]` removes all needs.
- Shifts: the list overrides the type per level (`count` 0 = none of this level), levels that are not listed stay as the type. `null`, omitted or `[]` = as the type. The counts together must not exceed `required`.

## Shifts

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans/{token}/shifts` | admin | Create a shift. |
| `PUT /plans/{token}/shifts/{shiftId}` | admin | Update a shift. |
| `DELETE /plans/{token}/shifts/{shiftId}` | admin | Delete a shift and its participants. |
| `POST /plans/{token}/shifts/{shiftId}/lock` | admin | Lock a shift: only admins can then add or remove participants. |
| `POST /plans/{token}/shifts/{shiftId}/unlock` | admin | Unlock a shift. |
| `POST /plans/{token}/shifts/batch` | admin | Create up to 100 shifts in one transaction. Body `{"shifts": [...]}`. Items take the same fields as `POST /plans/{token}/shifts`, including the overrides `load_factor`, `popularity` and `exp_needs`. |
| `PUT /plans/{token}/shifts/batch` | admin | Update up to 100 shifts. Items carry the shift `id` and only the fields to change. |
| `DELETE /plans/{token}/shifts/batch` | admin | Delete up to 100 shifts. Body `{"shift_ids": [...]}`. |

Batch requests are validated completely first and applied all or nothing. If an item of a batch update or delete fails (for example an unknown shift or one of another plan), nothing is changed, `updated` or `deleted` is empty and `failed` lists the items. The exception is the batch sign-up (see Participants), whose items are independent.

Example, create a shift:

```sh
curl -X POST https://example.org/api/plans/TOKEN/shifts \
  -H 'Content-Type: application/json' -H 'X-Admin-Token: PASSWORD' -d '{
  "type_id": 1,
  "start_time": "2026-07-03T09:00:00",
  "duration": 120,
  "required": 3
}'
```

`duration` is in minutes, `required` is the number of places (`-1` = unlimited, `0` = placeholder). A placeholder accepts no sign-ups (409), also not in collaborative mode or from the admin, and is left out of the statistics. `required` must be given when creating or replacing a shift.

Optional link fields (create and update, default `""`): `link_url` is an `http` or `https` URL (at most 2048 characters); `link_label_de` and `link_label_en` are the button labels (at most 60 characters each). A label needs a `link_url`, and the two labels are a pair: both are filled or both are empty. A monolingual plan uses only `link_label_en`. Without a label the button reads "Link öffnen" (German) or "Open link" (English). Participants see the button, which opens the URL in a new tab. Responses carry the three fields as well.

```sh
curl -X POST https://example.org/api/plans/TOKEN/shifts \
  -H 'Content-Type: application/json' -H 'X-Admin-Token: PASSWORD' -d '{
  "type_id": 1,
  "start_time": "2026-07-03T09:00:00",
  "duration": 120,
  "required": 3,
  "link_url": "https://example.org/workshop",
  "link_label_de": "Workshop-Details",
  "link_label_en": "Workshop details"
}'
```

### Batch update

`PUT /plans/{token}/shifts/batch` changes only the fields that are present, so one request can touch different fields of different shifts. Every item needs the shift `id` and at least one more field. Fields: `type_id`, `start_time`, `duration`, `required`, `comment_de`, `comment_en`, `link_url`, `link_label_de`, `link_label_en`. To clear a comment or a link field set it to `""`. The rules for labels (a pair, and only with a `link_url`) apply to the batch as well.

```sh
curl -X PUT https://example.org/api/plans/TOKEN/shifts/batch \
  -H 'Content-Type: application/json' -H 'X-Admin-Token: PASSWORD' -d '{
  "shifts": [
    {"id": 1, "duration": 120},
    {"id": 2, "type_id": 3},
    {"id": 3, "required": -1, "comment_de": ""},
    {"id": 4, "start_time": "2026-07-04T10:00:00", "duration": 90}
  ]
}'
```

A new `required` is checked against the stored shift like in the single update: it must not be lower than the sum of the shift's own `exp_needs`, and it cannot be `0` while the shift has participants (declined participations do not count). Such a request is rejected as a whole with status 400 and the message of the first error.

The response lists the updated IDs. If something failed, nothing was saved and it lists the failed items:

```json
{
  "updated": [],
  "failed": [{"index": 2, "error": "shift not found in this plan", "code": "not_found"}]
}
```

Error codes of failed items: `invalid_input`, `invalid_type_id`, `invalid_required`, `not_found`, `db_error`. Batch create and delete answer in the same style (`created` with the new shifts, `deleted` with the IDs).

## Program

Program items are things that happen at the event, such as talks or acts. An item is linked to shift types (none, one or several); it belongs to a shift if the shift's type is linked and their times overlap.

| Method and path | Auth | Description |
|---|---|---|
| `GET /plans/{token}/program` | open | All program items of the plan, ordered by start time. |
| `POST /plans/{token}/program` | admin | Create one item. |
| `PUT /plans/{token}/program/{itemId}` | admin | Replace one item. A missing `type_ids` leaves the linked types. |
| `DELETE /plans/{token}/program/{itemId}` | admin | Delete one item. |
| `POST /plans/{token}/program/batch` | admin | Create up to 500 items. Body `{"items": [...]}`, returns `{"created": [...]}` in the order sent. |
| `PUT /plans/{token}/program/batch` | admin | Change up to 500 items. Items carry the `id` and only the fields to change, returns `{"updated": [...]}`. |
| `DELETE /plans/{token}/program/batch` | admin | Delete up to 500 items. Body `{"ids": [...]}`, returns `{"deleted": [...]}`. |

Fields: `start_time`, `duration` (minutes), `title_en`, `title_de` (required in multilingual plans, ignored otherwise), optional `description_de`, `description_en` (Markdown), `link_url` (`http` or `https`), optional `link_label_de` and `link_label_en` (button label of the link, at most 60 characters; empty shows "Link öffnen" or "Open link"), an optional second link in `link2_url`, `link2_label_de` and `link2_label_en` (same rules; with two links, an empty label shows "Link 1" or "Link 2"), optional `external_id` and `type_ids`. `external_id` is the ID of the item in the system it comes from (at most 200 characters). It is unique in the plan (a second use answers 409), so a sync can fetch the program, match by it and update instead of creating duplicates. Replacing an item without `external_id` keeps it, `""` removes it. Use an ID that stays the same across releases of the source. The start must lie within the plan period like the start of a shift. Titles and link labels are plain text. A label needs a `link_url`, and in a multilingual plan the two labels are filled together or not at all; a monolingual plan uses only `link_label_en`. Batches are all or nothing: an invalid item answers 400, an unknown item or shift type 404, and the message names the position (`items[3]`). The admin export contains the items as `program`. Deleting a shift type keeps its items without that link.

```sh
curl -X POST https://example.org/api/plans/TOKEN/program/batch \
  -H 'Content-Type: application/json' -H 'X-Admin-Token: PASSWORD' -d '{
  "items": [
    {"title_en": "Opening", "external_id": "hub-7f3a", "start_time": "2026-07-03T10:00:00", "duration": 30, "type_ids": [1]},
    {"title_en": "Headliner", "start_time": "2026-07-03T21:00:00", "duration": 90, "type_ids": [1, 4]}
  ]
}'
```

## Participants

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans/{token}/shifts/{shiftId}/participants` | open (admin if locked) | Sign up. Body `{"name": "Anna"}`, optionally with `person` details. 409 if the shift is full, the name is taken or the person was declined. 403 if the shift is locked, also when it was locked a moment before saving. 429 beyond `joins_per_minute`. |
| `DELETE /plans/{token}/shifts/{shiftId}/participants/{participantId}` | open (admin if locked) | Remove a participant. 403 if the shift is locked. |
| `POST /plans/{token}/participants/batch` | admin | Sign up to 100 people in one request. Body `{"participants": [{"shift_id": 42, "name": "Anna"}, ...]}`. |

### Batch sign-up

The request is validated as a whole (names as above, `shift_id` at least 1, 1 to 100 items), otherwise it answers 400 and nothing is added. After that the items are independent: each one is applied on its own, locked shifts are open to the admin, capacity and duplicate names are checked like for a single sign-up, and no `person` details can be sent. Items are processed in order.

```json
{
  "added": [{"index": 0, "shift_id": 42, "participant": {"id": 7, "name": "Anna", "status": "signed_up", "added_by_admin": false, "created_at": "2026-07-01T10:00:00Z"}}],
  "failed": [{"index": 1, "error": "shift is already full", "code": "shift_full"}]
}
```

`index` is the position in the request. Error codes of failed items: `not_found` (the shift is not in this plan), `shift_full`, `duplicate_name`, `participant_declined`, `db_error`.

Nicknames are normalised before use: Unicode NFC, trimmed, runs of blanks collapsed to one space. At most 20 characters. Control characters, line and paragraph separators, invisible or direction-changing characters (zero width space, bidi overrides, soft hyphen) are rejected with 400; the zero width joiner and non-joiner are allowed. Two names are the same person if their keys are equal: Unicode compatibility form (NFKC), invisible format characters removed (also the joiner and non-joiner, which are allowed in a name but ignored when comparing), blanks collapsed, case folded. So "Anna", "anna", " ANNA ", "ＡNNA" (full-width A) and "Anna" with a trailing joiner are one name: signing up twice or after a decline is answered with 409. Look-alike letters from other scripts (Cyrillic "а") are different names.

## Coordination

Used by the coordination page. All endpoints need the admin token. While the plan's `coordination_enabled` switch is off, `apply`, saving a variant (`POST`) and replacing a variant (`PUT`) answer 409 `coordination_disabled`; listing, reading and deleting variants keep working. Operations of a variant must name shifts of the plan, otherwise the request answers 400 `invalid_input`.

| Method and path | Description |
|---|---|
| `POST /plans/{token}/coordination/apply` | Apply up to 2000 operations in one transaction (all or nothing). Optionally lock shifts afterwards. |
| `GET /plans/{token}/coordination/drafts` | List the saved variants (without operations). |
| `POST /plans/{token}/coordination/drafts` | Save a variant (name 1 to 80 characters, up to 2000 operations, at most 50 per plan). |
| `GET /plans/{token}/coordination/drafts/{id}` | A variant with its operations. |
| `PUT /plans/{token}/coordination/drafts/{id}` | Replace name and operations. With `applied: true` the variant is only marked as applied. Last write wins. |
| `DELETE /plans/{token}/coordination/drafts/{id}` | Delete a variant. |

An operation sets the status of one person in one shift: `status` is `signed_up`, `assigned`, `declined` or `remove`. A missing participation is created (except for `remove`). There is no capacity check, but `signed_up` or `assigned` on a placeholder (`required` = 0) answers 409 and nothing is applied.

```json
{
  "ops": [
    {"shift_id": 42, "name": "Anna", "status": "assigned"},
    {"shift_id": 43, "name": "Ben", "status": "remove"}
  ],
  "lock": [42]
}
```

### People

| Method and path | Auth | Description |
|---|---|---|
| `GET /plans/{token}/people` | admin | Stored person data (attendance, target, person fields). People with only participations are not listed. |
| `PUT /plans/{token}/people` | admin | Create or completely replace the data of one person (by name). |
| `POST /plans/{token}/people/import` | admin | Import up to 500 people in one transaction. Either `{"names": [...]}` (existing names are skipped) or `{"people": [{"name", "values", "target_minutes", "prefers_long_days", "available_from", "available_until"}]}`, which also updates existing people: omitted properties stay, a `null` in `values` removes that value and `reset_target: true` removes the own target, so the plan default applies. Returns `created`, `updated`, `skipped`. |
| `POST /plans/{token}/people/delete` | admin | Delete the stored data of up to 500 people, body `{"names": [...]}`, all in one transaction. Names without stored data are ignored; participations stay. Returns `deleted`. |
| `POST /plans/{token}/people/rename` | admin | Rename a person in all participations. If the target name exists: 409, or with `merge: true` the data are combined. |
| `DELETE /plans/{token}/people/{key}` | admin | Delete only the stored person data, never participations. |
| `GET /plans/{token}/people/lookup?name=` | open | The details a person entered themselves, plus the values of admin fields with `visible_to_participants` (only while coordination is on). Other admin values are never returned. |

### Person fields

Custom fields (choice, number, boolean or text) for the people of a plan. Admin token required.

| Method and path | Description |
|---|---|
| `POST /plans/{token}/fields` | Create a field. |
| `PUT /plans/{token}/fields/{fieldId}` | Update labels, options, editor (`editable_by`), `visible_to_participants` (admin fields only) and required flag. The kind cannot be changed. |
| `DELETE /plans/{token}/fields/{fieldId}` | Delete a field. If it was the experience field, the experience settings are cleared. |
| `PUT /plans/{token}/fields/order` | Set the display order. |
