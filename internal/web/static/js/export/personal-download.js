// Personal plan for participants (no admin login): the person is identified by nickname only.
// The server returns just that person's shifts (GET /api/plans/{token}/personal), the same builder as in the
// admin export modal renders them.
// On touch devices the file goes to the system's share menu: iOS Safari does not reliably show a PDF from a blob:
// URL, and the share menu offers saving, printing and sending with a proper file name.

import { loadPdfMake, downloadBlob, slug, loadLogo } from './common.js';
import { personalPeople } from './personal-people.js';

/**
 * Builds the personal plan PDF.
 * @param {string} planToken
 * @param {string} name nickname
 * @param {string} lang 'de' or 'en' (PDF language)
 * @returns {Promise<File>}
 * @throws {Error} with `code` 'empty' when the person has no shifts, 'http' when the server refused
 */
export async function buildPersonalPdf(planToken, name, lang) {
    const response = await fetch(`/api/plans/${encodeURIComponent(planToken)}/personal?name=${encodeURIComponent(name)}`);
    if (!response.ok) {
        const err = new Error(`HTTP ${response.status} ${response.statusText}`.trim());
        err.code = 'http';
        throw err;
    }
    const data = await response.json();
    const [{ buildPersonalPlan }] = await Promise.all([import('./personal-plan.js'), loadPdfMake()]);
    const people = personalPeople(data);
    // the server matches case-insensitively, so take the spelling of the data
    const person = people.find((p) => p.name.toLocaleLowerCase() === name.toLocaleLowerCase());
    if (!person) {
        const err = new Error('nothing to export');
        err.code = 'empty';
        throw err;
    }
    const messages = window.AlpineI18n.messages[lang];
    const doc = buildPersonalPlan(data, { lang, withQr: true, person: person.name, people }, messages, await loadLogo());
    const blob = await window.pdfMake.createPdf(doc).getBlob();
    return new File([blob], `personal-plan-${slug(data.plan.title_en || data.plan.title_de)}.pdf`, { type: 'application/pdf' });
}

/** True on touch devices whose browser can hand a PDF to the share menu (needs HTTPS). */
export function canSharePdf() {
    if (!window.matchMedia('(pointer: coarse)').matches || !navigator.canShare) return false;
    return navigator.canShare({ files: [new File([], 'plan.pdf', { type: 'application/pdf' })] });
}

/**
 * Opens the share menu; must be called directly from a tap. Falls back to a download if sharing fails.
 * @param {File} file
 */
export async function sharePdf(file) {
    try {
        await navigator.share({ files: [file] });
    } catch (e) {
        if (e.name !== 'AbortError') downloadBlob(file, file.name); // AbortError: the menu was closed
    }
}
