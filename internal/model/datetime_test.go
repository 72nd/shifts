package model

import (
	"encoding/json"
	"testing"
	"time"
)

// mustDateTime parses s and fails the test on error.
func mustDateTime(t *testing.T, s string) DateTime {
	t.Helper()
	d, err := ParseDateTime(s)
	if err != nil {
		t.Fatalf("ParseDateTime(%q): %v", s, err)
	}
	return d
}

// mustDate parses s and fails the test on error.
func mustDate(t *testing.T, s string) Date {
	t.Helper()
	d, err := ParseDate(s)
	if err != nil {
		t.Fatalf("ParseDate(%q): %v", s, err)
	}
	return d
}

func TestParseDateTime(t *testing.T) {
	valid := []struct {
		name, in, want string
	}{
		{"with seconds", "2024-12-20T09:00:00", "2024-12-20T09:00:00"},
		{"without seconds", "2024-12-20T09:00", "2024-12-20T09:00:00"},
		{"space instead of T", "2024-12-20 09:00", "2024-12-20T09:00:00"},
		{"space with seconds", "2024-12-20 23:59:59", "2024-12-20T23:59:59"},
		{"leap day", "2024-02-29T12:00", "2024-02-29T12:00:00"},
		{"midnight", "2024-01-01T00:00:00", "2024-01-01T00:00:00"},
	}
	for _, tc := range valid {
		t.Run("valid/"+tc.name, func(t *testing.T) {
			got, err := ParseDateTime(tc.in)
			if err != nil {
				t.Fatalf("ParseDateTime(%q) error: %v", tc.in, err)
			}
			if got.String() != tc.want {
				t.Errorf("ParseDateTime(%q) = %s, want %s", tc.in, got, tc.want)
			}
			if got.Location() != time.UTC {
				t.Errorf("location = %v, want UTC (floating time)", got.Location())
			}
		})
	}

	invalid := []struct {
		name, in string
	}{
		{"Z suffix", "2024-12-20T09:00Z"},
		{"Z suffix with seconds", "2024-12-20T09:00:00Z"},
		{"positive offset", "2024-12-20T09:00+01:00"},
		{"negative offset with seconds", "2024-12-20T09:00:00-05:00"},
		{"fractional seconds", "2024-12-20T09:00:00.5"},
		{"date only", "2024-12-20"},
		{"empty", ""},
		{"garbage", "garbage"},
		{"invalid day", "2024-02-30T10:00"},
		{"invalid hour", "2024-12-20T25:00"},
		{"invalid minute", "2024-12-20T09:60"},
		{"wrong separator", "2024-12-20X09:00"},
		{"RFC3339 with zone name", "2024-12-20T09:00:00 UTC"},
	}
	for _, tc := range invalid {
		t.Run("invalid/"+tc.name, func(t *testing.T) {
			if got, err := ParseDateTime(tc.in); err == nil {
				t.Errorf("ParseDateTime(%q) = %s, want error", tc.in, got)
			}
		})
	}
}

func TestParseDate(t *testing.T) {
	valid := []struct {
		in, want string
	}{
		{"2024-12-20", "2024-12-20"},
		{"2024-02-29", "2024-02-29"},
		{"2000-01-01", "2000-01-01"},
	}
	for _, tc := range valid {
		t.Run("valid/"+tc.in, func(t *testing.T) {
			got, err := ParseDate(tc.in)
			if err != nil {
				t.Fatalf("ParseDate(%q) error: %v", tc.in, err)
			}
			if got.String() != tc.want {
				t.Errorf("ParseDate(%q) = %s, want %s", tc.in, got, tc.want)
			}
		})
	}

	invalid := []string{
		"",
		"garbage",
		"2024-12-20T09:00",
		"2024-12-20T00:00:00",
		"2024-12-20Z",
		"2024-12-20+01:00",
		"2024-1-2",
		"2024-02-30",
		"2024-13-01",
		"20.12.2024",
		"2024/12/20",
	}
	for _, in := range invalid {
		t.Run("invalid/"+in, func(t *testing.T) {
			if got, err := ParseDate(in); err == nil {
				t.Errorf("ParseDate(%q) = %s, want error", in, got)
			}
		})
	}
}

