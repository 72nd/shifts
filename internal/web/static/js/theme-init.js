// Theme initialisation. A classic (blocking) script in the head, so the theme is set before the first paint.
// Kept in a file instead of inline so the Content-Security-Policy needs no inline scripts.
(() => {
    // Check for saved theme preference or default to 'light'
    const theme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', theme);

    // One source for every theme switch (navbar toggle, "More" menu). The switches must not use daisyUI's
    // `theme-controller` class: its `:root:has(input.theme-controller:checked)` rule outranks `data-theme`.
    document.addEventListener('alpine:init', () => {
        Alpine.store('theme', {
            value: theme,
            set(v) {
                this.value = v;
                document.documentElement.setAttribute('data-theme', v);
                localStorage.setItem('theme', v);
            },
        });
    });
})();
