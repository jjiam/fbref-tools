// ⚙️ settings — hide the team names.
import { el } from '../../infrastructure/dom/index.js';
import { isHiding, switchHiding } from './hidden-names.js';

// apply(): redraw what shows names
export function hiddenNamesSection({ apply }) {
    const change = e => {
        switchHiding(e.target.checked);
        apply();
    };
    return [
        el('h4', {}, 'Team names'),
        el('label', {}, el('input', { type: 'checkbox', class: 'fd-hide-names', checked: isHiding(), on: { change } }), 'Hide team names'),
        el(
            'p',
            { class: 'fd-hint' },
            'Codes in place of the names, new ones every day, so you judge a match before you know who plays. The eye beside a match shows its names.',
        ),
    ];
}
