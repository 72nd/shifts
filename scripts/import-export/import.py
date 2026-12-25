#!/usr/bin/env python3
"""Import a JSON export (GET /api/plans/{token}/export?format=json) as a new plan on a running instance.

Usage:
    ./import.py export.json                          create a new plan from the file
    ./import.py export.json --host http://127.0.0.1:8080
    ./import.py export.json --shift-days 14          move the whole plan 14 days later
    ./import.py export.json --dry-run                send nothing, only count

Always creates a new plan (new token, new admin password); the old plan is not touched.
Needs only Python 3, no packages.

What is carried over: plan texts and settings (day boundary, time zone, collaborative mode,
attendance and coordination limits), plan links, person fields (incl. the experience field), person
records (attendance, target, field values), shift types (incl. coordination settings), shifts
(incl. lock and overrides) and sign-ups with their status.

What is not in the export and therefore lost: shift type passwords and coordination drafts.
An export made before person data was added has no "fields" and "people"; then the experience
needs are dropped, as there is no experience field to refer to.
"""

import argparse
import datetime
import json
import sys
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import proxy_auth  # noqa: E402  (scripts/proxy_auth.py)


class Api:
    """Minimal JSON client. In dry-run mode nothing is sent and ids are made up."""

    def __init__(self, host, dry_run, auth):
        self.host = host.rstrip("/")
        self.auth = auth
        self.dry_run = dry_run
        self.admin = ""
        self.requests = 0
        self._fake_id = 0

    def call(self, method, path, body=None, admin=False):
        self.requests += 1
        if self.dry_run:
            if method == "GET":
                return []
            self._fake_id += 1
            n = len((body or {}).get("shifts", []))
            return {"id": self._fake_id, "token": "DRYRUN", "password": "dry-run",
                    "created": [{"id": self._fake_id + i} for i in range(n)], "failed": [],
                    "added": [{} for _ in (body or {}).get("participants", [])]}
        headers = {"Content-Type": "application/json"}
        if admin:
            headers["X-Admin-Token"] = self.admin
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.host + path, data=data, headers=headers, method=method)
        try:
            with self.auth.open(req) as resp:
                raw = resp.read()
        except urllib.error.HTTPError as err:
            sys.exit(f"{method} {path} failed: HTTP {err.code} {err.read().decode(errors='replace').strip()}{self.auth.hint(err)}")
        except urllib.error.URLError as err:
            sys.exit(f"{method} {path} failed: {err.reason} (is the server running at {self.host}?)")
        return json.loads(raw) if raw.strip() else None


def shift_date(value, days):
    """Move a YYYY-MM-DD date or a YYYY-MM-DDTHH:MM:SS start time by whole days."""
    if not days:
        return value
    if "T" in value:
        moved = datetime.datetime.fromisoformat(value) + datetime.timedelta(days=days)
        return moved.strftime("%Y-%m-%dT%H:%M:%S")
    return str(datetime.date.fromisoformat(value) + datetime.timedelta(days=days))


