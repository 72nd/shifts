// State and keyboard handling of a combobox (text input with a list of names), rendered by the partial
// `combobox`. Used for the person of the personal plan (export modal) and for the name in "My shifts".
//
// - `emptyKey`: i18n key of an extra first option with the value '' (e.g. "all persons"); without it the
//   list holds only names.
// - `freeText`: whatever is typed is the value (a name that is not in the list is fine).
// The list is filtered only while the text is being edited, so opening it shows all names.

// Memo of the options per combobox, kept outside the reactive object so reading it does not trigger effects.
const memos = new Map();
let seq = 0;

export class Combobox {
    constructor({ id, labelKey, placeholderKey, noMatchKey = '', emptyKey = '', freeText = false }) {
        this.id = id;
        this.labelKey = labelKey;
        this.placeholderKey = placeholderKey;
        this.noMatchKey = noMatchKey;
        this.emptyKey = emptyKey;
        this.freeText = freeText;
        this.memoId = ++seq;
        this.names = Object.freeze([]);
        this.value = '';
        this.query = '';
        this.typed = false;
        this.isOpen = false;
        this.active = 0;
        this.loading = false;
    }

    /** Sets the chosen value without opening the list. */
    set(value) {
        this.value = value;
        this.query = value;
        this.typed = false;
        this.isOpen = false;
    }

    /** Names matching the text (all of them while the text is not being edited). */
    filtered() {
        const q = this.query.trim().toLocaleLowerCase();
        return this.typed && q ? this.names.filter((n) => n.toLocaleLowerCase().includes(q)) : this.names;
    }

    /** The list: the empty option (if any), then the filtered names. */
    options() {
        const { names, query, typed } = this;
        let memo = memos.get(this.memoId);
        if (!memo || memo.names !== names || memo.query !== query || memo.typed !== typed) {
            memo = { names, query, typed, result: this.emptyKey ? ['', ...this.filtered()] : [...this.filtered()] };
            memos.set(this.memoId, memo);
        }
        return memo.result;
    }

    optionLabel(name) {
        return name === '' ? AlpineI18n.t(this.emptyKey) : name;
    }

    /** No name matches the typed text. */
    get noMatch() {
        return !this.freeText && this.typed && this.query.trim() !== '' && this.filtered().length === 0;
    }

    openList() {
        this.isOpen = true;
        this.active = Math.max(0, this.options().indexOf(this.value));
    }

    type() {
        this.typed = true;
        this.isOpen = true;
        if (this.freeText) this.value = this.query;
        this.active = this.filtered().length > 0 ? (this.emptyKey ? 1 : 0) : 0;
    }

    choose(name) {
        this.set(name);
    }

    /** Arrows move, Enter chooses, Escape closes the list only (not the dialog). */
    key(event) {
        const options = this.options();
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            if (!this.isOpen) return this.openList();
            if (options.length === 0) return;
            this.active = (this.active + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
        } else if (event.key === 'Enter' && this.isOpen) {
            event.preventDefault();
            if (this.freeText && !this.typed) this.isOpen = false;
            else if (options.length > 0 || !this.freeText) this.choose(options[this.active] ?? '');
            else this.isOpen = false;
        } else if (event.key === 'Escape' && this.isOpen) {
            event.stopPropagation();
            event.preventDefault();
            this.isOpen = false;
            if (!this.freeText) this.query = this.value;
            this.typed = false;
        }
    }
}
