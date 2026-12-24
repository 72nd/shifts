/**
 * Draggable panel borders of the distribute tab (from lg). A handle only sets one CSS variable on <html>
 * (--split-<name>, in px); limits and defaults live in static/css/app.css. Sizes are remembered per browser,
 * shared by all plans, as they depend on the screen rather than on the plan.
 */

const STORE_KEY = 'coord_split';
const KEY_STEP = 16;

/** The panel a handle resizes: the one before it, or with `after` the one behind it (grows towards the start). */
const SPLITS = {
    shifts: { axis: 'x' },
    persons: { axis: 'x', after: true },
    band: { axis: 'y' },      // timeline view: height of the band
    matrix: { axis: 'y' },    // people view: height of the matrix
};

function load() {
    try {
        return JSON.parse(localStorage.getItem(STORE_KEY)) || {};
    } catch (e) {
        return {};
    }
}

function setVar(name, px) {
    const style = document.documentElement.style;
    if (px) style.setProperty(`--split-${name}`, `${px}px`);
    else style.removeProperty(`--split-${name}`);
}

function store(name, px) {
    const sizes = load();
    if (px) sizes[name] = px;
    else delete sizes[name];
    try {
        localStorage.setItem(STORE_KEY, JSON.stringify(sizes));
    } catch (e) { /* storage blocked: the size lasts until reload */ }
}

const saved = load();
for (const name of Object.keys(SPLITS)) {
    if (Number.isFinite(saved[name])) setVar(name, saved[name]);
}

document.addEventListener('alpine:init', () => {
    Alpine.data('coordSplit', (name) => {
        const { axis, after } = SPLITS[name];
        const x = axis === 'x';
        const sign = after ? -1 : 1;
        let drag = null; // { pointer, size, moved }

        const measure = (handle) => {
            const rect = (after ? handle.nextElementSibling : handle.previousElementSibling).getBoundingClientRect();
            return Math.round(x ? rect.width : rect.height);
        };
        // Widths are read back so that a value beyond the CSS limits is not stored; a time view can be lower
        // than its limit (few rows), so its height is kept as requested.
        const resize = (handle, px) => {
            setVar(name, px);
            const size = x ? measure(handle) : px;
            setVar(name, size);
            handle.setAttribute('aria-valuenow', size);
            return size;
        };

        return {
            handle: {
                role: 'separator',
                tabindex: '0',
                [':aria-orientation']() { return x ? 'vertical' : 'horizontal'; },
                [':aria-label']() { return this.$t(`coord.split_${name}`); },
                [':title']() { return this.$t('coord.split_hint'); },

                ['@focus']() { this.$el.setAttribute('aria-valuenow', measure(this.$el)); },

                ['@pointerdown'](event) {
                    if (event.button !== 0) return;
                    event.preventDefault(); // no text selection while dragging
                    this.$el.setPointerCapture(event.pointerId);
                    drag = { pointer: x ? event.clientX : event.clientY, size: measure(this.$el), moved: null };
                },
                ['@pointermove'](event) {
                    if (!drag) return;
                    const delta = ((x ? event.clientX : event.clientY) - drag.pointer) * sign;
                    if (delta || drag.moved) drag.moved = resize(this.$el, Math.max(1, drag.size + delta));
                },
                ['@lostpointercapture']() {
                    if (drag?.moved) store(name, drag.moved);
                    drag = null;
                },

                ['@keydown'](event) {
                    const dir = { [x ? 'ArrowRight' : 'ArrowDown']: 1, [x ? 'ArrowLeft' : 'ArrowUp']: -1 }[event.key];
                    if (dir) store(name, resize(this.$el, Math.max(1, measure(this.$el) + dir * sign * KEY_STEP)));
                    else if (event.key === 'Enter') this.reset();
                    else return;
                    event.preventDefault();
                },
                ['@dblclick']() { this.reset(); },
            },

            reset() {
                setVar(name, null);
                store(name, null);
            },
        };
    });
});
