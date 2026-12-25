package model

// =============================================================================
// Program items
//
// A program item is something that happens at the event (a talk, an act). It is linked to shift types;
// it belongs to a shift if the shift's type is linked and their times overlap.
// =============================================================================

// ProgramItemRequest creates or replaces a program item
type ProgramItemRequest struct {
	// Start time as local time of the plan without offset (YYYY-MM-DDTHH:MM[:SS])
	StartTime DateTime `json:"start_time"`
	// Duration in minutes
	Duration int `json:"duration"`
	// Title in German (only used in multilingual plans)
	TitleDE string `json:"title_de"`
	// Title in English
	TitleEN string `json:"title_en"`
	// Optional description in German (supports Markdown)
	DescriptionDE string `json:"description_de"`
	// Optional description in English (supports Markdown)
	DescriptionEN string `json:"description_en"`
	// Optional http/https URL with more information
	LinkURL string `json:"link_url"`
	// Optional button label of the link in German (only used in multilingual plans)
	LinkLabelDE string `json:"link_label_de"`
	// Optional button label of the link in English
	LinkLabelEN string `json:"link_label_en"`
	// Optional second link, same rules as link_url
	Link2URL string `json:"link2_url"`
	// Optional button label of the second link in German (only used in multilingual plans)
	Link2LabelDE string `json:"link2_label_de"`
	// Optional button label of the second link in English
	Link2LabelEN string `json:"link2_label_en"`
	// ID of the item in the system it came from (for example the Hub); unique in the plan, "" = none.
	// When replacing an item, omitted or null keeps it.
	ExternalID *string `json:"external_id,omitempty"`
	// Shift types the item belongs to
	TypeIDs []int64 `json:"type_ids"`
}

// ProgramItemPatch changes the given fields of one item in a batch update
type ProgramItemPatch struct {
	// ID of the item
	ID            int64     `json:"id"`
	StartTime     *DateTime `json:"start_time,omitempty"`
	Duration      *int      `json:"duration,omitempty"`
	TitleDE       *string   `json:"title_de,omitempty"`
	TitleEN       *string   `json:"title_en,omitempty"`
	DescriptionDE *string   `json:"description_de,omitempty"`
	DescriptionEN *string   `json:"description_en,omitempty"`
	LinkURL       *string   `json:"link_url,omitempty"`
	LinkLabelDE   *string   `json:"link_label_de,omitempty"`
	LinkLabelEN   *string   `json:"link_label_en,omitempty"`
	Link2URL      *string   `json:"link2_url,omitempty"`
	Link2LabelDE  *string   `json:"link2_label_de,omitempty"`
	Link2LabelEN  *string   `json:"link2_label_en,omitempty"`
	ExternalID    *string   `json:"external_id,omitempty"`
	// Replaces the linked shift types; [] removes all, omitted or null leaves them
	TypeIDs []int64 `json:"type_ids,omitempty"`
}

// ProgramItem is a program item in API responses and exports
type ProgramItem struct {
	ID            int64    `json:"id"`
	StartTime     DateTime `json:"start_time"`
	Duration      int      `json:"duration"`
	TitleDE       string   `json:"title_de"`
	TitleEN       string   `json:"title_en"`
	DescriptionDE string   `json:"description_de"`
	DescriptionEN string   `json:"description_en"`
	// Rendered HTML of the descriptions (only present if set)
	DescriptionDEHTML *string `json:"description_de_html,omitempty"`
	DescriptionENHTML *string `json:"description_en_html,omitempty"`
	LinkURL           string  `json:"link_url"`
	LinkLabelDE       string  `json:"link_label_de"`
	LinkLabelEN       string  `json:"link_label_en"`
	Link2URL          string  `json:"link2_url"`
	Link2LabelDE      string  `json:"link2_label_de"`
	Link2LabelEN      string  `json:"link2_label_en"`
	ExternalID        string  `json:"external_id"`
	// Linked shift types, never null
	TypeIDs []int64 `json:"type_ids"`
}

// BatchProgramCreateRequest creates several program items at once
type BatchProgramCreateRequest struct {
	Items []ProgramItemRequest `json:"items"`
}

// BatchProgramUpdateRequest changes several program items at once
type BatchProgramUpdateRequest struct {
	Items []ProgramItemPatch `json:"items"`
}

// BatchProgramDeleteRequest deletes several program items at once
type BatchProgramDeleteRequest struct {
	IDs []int64 `json:"ids"`
}

// BatchProgramCreateResponse lists the created items in the order of the request
type BatchProgramCreateResponse struct {
	Created []ProgramItem `json:"created"`
}

// BatchProgramUpdateResponse lists the changed items
type BatchProgramUpdateResponse struct {
	Updated []ProgramItem `json:"updated"`
}

// BatchProgramDeleteResponse lists the deleted IDs
type BatchProgramDeleteResponse struct {
	Deleted []int64 `json:"deleted"`
}
