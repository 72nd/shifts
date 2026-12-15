// Theme initialisation. A classic (blocking) script in the head, so the theme is set before the first paint.
// Kept in a file instead of inline so the Content-Security-Policy needs no inline scripts.
(() => {
    // Check for saved theme preference or default to 'light'
    const theme = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', theme);

    // Initialize theme toggle
    document.addEventListener('DOMContentLoaded', () => {
        const themeController = document.querySelector('.theme-controller');
        if (themeController) {
            // Set initial state
            themeController.checked = theme === 'dark';

            // Add change listener
            themeController.addEventListener('change', (e) => {
                const newTheme = e.target.checked ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', newTheme);
                localStorage.setItem('theme', newTheme);
            });
        }
    });
})();
