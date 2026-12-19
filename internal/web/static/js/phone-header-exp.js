// EXPERIMENT phone_header: reads ?phone_header=compact|m5 and sets data-phone-header on <html>.
// The CSS in app.css ("EXPERIMENT phone_header") reacts to it. Remove together with those parts.
(() => {
    const v = new URLSearchParams(window.location.search).get('phone_header');
    if (v === 'compact' || v === 'm5') {
        document.documentElement.setAttribute('data-phone-header', v);
    }
})();
