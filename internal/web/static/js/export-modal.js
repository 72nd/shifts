import { Modal } from './modal.js';
import { loadPdfMake, downloadBlob, slug, loadPersonData, loadLogo } from './export/common.js';

// Browser PDF formats: builder module, builder function and file name prefix.
const PDF_BUILDERS = {
    poster: { module: './export/poster.js', build: 'buildPoster', prefix: 'poster' },
    shift_list: { module: './export/shift-list.js', build: 'buildShiftList', prefix: 'shift-list' },
    open_pdf: { module: './export/open-shifts.js', build: 'buildOpenShifts', prefix: 'open-shifts' },
    personal_pdf: { module: './export/personal-plan.js', build: 'buildPersonalPlan', prefix: 'personal-plan', personal: true },
    person_list: { module: './export/person-list.js', build: 'buildPersonList', prefix: 'person-list', needsPeople: true },
};

export class ExportModal extends Modal {
    constructor(planToken, adminToken, filterManager) {
        super('export_modal');
        this.planToken = planToken;
        this.adminToken = adminToken;
        this.filterManager = filterManager;
        this.reset();
    }

    reset() {
        super.clearError();
        this.exportFormat = 'json';
        this.isExporting = false;
        this.useFilters = false;
        // PDF options (poster)
        const locale = window.AlpineI18n && window.AlpineI18n.locale;
        this.pdfLang = locale === 'en' ? 'en' : 'de';
        this.withQr = false;
        this.shiftGrouping = 'time';
        this.personSort = 'name';
        this.personFields = true;
        this.personPaper = 'A4';
        this.person = ''; // personal plan: '' = all persons
        this.personNames = [];
        this.personQuery = '';
        this.personTyped = false;
        this.personOpen = false;
        this.personActive = 0;
        this.personLoading = false;
        this.personError = '';
    }

    open() {
        this.reset();
        super.open();
    }

    activeFilterCount() {
        if (!this.filterManager) return 0;
        return this.filterManager.getActiveFilterCount();
    }

    /** Formats rendered in the browser with pdfmake (the others come from the server). */
    isBrowserPdf() {
        return Object.hasOwn(PDF_BUILDERS, this.exportFormat);
    }

    /** The QR code is switched on when entering the format where the sheet is meant to get people to sign up. */
    onFormatChange() {
        if (this.exportFormat === 'person_list') this.useFilters = false; // the list always covers everybody
        if (this.exportFormat === 'open_pdf' || this.exportFormat === 'personal_pdf') this.withQr = true;
        if (this.exportFormat === 'personal_pdf') {
            this.useFilters = false; // the person list is complete, filters do not apply
            this.loadPersonNames();
        }
    }

    /** Fills the person selection of the personal plan from the plan's participants. */
    async loadPersonNames() {
        this.personLoading = true;
        this.personError = '';
        const tr = (key, params) => AlpineI18n.t('shift_plans.view.export_modal.' + key, params);
        try {
            const response = await fetch(`/api/plans/${this.planToken}/export?format=json`, { headers: { 'X-Admin-Token': this.adminToken || '' } });
            if (!response.ok) {
                const reason = response.status === 401 || response.status === 403
                    ? tr('personal_load_denied', { status: response.status })
                    : tr('personal_load_http', { status: response.status, text: response.statusText || '' });
                this.personError = reason;
                return;
            }
            const { personalPeople } = await import('./export/personal-people.js');
            this.personNames = personalPeople(await response.json()).map((p) => p.name);
        } catch (e) {
            this.personError = tr('personal_load_failed', { reason: e.message });
        } finally {
            this.personLoading = false;
        }
    }

    /** Names matching the filter text of the person combobox (all of them while the text is not being edited). */
    filteredPersonNames() {
        const q = this.personQuery.trim().toLocaleLowerCase();
        return this.personTyped && q ? this.personNames.filter((n) => n.toLocaleLowerCase().includes(q)) : this.personNames;
    }

    /** Options of the combobox: "all persons" (value '') first, then the filtered names. */
    personOptions() {
        return ['', ...this.filteredPersonNames()];
    }

    openPersonList() {
        this.personOpen = true;
        this.personActive = Math.max(0, this.personOptions().indexOf(this.person));
    }

    typePerson() {
        this.personTyped = true;
        this.personOpen = true;
        this.personActive = this.filteredPersonNames().length > 0 ? 1 : 0;
    }

    choosePerson(name) {
        this.person = name;
        this.personQuery = name;
        this.personTyped = false;
        this.personOpen = false;
    }

