// ⚙️ settings — xG on the day's matches page: all three columns, HxG and AxG only, xGdiff only, or off.
import { el } from '../../../infrastructure/dom/index.js';
import { xgSettings, saveXgSettings } from '../xg-store.js';

const CHOICES = [
    ['full', 'HxG · AxG · xGdiff'],
    ['basic', 'HxG · AxG'],
    ['diff', 'xGdiff'],
    ['off', 'Off'],
];

// applyXg(): redraw the columns after a change.
export function xgSection({ applyXg }) {
    const cur = xgSettings().show;
    return [
        el('h4', {}, 'xG (xGaura)'),
        el(
            'div',
            { class: 'fd-row' },
            el('span', { class: 'fd-label' }, 'Columns:'),
            el(
                'select',
                {
                    class: 'fd-xg-show',
                    title: 'Which xG columns the day’s matches page shows. Off asks nothing from xGaura.',
                    on: {
                        change: e => {
                            saveXgSettings({ show: e.target.value });
                            applyXg();
                        },
                    },
                },
                CHOICES.map(([v, label]) => el('option', { value: v, selected: v === cur }, label)),
            ),
        ),
        el('p', { class: 'fd-hint' }, 'xGdiff = HxG − AxG: positive = home team better, negative = away team better.'),
    ];
}
