// Backup section of ⚙️ settings: download everything worth keeping as a JSON file, restore one, or purge everything.
import { el, todayISO } from '../infrastructure/dom/index.js';
import { purge } from '../infrastructure/storage/index.js';
import { exportData, importData, checkBackup } from './backup.js';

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
        'Saves your watchlist, power dates, selected and fetched odds, and settings (including your API keys) to a file. ' +
            'To share your setup, use “Export without keys”.',
    );

    function download(withKeys) {
        const json = JSON.stringify(exportData(version, { withKeys }), null, 2);
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const name = `fbref-tools-backup-${todayISO()}${withKeys ? '' : '-without-keys'}.json`;
        const a = el('a', { href: url, download: name });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        status.className = 'fd-ok';
        status.textContent = withKeys
            ? 'Backup downloaded. It contains your API keys: keep it private.'
            : 'Backup downloaded, without your API keys.';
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
                    const question =
                        `Restore this backup${when}?\n\n${s.matches} saved match(es), ${s.powerDates} power date(s), ` +
                        `${s.selectedOdds} selected odd(s), odds of ${s.leagues} league(s), settings${s.hasKeys ? ' and API keys' : ''}.\n\n` +
                        'This replaces what is saved now. Fetched odds are added to yours; the newer prices stay.';
                    if (!confirm(question)) return;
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
            el('button', { class: 'fd-small-btn', type: 'button', on: { click: () => download(true) } }, 'Export'),
            el('button', { class: 'fd-small-btn', type: 'button', on: { click: () => download(false) } }, 'Export without keys'),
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
