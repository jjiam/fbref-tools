// The Form score: the last 5 results as one number (src/domain/form/form-score.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { formScore, scoreLevel } from '../src/domain/form/form-score.js';

const score = results => formScore([...results]);

test('all lost is 0, all drawn 0.50, all won 1', () => {
    assert.equal(score('LLLLL'), 0);
    assert.equal(score('DDDDD'), 0.5);
    assert.equal(score('WWWWW'), 1);
});

test('newer results count more: a win last is worth more than a win first', () => {
    assert.equal(score('WWDLW'), 0.66);
    assert.equal(score('LWWWW'), 0.88);
    assert.equal(score('WWWWL'), 0.72);
});

test('only the last 5 count, and fewer than 5 give no score', () => {
    assert.equal(score('WWWWWLLLLL'), 0);
    assert.equal(score('WWWW'), null);
    assert.equal(score(''), null);
});

test('good from 0.60, poor below 0.40', () => {
    assert.deepEqual([0.6, 0.59, 0.4, 0.39].map(scoreLevel), ['good', 'average', 'average', 'poor']);
    // Sums that floating point leaves just off the limit.
    assert.equal(scoreLevel(score('WWLDL')), 'average');
    assert.equal(score('WWLDL'), 0.4);
    assert.equal(score('LLWDW'), 0.6);
    assert.equal(scoreLevel(score('LLWDW')), 'good');
});
