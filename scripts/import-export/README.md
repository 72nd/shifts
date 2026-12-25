# Import a JSON export

Creates a **new** plan on a running instance from a JSON export (`GET /api/plans/{token}/export?format=json`, or the export in the admin UI). Python 3 only, no packages. The original plan is not touched.

```
./import.py export.json
./import.py export.json --host http://127.0.0.1:8080
./import.py export.json --shift-days 14     # move all dates, e.g. to reuse a past plan
./import.py export.json --dry-run           # send nothing
```

It prints the plan URL and the admin password.

## Instance behind a login proxy

If the instance sits behind oauth2-proxy, pass credentials with `--bearer-token TOKEN` (or `SHIFTS_BEARER_TOKEN`), `--cookie '_oauth2_proxy=...'` (or `SHIFTS_COOKIE`) or `--header 'Name: value'` (repeatable). Instead you can paste a request copied in the browser dev tools (Network tab, right click, "Copy as cURL") into a file and pass it with `--curl-file FILE` (`-` reads stdin, e.g. with a here-document): its `Authorization`, `Cookie` and `X-*` headers are used, the flags above win. See `scripts/proxy_auth.py` and the README section "Behind oauth2-proxy".

## What is carried over

Plan texts and settings (day boundary, time zone, collaborative mode, attendance and coordination limits), plan links, program items with their shift types, person fields (with the experience field and the experience levels of shift types and shifts), person records (attendance, target, field values), shift types (incl. load factor, popularity, experience count), shifts (incl. lock, per-shift overrides and links) and sign-ups with their status (signed up / assigned / declined).

## What is lost (not part of the export)

Shift type passwords and coordination drafts. Exports made before the person data were added have no `fields` and `people`; importing them drops the experience needs. Exports with the former single pair `exp_min_count`/`exp_min_level` are converted.
