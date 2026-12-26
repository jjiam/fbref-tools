// Hidden names in the tables of the day's matches. FBref's cells keep their text: they get a mark with the code, and the
// style (styles.js) shows that instead. So what the script reads, and FBref's CSV export, stay as they are.
import { nameCells, scheduleTables } from '../../adapters/fbref/index.js';
import { eyeButton } from './eye.js';
import { isHiding, shownNames, toggleNames } from './hidden-names.js';

const MARK = 'data-fd-code';

// infoOf(row) → what was read from it (or null); onToggle(): names were shown or hidden
export function createHiddenRows({ infoOf, onToggle }) {
    function mark(row, info) {
        const { hidden, home, away, notes } = shownNames({ id: info.id, ...info.record });
        const cells = nameCells(row);
        const codes = [
            [cells.home, home],
            [cells.away, away],
            [cells.venue, '–'],
        ];
        for (const [cell, code] of codes) {
            if (!cell) continue;
            if (hidden) cell.setAttribute(MARK, code);
            else cell.removeAttribute(MARK);
        }
        cells.star.classList.toggle('fd-hidden-note', hidden && notes !== info.record.notes);

        const eye = row.querySelector('.fd-eye');
        if (eye) eye.remove();
        if (!isHiding()) return;
        const toggle = () => {
            toggleNames(info.id);
            onToggle();
        };
        cells.star.append(eyeButton(hidden, toggle));
    }

    function render() {
        for (const table of scheduleTables())
            for (const row of table.querySelectorAll('tbody tr')) {
                const info = infoOf(row);
                if (info) mark(row, info);
            }
    }
    return { render };
}
