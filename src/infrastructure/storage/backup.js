// Backup section of ⚙️ settings: download everything saved as a JSON file, restore one, or purge everything.
// Backed up: watchlist, power dates, odds settings (including the API key) and selected odds.
// Not backed up: fetched odds and credit counts (they are fetched again).
import { el, todayISO } from '../dom/index.js';
import { exportData, importData, checkBackup, purge } from './storage.js';

const PURGE =
    'Purge everything FBref Tools has saved?\n\n' +
    'Deleted: watchlist, selected odds, power dates, fetched odds (buying them again costs credits), worldfootball lists, ' +
    'team names and venues you corrected, and all settings.\n' +
    'Kept: your API keys.\n\n' +
    'This cannot be undone: Export a backup first if you may want something back. The page then reloads.';

export function backupSection({ version, onImported }) {
    const status = el(
        'p',
        { class: 'fd-hint' },
        'Saves your watchlist, power dates, selected odds and settings (including your API key) to a file.',
    );

    function download() {
        const blob = new Blob([JSON.stringify(exportData(version), null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = el('a', { href: url, download: `fbref-tools-backup-${todayISO()}.json` });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.className = 'fd-ok';
        status.textContent = 'Backup downloaded. It contains your API key: keep it private.';
    }

    function purgeAll() {
        if (!confirm(PURGE)) return;
        try {
            purge();
            location.reload(); // nothing read before may be used, or saved, again
        } catch (err) {
            status.className = 'fd-err';
            status.textContent = `⚠️ The purge stopped: ${err.message}. Your API keys are kept; try again.`;
        }
    }

    const file = el('input', {
        type: 'file',
        accept: 'application/json,.json',
        style: 'display:none',
        on: {
            change: async e => {
                const f = e.target.files && e.target.files[0];
                e.target.value = '';
                if (!f) return;
                try {
                    const backup = JSON.parse(await f.text());
                    const s = checkBackup(backup);
                    const when = s.exportedAt ? ` from ${s.exportedAt.slice(0, 10)}` : '';
                    if (
                        !confirm(
                            `Restore this backup${when}?\n\n${s.matches} saved match(es), ${s.powerDates} power date(s), ` +
                                `${s.picks} selected odd(s)${s.hasSettings ? ', settings' : ''}.\n\nThis replaces what is saved now.`,
                        )
                    )
                        return;
                    importData(backup);
                    onImported();
                } catch (err) {
                    status.className = 'fd-err';
                    status.textContent = `⚠️ ${err instanceof SyntaxError ? 'That file is not valid JSON.' : err.message}`;
                }
            },
        },
    });

    return [
        el('h4', {}, 'Backup'),
        el(
            'div',
            { class: 'fd-row' },
            el('button', { class: 'fd-small-btn', type: 'button', on: { click: download } }, 'Export'),
            el('button', { class: 'fd-small-btn', type: 'button', on: { click: () => file.click() } }, 'Import'),
            el(
                'button',
                { class: 'fd-small-btn', type: 'button', title: 'Delete everything saved except your API keys', on: { click: purgeAll } },
                'Purge',
            ),
            file,
        ),
        status,
    ];
}
