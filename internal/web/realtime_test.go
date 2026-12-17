package web

import (
	"reflect"
	"testing"
)

func TestRealtimeHubViewerNames(t *testing.T) {
	h := newRealtimeHub()
	a, _ := h.Subscribe(1, "bob")
	b, _ := h.Subscribe(1, "anna")
	c, _ := h.Subscribe(1, "anna") // second tab of the same user
	d, _ := h.Subscribe(1, "")     // no auth proxy: no name

	if d.Viewers != 4 {
		t.Fatalf("viewers = %d, want 4", d.Viewers)
	}
	if want := []string{"anna", "bob"}; !reflect.DeepEqual(d.Names, want) {
		t.Fatalf("names = %v, want %v", d.Names, want)
	}

	a.Close()
	h.flush(1)
	ev := <-b.C
	if want := []string{"anna"}; !reflect.DeepEqual(ev.Names, want) || ev.Viewers != 3 {
		t.Fatalf("event = %+v, want viewers 3 and names %v", ev, want)
	}
	b.Close()
	c.Close()
	d.Close()
}
