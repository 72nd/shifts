"""Shared by the API scripts: reach an instance that sits behind an authenticating proxy (oauth2-proxy).

    auth = proxy_auth.add_args(ap)   # in the argument parser setup, returns a function
    auth = auth(args)                # after parse_args(): an Auth object
    with auth.open(request) as resp: ...

Credentials (flag or environment variable, the flag wins):
    --bearer-token / SHIFTS_BEARER_TOKEN   "Authorization: Bearer ..." (oauth2-proxy with --skip-jwt-bearer-tokens)
    --cookie / SHIFTS_COOKIE               session cookie copied from the browser, e.g. "_oauth2_proxy=..."
    --header "Name: value"                 any further header, repeatable (e.g. for a service token of the proxy)

Redirects are not followed: a redirect to the login page of the proxy is reported as such.
"""

import os
import sys
import urllib.error
import urllib.request


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


class Auth:
    def __init__(self, bearer_token="", cookie="", headers=()):
        self.headers = {}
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

    def build(args):
        return Auth(args.bearer_token or os.environ.get("SHIFTS_BEARER_TOKEN", ""),
                    args.cookie or os.environ.get("SHIFTS_COOKIE", ""), args.header)

    return build
