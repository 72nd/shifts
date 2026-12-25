/**
 * Experience needs: [{level, count}], "count people with at least this level". Each person
 * covers only one need. Pure functions, used by the forms and the coordination.
 */

/** Needs of a shift: its overrides replace the type's need of the same level (count 0 = none). */
export function mergeNeeds(typeNeeds, shiftNeeds) {
    const counts = new Map();
    for (const n of typeNeeds || []) counts.set(n.level, n.count);
    for (const n of shiftNeeds || []) counts.set(n.level, n.count);
    return [...counts].filter(([, count]) => count > 0).map(([level, count]) => ({ level, count }));
}

/**
 * Assigns people (level numbers, -1 = none) to needs with numeric levels, highest need first.
 * needs of the result are sorted from the highest level down, each with `have`;
 * level = lowest level that is still open (-1 if none).
 */
export function fillNeeds(needs, levels) {
    const filled = needs.map(n => ({ ...n, have: 0 })).sort((a, b) => b.level - a.level);
    const pool = [...levels].sort((a, b) => b - a);
    let i = 0;
    for (const n of filled) {
        while (n.have < n.count && i < pool.length && pool[i] >= n.level) {
            n.have++;
            i++;
        }
    }
    const count = filled.reduce((sum, n) => sum + n.count, 0);
    const have = filled.reduce((sum, n) => sum + n.have, 0);
    const lowestOpen = filled.findLast(n => n.have < n.count);
    return { count, have, met: have >= count, level: lowestOpen ? lowestOpen.level : -1, needs: filled };
}

/** API list → values of the form fields ({levelId: "count"}). */
export function needsToMap(needs) {
    return Object.fromEntries((needs || []).map(n => [n.level, String(n.count)]));
}

/** Form values → API list; empty fields are left out, 0 is kept. */
export function needsFromMap(map) {
    return Object.entries(map || {})
        .filter(([, count]) => String(count ?? '').trim() !== '')
        .map(([level, count]) => ({ level, count: parseInt(count, 10) }));
}
