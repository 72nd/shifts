// Loads the translations and creates AlpineI18n once Alpine starts. A classic script in the head, which
// registers its listener before the deferred Alpine scripts run.
// Wait for Alpine and i18n plugin to load
document.addEventListener('alpine:init', () => {
    // Default locale
    const locale = localStorage.getItem('locale') || 'de';

    // Load translations
    Promise.all([
        fetch('/static/i18n/de.json').then(r => r.json()),
        fetch('/static/i18n/en.json').then(r => r.json())
    ]).then(([de, en]) => {
        // Initialize AlpineI18n with translations
        window.AlpineI18n.create(locale, {
            de,
            en
        });

        // Keep <html lang> in step so the browser hyphenates in the right language
        document.documentElement.lang = window.AlpineI18n.locale;

        // Set fallback locale
        window.AlpineI18n.fallbackLocale = 'en';

        // Listen to locale changes to persist in localStorage
        document.addEventListener('alpine-i18n:locale-change', () => {
            localStorage.setItem('locale', window.AlpineI18n.locale);
            document.documentElement.lang = window.AlpineI18n.locale;
        });
    });
});
