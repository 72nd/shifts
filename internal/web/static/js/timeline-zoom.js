// Pure helpers of the timeline zoom (no DOM, no Alpine), tested in scripts/js-tests/timeline-zoom.test.mjs.
// The scale is the length of one hour in rem; everything in the timeline derives from it.

export const ZOOM_LEVELS = [2.625, 3.5, 4.375, 5.25, 7]; // rem per hour: 75, 100, 125, 150 and 200 % of the default
export const ZOOM_DEFAULT = 3.5;
export const OVERVIEW_ZOOM = 2.25; // rem per hour in the phone overview (the detail view is ZOOM_DEFAULT)
export const NARROW_BAR_REM = 3; // narrower bars show the count as a stacked fraction instead of a pill
export const NAMES_BAR_REM = 5.5; // from this width a bar also prints the names
export const START_BAR_REM = 5; // under this width a bar shows only its start time (the names need more room)
export const TIME_BAR_REM = 9; // from this width a bar also prints its time range

/** The stored value if it is one of the levels, else the default. */
export function sanitizeZoom(value) {
    const number = Number(value);
    return ZOOM_LEVELS.includes(number) ? number : ZOOM_DEFAULT;
}

/** The next level in the direction (+1 larger, -1 smaller); stays at the ends. */
export function stepZoom(current, direction) {
    const index = ZOOM_LEVELS.indexOf(sanitizeZoom(current)) + Math.sign(direction);
    return ZOOM_LEVELS[Math.min(Math.max(index, 0), ZOOM_LEVELS.length - 1)];
}

/** Level shown to people: percent of the default scale (75, 100, 125, 150, 200). */
export function zoomPercent(zoom) {
    return Math.round(zoom / ZOOM_DEFAULT * 100);
}

/** Width of a bar in rem for the duration at the scale. */
export function barWidthRem(durationMinutes, zoom) {
    return (durationMinutes || 15) * zoom / 60;
}

/**
 * New scrollLeft after a zoom change so the time under the anchor stays in place. The anchor sits at
 * `anchorX` px from the left edge of the viewport, `fraction` across the day head at `headLeft`
 * (before) and `headLeft` / `headWidth` (after the change).
 */
export function anchoredScrollLeft(headLeft, headWidth, fraction, anchorX) {
    return Math.max(0, headLeft + fraction * headWidth - anchorX);
}
