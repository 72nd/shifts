import { Modal } from './modal.js';
import { ShiftMultiModal } from './shift-multi-modal.js';
import {
    parseDate, parseDateTime, serializeDateTime, toInputValue, fromInputValue,
    addMinutes, addDays, logicalDay, daysBetween, minutesOfDay,
} from './datetime.js';

// Minutes after midnight for an "HH:MM" boundary string; 0 if invalid.
function boundaryToMinutes(boundary) {
    const m = /^(\d{1,2}):(\d{2})/.exec(boundary || '');
    if (!m) return 0;
    return Math.min(+m[1] * 60 + +m[2], 24 * 60 - 1);
}

export class ShiftModal extends Modal {
    constructor(planStartDate, shiftTypes, planToken, adminToken, onSuccess, planDayBoundary = '00:00', multilingual = false) {
        super('shift_modal');
        this.planStartDate = planStartDate;
        this.shiftTypes = shiftTypes;
        this.planToken = planToken;
        this.adminToken = adminToken;
        this.onSuccess = onSuccess;
        this.planDayBoundary = boundaryToMinutes(planDayBoundary);
        this.multilingual = multilingual;
        this.multi = new ShiftMultiModal(this);
        this.reset();
    }

    reset() {
        super.clearError();
        this.errors = {}; // Field-level validation errors
        this.currentShift = null;
        this.currentShiftType = null;
        this.isDuplicating = false;
        this.type_id = '';
        this.start_time = '';
        this.duration = 60;
        this.required = 1;
        this.comment_de = '';
        this.comment_en = '';
        this.link_url = '';
        this.link_label_de = '';
        this.link_label_en = '';
        this.relative_day = 1;
        this.isUnlimited = false;
        // Coordination overrides; empty = as the shift type (only editable for an existing shift)
        this.load_factor = '';
        this.popularity = '';
        this.exp_min_count = '';
        this.exp_min_level = '';
    }

    openWith(shift = null, type = null, isDuplicating = false, presetStart = null) {
        this.reset();
        this.currentShift = isDuplicating ? null : shift;
        this.currentShiftType = type;
        this.isDuplicating = isDuplicating;

        if (shift) {
            // Edit or duplicate mode
            const startTime = parseDateTime(shift.start_time);
            if (!startTime) {
                console.error('Invalid shift start_time:', shift.start_time);
                this.setServerError('Invalid shift date format');
                return;
            }

            this.type_id = type.id;
            this.duration = shift.duration;
            this.required = shift.required;
            this.isUnlimited = shift.required === -1;
            this.comment_de = shift.comment_de || '';
            this.comment_en = shift.comment_en || '';
            this.link_url = shift.link_url || '';
            this.link_label_de = shift.link_label_de || '';
            this.link_label_en = shift.link_label_en || '';
            if (!isDuplicating) {
                this.load_factor = shift.load_factor != null ? String(shift.load_factor) : '';
                this.popularity = shift.popularity || '';
                this.exp_min_count = shift.exp_min_count != null ? String(shift.exp_min_count) : '';
                this.exp_min_level = shift.exp_min_level || '';
            }

            // For duplication, move the start time on by the duration
            const start = isDuplicating ? addMinutes(startTime, shift.duration) : startTime;
            this.start_time = toInputValue(start);
            this.relative_day = this.getRelativeDayFromDate(start);
        } else {
            // Create mode: first plan day at 10:00
            const planStart = parseDate(this.planStartDate);
            if (!planStart) {
                console.error('Invalid plan start date:', this.planStartDate);
                this.setServerError('Invalid plan start date');
                return;
            }

            this.type_id = type ? type.id : '';
            const start = presetStart || addMinutes(planStart, 10 * 60);
            this.start_time = toInputValue(start);
            this.relative_day = this.getRelativeDayFromDate(start);
        }

        this.open();
    }

    validate() {
        this.errors = {};
        let isValid = true;

        // Validate required fields
        if (!this.start_time) {
            this.errors.start_time = AlpineI18n.t('shift_plans.view.error_start_time_required');
            isValid = false;
        }

        const duration = parseInt(this.duration);
        if (isNaN(duration) || duration < 1) {
            this.errors.duration = AlpineI18n.t('shift_plans.view.error_duration_required');
            isValid = false;
        }

        // Only validate required participants if not unlimited
        if (!this.isUnlimited) {
            const required = parseInt(this.required);
            if (isNaN(required) || required < 1) {
                this.errors.required = AlpineI18n.t('shift_plans.view.error_required_participants_required');
                isValid = false;
            }
        }

        // Validate shift type selection when creating a new shift
        if (!this.currentShift && !this.type_id) {
            this.errors.type_id = AlpineI18n.t('shift_plans.view.error_shift_type_required');
            isValid = false;
        }

        // Link: http(s) only, a label needs a URL, a bilingual plan needs both labels or none
        const url = this.link_url.trim();
        if (url && !/^https?:\/\/\S+$/i.test(url)) {
            this.errors.link_url = AlpineI18n.t('shift_plans.view.link_url_invalid');
            isValid = false;
        }
        const de = this.link_label_de.trim();
        const en = this.link_label_en.trim();
        if (!url && (de || en)) {
            this.errors.link_label_en = AlpineI18n.t('shift_plans.view.link_label_without_url');
            isValid = false;
        } else if (this.multilingual && url && Boolean(de) !== Boolean(en)) {
            this.errors[de ? 'link_label_en' : 'link_label_de'] = AlpineI18n.t('shift_plans.view.link_label_both');
            isValid = false;
        }

        return isValid;
    }

