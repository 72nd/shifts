import test from 'node:test';
import assert from 'node:assert/strict';
import { fillNeeds, mergeNeeds, needsFromMap, needsToMap } from '../../internal/web/static/js/exp-needs.js';

// Levels: 0 = low, 1 = mid, 2 = high
const needs = [{ level: 1, count: 1 }, { level: 2, count: 1 }];

test('one person covers only one need', () => {
    assert.deepEqual(fillNeeds(needs, [2]), { count: 2, have: 1, met: false, level: 1, needs: [{ level: 2, count: 1, have: 1 }, { level: 1, count: 1, have: 0 }] });
    assert.equal(fillNeeds(needs, [2, 2]).met, true);
    assert.equal(fillNeeds(needs, [1, 2]).met, true);
});

test('a lower level does not cover a higher need', () => {
    const r = fillNeeds(needs, [1, 1, 0]);
    assert.equal(r.have, 1);
    assert.equal(r.level, 2);
});

test('a shift overrides the type per level', () => {
    const type = [{ level: 'b', count: 1 }, { level: 'c', count: 1 }];
    assert.deepEqual(mergeNeeds(type, null), type);
    assert.deepEqual(mergeNeeds(type, [{ level: 'c', count: 0 }, { level: 'a', count: 2 }]),
        [{ level: 'b', count: 1 }, { level: 'a', count: 2 }]);
});

test('form map and API list', () => {
    assert.deepEqual(needsToMap([{ level: 'b', count: 2 }]), { b: '2' });
    assert.deepEqual(needsFromMap({ a: '', b: 2, c: '0' }), [{ level: 'b', count: 2 }, { level: 'c', count: 0 }]);
});