func TestParseBoundary(t *testing.T) {
	valid := []struct {
		in   string
		want int
	}{
		{"", 0},
		{"00:00", 0},
		{"04:00", 240},
		{"09:30", 570},
		{"23:59", 1439},
	}
	for _, tc := range valid {
		t.Run("valid/"+tc.in, func(t *testing.T) {
			got, err := ParseBoundary(tc.in)
			if err != nil {
				t.Fatalf("ParseBoundary(%q) error: %v", tc.in, err)
			}
			if got != tc.want {
				t.Errorf("ParseBoundary(%q) = %d, want %d", tc.in, got, tc.want)
			}
		})
	}

	invalid := []string{"4:00", "04:0", "0400", "24:00", "04:60", "ab:cd", "12-30", "04:00:00", " 04:00"}
	for _, in := range invalid {
		t.Run("invalid/"+in, func(t *testing.T) {
			if got, err := ParseBoundary(in); err == nil {
				t.Errorf("ParseBoundary(%q) = %d, want error", in, got)
			}
		})
	}
}

func TestDateTimeStringRoundtrip(t *testing.T) {
	for _, s := range []string{
		"2024-12-20T09:00:00",
		"2024-01-01T00:00:00",
		"2024-12-31T23:59:59",
		"2024-02-29T12:34:56",
	} {
		t.Run(s, func(t *testing.T) {
			if got := mustDateTime(t, s).String(); got != s {
				t.Errorf("roundtrip = %s, want %s", got, s)
			}
		})
	}
}

func TestDateStringRoundtrip(t *testing.T) {
	for _, s := range []string{"2024-12-20", "2024-01-01", "2024-02-29", "2099-12-31"} {
		t.Run(s, func(t *testing.T) {
			if got := mustDate(t, s).String(); got != s {
				t.Errorf("roundtrip = %s, want %s", got, s)
			}
		})
	}
}

func TestDateTimeAddMinutes(t *testing.T) {
	tests := []struct {
		name string
		in   string
		m    int
		want string
	}{
		{"zero", "2024-12-20T09:00:00", 0, "2024-12-20T09:00:00"},
		{"within the hour", "2024-12-20T09:00:00", 30, "2024-12-20T09:30:00"},
		{"across midnight forward", "2024-12-20T23:50:00", 20, "2024-12-21T00:10:00"},
		{"across midnight backward", "2024-12-21T00:10:00", -20, "2024-12-20T23:50:00"},
		{"across month end", "2024-12-31T23:59:00", 1, "2025-01-01T00:00:00"},
		{"across leap day", "2024-02-28T23:00:00", 60, "2024-02-29T00:00:00"},
		{"whole day", "2024-12-20T09:00:00", 1440, "2024-12-21T09:00:00"},
		{"negative across midnight", "2024-12-20T00:30:00", -60, "2024-12-19T23:30:00"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := mustDateTime(t, tc.in).AddMinutes(tc.m)
			if got.String() != tc.want {
				t.Errorf("%s.AddMinutes(%d) = %s, want %s", tc.in, tc.m, got, tc.want)
			}
		})
	}
}

func TestDateAddDays(t *testing.T) {
	tests := []struct {
		name string
		in   string
		n    int
		want string
	}{
		{"zero", "2024-12-20", 0, "2024-12-20"},
		{"one day", "2024-12-20", 1, "2024-12-21"},
		{"month end", "2024-12-31", 1, "2025-01-01"},
		{"leap day", "2024-02-28", 1, "2024-02-29"},
		{"after leap day", "2024-02-28", 2, "2024-03-01"},
		{"backward across year", "2025-01-01", -1, "2024-12-31"},
		{"many days", "2024-12-20", 365, "2025-12-20"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := mustDate(t, tc.in).AddDays(tc.n)
			if got.String() != tc.want {
				t.Errorf("%s.AddDays(%d) = %s, want %s", tc.in, tc.n, got, tc.want)
			}
		})
	}
}

func TestDateAt(t *testing.T) {
	d := mustDate(t, "2024-12-20")
	tests := []struct {
		name      string
		hour, min int
		want      string
	}{
		{"morning", 9, 30, "2024-12-20T09:30:00"},
		{"midnight", 0, 0, "2024-12-20T00:00:00"},
		{"last minute", 23, 59, "2024-12-20T23:59:00"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := d.At(tc.hour, tc.min)
			if got.String() != tc.want {
				t.Errorf("At(%d,%d) = %s, want %s", tc.hour, tc.min, got, tc.want)
			}
			if got.Location() != time.UTC {
				t.Errorf("location = %v, want UTC", got.Location())
			}
		})
	}
}

