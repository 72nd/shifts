import test from 'node:test';
import assert from 'node:assert/strict';
import {
    ZOOM_DEFAULT, sanitizeZoom, stepZoom, zoomPercent, barWidthRem, anchoredScrollLeft
} from '../../internal/web/static/js/timeline-zoom.js';

test('a stored zoom outside the levels falls back to the default', () => {
    assert.equal(sanitizeZoom('5.25'), 5.25);
    assert.equal(sanitizeZoom('4'), ZOOM_DEFAULT);
    assert.equal(sanitizeZoom(null), ZOOM_DEFAULT);
    assert.equal(sanitizeZoom('abc'), ZOOM_DEFAULT);
});

test('steps stay within the levels', () => {
    assert.equal(stepZoom(3.5, 1), 4.375);
    assert.equal(stepZoom(3.5, -1), 2.625);
    assert.equal(stepZoom(2.625, -1), 2.625);
    assert.equal(stepZoom(7, 1), 7);
});

test('percent is relative to the default', () => {
    assert.deepEqual([2.625, 3.5, 4.375, 5.25, 7].map(zoomPercent), [75, 100, 125, 150, 200]);
});

test('bar width follows duration and scale', () => {
    assert.equal(barWidthRem(60, 3.5), 3.5);
    assert.equal(barWidthRem(15, 7), 1.75);
});

test('anchor keeps the time under the cursor', () => {
    // Day head at 1000 px, 2000 px wide, anchor 40% across and 300 px from the left edge
    assert.equal(anchoredScrollLeft(1000, 2000, 0.4, 300), 1500);
    assert.equal(anchoredScrollLeft(0, 100, 0, 300), 0);
});
