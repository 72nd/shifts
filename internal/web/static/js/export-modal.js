import { Modal } from './modal.js';
import { loadPdfMake, downloadBlob, slug, loadPersonData, loadLogo } from './export/common.js';

// Browser PDF formats: builder module, builder function and file name prefix.
const PDF_BUILDERS = {
    poster: { module: './export/poster.js', build: 'buildPoster', prefix: 'poster' },
    shift_list: { module: './export/shift-list.js', build: 'buildShiftList', prefix: 'shift-list' },
    open_pdf: { module: './export/open-shifts.js', build: 'buildOpenShifts', prefix: 'open-shifts' },
    personal_pdf: { module: './export/personal-plan.js', build: 'buildPersonalPlan', prefix: 'personal-plan', personal: true },
    person_list: { module: './export/person-list.js', build: 'buildPersonList', prefix: 'person-list', needsPeople: true },
    matrix: { module: './export/matrix.js', build: 'buildMatrix', prefix: 'matrix', needsPeople: true },
    heatmap: { module: './export/heatmap.js', build: 'buildHeatmap', prefix: 'heatmap' },
    timeline: { module: './export/timeline.js', build: 'buildTimeline', prefix: 'timeline' },
};

// Export formats shown in the picker, grouped by purpose. `options` lists the settings the format offers
// (see the template), `filters` tells whether the plan filters can narrow it, `qr` is the QR default.
const deepFreeze = (o) => Object.freeze(o);
const GROUPS = deepFreeze([
    { id: 'share', label: 'group_share', formats: deepFreeze([
        { id: 'open_pdf', badge: 'PDF', filters: true, qr: true, options: ['lang', 'qr'] },
        { id: 'poster', badge: 'PDF', filters: true, options: ['lang', 'qr'] },
        { id: 'personal_pdf', badge: 'PDF', filters: false, qr: true, options: ['lang', 'qr', 'person'] },
        { id: 'vacancies', badge: 'TXT', filters: true, options: [] },
    ]) },
    { id: 'coord', label: 'group_coord', formats: deepFreeze([
        { id: 'shift_list', badge: 'PDF', filters: true, options: ['lang', 'grouping'] },
        { id: 'person_list', badge: 'PDF', filters: false, options: ['lang', 'sort', 'paper', 'fields'] },
        { id: 'matrix', badge: 'PDF', filters: false, needsCoordination: true, options: ['lang', 'paper'] },
        { id: 'heatmap', badge: 'PDF', filters: false, needsCoordination: true, options: ['lang', 'paper'] },
        { id: 'timeline', badge: 'PDF', filters: false, options: ['lang', 'paper', 'names', 'axis'] },
    ]) },
    { id: 'data', label: 'group_data', formats: deepFreeze([
        { id: 'json', badge: 'JSON', filters: true, options: [] },
        { id: 'csv', badge: 'CSV', filters: true, options: [] },
    ]) },
]);
const FORMATS = Object.fromEntries(GROUPS.flatMap((g) => g.formats).map((f) => [f.id, f]));
const DEFAULT_FORMAT = 'shift_list';
const STORE_KEY = 'shifts.export';

// Memo of the person combobox options (kept outside the reactive modal object so reading it does not trigger effects).
let optionsMemo = { names: null, query: null, typed: null, result: [''] };

export class ExportModal extends Modal {
    constructor(planToken, adminToken, filterManager) {
        super('export_modal');
        this.planToken = planToken;
        this.adminToken = adminToken;
        this.filterManager = filterManager;
        this.coordinationEnabled = false; // set by the plan view before open()
        this.reset();
    }

    reset() {
        super.clearError();
        const saved = this.loadSaved();
        this.exportFormat = Object.hasOwn(FORMATS, saved.format) ? saved.format : DEFAULT_FORMAT;
        this.isExporting = false;
        this.useFilters = false;
        // PDF options (poster)
        const locale = window.AlpineI18n && window.AlpineI18n.locale;
        this.pdfLang = ['de', 'en'].includes(saved.pdfLang) ? saved.pdfLang : (locale === 'en' ? 'en' : 'de');
        this.withQr = FORMATS[this.exportFormat].qr === true;
        this.shiftGrouping = ['time', 'type'].includes(saved.shiftGrouping) ? saved.shiftGrouping : 'time';
        this.personSort = ['name', 'load'].includes(saved.personSort) ? saved.personSort : 'name';
        this.personFields = typeof saved.personFields === 'boolean' ? saved.personFields : true;
        // Paper A4/A3 is remembered separately per format (`papers[formatId]`), see the `personPaper` accessor.
        const savedPapers = saved.papers || {};
        this.papers = {};
        for (const id of ['person_list', 'matrix', 'heatmap', 'timeline']) {
            this.papers[id] = ['A4', 'A3'].includes(savedPapers[id]) ? savedPapers[id] : 'A4';
        }
        this.timelineNames = typeof saved.timelineNames === 'boolean' ? saved.timelineNames : false;
        this.timelineAxis = ['day', 'common'].includes(saved.timelineAxis) ? saved.timelineAxis : 'day';
        this.person = ''; // personal plan: '' = all persons
        this.personNames = Object.freeze([]);
        this.personQuery = '';
        this.personTyped = false;
        this.personOpen = false;
        this.personActive = 0;
        this.personLoading = false;
        this.personError = '';
    }

