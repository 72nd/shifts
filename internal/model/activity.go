package model

import "time"

// ActivityEntry is one line of the activity log of a plan (admin only, auth proxy only).
// Actor is the user name the auth proxy delivered, empty if it delivered none.
type ActivityEntry struct {
	ID           int64     `json:"id"`
	At           time.Time `json:"at"` // instant (UTC)
	Actor        string    `json:"actor"`
	ActorShort   string    `json:"actor_short"` // e-mail address cut at the "@"
	AsAdmin      bool      `json:"as_admin"`    // done with the admin password
	Action       string    `json:"action"`
	ShiftID      *int64    `json:"shift_id,omitempty"`
	ShiftTitleDE string    `json:"shift_title_de"`
	ShiftTitleEN string    `json:"shift_title_en"`
	ShiftStart   string    `json:"shift_start"` // floating local time as in a shift
	ShiftDeleted bool      `json:"shift_deleted"`
	Name         string    `json:"name"`
	Self         bool      `json:"self"`  // the actor acted for themselves
	Count        int       `json:"count"` // coordination summary: number of changes
	// Only for action "shift_time": floating local start and duration (minutes) before and after.
	OldStart    string          `json:"old_start,omitempty"`
	OldDuration int             `json:"old_duration,omitempty"`
	NewStart    string          `json:"new_start,omitempty"`
	NewDuration int             `json:"new_duration,omitempty"`
	Children    []ActivityEntry `json:"children,omitempty"`
}

// ActivityResponse is a page of the activity log, newest first.
type ActivityResponse struct {
	Entries       []ActivityEntry `json:"entries"`
	NextBefore    *int64          `json:"next_before"`    // pass as "before" to load older entries, null at the end
	RecordedSince *time.Time      `json:"recorded_since"` // oldest entry of the plan, null if there is none
}
