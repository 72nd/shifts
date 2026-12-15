package validation

import (
	"strings"
	"testing"

	"github.com/72nd/shifts/internal/model"
)

// coordOp returns a valid operation for the given status (shift 1, name "Anna").
func coordOp(status string) model.CoordinationOp {
	return model.CoordinationOp{ShiftID: 1, Name: "Anna", Status: status}
}

func TestValidateCoordinationApply(t *testing.T) {
	// Operations up to the limit, all valid
	atLimit := make([]model.CoordinationOp, MaxApplyOps)
	for i := range atLimit {
		atLimit[i] = coordOp("signed_up")
	}
	overLimit := make([]model.CoordinationOp, MaxApplyOps+1)
	for i := range overLimit {
		overLimit[i] = coordOp("signed_up")
	}

	cases := []struct {
		name   string
		req    model.CoordinationApplyRequest
		want   []string
		wantOK bool
	}{
		{name: "each status is valid", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{
			coordOp("signed_up"), coordOp("assigned"), coordOp("declined"), coordOp("remove"),
		}}, wantOK: true},
		{name: "lock without operations is valid", req: model.CoordinationApplyRequest{Lock: []int64{3}}, wantOK: true},
		{name: "operations at the limit are valid", req: model.CoordinationApplyRequest{Ops: atLimit}, wantOK: true},
		{name: "empty request is refused", req: model.CoordinationApplyRequest{}, want: []string{"ops"}},
		{name: "empty lists are refused", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{}, Lock: []int64{}}, want: []string{"ops"}},
		{name: "too many operations are refused", req: model.CoordinationApplyRequest{Ops: overLimit}, want: []string{"ops"}},
		{name: "unknown status", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{coordOp("accepted")}}, want: []string{"ops[0].status"}},
		{name: "empty status", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{coordOp("")}}, want: []string{"ops[0].status"}},
		{name: "status is case sensitive", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{coordOp("Assigned")}}, want: []string{"ops[0].status"}},
		{name: "shift ID zero", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{{ShiftID: 0, Name: "Anna", Status: "assigned"}}}, want: []string{"ops[0].shift_id"}},
		{name: "negative shift ID", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{{ShiftID: -4, Name: "Anna", Status: "assigned"}}}, want: []string{"ops[0].shift_id"}},
		{name: "empty name", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{{ShiftID: 1, Name: "  ", Status: "assigned"}}}, want: []string{"ops[0].name"}},
		{name: "non-positive lock ID", req: model.CoordinationApplyRequest{Lock: []int64{2, 0}}, want: []string{"lock[1]"}},
		{name: "errors of several operations are collected", req: model.CoordinationApplyRequest{Ops: []model.CoordinationOp{
			coordOp("bogus"), {ShiftID: 1, Name: "", Status: "assigned"},
		}}, want: []string{"ops[0].status", "ops[1].name"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := tc.req
			r := ValidateCoordinationApply(&req)
			if tc.wantOK {
				if r.HasErrors() {
					t.Fatalf("unexpected errors: %+v", r.Errors)
				}
				return
			}
			sameFields(t, r, tc.want)
		})
	}
}

func TestValidateCoordinationApplySanitisesNames(t *testing.T) {
	req := model.CoordinationApplyRequest{Ops: []model.CoordinationOp{{ShiftID: 1, Name: "  Anna  ", Status: "signed_up"}}}
	if r := ValidateCoordinationApply(&req); r.HasErrors() {
		t.Fatalf("unexpected errors: %+v", r.Errors)
	}
	if req.Ops[0].Name != "Anna" {
		t.Errorf("name = %q, want %q", req.Ops[0].Name, "Anna")
	}

	// Markup is removed from the name, not stored as is
	req = model.CoordinationApplyRequest{Ops: []model.CoordinationOp{{ShiftID: 1, Name: "<b>Ben</b>", Status: "signed_up"}}}
	if r := ValidateCoordinationApply(&req); r.HasErrors() {
		t.Fatalf("unexpected errors: %+v", r.Errors)
	}
	if strings.ContainsAny(req.Ops[0].Name, "<>") {
		t.Errorf("name still contains markup: %q", req.Ops[0].Name)
	}
}

func TestValidateCoordinationDraft(t *testing.T) {
	cases := []struct {
		name string
		req  model.CoordinationDraftRequest
		want []string
	}{
		{name: "valid draft", req: model.CoordinationDraftRequest{Name: "Variant A", Ops: []model.CoordinationOp{coordOp("assigned")}}},
		{name: "draft without operations is valid", req: model.CoordinationDraftRequest{Name: "Empty"}},
		{name: "empty name", req: model.CoordinationDraftRequest{Name: ""}, want: []string{"name"}},
		{name: "blank name", req: model.CoordinationDraftRequest{Name: "   "}, want: []string{"name"}},
		{name: "name at the limit", req: model.CoordinationDraftRequest{Name: strings.Repeat("a", MaxDraftNameLength)}},
		{name: "name over the limit", req: model.CoordinationDraftRequest{Name: strings.Repeat("a", MaxDraftNameLength+1)}, want: []string{"name"}},
		{name: "operation with unknown status", req: model.CoordinationDraftRequest{Name: "A", Ops: []model.CoordinationOp{coordOp("done")}}, want: []string{"ops[0].status"}},
		{name: "operation without shift", req: model.CoordinationDraftRequest{Name: "A", Ops: []model.CoordinationOp{{Name: "Anna", Status: "remove"}}}, want: []string{"ops[0].shift_id"}},
		{name: "too many operations", req: model.CoordinationDraftRequest{Name: "A", Ops: make([]model.CoordinationOp, MaxApplyOps+1)}, want: []string{"ops"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := tc.req
			r := ValidateCoordinationDraft(&req)
			sameFields(t, r, tc.want)
		})
	}
}

func TestValidateCoordinationDraftNilOpsBecomeEmpty(t *testing.T) {
	req := model.CoordinationDraftRequest{Name: "A"}
	ValidateCoordinationDraft(&req)
	if req.Ops == nil || len(req.Ops) != 0 {
		t.Errorf("ops = %#v, want empty non-nil slice", req.Ops)
	}
}
