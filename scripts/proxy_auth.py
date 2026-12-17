"""Shared by the API scripts: reach an instance that sits behind an authenticating proxy (oauth2-proxy).

    auth = proxy_auth.add_args(ap)   # in the argument parser setup, returns a function
    auth = auth(args)                # after parse_args(): an Auth object
    with auth.open(request) as resp: ...

Credentials (flag or environment variable, the flag wins):
    --bearer-token / SHIFTS_BEARER_TOKEN   "Authorization: Bearer ..." (oauth2-proxy with --skip-jwt-bearer-tokens)
    --cookie / SHIFTS_COOKIE               session cookie copied from the browser, e.g. "_oauth2_proxy=..."
    --header "Name: value"                 any further header, repeatable (e.g. for a service token of the proxy)
    --curl-file FILE                       a "Copy as cURL" command from the browser dev tools (FILE, or - for stdin);
                                           its Authorization, Cookie and X-* headers are used. The flags above win.

Redirects are not followed: a redirect to the login page of the proxy is reported as such.
"""

import os
import re
import shlex
import sys
import urllib.error
import urllib.request


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def parse_curl(text):
    """Headers of a "Copy as cURL" command (bash flavour) that identify the user to a proxy.

    Only Authorization, Cookie and X-* headers are kept; the others (Accept-Encoding, Content-Length, Host, ...)
    would break our own requests. The cookie flag -b/--cookie becomes a Cookie header."""
    text = re.sub(r"\\\r?\n", " ", text).replace("$'", "'")  # line continuations, ANSI-C quoting
    try:
        words = shlex.split(text)
    except ValueError as err:
        sys.exit(f"--curl-file: cannot read the cURL command: {err}")
    if not words or os.path.basename(words[0]) != "curl":
        sys.exit("--curl-file: the text does not start with 'curl'")
    found, i = {}, 1
    while i < len(words):
        word, value = words[i], words[i + 1] if i + 1 < len(words) else ""
        if word in ("-H", "--header"):
            name, sep, content = value.partition(":")
            name = name.strip()
            if sep and (name.lower() in ("authorization", "cookie") or name.lower().startswith("x-")):
                found[name.title()] = content.strip()
            i += 2
        elif word in ("-b", "--cookie"):
            found["Cookie"] = value
            i += 2
        else:
            i += 1
    if not found:
        sys.exit("--curl-file: the cURL command has no Authorization, Cookie or X-* header")
    return found


class Auth:
    def __init__(self, bearer_token="", cookie="", headers=(), curl=""):
        self.headers = parse_curl(curl) if curl else {}
        if bearer_token:
            self.headers["Authorization"] = f"Bearer {bearer_token}"
        if cookie:
            self.headers["Cookie"] = cookie
        for line in headers:
            name, sep, value = line.partition(":")
            if not sep or not name.strip():
                sys.exit(f'--header must look like "Name: value", got "{line}"')
            self.headers[name.strip()] = value.strip()
        self._opener = urllib.request.build_opener(_NoRedirect)

    def open(self, req, timeout=30):
        for name, value in self.headers.items():
            req.add_header(name, value)
        return self._opener.open(req, timeout=timeout)

    @staticmethod
    def hint(err):
        """Extra text for an HTTPError that points at a missing login, else an empty string."""
        if 300 <= err.code < 400:
            return (f" (redirected to {err.headers.get('Location', '?')}: the instance seems to be behind a login "
                    "proxy, use --bearer-token, --cookie or --header)")
        return ""


def add_args(ap):
    ap.add_argument("--bearer-token", default="", help="send 'Authorization: Bearer TOKEN' (env SHIFTS_BEARER_TOKEN)")
    ap.add_argument("--cookie", default="", help="send this Cookie header, e.g. '_oauth2_proxy=...' (env SHIFTS_COOKIE)")
    ap.add_argument("--header", action="append", default=[], metavar="'NAME: VALUE'",
                    help="send an additional request header, repeatable")

    ap.add_argument("--curl-file", default="", metavar="FILE",
                    help="read the credentials from a 'Copy as cURL' command of the browser dev tools (- = stdin)")

    def build(args):
        curl = ""
        if args.curl_file:
            try:
                curl = sys.stdin.read() if args.curl_file == "-" else open(args.curl_file, encoding="utf-8").read()
            except OSError as err:
                sys.exit(f"--curl-file: {err}")
        return Auth(args.bearer_token or os.environ.get("SHIFTS_BEARER_TOKEN", ""),
                    args.cookie or os.environ.get("SHIFTS_COOKIE", ""), args.header, curl)

    return build
