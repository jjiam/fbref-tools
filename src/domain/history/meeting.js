// One past meeting of two teams, as plain data. No page elements and nothing about what a feature does with it.
//
//   { dateStr   "2019-10-04", as listed
//     day, month, time    from the date: day of the month, month 0–11, moment for sorting (local midnight)
//     home, away          team names as FBref writes them
//     score               as listed, "2–1"
//     goals               [home, away], or null when the score isn't just two numbers
//     winner              the winning team's name, or 'Draw'
//     venue, comp         '' when not known
//     source              'fbref' or 'wf' (worldfootball.net) }

function goalsOf(score) {
    const [h, a] = String(score || '')
        .replace(/[–—]/g, '-')
        .split('-')
        .map(x => Number.parseInt(x, 10));
    return Number.isInteger(h) && Number.isInteger(a) ? [h, a] : null;
}

// → the meeting, or null when the date has no day in it.
export function meeting({ dateStr, home, away, score, venue = '', comp = '', source = 'fbref' }) {
    const m = dateStr.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
    const day = Number.parseInt(m ? m[3] : dateStr.split(/[-/]/).pop().replace(/\D/g, ''), 10);
    if (Number.isNaN(day)) return null;
    const date = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date(dateStr);
    const goals = goalsOf(score);
    return {
        dateStr,
        day,
        month: date.getMonth(),
        time: date.getTime(),
        home,
        away,
        score,
        goals,
        winner: !goals || goals[0] === goals[1] ? 'Draw' : goals[0] > goals[1] ? home : away,
        venue,
        comp,
        source,
    };
}