def build(api, export, days):
    plan = export["plan"]
    start, end = shift_date(plan["start_date"], days), shift_date(plan["end_date"], days)
    texts = {k: plan[k] for k in ("title_de", "title_en", "description_de", "description_en")}
    texts = {k: v if v is not None else "" for k, v in texts.items()}

    created = api.call("POST", "/api/plans", {
        **texts, "start_date": start, "end_date": end,
        "is_multilingual": plan["is_multilingual"], "collaborative_mode": plan["collaborative_mode"],
        "day_boundary_time": plan["day_boundary_time"], "time_zone": plan["time_zone"],
        "links": plan.get("links") or [],
    })
    token, api.admin = created["token"], created["password"]
    base = f"/api/plans/{token}"

    # A new plan comes with a default shift type and example shifts; they would be duplicated.
    for t in api.call("GET", f"{base}/types") or []:
        api.call("DELETE", f"{base}/types/{t['id']}", admin=True)

    # Person fields. IDs of fields and options are new, so keep a map from old to new.
    field_ids, option_ids = {}, {}
    for f in sorted(export.get("fields") or [], key=lambda f: f["sort_order"]):
        new = api.call("POST", f"{base}/fields", {
            "label_de": f["label_de"], "label_en": f["label_en"], "kind": f["kind"],
            "options": [{"de": o["de"], "en": o["en"]} for o in f.get("options") or []],
            "editable_by": f["editable_by"], "required": f["required"],
            "visible_to_participants": f.get("visible_to_participants", False),
        }, admin=True) or {}
        field_ids[str(f["id"])] = new.get("id", f["id"])
        for old, o in zip(f.get("options") or [], new.get("options") or []):
            option_ids[old["id"]] = o["id"]
    experience = field_ids.get(str(plan.get("experience_field_id")))

    def level(value):
        """Map an experience option ID of the old plan; unknown or empty stays empty."""
        return option_ids.get(value) if value else None

    def needs(obj, shift_type=None):
        """Experience needs of a type, or of a shift (then shift_type is its type), with new option IDs.
        Older exports have one pair exp_min_count/exp_min_level instead of the list."""
        old = obj.get("exp_needs")
        if old is None:
            count, option = obj.get("exp_min_count"), obj.get("exp_min_level")
            if shift_type is not None and (count is not None or option):
                type_count, type_option = shift_type.get("exp_min_count"), shift_type.get("exp_min_level")
                count = type_count if count is None else count
                option = option or type_option
                old = [{"level": option, "count": count}]
                if type_count and type_option != option:
                    old.append({"level": type_option, "count": 0})
            else:
                old = [{"level": option, "count": count}] if count else []
        return [{"level": level(n["level"]), "count": n["count"]} for n in old if level(n["level"])]

    # Coordination settings
    if plan.get("coordination_enabled"):
        api.call("PUT", base, {
            **texts, "start_date": start, "end_date": end,
            "is_multilingual": plan["is_multilingual"], "collaborative_mode": plan["collaborative_mode"],
            "day_boundary_time": plan["day_boundary_time"],
            "coordination_enabled": True, "experience_field_id": experience,
            "attendance_mode": plan["attendance_mode"],
            "default_target_minutes": plan["default_target_minutes"],
            "min_rest_minutes": plan["min_rest_minutes"], "max_day_minutes": plan["max_day_minutes"],
            "show_declined": plan["show_declined"],
        }, admin=True)

    n_shifts = 0
    type_map = {}  # old shift type id -> new id
    signups = []  # {shift id, name} of all sign-ups
    assignments = []  # (shift id, name, status) for statuses other than the default
    locked = []
    for t in sorted(export["shift_types"], key=lambda t: t["sort_order"]):
        type_id = api.call("POST", f"{base}/types", {
            **{k: t[k] for k in ("title_de", "title_en", "description_de", "description_en",
                                 "location_de", "location_en", "load_factor", "popularity")},
            "exp_needs": needs(t),
        }, admin=True)["id"]
        type_map[t["id"]] = type_id

        shifts = [s for day in t.get("shift_days") or [] for s in day["shifts"]]
        for i in range(0, len(shifts), 100):  # the batch endpoint takes at most 100
            chunk = shifts[i:i + 100]
            result = api.call("POST", f"{base}/shifts/batch", {"shifts": [{
                "type_id": type_id, "start_time": shift_date(s["start_time"], days), "duration": s["duration"],
                "required": s["required"], "comment_de": s["comment_de"], "comment_en": s["comment_en"],
                **{k: s[k] for k in ("load_factor", "popularity") if s.get(k) is not None},
                **({"exp_needs": shift_needs} if (shift_needs := needs(s, t)) else {}),
                **{k: s[k] for k in ("link_url", "link_label_de", "link_label_en") if s.get(k)},
            } for s in chunk]}, admin=True)
            if result.get("failed") or len(result["created"]) != len(chunk):
                sys.exit(f"Batch create of '{t['title_en']}' failed: {result.get('failed')}")
            for new, s in zip(result["created"], chunk):
                n_shifts += 1
                for p in s.get("participants") or []:
                    signups.append({"shift_id": new["id"], "name": p["name"]})
                    if p.get("status") not in (None, "", "signed_up"):
                        assignments.append({"shift_id": new["id"], "name": p["name"], "status": p["status"]})
                if s.get("is_locked"):
                    locked.append(new["id"])

    program = export.get("program") or []
    for i in range(0, len(program), 500):  # the batch endpoint takes at most 500
        api.call("POST", f"{base}/program/batch", {"items": [{
            **{k: item[k] for k in ("title_de", "title_en", "description_de", "description_en", "link_url", "external_id", "duration")},
            "start_time": shift_date(item["start_time"], days),
            **{k: item[k] for k in ("link_label_de", "link_label_en", "link2_url", "link2_label_de", "link2_label_en")
               if item.get(k)},
            "type_ids": [type_map[x] for x in item["type_ids"] if x in type_map],
        } for item in program[i:i + 500]]}, admin=True)

    for i in range(0, len(signups), 100):  # the batch endpoint takes at most 100
        chunk = signups[i:i + 100]
        result = api.call("POST", f"{base}/participants/batch", {"participants": chunk}, admin=True)
        if result.get("failed") or len(result["added"]) != len(chunk):
            sys.exit(f"Batch sign-up failed: {result.get('failed')}")
    n_signups = len(signups)

    # Person records. Sign-ups above only create names; this adds the stored data.
    n_people = 0
    for p in export.get("people") or []:
        api.call("PUT", f"{base}/people", {
            "name": p["name"],
            "available_from": shift_date(p["available_from"], days) if p.get("available_from") else None,
            "available_until": shift_date(p["available_until"], days) if p.get("available_until") else None,
            "target_minutes": p.get("target_minutes"),
            "prefers_long_days": p.get("prefers_long_days", False),
            "values": {field_ids[k]: option_ids.get(v, v) if isinstance(v, str) else v
                       for k, v in (p.get("values") or {}).items() if k in field_ids},
        }, admin=True)
        n_people += 1

    # Statuses (assigned, declined, ...) can only be set through the coordination endpoint
    if assignments:
        api.call("POST", f"{base}/coordination/apply", {"ops": assignments, "lock": []}, admin=True)
    for shift_id in locked:
        api.call("POST", f"{base}/shifts/{shift_id}/lock", admin=True)

    return token, api.admin, n_shifts, n_signups, n_people


def main():
    ap = argparse.ArgumentParser(description="Import a JSON export as a new plan.")
    ap.add_argument("file", help="JSON export of a plan")
    ap.add_argument("--host", default="http://127.0.0.1:8080", help="base URL of the instance")
    ap.add_argument("--shift-days", type=int, default=0, help="move all dates by this many days")
    ap.add_argument("--dry-run", action="store_true", help="send nothing, only count the requests")
    make_auth = proxy_auth.add_args(ap)
    args = ap.parse_args()

    try:
        export = json.loads(Path(args.file).read_text(encoding="utf-8"))
        export["plan"], export["shift_types"]
    except (OSError, ValueError, KeyError, TypeError) as err:
        sys.exit(f"{args.file} is not a plan export: {err}")

    api = Api(args.host, args.dry_run, make_auth(args))
    token, password, n_shifts, n_signups, n_people = build(api, export, args.shift_days)
    verb = "Would create" if args.dry_run else "Created"
    print(f"{verb} a plan ({api.requests} requests, {n_shifts} shifts, {n_signups} sign-ups, {n_people} people)")
    if not args.dry_run:
        print(f"Plan:     {api.host}/plans/{token}")
        print(f"Password: {password}")


if __name__ == "__main__":
    main()
