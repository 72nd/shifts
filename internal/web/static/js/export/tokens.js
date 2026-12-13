// Design tokens shared by all PDF layouts: at most 4 font sizes, 1 line width, 2 grays.
// Nothing below 8 pt. Colour only reinforces, it never carries meaning alone (black and white laser print).

export const SIZE = { title: 20, large: 13, body: 10, small: 8 };
export const MIN_SIZE = SIZE.small;

export const GRAY = { fill: '#d4d4d4', line: '#666666' }; // fill: unavailable places, line: rules and secondary text
export const LINE = 0.5;

// Severity colours (Okabe-Ito based), only for reinforcing: amber = about half filled, orange = few, red = nobody.
// Length of a bar, shape and text carry the same information in black and white.
export const ALERT = { low: '#e69f00', mid: '#d55e00', high: '#b30000' };

export const PAGE_MARGIN = [24, 20, 24, 28];
export const CELL_PAD = 3; // equal padding on all four sides of a table cell
