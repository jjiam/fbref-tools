// ⚙️ Settings view inside the watchlist panel: Odds, xG, Places (Astro tab) and Backup sections.
import { button, el } from '../infrastructure/dom/index.js';
import { oddsSection } from '../domain/odds/index.js';
import { placesSection } from '../astro/index.js';
import { hiddenNamesSection } from '../domain/hidden-names/index.js';
import { xgSection } from '../domain/xg/index.js';
import { backupSection } from './backup-section.js';

// rerender(): redraw the panel; applyOdds(): refresh columns/entries; applyXg(): redraw the xG columns;
// applyNames(): redraw what shows team names;
// back(): return to the list;
// onImported(): everything changed after a restore.
export function settingsView({ version, rerender, applyOdds, applyXg = () => {}, applyNames, back, onImported }) {
    return el(
        'div',
        { class: 'fd-settings' },
        oddsSection({ rerender, applyOdds }),
        xgSection({ applyXg }),
        hiddenNamesSection({ apply: applyNames }),
        placesSection(rerender),
        backupSection({ version, onImported }),
        el('div', { class: 'fd-row fd-apart' }, button('← Back to watchlist', back, { class: 'fd-small-btn' })),
    );
}
