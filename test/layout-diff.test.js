// What `npm run compare` says about two measurements of a page (tools/layout-diff.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutDiff } from '../tools/layout-diff.mjs';

const element = (key, box = [0, 0, 100, 20], look = {}) => ({ key, box, look: { color: 'black', border: 'none', ...look } });

test('nothing to say about the same page, or a difference too small to see', () => {
    assert.deepEqual(layoutDiff([element('#a')], [element('#a')]), []);
    assert.deepEqual(layoutDiff([element('#a')], [element('#a', [0.02, 0, 100, 20])]), []);
});

test('moved, resized and restyled elements, each in words', () => {
    assert.deepEqual(layoutDiff([element('#a')], [element('#a', [20, -3, 98, 20.5])]), [
        '20 px right, 3 px up, 2 px narrower, 0.5 px taller (1): #a',
    ]);
    assert.deepEqual(layoutDiff([element('#a')], [element('#a', undefined, { color: 'red' })]), ['color: black → red (1): #a']);
});

test('new and missing elements', () => {
    assert.deepEqual(layoutDiff([element('#a'), element('#b')], [element('#b'), element('#c')]), ['gone (1): #a', 'new (1): #c']);
});

test('elements with the same difference are told in one line, the first four by name', () => {
    const at = x => ['a', 'b', 'c', 'd', 'e', 'f'].map(key => element(key, [x, 0, 10, 10]));
    assert.deepEqual(layoutDiff(at(0), at(5)), ['5 px right (6): a, b, c, d, and 2 more']);
});
