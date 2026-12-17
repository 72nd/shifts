package web

import (
	"net/http"
	"strings"
)

// maxNicknameLen is the longest nickname the join form accepts.
const maxNicknameLen = 20

// AuthProxyConfig describes the operation behind an authenticating reverse proxy
// (e.g. oauth2-proxy). The proxy does the login; the app only reads the user name
// from a request header to suggest it as nickname and offers a logout link.
// The app must not be reachable except through the proxy, the header is not verified.
type AuthProxyConfig struct {
	Enabled    bool
	UserHeader string // request header carrying the user name
	LogoutURL  string // target of the logout link
	DevUser    string // development only: user name used when the header is missing or empty
	// ActivityDays is how long the activity log keeps its entries, 0 = until the plan is deleted.
	// The log is written whenever Enabled is true.
	ActivityDays int
}

// authPageData is available in templates as .Auth.
type authPageData struct {
	Enabled   bool
	User      string // full user name as the proxy delivered it, shown in the navigation
	Nickname  string // suggestion for the nickname, may be empty
	LogoutURL string
}

func (c AuthProxyConfig) pageData(r *http.Request) authPageData {
	if !c.Enabled {
		return authPageData{}
	}
	return authPageData{
		Enabled:   true,
		User:      c.rawUser(r),
		Nickname:  nicknameFromUser(c.rawUser(r)),
		LogoutURL: c.LogoutURL,
	}
}

// user returns the user name of the request (shortened like a nickname), "" if the
// auth proxy is not enabled or neither the header nor the development user is set.
func (c AuthProxyConfig) user(r *http.Request) string {
	if !c.Enabled {
		return ""
	}
	return nicknameFromUser(c.rawUser(r))
}

// rawUser returns the trimmed user name of the request: the header, else the development user.
func (c AuthProxyConfig) rawUser(r *http.Request) string {
	user := strings.TrimSpace(r.Header.Get(c.UserHeader))
	if user == "" {
		user = strings.TrimSpace(c.DevUser)
	}
	return user
}

// nicknameFromUser turns a proxy user name into a nickname suggestion: an e-mail
// address is cut at the "@", the result is shortened to the nickname limit.
func nicknameFromUser(user string) string {
	user, _, _ = strings.Cut(strings.TrimSpace(user), "@")
	runes := []rune(user)
	if len(runes) > maxNicknameLen {
		runes = runes[:maxNicknameLen]
	}
	return string(runes)
}
