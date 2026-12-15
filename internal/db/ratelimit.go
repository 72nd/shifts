package db

import (
	"strconv"
	"sync"
	"time"
)

const (
	// maxFailedPerClient is the number of wrong admin passwords one client may enter per plan within failedWindow.
	maxFailedPerClient = 10
	// maxFailedPerPlan is the same limit for all clients together. It bounds guessing from many
	// addresses; it is high enough that one attacker cannot lock the admin out with a single address.
	maxFailedPerPlan = 100
	failedWindow     = time.Minute
)

// failedAttempts counts wrong admin passwords per plan and client, and per plan alone.
// The zero value is ready to use. The client is a string chosen by the caller (the web layer
// passes the client address, see config "client_ip_header"); behind a reverse proxy without that
// setting all clients look alike and the per-client limit then acts like a per-plan limit.
type failedAttempts struct {
	mu      sync.Mutex
	entries map[string]*attemptWindow
}

type attemptWindow struct {
	start time.Time
	count int
}

func clientKey(planID int64, client string) string {
	return strconv.FormatInt(planID, 10) + "|" + client
}

func planKey(planID int64) string {
	return strconv.FormatInt(planID, 10)
}

// blocked reports whether the client (or the plan as a whole) has used up its attempts in the current window.
func (f *failedAttempts) blocked(planID int64, client string) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.over(clientKey(planID, client), maxFailedPerClient) || f.over(planKey(planID), maxFailedPerPlan)
}

// over reports whether key has reached max failures in the current window. Callers hold f.mu.
func (f *failedAttempts) over(key string, max int) bool {
	w := f.entries[key]
	if w == nil {
		return false
	}
	if time.Since(w.start) >= failedWindow {
		delete(f.entries, key)
		return false
	}
	return w.count >= max
}

// fail records a wrong password.
func (f *failedAttempts) fail(planID int64, client string) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.entries == nil {
		f.entries = make(map[string]*attemptWindow)
	}
	f.count(clientKey(planID, client))
	f.count(planKey(planID))
}

// count adds one failure to key. Callers hold f.mu.
func (f *failedAttempts) count(key string) {
	w := f.entries[key]
	if w == nil || time.Since(w.start) >= failedWindow {
		w = &attemptWindow{start: time.Now()}
		f.entries[key] = w
	}
	w.count++
}