    /** Keyboard handling of the combobox input: arrows move, Enter chooses, Escape closes the list only. */
    personKey(event) {
        const options = this.personOptions();
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!this.personOpen) return this.openPersonList();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            this.personActive = (this.personActive + step + options.length) % options.length;
        } else if (event.key === 'Enter' && this.personOpen) {
            event.preventDefault();
            this.choosePerson(options[this.personActive] ?? '');
        } else if (event.key === 'Escape' && this.personOpen) {
            event.stopPropagation(); // do not close the dialog
            event.preventDefault();
            this.personOpen = false;
            this.personQuery = this.person;
            this.personTyped = false;
        }
    }

    async downloadExport(openInTab = false) {
        // A tab has to be opened right in the click, before any await, or the browser blocks it.
        let tab = null;
        if (this.isBrowserPdf() && openInTab) {
            tab = window.open('', '_blank');
        }
        try {
            this.isExporting = true;
            super.clearError();

            // Browser PDFs are built from the JSON export
            const serverFormat = this.isBrowserPdf() ? 'json' : this.exportFormat;
            let url = `/api/plans/${this.planToken}/export?format=${serverFormat}`;

            // Add filter parameters if useFilters is enabled
            if (this.useFilters && this.exportFormat !== 'person_list' && this.filterManager) {
                const filterParams = this.buildFilterParams();
                if (filterParams) {
                    url += '&' + filterParams;
                }
            }

            const options = {
                method: 'GET',
                headers: {
                    'X-Admin-Token': this.adminToken || ''
                }
            };

            // person master data is not part of the export JSON; load it in parallel
            this.personData = PDF_BUILDERS[this.exportFormat]?.needsPeople ? loadPersonData(this.planToken, this.adminToken) : null;
            this.personData?.catch(() => {}); // the error is raised where it is awaited
            const response = await fetch(url, options);
            
            if (!response.ok) {
                const errorMessage = AlpineI18n.t('shift_plans.view.export_modal.error');
                if (tab) tab.close();
                await this.handleResponseError(response, errorMessage, {
                    url,
                    method: options.method,
                    headers: options.headers
                });
                return false;
            }

            if (this.isBrowserPdf()) {
                await this.renderPdf(await response.json(), tab);
                this.close();
                return true;
            }

            // Get the filename from the Content-Disposition header or use a default
            let filename = 'shift-plan.json';
            const contentDisposition = response.headers.get('Content-Disposition');
            if (contentDisposition) {
                const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(contentDisposition);
                if (matches != null && matches[1]) {
                    filename = matches[1].replace(/['"]/g, '');
                }
            }

            // Download the file
            const blob = await response.blob();
            const url2 = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url2;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url2);
            document.body.removeChild(a);

            this.close();
            return true;
        } catch (error) {
            console.error('Export error:', error);
            if (tab) tab.close();
            const emptyKey = { open_pdf: 'error_empty_open', personal_pdf: 'error_empty_personal', person_list: 'error_empty_people' }[this.exportFormat] || 'error_empty';
            const key = error.code === 'empty' ? emptyKey : error.code === 'people' ? 'error_people' : 'error';
            this.setServerError(
                AlpineI18n.t('shift_plans.view.export_modal.' + key).replace('{detail}', error.message),
                {
                    message: error.message,
                    stack: error.stack,
                    type: 'export_error'
                }
            );
            return false;
        } finally {
            this.isExporting = false;
        }
    }

    async renderPdf(data, tab) {
        const spec = PDF_BUILDERS[this.exportFormat];
        const [builders] = await Promise.all([import(spec.module), loadPdfMake()]);
        if (spec.needsPeople) {
            // person master data is not part of the export JSON
            let extra;
            try {
                extra = await this.personData;
            } catch (e) {
                e.code = 'people'; // shown with the precise reason instead of the generic export error
                throw e;
            }
            data = { ...data, plan: { ...data.plan, fields: extra.fields }, people: extra.people };
        }
        const logo = await loadLogo();
        const messages = window.AlpineI18n.messages[this.pdfLang];
        const opts = { lang: this.pdfLang, withQr: this.withQr, sort: this.personSort, grouping: this.shiftGrouping, withFields: this.personFields, paper: this.personPaper };
        if (spec.personal) {
            const { personalPeople } = await import('./export/personal-people.js');
            opts.people = personalPeople(data);
            opts.person = this.person || null;
        }
        const doc = builders[spec.build](data, opts, messages, logo);
        if (doc.content.length === 0) {
            const err = new Error('nothing to export');
            err.code = 'empty';
            throw err;
        }
        const blob = await window.pdfMake.createPdf(doc).getBlob();
        if (tab) {
            const url = URL.createObjectURL(blob);
            tab.location.href = url;
            setTimeout(() => URL.revokeObjectURL(url), 300000);
        } else {
            downloadBlob(blob, `${spec.prefix}-${slug(data.plan.title_en || data.plan.title_de)}.pdf`);
        }
    }

    buildFilterParams() {
        if (!this.filterManager) return '';

        const params = new URLSearchParams();

        // Add type IDs filter
        if (this.filterManager.selectedTypes && this.filterManager.selectedTypes.length > 0) {
            params.append('type_ids', this.filterManager.selectedTypes.join(','));
        }

        // Add day filter
        if (this.filterManager.selectedDay) {
            params.append('day', this.filterManager.selectedDay);
        }

        // Add status filter
        if (this.filterManager.selectedStatus && this.filterManager.selectedStatus !== 'all') {
            params.append('status', this.filterManager.selectedStatus);
        }

        // Add search query
        if (this.filterManager.searchQuery && this.filterManager.searchQuery.trim()) {
            params.append('search', this.filterManager.searchQuery.trim());
        }

        return params.toString();
    }
} 