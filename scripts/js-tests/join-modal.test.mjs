// The details shown and asked for in the join dialog must always belong to the entered name.
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.document = { querySelector: () => null, getElementById: () => null };
globalThis.localStorage = { getItem: () => 'Ada', setItem: () => {} };

const { JoinModal } = await import('../../internal/web/static/js/join-modal.js');

const plan = {
    coordination_enabled: true,
    attendance_mode: 'none',
    fields: [{ id: 1, kind: 'text', editable_by: 'participant', required: true }],
};

/** A modal whose lookups stay open until the test answers them. */
function openModal() {
    const requests = [];
    globalThis.fetch = (url) => new Promise((resolve) => {
        requests.push({
            name: new URL(url, 'http://x').searchParams.get('name'),
            answer: (person) => resolve({ ok: true, json: async () => person }),
            fail: () => resolve({ ok: false }),
        });
    });
    const modal = new JoinModal('token', () => {});
    modal.open = () => {};
    modal.openWith({ id: 1, participants: [] }, plan);
    return { modal, requests };
}

const ada = { exists: true, values: { 1: 'vegan' } };
const bob = { exists: true, values: { 1: 'none' } };

test('details of the prefilled name disappear as soon as the name is edited', async () => {
    const { modal, requests } = openModal();
    requests[0].answer(ada);
    await modal.lookup();
    assert.equal(modal.hasKnownDetails, true);

    modal.name = 'Bob';
    assert.equal(modal.hasKnownDetails, false);
    assert.equal(modal.knownSummary, '');
});

test('a second lookup of the same name waits for the running one', async () => {
    const { modal, requests } = openModal();
    modal.name = 'Bob';
    modal.lookup(); // the field's change event
    const second = modal.lookup(); // the submit right after it
    let done = false;
    second.then(() => { done = true; });
    await new Promise((r) => setImmediate(r));
    assert.equal(done, false);

    requests[1].answer(bob);
    await second;
    assert.equal(modal.isComplete, true);
    assert.equal(requests.length, 2);
});

test('a late answer for an earlier name is ignored', async () => {
    const { modal, requests } = openModal();
    modal.name = 'Bob';
    const latest = modal.lookup();
    requests[1].answer(bob);
    await latest;
    requests[0].answer(ada);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(modal.known, bob);
});

test('a failed lookup is tried again', async () => {
    const { modal, requests } = openModal();
    requests[0].fail();
    await modal.lookup();
    modal.lookup();
    assert.equal(requests.length, 2);
});
