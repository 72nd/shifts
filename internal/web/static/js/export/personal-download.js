// Personal plan for participants (no admin login): the person is identified by nickname only.
// The server returns just that person's shifts (GET /api/plans/{token}/personal), the same builder as in the
// admin export modal renders them.

import { loadPdfMake, downloadBlob, slug, loadLogo } from './common.js';
import { personalPeople } from './personal-people.js';

/**
 * Builds and downloads the personal plan PDF.
 * @param {string} planToken
 * @param {string} name nickname
 * @param {string} lang 'de' or 'en' (PDF language)
 * @throws {Error} with `code` 'empty' when the person has no shifts, 'http' when the server refused
 */
export async function downloadPersonalPlan(planToken, name, lang) {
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
    downloadBlob(blob, `personal-plan-${slug(data.plan.title_en || data.plan.title_de)}.pdf`);
}