    open() {
        this.reset();
        if (this.exportFormat === 'personal_pdf') this.loadPersonNames();
        super.open();
    }

    /** Settings of the last export (a per-viewer convenience, works without storage). */
    loadSaved() {
        try {
            return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
        } catch (e) {
            return {};
        }
    }

    saveSettings() {
        try {
            localStorage.setItem(STORE_KEY, JSON.stringify({
                format: this.exportFormat, pdfLang: this.pdfLang, shiftGrouping: this.shiftGrouping,
                personSort: this.personSort, personFields: this.personFields, papers: this.papers,
                timelineNames: this.timelineNames, timelineAxis: this.timelineAxis,
            }));
        } catch (e) { /* storage unavailable */ }
    }

    /** Paper of the chosen format (A4 or A3), separate for every format. */
    get personPaper() {
        return (this.papers && this.papers[this.exportFormat]) || 'A4';
    }

    set personPaper(value) {
        if (this.papers) this.papers[this.exportFormat] = value;
    }

    groups() {
        return GROUPS;
    }

    /** The chosen format needs the coordination, which is switched off for this plan. */
    coordinationOff() {
        return FORMATS[this.exportFormat].needsCoordination === true && !this.coordinationEnabled;
    }

    current() {
        return FORMATS[this.exportFormat];
    }

    /** Whether the chosen format offers the setting (`lang`, `qr`, `person`, `grouping`, `sort`, `paper`, `fields`). */
    has(option) {
        return FORMATS[this.exportFormat].options.includes(option);
    }

    /** Filters apply to the chosen format, and the plan view has some active. */
    canFilter() {
        return FORMATS[this.exportFormat].filters && this.activeFilterCount() > 0;
    }

    activeFilterCount() {
        if (!this.filterManager) return 0;
        return this.filterManager.getActiveFilterCount();
    }

    /** Formats rendered in the browser with pdfmake (the others come from the server). */
    isBrowserPdf() {
        return Object.hasOwn(PDF_BUILDERS, this.exportFormat);
    }

    /** Picks a format. The QR code is switched on for the sheets meant to get people to sign up. */
    selectFormat(id) {
        if (!Object.hasOwn(FORMATS, id) || id === this.exportFormat) return;
        this.exportFormat = id;
        if (FORMATS[id].qr !== undefined) this.withQr = FORMATS[id].qr;
        if (id === 'personal_pdf') this.loadPersonNames();
        if (Object.hasOwn(PDF_BUILDERS, id)) this.prefetch(id);
    }

    /** Arrow keys move through the formats like a radio group; the focus follows. */
    formatKey(event) {
        const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
        if (!(event.key in keys)) return;
        event.preventDefault();
        const ids = GROUPS.flatMap((g) => g.formats.map((f) => f.id));
        const next = ids[(ids.indexOf(this.exportFormat) + keys[event.key] + ids.length) % ids.length];
        this.selectFormat(next);
        document.getElementById('export_fmt_' + next)?.focus();
    }

    /** Warms up the PDF builder and pdfmake while the person reads the options. */
    prefetch(id) {
        setTimeout(() => {
            import(PDF_BUILDERS[id].module).catch(() => {});
            loadPdfMake().catch(() => {});
        }, 200);
    }

    /** Fills the person selection of the personal plan from the plan's participants. */
    async loadPersonNames(force = false) {
        if (this.personLoading || (!force && this.personNames.length > 0)) return;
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
            this.personNames = Object.freeze(personalPeople(await response.json()).map((p) => p.name));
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
        const { personNames: names, personQuery: query, personTyped: typed } = this;
        if (optionsMemo.names !== names || optionsMemo.query !== query || optionsMemo.typed !== typed) {
            optionsMemo = { names, query, typed, result: ['', ...this.filteredPersonNames()] };
        }
        return optionsMemo.result;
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
            this.saveSettings();

            // Browser PDFs are built from the JSON export
            const serverFormat = this.isBrowserPdf() ? 'json' : this.exportFormat;
            let url = `/api/plans/${this.planToken}/export?format=${serverFormat}`;

            // Add filter parameters if useFilters is enabled
            if (this.useFilters && this.canFilter()) {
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
            const emptyKey = { open_pdf: 'error_empty_open', personal_pdf: 'error_empty_personal', person_list: 'error_empty_people', matrix: 'error_empty_matrix', heatmap: 'error_empty_heatmap', timeline: 'error_empty_timeline' }[this.exportFormat] || 'error_empty';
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
        const opts = { lang: this.pdfLang, withQr: this.withQr, sort: this.personSort, grouping: this.shiftGrouping, withFields: this.personFields, paper: this.personPaper, names: this.timelineNames, axis: this.timelineAxis };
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

        // Add day and status filters (comma-separated lists)
        if (this.filterManager.selectedDays && this.filterManager.selectedDays.length > 0) {
            params.append('day', this.filterManager.selectedDays.join(','));
        }
        if (this.filterManager.selectedStatuses && this.filterManager.selectedStatuses.length > 0) {
            params.append('status', this.filterManager.selectedStatuses.join(','));
        }

        // Add search query
        if (this.filterManager.searchQuery && this.filterManager.searchQuery.trim()) {
            params.append('search', this.filterManager.searchQuery.trim());
        }

        return params.toString();
    }
} 