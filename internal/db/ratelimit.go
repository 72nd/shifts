package db

import (
	"sync"
	"time"
)

const (
	// maxFailedAttempts is the number of wrong admin passwords per plan within failedWindow.
	maxFailedAttempts = 10
	failedWindow      = time.Minute
)

// failedAttempts counts wrong admin passwords per plan. The zero value is ready to use.
// It is keyed by plan, not by client address: behind a reverse proxy the address is not
// reliable. The cost is that someone who keeps guessing can lock the admin out for the
// rest of the window; guessing a password stays impractical.
type failedAttempts struct {
	mu      sync.Mutex
	entries map[int64]*attemptWindow
}

type attemptWindow struct {
	start time.Time
	count int
}

// blocked reports whether the plan has used up its attempts in the current window.
func (f *failedAttempts) blocked(planID int64) bool {
	f.mu.Lock()
	defer f.mu.Unlock()
	w := f.entries[planID]
	if w == nil {
		return false
	}
	if time.Since(w.start) >= failedWindow {
		delete(f.entries, planID)
		return false
	}
	return w.count >= maxFailedAttempts
}

// fail records a wrong password.
func (f *failedAttempts) fail(planID int64) {
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.entries == nil {
		f.entries = make(map[int64]*attemptWindow)
	}
	w := f.entries[planID]
	if w == nil || time.Since(w.start) >= failedWindow {
		w = &attemptWindow{start: time.Now()}
		f.entries[planID] = w
	}
	w.count++
}
