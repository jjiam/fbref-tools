// The match browser's rules (match-browser/session.js): what the matches page knows of the second tab, what it shows,
// and when. No browser: the time and the events are given.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as session from '../src/match-browser/session.js';

const T = 1e6;
const MIN = 60e3;
const VISIBLE = { visible: true, w: 800 };
const HIDDEN = { visible: false, w: 800 };
const started = session.settle(session.opened(session.newSession(true), T));
const show = (s, now = T, onScreen = true) => session.viewOf(s, now, onScreen);
// As the page does after every change.
const noted = (s, now = T, onScreen = true) => session.noteSplit(s, session.splitOf(s, now, onScreen));

test('a tab just opened gets 8 seconds before it is "not found" and can be opened again', () => {
    assert.deepEqual(show(started, T + 7999), { mode: 'prompt', split: 'none', text: 'second tab: opening…', canOpen: false });
    assert.deepEqual(show(started, T + 8000), { mode: 'prompt', split: 'none', text: 'second tab: not found', canOpen: true });
});

test('split only while both are on screen and the last answer is less than 4 seconds old', () => {
    const s = session.answered(started, VISIBLE, T);
    assert.equal(session.splitOf(s, T + 3999, true), 'split');
    assert.equal(session.splitOf(s, T + 4000, true), 'none');
    assert.equal(session.splitOf(s, T, false), 'hidden', 'this page is in the background');
    assert.equal(session.splitOf(session.answered(started, HIDDEN, T), T, true), 'hidden');
    assert.equal(show(s).text, 'second tab: visible, 800 px');
    assert.equal(show(session.answered(started, { visible: false }, T)).text, 'second tab: hidden');
});

test('the steps go away in a split and come back with the next click after it ended', () => {
    let s = noted(session.answered(started, VISIBLE, T));
    assert.deepEqual([show(s).mode, show(s).split], ['chip', 'split']);
    s = noted(session.answered(s, HIDDEN, T));
    assert.equal(show(s).mode, 'chip', 'not by themselves');
    s = session.linkSent(s, session.splitOf(s, T, true));
    assert.equal(show(s).mode, 'prompt');
});

test('"Continue without split" lasts until a split has come and gone, or "Steps" is clicked', () => {
    const dismissed = session.dismissSteps(session.answered(started, HIDDEN, T));
    assert.equal(show(session.linkSent(dismissed, 'hidden')).mode, 'chip');
    assert.equal(show(session.askForSteps(dismissed)).mode, 'prompt');
    const after = noted(session.answered(noted(session.answered(dismissed, VISIBLE, T)), HIDDEN, T));
    assert.equal(show(session.linkSent(after, 'hidden')).mode, 'prompt');
});

test('away on another site: once it is silent, for 30 minutes, until it loads an FBref page', () => {
    const s = session.left(session.answered(started, VISIBLE, T), T);
    assert.equal(session.isAway(s, T + 3999), false, 'it may still answer');
    assert.equal(session.isAway(s, T + 4000), true);
    assert.equal(session.isAway(s, T + 30 * MIN), false);
    assert.deepEqual([show(s, T + 5000).canOpen, /away on another site/.test(show(s, T + 5000).text)], [true, true]);
    const back = session.loaded(s, T + 5000);
    assert.equal(session.isAway(back, T + 20000), false);
    assert.equal(session.isAway(session.opened(s, T + 5000), T + 5000), false, 'a new tab was opened');
});

test('a tab that was silent and then loads a page is not taken for visible', () => {
    const silent = session.forgetStale(session.answered(started, VISIBLE, T), T + 6000);
    assert.equal(session.splitOf(session.loaded(silent, T + 6000), T + 6000, true), 'hidden');
    const known = session.answered(started, VISIBLE, T);
    assert.equal(session.forgetStale(known, T + 100), known);
});

test('nobody took the link: the tab counts as closed', () => {
    const s = session.gone(session.answered(started, VISIBLE, T));
    assert.equal(session.splitOf(s, T, true), 'none');
});

test('off: nothing is shown; on again: the steps, even when they were dismissed', () => {
    const off = session.turnOff(session.dismissSteps(session.answered(started, VISIBLE, T)));
    assert.equal(show(off), null);
    assert.equal(off.settled, false);
    const on = session.turnOn(off);
    assert.equal(show(on, T + 9000).mode, 'prompt');
    assert.equal(on.settled, true);
});

test('a notice takes the place of the line about the tab; the rest stays', () => {
    const s = session.notify(started, 'Hello');
    assert.deepEqual(show(s, T + 9000), { mode: 'prompt', split: 'none', text: 'Hello', canOpen: true });
    assert.equal(show(session.notify(s, ''), T + 9000).text, 'second tab: not found');
});
