import { Modal } from './modal.js';
import { safePlanLinkUrl } from './timetable-view-model.js';

const TABS = ['plan', 'links', 'options'];
const MAX_LINKS = 8; // server limit, see internal/validation
const MAX_LABEL = 60;
const MAX_URL = 2048;

// Which tab holds the field of a validation error (links.<i>.<field> belongs to the links tab).
const ERROR_TAB = {
    title_de: 'plan',
    title_en: 'plan',
    description_de: 'plan',
    description_en: 'plan',
    start_date: 'plan',
    end_date: 'plan',
    day_boundary_time: 'plan'
};

function tabOfField(field) {
    return field.startsWith('links.') ? 'links' : ERROR_TAB[field];
}

export class SettingsModal extends Modal {
    constructor(planToken, adminToken, onSuccess) {
        super('settings_modal');
        this.planToken = planToken;
        this.adminToken = adminToken;
        this.onSuccess = onSuccess;
        this.reset();
    }

    reset() {
        super.clearError();
        this.is_multilingual = false;
        this.collaborative_mode = false;
        this.hide_declined = true; // shown as "hide not selected sign-ups"; the API stores show_declined
        this.coordination_enabled = false;
        this.show_event_day = false;
        this.show_handovers = true;
        this.coordination = {}; // coordination settings of the plan, sent back unchanged
        this.title_de = '';
        this.title_en = '';
        this.description_de = '';
        this.description_en = '';
        this.start_date = '';
        this.end_date = '';
        this.day_boundary_time = '00:00'; // Default to midnight
        this.errors = {}; // Field-level validation errors
        this.tab = 'plan'; // the dialog always opens on the first tab
        this.links = []; // event links: { label_de, label_en, url }
        this.maxLinks = MAX_LINKS;
        this.showDeleteConfirm = false;
        this.deletePassword = '';
        this.deleteError = '';
    }

    openWith(plan) {
        this.reset();
        
        // Fill form with current plan data
        this.is_multilingual = plan.is_multilingual;
        this.collaborative_mode = plan.collaborative_mode || false;
        this.hide_declined = !plan.show_declined;
        this.coordination_enabled = !!plan.coordination_enabled;
        this.show_event_day = !!plan.show_event_day;
        this.show_handovers = plan.show_handovers !== false;
        this.coordination = {
            experience_field_id: plan.experience_field_id ?? null,
            attendance_mode: plan.attendance_mode || 'off',
            default_target_minutes: plan.default_target_minutes ?? null,
            min_rest_minutes: plan.min_rest_minutes ?? null,
            max_day_minutes: plan.max_day_minutes ?? null
        };
        this.title_de = plan.title_de || '';
        this.title_en = plan.title_en || '';
        this.description_de = plan.description_de || '';
        this.description_en = plan.description_en || '';
        this.day_boundary_time = plan.day_boundary_time || '00:00';
        // Deep copy, so that Cancel leaves the plan untouched
        this.links = (plan.links || []).map(l => ({ label_de: l.label_de || '', label_en: l.label_en || '', url: l.url || '' }));

        // Plan dates are plain YYYY-MM-DD strings, usable as input values as they are
        this.start_date = plan.start_date || '';
        this.end_date = plan.end_date || '';

        this.open();
    }

    setTab(name) {
        if (TABS.includes(name)) this.tab = name;
    }

