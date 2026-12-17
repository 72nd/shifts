// Shared helpers for client-side PDF export (pdfmake): library loading, texts, download.

let libPromise = null;

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => reject(new Error('failed to load ' + src));
        document.head.appendChild(s);
    });
}

/** Loads pdfmake and its fonts once, on first use (about 1.7 MB, not needed for normal pages). */
export function loadPdfMake() {
    if (!libPromise) {
        libPromise = loadScript('/static/vendor/pdfmake/pdfmake.min.js')
            .then(() => loadScript('/static/vendor/pdfmake/vfs_fonts.js'))
            .catch((err) => {
                libPromise = null; // allow a retry
                throw err;
            });
    }
    return libPromise;
}

/** Looks up a dotted key ("export_pdf.time") in a nested message object. */
export function t(messages, key) {
    const value = key.split('.').reduce((obj, part) => (obj ? obj[part] : undefined), messages);
    return typeof value === 'string' ? value : key;
}

/** Picks the German or English text of a bilingual field, like the web UI does. */
export function pick(obj, field, lang, multilingual) {
    if (multilingual && lang === 'de' && obj[field + '_de']) return obj[field + '_de'];
    return obj[field + '_en'] || obj[field + '_de'] || '';
}

/**
 * Markdown to plain text for places without room for formatting (comments in tables): emphasis,
 * headings, quotes, code marks and HTML tags are dropped, links keep their text, list items
 * become "• ", line breaks become spaces.
 */
export function plainText(md) {
    return String(md || '')
        .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, '')
        .replace(/^\s{0,3}#{1,6}\s+/gm, '')
        .replace(/^\s{0,3}>\s?/gm, '')
        .replace(/^\s*[-*+]\s+/gm, '• ')
        .replace(/^\s*\d+\.\s+/gm, '')
        .replace(/(\*\*|__|~~|`)/g, '')
        .replace(/(^|[\s(])[*_]+([^*_\n]+?)[*_]+(?=$|[\s).,;:!?])/g, '$1$2')
        .replace(/\s+/g, ' ')
        .trim();
}

/** Like pick(), but as plain text (for Markdown fields such as comments). */
export function pickPlain(obj, field, lang, multilingual) {
    return plainText(pick(obj, field, lang, multilingual));
}

/** Lower-case file name part without special characters. */
export function slug(text) {
    const s = String(text).normalize('NFKD').replace(/[̀-ͯ]/g, '')
        .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    return s || 'plan';
}

/** Starts the download of a blob. */
export function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Person master data for the person list (admin only): the plan's person fields and the stored people. */
export async function loadPersonData(planToken, adminToken) {
    const get = async (path) => {
        const response = await fetch(`/api/plans/${encodeURIComponent(planToken)}${path}`, { headers: { 'X-Admin-Token': adminToken || '' } });
        if (!response.ok) throw new Error(`${path || '/'} : HTTP ${response.status} ${response.statusText}`.trim());
        return response.json();
    };
    const [plan, people] = await Promise.all([get(''), get('/people')]);
    return { fields: plan.fields || [], people };
}

/** The logo SVG for the PDF header, or null (the logo is optional). */
export async function loadLogo() {
    try {
        const response = await fetch('/static/img/favicon.svg');
        if (response.ok) return await response.text();
    } catch (e) {
        // the logo is optional
    }
    return null;
}
