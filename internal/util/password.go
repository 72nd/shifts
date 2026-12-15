package util

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"strings"
	"sync"

	"golang.org/x/crypto/bcrypt"
)

// HashPassword returns a salted bcrypt hash of the password.
func HashPassword(password string) (string, error) {
	hash, err := bcrypt.GenerateFromPassword([]byte(password), bcrypt.DefaultCost)
	if err != nil {
		return "", err
	}
	return string(hash), nil
}

// verifiedCache remembers successful checks. The admin password is sent with every admin
// request, and bcrypt takes tens of milliseconds. The key is a SHA-256 over stored hash and
// password, so a changed hash invalidates the entry. Only successes are cached.
var verifiedCache sync.Map

// CheckPassword compares a password with a stored hash. legacy is true for the old unsalted
// SHA-256 format; callers should replace it with HashPassword after a successful check.
func CheckPassword(stored, password string) (ok bool, legacy bool) {
	if !strings.HasPrefix(stored, "$2") {
		sum := sha256.Sum256([]byte(password))
		want := hex.EncodeToString(sum[:])
		return subtle.ConstantTimeCompare([]byte(want), []byte(stored)) == 1, true
	}
	key := sha256.Sum256([]byte(stored + "\x00" + password))
	if _, hit := verifiedCache.Load(key); hit {
		return true, false
	}
	if bcrypt.CompareHashAndPassword([]byte(stored), []byte(password)) != nil {
		return false, false
	}
	verifiedCache.Store(key, struct{}{})
	return true, false
}
