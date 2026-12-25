package model

import (
	"database/sql/driver"
	"encoding/json"
	"fmt"
)

// ExpNeed is the number of people with at least one experience level that a shift needs.
// Each person covers only one need, so "1 of high" and "1 of mid" means two people.
type ExpNeed struct {
	// Experience level (option ID of the experience field)
	Level string `json:"level"`
	// Number of people with at least this level
	Count int `json:"count"`
}

// ExpNeeds are the needs of a shift type or the overrides of a shift, at most one per level.
// A shift list overrides the type per level (count 0 = none of this level); nil = as the type.
type ExpNeeds []ExpNeed

// Positive returns the needs with a count above 0, never nil (the form stored for shift types).
func (n ExpNeeds) Positive() ExpNeeds {
	out := ExpNeeds{}
	for _, need := range n {
		if need.Count > 0 {
			out = append(out, need)
		}
	}
	return out
}

// OrNil returns nil for an empty list (the form of a shift without overrides).
func (n ExpNeeds) OrNil() ExpNeeds {
	if len(n) == 0 {
		return nil
	}
	return n
}

// Value stores the list as JSON, nil as NULL.
func (n ExpNeeds) Value() (driver.Value, error) {
	if n == nil {
		return nil, nil
	}
	b, err := json.Marshal(n)
	return string(b), err
}

// Scan reads the JSON list, NULL as nil.
func (n *ExpNeeds) Scan(src any) error {
	*n = nil
	switch v := src.(type) {
	case nil:
		return nil
	case string:
		return json.Unmarshal([]byte(v), n)
	case []byte:
		return json.Unmarshal(v, n)
	}
	return fmt.Errorf("cannot scan %T into ExpNeeds", src)
}
