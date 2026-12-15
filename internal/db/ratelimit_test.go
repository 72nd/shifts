package db

import (
	"errors"
	"fmt"
	"testing"
)

// TestWrongAdminPassword checks the password result and the sentinel errors.
func TestWrongAdminPassword(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	ok, err := d.ValidateShiftPlanPassword(plan.ID, plan.AdminPassword, "client-a")
	if err != nil || !ok {
		t.Fatalf("correct password: ok = %v, err = %v", ok, err)
	}

	// A wrong password is reported as ok == false, not as an error
	ok, err = d.ValidateShiftPlanPassword(plan.ID, "wrong", "client-a")
	if err != nil || ok {
		t.Fatalf("wrong password: ok = %v, err = %v; want false, nil", ok, err)
	}

	// Deleting with a wrong password returns the sentinel error
	if err := d.DeleteShiftPlan(plan.Token, "wrong"); !errors.Is(err, ErrInvalidPassword) {
		t.Fatalf("delete with wrong password: err = %v, want ErrInvalidPassword", err)
	}
}

// TestPasswordRateLimitPerClient blocks one client after maxFailedPerClient wrong passwords,
// while another client can still log in.
func TestPasswordRateLimitPerClient(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	for i := 0; i < maxFailedPerClient; i++ {
		if _, err := d.ValidateShiftPlanPassword(plan.ID, "wrong", "client-a"); err != nil {
			t.Fatalf("wrong attempt %d: unexpected error %v", i+1, err)
		}
	}

	// Even the correct password is refused for the blocked client
	if _, err := d.ValidateShiftPlanPassword(plan.ID, plan.AdminPassword, "client-a"); !errors.Is(err, ErrTooManyAttempts) {
		t.Fatalf("blocked client: err = %v, want ErrTooManyAttempts", err)
	}

	ok, err := d.ValidateShiftPlanPassword(plan.ID, plan.AdminPassword, "client-b")
	if err != nil || !ok {
		t.Fatalf("other client: ok = %v, err = %v; want true, nil", ok, err)
	}
}

// TestPasswordRateLimitPerPlan blocks all clients once the plan as a whole has reached
// maxFailedPerPlan wrong passwords, even for clients that have not failed yet.
func TestPasswordRateLimitPerPlan(t *testing.T) {
	d := newTestDB(t)
	plan := newTestPlan(t, d)

	// Spread the failures over distinct clients so that only the plan limit is reached
	for c := 0; c < maxFailedPerPlan/maxFailedPerClient; c++ {
		client := fmt.Sprintf("client-%d", c)
		for i := 0; i < maxFailedPerClient; i++ {
			if _, err := d.ValidateShiftPlanPassword(plan.ID, "wrong", client); err != nil {
				t.Fatalf("%s attempt %d: unexpected error %v", client, i+1, err)
			}
		}
	}

	_, err := d.ValidateShiftPlanPassword(plan.ID, plan.AdminPassword, "fresh-client")
	if !errors.Is(err, ErrTooManyAttempts) {
		t.Fatalf("fresh client after plan limit: err = %v, want ErrTooManyAttempts", err)
	}
}
