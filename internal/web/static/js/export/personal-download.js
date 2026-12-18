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
 * @param {{newTab?: boolean}} [options] `newTab`: show the PDF in a new browser tab instead of saving a file (phones:
 *   on iOS a saved file is hard to find). The tab is opened before the first await, otherwise popup blockers refuse it.
 * @throws {Error} with `code` 'empty' when the person has no shifts, 'http' when the server refused
 */
export async function downloadPersonalPlan(planToken, name, lang, { newTab = false } = {}) {
    const tab = newTab ? window.open('', '_blank') : null;
    try {
        await buildAndDeliver(planToken, name, lang, tab);
    } catch (e) {
        if (tab) tab.close();
        throw e;
    }
}

async function buildAndDeliver(planToken, name, lang, tab) {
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
    if (tab && !tab.closed) {
        tab.location.href = URL.createObjectURL(blob);
        return;
    }
    downloadBlob(blob, `personal-plan-${slug(data.plan.title_en || data.plan.title_de)}.pdf`);
}
