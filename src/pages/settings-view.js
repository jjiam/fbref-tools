// ⚙️ Settings view inside the watchlist panel: Odds, xG, Places (Astro tab) and Backup sections.
import { el } from '../infrastructure/dom/dom.js';
import { oddsSection } from '../domain/odds/odds-ui/settings-section.js';
import { placesSection } from '../astro/panel/places-settings.js';
import { xgSection } from '../domain/form/xg-ui/settings-section.js';
import { backupSection } from '../infrastructure/storage/backup.js';

// rerender(): redraw the panel; applyOdds(): refresh columns/entries; applyXg(): redraw the xG columns;
// back(): return to the list;
// onImported(): everything changed after a restore.
export function settingsView({ version, rerender, applyOdds, applyXg = () => {}, back, onImported }) {
    return el(
        'div',
        { class: 'fd-settings' },
        oddsSection({ rerender, applyOdds }),
        xgSection({ applyXg }),
        placesSection(rerender),
        backupSection({ version, onImported }),
        el(
            'div',
            { class: 'fd-row', style: 'margin-top:10px' },
            el('button', { class: 'fd-small-btn', type: 'button', on: { click: back } }, '← Back to watchlist'),
        ),
    );
}
