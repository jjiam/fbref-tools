// The box in the corner of the day's matches page: the steps to open Split View, or one line about the second tab.
import { el } from '../../infrastructure/dom/index.js';

const button = (label, click, more = {}) => el('button', { type: 'button', ...more, on: { click } }, label);
const OFF = { title: 'Turn the match browser off' };

// on: { openTab, dismiss, steps, off }: the box's buttons.
const steps = ({ text, canOpen }, on) => [
    el('div', { class: 'fd-mb-h' }, '⇆ Match browser: open Split View'),
    el(
        'div',
        {},
        'In the tab bar, hold Alt and click the “⇆ Match browser” tab (or right-click it → Open in Split View). ' +
            'This message goes away when the two sides are on screen.',
    ),
    el('div', { class: 'fd-mb-diag' }, text),
    el(
        'div',
        { class: 'fd-mb-btns' },
        canOpen ? button('Open the tab again', on.openTab, { class: 'fd-mb-main' }) : null,
        button('Continue without split', on.dismiss),
        button('Turn off', on.off, OFF),
    ),
];

const line = ({ split, text, canOpen }, on) => [
    el('span', { class: 'fd-mb-h' }, `⇆ Match browser · ${split === 'split' ? 'split' : 'not split'}`),
    el('span', { class: 'fd-mb-diag' }, text),
    canOpen ? button('Open tab', on.openTab) : null,
    split === 'split' ? null : button('Steps', on.steps),
    button('✕', on.off, OFF),
];

// → show(view): draws a view (session.js, viewOf), or hides the box for null.
export function createStatusBox(on) {
    let box = null;
    let drawn = ''; // the box is only rebuilt when it changes, so a click is not lost to a redraw
    return function show(view) {
        const next = view ? JSON.stringify(view) : '';
        if (next === drawn) return;
        drawn = next;
        if (!view) {
            box.hidden = true;
            return;
        }
        if (!box) {
            box = el('div', { id: 'fd-mb' });
            document.body.appendChild(box);
        }
        box.hidden = false;
        box.dataset.mode = view.mode;
        box.replaceChildren(...(view.mode === 'prompt' ? steps(view, on) : line(view, on)).filter(Boolean));
    };
}
