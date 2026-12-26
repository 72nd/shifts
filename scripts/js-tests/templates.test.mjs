import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const root = new URL('../../internal/web/templates/', import.meta.url);

// When Alpine reorders an x-for it moves the loop's root element only. A root that is itself an x-for
// stays behind its rendered rows, which keep their old place (the chronological list got out of order).
test('no x-for has another x-for as its root element', () => {
    const nested = readdirSync(root, { recursive: true })
        .filter(name => name.endsWith('.html'))
        .filter(name => {
            const html = readFileSync(new URL(name, root), 'utf8')
                .replace(/<!--[\s\S]*?-->|\{\{\/\*[\s\S]*?\*\/\}\}/g, '');
            return /<template x-for="[^"]*"[^>]*>\s*<template x-for=/.test(html);
        });
    assert.deepEqual(nested, []);
});
