package web

import "testing"

func TestRealtimeCoalescesProgramScope(t *testing.T) {
	for _, tc := range []struct {
		publish []string
		want    string
	}{
		{[]string{scopeProgram}, scopeProgram},
		{[]string{scopeProgram, scopeProgram}, scopeProgram},
		{[]string{scopeTypes, scopeProgram}, scopePlan},
		{[]string{scopeProgram, scopeTypes}, scopePlan},
		{[]string{scopeProgram, scopeParticipants}, scopePlan},
		{[]string{scopeProgram, scopePlan, scopeShifts}, scopePlan},
		{[]string{scopeProgram, scopeDeleted}, scopeDeleted},
		{[]string{scopeDeleted, scopeProgram}, scopeDeleted},
		{[]string{scopeTypes, scopeShifts}, scopeTypes},
	} {
		h := newRealtimeHub()
		for _, s := range tc.publish {
			h.Publish(1, s)
		}
		if got := h.plan(1).scope; got != tc.want {
			t.Errorf("publish %v: scope = %q, want %q", tc.publish, got, tc.want)
		}
	}
}