func TestLogicalDay(t *testing.T) {
	const boundary = 240 // 04:00
	tests := []struct {
		name     string
		in       string
		boundary int
		want     string
	}{
		{"one minute before boundary belongs to previous day", "2024-12-20T03:59:00", boundary, "2024-12-19"},
		{"exactly at boundary belongs to same day", "2024-12-20T04:00:00", boundary, "2024-12-20"},
		{"midnight belongs to previous day", "2024-12-20T00:00:00", boundary, "2024-12-19"},
		{"late evening belongs to same day", "2024-12-20T23:59:00", boundary, "2024-12-20"},
		{"before boundary at month start", "2025-01-01T02:00:00", boundary, "2024-12-31"},
		{"before boundary at year start", "2025-01-01T03:59:00", boundary, "2024-12-31"},
		{"boundary zero: midnight is same day", "2024-12-20T00:00:00", 0, "2024-12-20"},
		{"boundary zero: 23:59 is same day", "2024-12-20T23:59:00", 0, "2024-12-20"},
		{"boundary zero: day start", "2024-12-20T00:01:00", 0, "2024-12-20"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := mustDateTime(t, tc.in).LogicalDay(tc.boundary)
			if got.String() != tc.want {
				t.Errorf("%s.LogicalDay(%d) = %s, want %s", tc.in, tc.boundary, got, tc.want)
			}
		})
	}
}

func TestDateTimeJSONRoundtrip(t *testing.T) {
	type payload struct {
		Start DateTime `json:"start"`
		Day   Date     `json:"day"`
	}
	in := payload{
		Start: mustDateTime(t, "2024-12-20T09:00:00"),
		Day:   mustDate(t, "2024-12-20"),
	}

	b, err := json.Marshal(in)
	if err != nil {
		t.Fatalf("Marshal: %v", err)
	}
	if want := `{"start":"2024-12-20T09:00:00","day":"2024-12-20"}`; string(b) != want {
		t.Errorf("Marshal = %s, want %s", b, want)
	}

	var out payload
	if err := json.Unmarshal(b, &out); err != nil {
		t.Fatalf("Unmarshal: %v", err)
	}
	if out.Start.String() != in.Start.String() || out.Day.String() != in.Day.String() {
		t.Errorf("roundtrip = %+v, want %+v", out, in)
	}
}

func TestDateTimeJSONZeroAndNull(t *testing.T) {
	t.Run("zero value marshals to null", func(t *testing.T) {
		for _, v := range []any{DateTime{}, Date{}} {
			b, err := json.Marshal(v)
			if err != nil {
				t.Fatalf("Marshal(%T): %v", v, err)
			}
			if string(b) != "null" {
				t.Errorf("Marshal(%T zero) = %s, want null", v, b)
			}
		}
	})

	t.Run("null and empty string unmarshal to zero", func(t *testing.T) {
		for _, in := range []string{`null`, `""`} {
			var dt DateTime
			if err := json.Unmarshal([]byte(in), &dt); err != nil {
				t.Errorf("DateTime Unmarshal(%s): %v", in, err)
			}
			if !dt.IsZero() {
				t.Errorf("DateTime Unmarshal(%s) = %s, want zero", in, dt)
			}
			var d Date
			if err := json.Unmarshal([]byte(in), &d); err != nil {
				t.Errorf("Date Unmarshal(%s): %v", in, err)
			}
			if !d.IsZero() {
				t.Errorf("Date Unmarshal(%s) = %s, want zero", in, d)
			}
		}
	})

	t.Run("invalid input is rejected", func(t *testing.T) {
		cases := []string{`123`, `true`, `"2024-12-20T09:00Z"`, `"2024-12-20"`, `"garbage"`}
		for _, in := range cases {
			var dt DateTime
			if err := json.Unmarshal([]byte(in), &dt); err == nil && !dt.IsZero() {
				t.Errorf("DateTime Unmarshal(%s) accepted, want error", in)
			}
		}
		for _, in := range []string{`123`, `true`, `"2024-12-20T09:00"`, `"garbage"`} {
			var d Date
			if err := json.Unmarshal([]byte(in), &d); err == nil && !d.IsZero() {
				t.Errorf("Date Unmarshal(%s) accepted, want error", in)
			}
		}
	})
}

func TestDateTimeValue(t *testing.T) {
	dt := mustDateTime(t, "2024-12-20T09:00:00")
	v, err := dt.Value()
	if err != nil || v != "2024-12-20T09:00:00" {
		t.Errorf("DateTime.Value() = %v, %v; want the layout string", v, err)
	}
	d := mustDate(t, "2024-12-20")
	v, err = d.Value()
	if err != nil || v != "2024-12-20" {
		t.Errorf("Date.Value() = %v, %v; want the layout string", v, err)
	}
}

