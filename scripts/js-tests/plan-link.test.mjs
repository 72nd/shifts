import test from 'node:test';
import assert from 'node:assert/strict';
import { safePlanLinkUrl } from '../../internal/web/static/js/timetable-view-model.js';

// Mirrors validatePlanLinkURL in internal/validation/plan_link.go
test('safePlanLinkUrl accepts http, https, mailto and tel', () => {
    for (const u of ['https://example.org/a?x=1&y=2', 'http://example.org', 'mailto:hilfe@example.org',
        'mailto:hilfe@example.org?subject=Hallo', 'tel:+4930123456', 'tel:030-123(45).6']) {
        assert.equal(safePlanLinkUrl(u), u, u);
    }
});

test('safePlanLinkUrl rejects everything else', () => {
    for (const u of ['', 'javascript:alert(1)', 'data:text/html,x', 'ftp://example.org/x', '//example.org', '/relative',
        'https://', 'https://example.org/a b', 'mailto:', 'mailto:a@b@c', 'mailto://x', 'tel:abc', 'tel:+49+30',
        'tel:12', 'tel:030-123 456', 'https://example.org/' + 'a'.repeat(2048)]) {
        assert.equal(safePlanLinkUrl(u), '', u);
    }
    assert.equal(safePlanLinkUrl(undefined), '');
});
