Everything the web interface does is also available as a JSON API under `/api`. This page lists all endpoints. The exact fields of every request and response are defined by the structs in `internal/model` (field comments and `json` tags).

## Basics

- **Base path:** `/api`. Requests and responses are JSON (`Content-Type: application/json`) unless noted.
- **Plan token:** `{token}` is the non-guessable token from the plan URL.
- **Admin endpoints** need the admin password in the header `X-Admin-Token`. The password is returned once when the plan is created. `POST /plans/{token}/verify-admin` checks a password.
- **Dates and times** are floating local event time without offset: dates as `YYYY-MM-DD`, date and time as `YYYY-MM-DDTHH:MM[:SS]`.
- **Errors** return a plain-text message with the HTTP status: 400 invalid input, 401 missing or wrong admin token, 404 unknown plan or object, 409 conflict (for example a full shift), 429 rate limit, 500 server error.
- **Limits:** request bodies are capped at 4 MB. Batch requests take up to 100 items, coordination requests up to 2000 operations. Plan creation and sign-ups are rate limited per client address.
- **CORS** headers are only sent if `cors_allow_origin` is set in `config.toml`.

## Plans

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans` | open | Create a plan. Returns token, URL and admin password. |
| `GET /plans/{token}` | open | Plan details. |
| `PUT /plans/{token}` | admin | Update the plan (titles, description, dates, languages, coordination settings). |
| `DELETE /plans/{token}` | admin | Delete the plan with all its data. |
| `POST /plans/{token}/verify-admin` | open | Check the admin password. Body `{"password": "..."}`, returns `{"token": "..."}`. |
| `GET /plans/{token}/stats` | open | Statistics (overview, helpers, types, days). Meant for API clients; the web UI computes its own. |
| `GET /plans/{token}/export` | admin | Export as JSON, CSV or text list of open shifts, see below. |
| `GET /plans/{token}/personal?name=` | open | The export structure reduced to one person (by nickname, case-insensitive): only that person's shifts and entry. |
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

### Export

`GET /plans/{token}/export` takes these query parameters, all optional:

- `format`: `json` (default), `csv` or `vacancies` (text list of open shifts). PDFs are built in the browser from the JSON export.
- `day`: comma-separated days (`YYYY-MM-DD`), any of them.
- `status`: comma-separated, any of `empty`, `critical`, `not_full`, `full`, `overbooked`.
- `type_ids`: comma-separated shift type IDs.
- `search`: search text.

### Live updates

`GET /plans/{token}/events` is a Server-Sent Events stream (404 if realtime is disabled). Events:

- `hello`: `{instance, rev, viewers}`, sent first.
- `change`: `{rev, scope, viewers}`. `scope` is `participants`, `shifts`, `types`, `plan` or `deleted`. Clients reload the affected data.
- `presence`: `{viewers}`.

## Shift types

| Method and path | Auth | Description |
|---|---|---|
| `GET /plans/{token}/types` | open | All types of the plan including their shifts. |
| `POST /plans/{token}/types` | admin | Create a type. |
| `PUT /plans/{token}/types/{typeId}` | admin | Update a type. |
| `DELETE /plans/{token}/types/{typeId}` | admin | Delete a type and all its shifts. |
| `PUT /plans/{token}/types/order` | admin | Set the display order of the types. |

## Shifts

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans/{token}/shifts` | admin | Create a shift. |
| `PUT /plans/{token}/shifts/{shiftId}` | admin | Update a shift. |
| `DELETE /plans/{token}/shifts/{shiftId}` | admin | Delete a shift and its participants. |
| `POST /plans/{token}/shifts/{shiftId}/lock` | admin | Lock a shift: only admins can then add or remove participants. |
| `POST /plans/{token}/shifts/{shiftId}/unlock` | admin | Unlock a shift. |
| `POST /plans/{token}/shifts/batch` | admin | Create up to 100 shifts in one transaction. Body `{"shifts": [...]}`. |
| `PUT /plans/{token}/shifts/batch` | admin | Update up to 100 shifts. Items carry the shift `id` and only the fields to change. |
| `DELETE /plans/{token}/shifts/batch` | admin | Delete up to 100 shifts. Body `{"shift_ids": [...]}`. |

Batch requests are validated completely first and applied all or nothing.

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

`duration` is in minutes, `required` is the number of places (`-1` = unlimited).

### Batch update

`PUT /plans/{token}/shifts/batch` changes only the fields that are present, so one request can touch different fields of different shifts. Every item needs the shift `id` and at least one more field. Fields: `type_id`, `start_time`, `duration`, `required`, `comment_de`, `comment_en`. To clear a comment set it to `""`.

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

The response lists the updated IDs and, if something failed, the failed items:

```json
{
  "updated": [1, 2],
  "failed": [{"index": 2, "error": "shift not found in this plan", "code": "not_found"}]
}
```

Error codes of failed items: `invalid_input`, `invalid_type_id`, `invalid_required`, `not_found`, `db_error`. Batch create and delete answer in the same style (`created` with the new shifts, `deleted` with the IDs).

## Participants

| Method and path | Auth | Description |
|---|---|---|
| `POST /plans/{token}/shifts/{shiftId}/participants` | open (admin if locked) | Sign up. Body `{"name": "Anna"}`, optionally with `person` details. 409 if the shift is full, the name is taken or the person was declined. |
| `DELETE /plans/{token}/shifts/{shiftId}/participants/{participantId}` | open (admin if locked) | Remove a participant. |

## Coordination

Used by the coordination page. All endpoints need the admin token.

| Method and path | Description |
|---|---|
| `POST /plans/{token}/coordination/apply` | Apply up to 2000 operations in one transaction (all or nothing). Optionally lock shifts afterwards. |
| `GET /plans/{token}/coordination/drafts` | List the saved variants (without operations). |
| `POST /plans/{token}/coordination/drafts` | Save a variant (name 1 to 80 characters, up to 2000 operations, at most 50 per plan). |
| `GET /plans/{token}/coordination/drafts/{id}` | A variant with its operations. |
| `PUT /plans/{token}/coordination/drafts/{id}` | Replace name and operations. With `applied: true` the variant is only marked as applied. Last write wins. |
| `DELETE /plans/{token}/coordination/drafts/{id}` | Delete a variant. |

An operation sets the status of one person in one shift: `status` is `signed_up`, `assigned`, `declined` or `remove`. A missing participation is created (except for `remove`). There is no capacity check.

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
| `POST /plans/{token}/people/import` | admin | Create people from a list of names (max 500). Existing names are skipped. |
| `POST /plans/{token}/people/rename` | admin | Rename a person in all participations. If the target name exists: 409, or with `merge: true` the data are combined. |
| `DELETE /plans/{token}/people/{key}` | admin | Delete only the stored person data, never participations. |
| `GET /plans/{token}/people/lookup?name=` | open | The details a person entered themselves. Values of admin fields are never returned. |

### Person fields

Custom fields (choice, number, boolean or text) for the people of a plan. Admin token required.

| Method and path | Description |
|---|---|
| `POST /plans/{token}/fields` | Create a field. |
| `PUT /plans/{token}/fields/{fieldId}` | Update labels, options, editor and required flag. The kind cannot be changed. |
| `DELETE /plans/{token}/fields/{fieldId}` | Delete a field. If it was the experience field, the experience settings are cleared. |
| `PUT /plans/{token}/fields/order` | Set the display order. |