func TestDateTimeScan(t *testing.T) {
	want := "2024-12-20T09:00:00"

	t.Run("accepted inputs", func(t *testing.T) {
		tests := []struct {
			name string
			src  any
		}{
			{"string", "2024-12-20T09:00:00"},
			{"string without seconds", "2024-12-20T09:00"},
			{"bytes", []byte("2024-12-20T09:00:00")},
			{"time in UTC", time.Date(2024, 12, 20, 9, 0, 0, 0, time.UTC)},
			// The wall clock is kept, the zone is dropped.
			{"time with offset", time.Date(2024, 12, 20, 9, 0, 0, 0, time.FixedZone("X", 3600))},
		}
		for _, tc := range tests {
			t.Run(tc.name, func(t *testing.T) {
				var d DateTime
				if err := d.Scan(tc.src); err != nil {
					t.Fatalf("Scan(%T) error: %v", tc.src, err)
				}
				if d.String() != want {
					t.Errorf("Scan(%T) = %s, want %s", tc.src, d, want)
				}
			})
		}
	})

	t.Run("rejected inputs", func(t *testing.T) {
		tests := []struct {
			name string
			src  any
		}{
			{"nil (NULL)", nil},
			{"int64", int64(1)},
			{"float", 1.5},
			{"invalid string", "2024-12-20T09:00Z"},
			{"invalid bytes", []byte("garbage")},
		}
		for _, tc := range tests {
			t.Run(tc.name, func(t *testing.T) {
				var d DateTime
				if err := d.Scan(tc.src); err == nil {
					t.Errorf("Scan(%v) = %s, want error", tc.src, d)
				}
			})
		}
	})
}

func TestDateScan(t *testing.T) {
	want := "2024-12-20"

	t.Run("accepted inputs", func(t *testing.T) {
		tests := []struct {
			name string
			src  any
		}{
			{"string", "2024-12-20"},
			{"bytes", []byte("2024-12-20")},
			{"time in UTC", time.Date(2024, 12, 20, 0, 0, 0, 0, time.UTC)},
			// Calendar day of the wall clock is kept even with a zone far from UTC.
			{"late evening in UTC-5", time.Date(2024, 12, 20, 23, 0, 0, 0, time.FixedZone("X", -5*3600))},
		}
		for _, tc := range tests {
			t.Run(tc.name, func(t *testing.T) {
				var d Date
				if err := d.Scan(tc.src); err != nil {
					t.Fatalf("Scan(%T) error: %v", tc.src, err)
				}
				if d.String() != want {
					t.Errorf("Scan(%T) = %s, want %s", tc.src, d, want)
				}
			})
		}
	})

	t.Run("rejected inputs", func(t *testing.T) {
		tests := []struct {
			name string
			src  any
		}{
			{"nil (NULL)", nil},
			{"int64", int64(1)},
			{"datetime string", "2024-12-20T09:00:00"},
			{"invalid bytes", []byte("garbage")},
		}
		for _, tc := range tests {
			t.Run(tc.name, func(t *testing.T) {
				var d Date
				if err := d.Scan(tc.src); err == nil {
					t.Errorf("Scan(%v) = %s, want error", tc.src, d)
				}
			})
		}
	})
}

func TestSetDefaultLocation(t *testing.T) {
	// Restore the package state so other tests see the original default.
	defaultLocMu.RLock()
	orig := defaultLoc
	defaultLocMu.RUnlock()
	t.Cleanup(func() { SetDefaultLocation(orig) })

	t.Run("set and read back", func(t *testing.T) {
		loc := time.FixedZone("Test", 2*3600)
		SetDefaultLocation(loc)
		if got := DefaultLocation(); got != loc {
			t.Errorf("DefaultLocation() = %v, want the set location", got)
		}
	})

	t.Run("nil falls back to Europe/Berlin", func(t *testing.T) {
		berlin, err := time.LoadLocation("Europe/Berlin")
		if err != nil {
			t.Skipf("Europe/Berlin not available: %v", err)
		}
		SetDefaultLocation(nil)
		if got := DefaultLocation(); got.String() != berlin.String() {
			t.Errorf("DefaultLocation() = %s, want Europe/Berlin", got)
		}
	})
}

func TestNowIn(t *testing.T) {
	loc := time.FixedZone("Test", -5*3600)

	before := NewDateTime(time.Now().In(loc)).Time
	got := NowIn(loc)
	after := NewDateTime(time.Now().In(loc)).Time

	if got.Location() != time.UTC {
		t.Errorf("location = %v, want UTC (floating time)", got.Location())
	}
	// Seconds are truncated, so the result must lie between the truncated bounds.
	if got.Before(before) || got.After(after) {
		t.Errorf("NowIn(loc) = %s, want between %s and %s", got, before, after)
	}
}
