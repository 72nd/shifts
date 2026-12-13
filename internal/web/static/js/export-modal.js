import { Modal } from './modal.js';
import { loadPdfMake, downloadBlob, slug } from './export/common.js';

// Browser PDF formats: builder module, builder function and file name prefix.
const PDF_BUILDERS = {
    poster: { module: './export/poster.js', build: 'buildPoster', prefix: 'poster' },
    open_pdf: { module: './export/open-shifts.js', build: 'buildOpenShifts', prefix: 'open-shifts' },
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
        if (this.exportFormat === 'open_pdf') this.withQr = true;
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
            if (this.useFilters && this.filterManager) {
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
            const emptyKey = this.exportFormat === 'open_pdf' ? 'error_empty_open' : 'error_empty';
            const key = error.code === 'empty' ? emptyKey : 'error';
            this.setServerError(
                AlpineI18n.t('shift_plans.view.export_modal.' + key),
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
        let logo = null;
        try {
            const response = await fetch('/static/img/favicon.svg');
            if (response.ok) logo = await response.text();
        } catch (e) {
            // the logo is optional
        }
        const messages = window.AlpineI18n.messages[this.pdfLang];
        const doc = builders[spec.build](data, { lang: this.pdfLang, withQr: this.withQr }, messages, logo);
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