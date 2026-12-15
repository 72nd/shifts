#!/bin/sh
# Takes a screenshot of the running app (dev tool for humans and agents, needs go, python3, node >= 22 and Google Chrome or Chromium).
# It builds the current sources, starts a throwaway instance (own port, own temporary DB, own config; your config.toml and data/ stay untouched),
# creates a test plan with scripts/scenarios/scenario.py, drives headless Chrome via shot.mjs and stops everything again.
# Chrome cannot start inside the agent sandbox, so a human runs this in a normal terminal (agents write a batch file and hand over the command).
# Usage: scripts/screenshot/shot.sh [options] OUT.png     (options: scripts/screenshot/shot.sh --help)
#        scripts/screenshot/shot.sh [--scenario NAME] [--start DATE] --batch FILE    (several shots on one plan, format: see batch.mjs)
set -e
here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)

scenario=summer-festival
start=
host=
batch=
for arg in "$@"; do [ "$arg" = "--help" ] && exec node "$here/shot.mjs" --help; done

# Options for the setup are handled here, all others go to shot.mjs.
pass=
while [ $# -gt 0 ]; do
  case "$1" in
    --scenario) scenario=$2; shift 2 ;;
    --start) start=$2; shift 2 ;;
    --host) host=$2; shift 2 ;;
    --batch) batch=$2; shift 2 ;;
    *) pass="$pass
$1"; shift ;;
  esac
done

work=$(mktemp -d "${TMPDIR:-/tmp}/shot.XXXXXX")
server_pid=
cleanup() {
  if [ -n "$server_pid" ]; then
    kill "$server_pid" 2>/dev/null || true
    wait "$server_pid" 2>/dev/null || true
  fi
  rm -rf "$work"
}
trap cleanup EXIT

if [ -z "$host" ]; then
  port=$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1])')
  host="http://127.0.0.1:$port"
  (cd "$root" && CGO_ENABLED=1 go build -o "$work/shifts" ./cmd/shifts)
  cat > "$work/config.toml" <<TOML
host = "127.0.0.1"
port = $port
db_path = "$work/shifts.db"
log_level = "warn"
metrics_enabled = false
plans_per_hour = 0
joins_per_minute = 0
TOML
  "$work/shifts" -config "$work/config.toml" > "$work/server.log" 2>&1 &
  server_pid=$!
  i=0
  until curl -fs "$host/" > /dev/null 2>&1; do
    i=$((i + 1))
    if [ $i -gt 100 ] || ! kill -0 "$server_pid" 2>/dev/null; then
      echo "server did not start:" >&2; cat "$work/server.log" >&2; exit 1
    fi
    sleep 0.1
  done
fi

if [ -n "$start" ]; then
  created=$("$root/scripts/scenarios/scenario.py" "$scenario" --host "$host" --start "$start")
else
  created=$("$root/scripts/scenarios/scenario.py" "$scenario" --host "$host")
fi
plan=$(echo "$created" | sed -n 's/^Plan: *//p')
password=$(echo "$created" | sed -n 's/^Password: *//p')

if [ -n "$batch" ]; then
  node "$here/batch.mjs" "$batch" --host "$host" --plan "$plan" --password "$password"
else
  # Word splitting on newlines only, so that option values may contain spaces.
  IFS='
'
  # shellcheck disable=SC2086
  node "$here/shot.mjs" --host "$host" --plan "$plan" --password "$password" $pass
fi