    /** The link fields as the API wants them (a monolingual plan keeps its label in link_label_en, like comments). */
    linkPayload() {
        return {
            link_url: this.link_url.trim(),
            link_label_de: this.multilingual ? this.link_label_de.trim() : '',
            link_label_en: this.link_label_en.trim()
        };
    }

    async submit() {
        if (!this.validate()) return false;

        // Find the current shift type based on type_id
        const typeId = this.currentShift ? this.currentShiftType.id : this.type_id;
        const type = this.shiftTypes.find(t => t.id === parseInt(typeId));
        
        if (!type) {
            this.errors.type_id = AlpineI18n.t('shift_plans.view.error_invalid_shift_type');
            return false;
        }

        let success = false;
        if (this.currentShift) {
            success = await this.updateShift(type);
        } else {
            success = await this.createShift(type);
        }

        if (success) {
            this.close();
            return true;
        }
        
        return false;
    }

    /** The four coordination overrides as the API wants them (null = as the type). */
    overridesPayload() {
        const factor = String(this.load_factor).trim().replace(',', '.');
        const count = String(this.exp_min_count).trim();
        return {
            load_factor: factor === '' ? null : Number(factor),
            popularity: this.popularity || null,
            exp_min_count: count === '' ? null : parseInt(count),
            exp_min_level: this.exp_min_level || null
        };
    }

    /** Short text for the collapsed section: the overrides that are set. */
    coordSummary() {
        const o = this.overridesPayload();
        const parts = [];
        if (o.load_factor !== null) parts.push(`${AlpineI18n.t('coord.load_factor')} ${o.load_factor}`);
        if (o.popularity) parts.push(AlpineI18n.t(`coord.popularity_${o.popularity}`));
        if (o.exp_min_count !== null) parts.push(AlpineI18n.t('coord.exp_need'));
        return parts.join(', ');
    }

    async updateShift(type) {
        // Validate the start time before sending
        const startTime = fromInputValue(this.start_time);
        if (!startTime) {
            console.error('Invalid start time for shift update:', this.start_time);
            this.setServerError('Invalid start time format');
            return false;
        }
        
        const url = `/api/plans/${this.planToken}/shifts/${this.currentShift.id}`;
        const options = {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Token': this.adminToken
            },
            body: JSON.stringify({
                start_time: serializeDateTime(startTime),
                duration: parseInt(this.duration),
                required: this.isUnlimited ? -1 : parseInt(this.required),
                comment_de: this.comment_de,
                comment_en: this.comment_en,
                ...this.linkPayload(),
                type_id: type.id,
                ...this.overridesPayload()
            })
        };
        
        const errorMessage = AlpineI18n.t('shift_plans.view.error_updating_shift');
        
        const { data } = await this.sendRequest(url, options, errorMessage);
        
        if (data !== null) {
            // Create updated shift object
            const updatedShift = {
                ...this.currentShift,
                start_time: serializeDateTime(startTime),
                duration: parseInt(this.duration),
                required: this.isUnlimited ? -1 : parseInt(this.required),
                comment_de: this.comment_de,
                comment_en: this.comment_en,
                ...this.linkPayload(),
                type_id: type.id,
                ...this.overridesPayload()
            };

            // Notify about successful update
            if (this.onSuccess) {
                this.onSuccess([updatedShift]);
            }
            
            return true;
        }
        
        return false;
    }

    async createShift(type) {
        const startTime = fromInputValue(this.start_time);
        if (!startTime) {
            console.error('Invalid start time for shift creation:', this.start_time);
            this.setServerError('Invalid start time format');
            return false;
        }

        const url = `/api/plans/${this.planToken}/shifts`;
        const options = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Token': this.adminToken
            },
            body: JSON.stringify({
                type_id: type.id,
                start_time: serializeDateTime(startTime),
                duration: parseInt(this.duration),
                required: this.isUnlimited ? -1 : parseInt(this.required),
                comment_de: this.comment_de,
                comment_en: this.comment_en,
                ...this.linkPayload()
            })
        };

        const { data } = await this.sendRequest(url, options, AlpineI18n.t('shift_plans.view.error_creating_shift'));
        if (data === null) return false;

        if (this.onSuccess) {
            this.onSuccess([data]);
        }
        return true;
    }

    /** Hands the entered values over to the "several shifts" dialog (type, start, duration, participants). */
    openMulti() {
        const [date, time] = (this.start_time || '').split('T');
        const duration = parseInt(this.duration);
        const required = this.isUnlimited ? -1 : parseInt(this.required);
        this.close();
        this.multi.openWith(this.type_id, {
            date: date || '',
            time: time || '',
            duration: duration >= 1 ? duration : 60,
            required: required >= 1 || required === -1 ? required : 1
        });
    }

    getRelativeDayFromDate(date) {
        const planStart = parseDate(this.planStartDate);
        if (!planStart || !date) {
            console.warn('Invalid date detected in getRelativeDayFromDate:', {
                planStartDate: this.planStartDate,
                date: date
            });
            return 1; // Default to day 1
        }
        return daysBetween(planStart, logicalDay(date, this.planDayBoundary)) + 1;
    }

    updateStartTimeFromRelativeDay() {
        const planStart = parseDate(this.planStartDate);
        if (!planStart) {
            console.error('Invalid plan start date:', this.planStartDate);
            return; // Don't update if plan start date is invalid
        }

        const day = addDays(planStart, (parseInt(this.relative_day) || 1) - 1);
        const current = fromInputValue(this.start_time);
        // Keep the time of day; fall back to 09:00 if the field is empty or invalid
        const minutes = current ? minutesOfDay(current) : 9 * 60;
        this.start_time = toInputValue(addMinutes(day, minutes));
    }

    toggleUnlimited() {
        if (this.isUnlimited) {
            this.required = -1;
        } else {
            this.required = 1;
        }
    }
} 