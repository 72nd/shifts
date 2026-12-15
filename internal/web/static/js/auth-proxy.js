// Loaded by the base layout only when the app runs behind an authenticating proxy.
// An expired proxy session answers API calls with a redirect to the login. Do not
// follow it (the browser would block it as a cross-origin request) but reload the
// page, which leads to the login. At most once per 10 s to avoid a reload loop.
(() => {
    const nativeFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
        const response = await nativeFetch(input, { redirect: 'manual', ...init });
        if (response.type !== 'opaqueredirect') return response;
        const last = Number(sessionStorage.getItem('auth_reload') || 0);
        if (Date.now() - last > 10000) {
            sessionStorage.setItem('auth_reload', String(Date.now()));
            location.reload();
            return new Promise(() => {});
        }
        throw new Error('Session expired');
    };
})();
