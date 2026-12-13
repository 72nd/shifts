// Design tokens shared by all PDF layouts: at most 4 font sizes, 1 hairline width plus 3 border widths, 3 grays.
// Nothing below 8 pt. Colour only reinforces, it never carries meaning alone (black and white laser print).

export const SIZE = { title: 20, large: 13, body: 10, small: 8 };
export const MIN_SIZE = SIZE.small;

export const GRAY = { fill: '#d4d4d4', line: '#666666', zebra: '#eeeeee' }; // fill: unavailable places, line: rules and secondary text, zebra: alternate table rows
export const LINE = 0.5; // hairline: table rules, thin outlines
// Border widths of marks drawn on canvas (bar and cell frames, symbols, axis lines); always paired with a shape or text.
export const BORDER = { thin: 1, mid: 1.5, thick: 2 }; // thin: dashed frame, symbols; mid: double frame, red 'empty' frame; thick: midnight line
export const INK = '#000000';   // outlines and symbols
export const PAPER = '#ffffff'; // white fill and text on dark grey bars

// Severity colours (Okabe-Ito based), only for reinforcing: amber = about half filled, orange = few, red = nobody.
// Length of a bar, shape and text carry the same information in black and white.
export const ALERT = { low: '#e69f00', mid: '#d55e00', high: '#b30000' };

// Sequential scale for value bars (ColorBrewer Blues, colour-blind safe, luminance falls steadily so the steps
// also read as grey steps in black and white print). Reinforces the bar length, never carries meaning alone.
export const SCALE = ['#9ecae1', '#6baed6', '#2171b5', '#08306b'];

// Over-target steps of the diverging counterpart of SCALE (orange, colour-blind safe against the blues): up to 125 % and
// beyond. Always paired with a black outline and an end tick, so the meaning survives black and white print.
export const OVER = ['#fdae61', '#d94801'];

// Shift type colours (light tints, black text stays readable on them), assigned by the position of the type, repeating
// after eight. Only for reinforcing: layouts keep hatching or text as the carrier of meaning (black and white print).
export const TYPE_COLORS = ['#9fd0ee', '#f6c47c', '#a6dcbc', '#f3e47f', '#f0b3d1', '#c6bbf0', '#f2a798', '#cdbf9b'];

export const PAGE_MARGIN = [24, 20, 24, 28];
export const CELL_PAD = 3; // equal padding on all four sides of a table cell
