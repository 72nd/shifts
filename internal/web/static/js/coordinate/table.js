/**
 * Shared behaviour of the coordination tables (.data-table): sorting and the split sticky head.
 *
 * A table is two tables with the same <colgroup> of fixed widths: the head sticks to the page while it
 * scrolls vertically, the rows scroll sideways in their own box and the head follows (like the timeline).
 * Selection (bulk actions) will be added here as well.
 */

/** true for a value that always sorts to the bottom. */
const isEmpty = v => v === null || v === undefined || v === '';

/** Compares two non-empty sort values: numbers by size, everything else as text. */
function compare(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/**
 * Sorted copy of rows. Empty values stay at the bottom in both directions, ties are ordered by `tie`.
 *
 * @param {object[]} rows
 * @param {(row: object) => (number|string|null)} valueOf
 * @param {boolean} desc
 * @param {(a: object, b: object) => number} tie
 */
export function sortRows(rows, valueOf, desc, tie) {
    return rows
        .map(row => ({ row, value: valueOf(row) }))
        .sort((a, b) => {
            if (isEmpty(a.value) || isEmpty(b.value)) {
                if (isEmpty(a.value) && isEmpty(b.value)) return tie(a.row, b.row);
                return isEmpty(a.value) ? 1 : -1;
            }
            return (desc ? -1 : 1) * compare(a.value, b.value) || tie(a.row, b.row);
        })
        .map(entry => entry.row);
}

/** Alpine mixin: sort state of a table. `sortKey` must be one of the column keys. */
export function sortableTable(sortKey = 'name') {
    return {
        sortKey,
        sortDesc: false,

        /** Sorts by a column; a second click turns the order round. */
        sortBy(col) {
            if (this.sortKey === col.key) this.sortDesc = !this.sortDesc;
            else {
                this.sortKey = col.key;
                this.sortDesc = !!col.descFirst;
            }
        },

        ariaSort(key) {
            if (this.sortKey !== key) return 'none';
            return this.sortDesc ? 'descending' : 'ascending';
        },

        /** The head has no scroll bar of its own; it follows the rows. */
        syncHead(body, head) {
            head.scrollLeft = body.scrollLeft;
        },
    };
}