    /** Moves focus between tabs with the arrow keys (WAI-ARIA tabs pattern). */
    tabKey(event) {
        const i = TABS.indexOf(this.tab);
        let next = null;
        if (event.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
        else if (event.key === 'ArrowLeft') next = TABS[(i + TABS.length - 1) % TABS.length];
        else if (event.key === 'Home') next = TABS[0];
        else if (event.key === 'End') next = TABS[TABS.length - 1];
        if (!next) return;
        event.preventDefault();
        this.setTab(next);
        // Alpine runs this after the DOM update of the new tab state
        setTimeout(() => document.getElementById(`settings-tab-${next}`)?.focus(), 0);
    }

    /** True if a field of this tab has a validation error. */
    tabError(name) {
        return Object.keys(this.errors).some(field => this.errors[field] && tabOfField(field) === name);
    }

    /**
     * Scope for the page-tabs partial: its names, delegated to the current modal.
     * current() looks the modal up on every call, because the plan view replaces
     * its settingsModal instance (a captured `this` would go stale).
     */
    tabScope(current) {
        return {
            tabs: TABS,
            tabPrefix: 'settings',
            get tab() { return current().tab; },
            tabLabel: name => AlpineI18n.t(`shift_plans.settings.tab_${name}`),
            tabCount: name => (name === 'links' ? current().links.length : 0),
            tabError: name => current().tabError(name),
            setTab: name => current().setTab(name),
            tabKey: event => current().tabKey(event)
        };
    }

    addLink() {
        if (this.links.length >= MAX_LINKS) return;
        this.links.push({ label_de: '', label_en: '', url: '' });
        setTimeout(() => {
            document.querySelector('#settings-panel-links li:last-child input')?.focus();
        }, 0);
    }

    removeLink(i) {
        this.links.splice(i, 1);
    }

    moveLink(i, delta) {
        const j = i + delta;
        if (j < 0 || j >= this.links.length) return;
        [this.links[i], this.links[j]] = [this.links[j], this.links[i]];
    }

    /** Field errors of the link rows, keys "links.<i>.label_de|label_en|url". */
    validateLinks() {
        let isValid = true;
        this.links.forEach((link, i) => {
            const key = field => `links.${i}.${field}`;
            if (this.is_multilingual && !link.label_de.trim()) {
                this.errors[key('label_de')] = AlpineI18n.t('shift_plans.settings.link_label_required');
                isValid = false;
            }
            if (!link.label_en.trim()) {
                this.errors[key('label_en')] = AlpineI18n.t('shift_plans.settings.link_label_required');
                isValid = false;
            }
            if (link.label_de.length > MAX_LABEL || link.label_en.length > MAX_LABEL) {
                const field = link.label_en.length > MAX_LABEL ? 'label_en' : 'label_de';
                this.errors[key(field)] = AlpineI18n.t('shift_plans.new.error_title_too_long', { max: MAX_LABEL });
                isValid = false;
            }
            if (!safePlanLinkUrl(link.url.trim()) || link.url.trim().length > MAX_URL) {
                this.errors[key('url')] = AlpineI18n.t('shift_plans.settings.link_url_invalid');
                isValid = false;
            }
        });
        return isValid;
    }

    /** After a failed validation: show the first tab with an error and focus its first invalid field. */
    revealError() {
        const first = TABS.find(name => this.tabError(name));
        if (!first) return;
        this.setTab(first);
        setTimeout(() => {
            document.querySelector(`#settings-panel-${first} [aria-invalid="true"]`)?.focus();
        }, 0);
    }

    validate() {
        this.errors = {};
        let isValid = true;

        // Validate required fields
        if (!this.title_en) {
            this.errors.title_en = AlpineI18n.t('shift_plans.new.error_title_required');
            isValid = false;
        } else if (this.title_en.trim().length > 150) {
            this.errors.title_en = AlpineI18n.t('shift_plans.new.error_title_too_long', { max: 150 });
            isValid = false;
        }

        if (this.is_multilingual && !this.title_de) {
            this.errors.title_de = AlpineI18n.t('shift_plans.new.error_title_required');
            isValid = false;
        } else if (this.is_multilingual && this.title_de.trim().length > 150) {
            this.errors.title_de = AlpineI18n.t('shift_plans.new.error_title_too_long', { max: 150 });
            isValid = false;
        }

        // Beschreibungen sind jetzt optional

        if (!this.start_date) {
            this.errors.start_date = AlpineI18n.t('shift_plans.new.error_start_date_required');
            isValid = false;
        }

        if (!this.end_date) {
            this.errors.end_date = AlpineI18n.t('shift_plans.new.error_end_date_required');
            isValid = false;
        }

        // Validate date range
        if (this.start_date && this.end_date) {
            // YYYY-MM-DD strings compare correctly as strings
            if (this.end_date < this.start_date) {
                this.errors.end_date = AlpineI18n.t('shift_plans.new.error_end_date_before_start');
                isValid = false;
            }
        }

        // Validate time format
        if (!this.day_boundary_time || !/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/.test(this.day_boundary_time)) {
            this.errors.day_boundary_time = AlpineI18n.t('shift_plans.settings.error_invalid_time');
            isValid = false;
        }

        if (!this.validateLinks()) isValid = false;

        return isValid;
    }

    async submit() {
        // Completely empty link rows are dropped silently
        this.links = this.links.filter(l => l.label_de.trim() || l.label_en.trim() || l.url.trim());

        // Bei Validierungsfehlern zeigen wir nur die Feldfehlermeldungen an
        // und aktivieren nicht das Error-Display
        if (!this.validate()) {
            this.revealError();
            return false;
        }

        const url = `/api/plans/${this.planToken}`;
        const options = {
            method: 'PUT',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Token': this.adminToken || '' // Stelle sicher, dass adminToken nicht undefined ist
            },
            body: JSON.stringify({
                is_multilingual: this.is_multilingual,
                collaborative_mode: this.collaborative_mode,
                coordination_enabled: this.coordination_enabled,
                show_event_day: this.show_event_day,
                show_handovers: this.show_handovers,
                title_de: this.is_multilingual ? this.title_de : null,
                title_en: this.title_en,
                description_de: this.is_multilingual ? this.description_de : null,
                description_en: this.description_en,
                start_date: this.start_date,
                end_date: this.end_date,
                day_boundary_time: this.day_boundary_time,
                ...this.coordination,
                show_declined: !this.hide_declined,
                // Always sent: the form knows the whole list ([] removes all links)
                links: this.links.map(l => ({
                    label_de: this.is_multilingual ? l.label_de.trim() : '',
                    label_en: l.label_en.trim(),
                    url: l.url.trim()
                }))
            })
        };
        
        // Debug-Ausgabe für Fehlersuche
        console.log('Sending settings update with options:', {
            url,
            method: options.method,
            headers: { ...options.headers, 'X-Admin-Token': this.adminToken ? '[REDACTED]' : 'empty' },
            body: JSON.parse(options.body)
        });
        
        const errorMessage = AlpineI18n.t('shift_plans.view.error_updating_settings');
        
        // Verwende die aktualisierte sendRequest-Methode
        const { data } = await this.sendRequest(url, options, errorMessage);
        
        if (data !== null) {
            // Close modal and notify parent about success
            this.close();
            if (this.onSuccess) {
                this.onSuccess(data);
            }
            return true;
        }
        
        return false;
    }

    cancelDelete() {
        this.showDeleteConfirm = false;
        this.deletePassword = '';
        this.deleteError = '';
    }

    async confirmDelete() {
        this.deleteError = '';

        // Verify the password matches the admin token
        if (this.deletePassword !== this.adminToken) {
            this.deleteError = AlpineI18n.t('shift_plans.settings.delete_wrong_password');
            return;
        }

        const url = `/api/plans/${this.planToken}`;
        const options = {
            method: 'DELETE',
            headers: {
                'X-Admin-Token': this.adminToken
            }
        };

        const errorMessage = AlpineI18n.t('shift_plans.settings.delete_error');
        console.log('Sending delete request...', { url, options: { ...options, headers: { 'X-Admin-Token': '[REDACTED]' } } });
        
        const response = await this.sendRequest(url, options, errorMessage);
        console.log('Delete response:', response);

        // Check for successful deletion (HTTP 204 No Content)
        if (response.status === 204) {
            console.log('Delete successful, redirecting to confirmation page...');
            // Close modal and redirect to deletion confirmation page
            this.close();
            // Ensure the redirection happens after a small delay to allow the modal to close
            setTimeout(() => {
                window.location.href = '/plan-deleted';
            }, 100);
        }
    }
} 