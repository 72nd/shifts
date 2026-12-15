package util

import (
	"crypto/sha256"
	"encoding/hex"
	"strings"
	"testing"
)

func TestHashPasswordRoundtrip(t *testing.T) {
	const pw = "correct horse battery"

	hash, err := HashPassword(pw)
	if err != nil {
		t.Fatalf("HashPassword() error: %v", err)
	}
	if !strings.HasPrefix(hash, "$2") {
		t.Errorf("HashPassword() = %q, want a bcrypt hash", hash)
	}
	if hash == pw {
		t.Error("HashPassword() returned the plain password")
	}

	t.Run("correct password", func(t *testing.T) {
		ok, legacy := CheckPassword(hash, pw)
		if !ok || legacy {
			t.Errorf("CheckPassword(hash, correct) = (%v, %v), want (true, false)", ok, legacy)
		}
	})

	t.Run("wrong password", func(t *testing.T) {
		ok, legacy := CheckPassword(hash, "wrong")
		if ok || legacy {
			t.Errorf("CheckPassword(hash, wrong) = (%v, %v), want (false, false)", ok, legacy)
		}
	})

	t.Run("empty password", func(t *testing.T) {
		if ok, _ := CheckPassword(hash, ""); ok {
			t.Error("CheckPassword(hash, empty) = true, want false")
		}
	})

	t.Run("cached success still rejects other passwords", func(t *testing.T) {
		// The first successful check fills the cache; the key includes the password.
		if ok, _ := CheckPassword(hash, pw); !ok {
			t.Fatal("correct password rejected")
		}
		if ok, _ := CheckPassword(hash, pw+"x"); ok {
			t.Error("cache accepted a different password for the same hash")
		}
	})
}

func TestHashPasswordSalted(t *testing.T) {
	a, err := HashPassword("same")
	if err != nil {
		t.Fatalf("HashPassword() error: %v", err)
	}
	b, err := HashPassword("same")
	if err != nil {
		t.Fatalf("HashPassword() error: %v", err)
	}
	if a == b {
		t.Error("two hashes of the same password are equal, salt missing")
	}
}

func TestCheckPasswordLegacySHA256(t *testing.T) {
	const pw = "old-secret"
	sum := sha256.Sum256([]byte(pw))
	stored := hex.EncodeToString(sum[:])

	tests := []struct {
		name       string
		stored, pw string
		wantOK     bool
		wantLegacy bool
	}{
		{"correct legacy password", stored, pw, true, true},
		{"wrong legacy password", stored, "other", false, true},
		{"empty password against legacy hash", stored, "", false, true},
		{"empty stored value", "", "", false, true},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			ok, legacy := CheckPassword(tc.stored, tc.pw)
			if ok != tc.wantOK || legacy != tc.wantLegacy {
				t.Errorf("CheckPassword = (%v, %v), want (%v, %v)", ok, legacy, tc.wantOK, tc.wantLegacy)
			}
		})
	}
}
