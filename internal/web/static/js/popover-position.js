// Placement of the popovers that hang at a box of a view (shift, program line). Below 640 px they are
// bottom sheets and need no position.

export const SHEET_QUERY = '(max-width: 639px)'; // Tailwind's `sm` breakpoint
const MARGIN = 8;
const GAP = 6;

/** Whether the anchor is scrolled out of the visible part of its view. */
export function anchorOutOfView(anchor, scroller, toolbarHeight) {
    const a = anchor.getBoundingClientRect();
    const view = scroller.getBoundingClientRect();
    // The page scrolls vertically: the visible part is the viewport below the sticky toolbar
    const top = Math.max(view.top, toolbarHeight);
    const bottom = Math.min(view.bottom, window.innerHeight);
    return a.right < view.left || a.left > view.right || a.bottom < top || a.top > bottom;
}

/**
 * Below the anchor, above it if there is no room; kept inside the viewport. `side` keeps the side chosen
 * before, so a popover whose content changes does not jump across its anchor.
 * @returns {{left: number, top: number, side: 'below'|'above'}|{}} {} for the sheet
 */
export function popoverPosition(popover, anchor, side = null) {
    if (window.matchMedia(SHEET_QUERY).matches) return {};
    const a = anchor.getBoundingClientRect();
    const width = popover.offsetWidth;
    const height = popover.offsetHeight;
    const viewportWidth = document.documentElement.clientWidth;
    const left = Math.min(Math.max(a.left, MARGIN), Math.max(MARGIN, viewportWidth - width - MARGIN));
    const chosen = side ?? (a.bottom + GAP + height > window.innerHeight - MARGIN && a.top - GAP - height >= MARGIN ? 'above' : 'below');
    const wanted = chosen === 'above' ? a.top - GAP - height : a.bottom + GAP;
    const top = Math.max(MARGIN, Math.min(wanted, window.innerHeight - MARGIN - height));
    return { left, top, side: chosen };
}
