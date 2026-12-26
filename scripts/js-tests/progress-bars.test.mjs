// A <progress> without a value attribute already reports value 0, so Alpine's :value="0"
// changes nothing and the browser animates the bar as "loading". A static value="0" avoids that.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../internal/web/templates/', import.meta.url);

test('bound progress bars start with value="0"', () => {
    const bars = readdirSync(root, { recursive: true })
        .filter(file => file.endsWith('.html'))
        .flatMap(file => (readFileSync(new URL(file, root), 'utf8').match(/<progress\b(?:"[^"]*"|[^>"])*>/g) || [])
            .map(tag => ({ file, tag })));
    assert.ok(bars.length > 0);
    for (const { file, tag } of bars) {
        if (tag.includes(':value=')) assert.match(tag, /\svalue="0"/, file);
    }
});
