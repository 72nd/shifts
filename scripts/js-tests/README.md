# JS tests

Node tests for the browser helpers in `internal/web/static/js/datetime.js`, using only the built-in `node:test` and `node:assert/strict` (no npm). Run from the repo root with Node 22 or newer: `node --test scripts/js-tests/`. The results must not depend on the time zone, so also run `for tz in UTC Europe/Berlin America/Los_Angeles Pacific/Auckland; do TZ=$tz node --test scripts/js-tests/ || break; done`.
