package web

import (
	"bytes"
	"encoding/json"
	"sync"

	"github.com/72nd/shifts/internal/db"
)

// typesCacheMaxPlans bounds the memory of the cache; when it is full it starts over.
const typesCacheMaxPlans = 100

// typesCache keeps the last public GET /types body of each plan. After a change every open
// browser asks for it at the same time, this way it is computed once per plan revision.
// Only for requests without an admin token: what an admin sees must never end up here.
type typesCache struct {
	mu    sync.Mutex
	plans map[int64]*typesCacheEntry
}

type typesCacheEntry struct {
	mu           sync.Mutex // held while building: concurrent requests wait instead of querying too
	rev          uint64
	showDeclined bool
	body         []byte // nil until built
}

func (c *typesCache) entry(planID int64) *typesCacheEntry {
	c.mu.Lock()
	defer c.mu.Unlock()
	e := c.plans[planID]
	if e == nil {
		if c.plans == nil || len(c.plans) >= typesCacheMaxPlans {
			c.plans = map[int64]*typesCacheEntry{}
		}
		e = &typesCacheEntry{}
		c.plans[planID] = e
	}
	return e
}

// publicTypes returns the JSON body of GET /types for a viewer without admin token.
func (s *Server) publicTypes(plan *db.ShiftPlan) ([]byte, error) {
	e := s.typesCache.entry(plan.ID)
	e.mu.Lock()
	defer e.mu.Unlock()

	// Read before the query, so the data is at least as new as the revision. ShowDeclined is part
	// of the key because plan was loaded before and may be older than the revision.
	rev := s.hub.Revision(plan.ID)
	if e.body != nil && e.rev == rev && e.showDeclined == plan.ShowDeclined {
		return e.body, nil
	}
	types, err := s.db.GetShiftTypesByPlan(plan.ID)
	if err != nil {
		return nil, err
	}
	if !plan.ShowDeclined {
		removeDeclined(types)
	}
	var buf bytes.Buffer
	if err := json.NewEncoder(&buf).Encode(ShiftTypesToResponse(types)); err != nil {
		return nil, err
	}
	e.rev, e.showDeclined, e.body = rev, plan.ShowDeclined, buf.Bytes()
	return e.body, nil
}
