// Code quality as SonarQube Cloud measured it, now and over time:   npm run metrics [-- --issues]
// It measures main after each push. Counts are per 1,000 lines of code: totals grow with every feature.
// What the numbers mean and which issues are accepted: docs/code-quality.md.
const PROJECT = 'jjiam_fbref-tools'; // SonarQube Cloud keeps the key from before the repository was renamed
const API = 'https://sonarcloud.io/api';
const FIRST = Date.parse('2026-12-24T19:54:00Z'); // the measurement before this still counted dist/ too
const SHOWN = 12; // measurements, the latest
const METRICS = ['ncloc', 'cognitive_complexity', 'complexity', 'code_smells', 'bugs', 'vulnerabilities', 'duplicated_lines_density'];

async function ask(path, params) {
    const answer = await fetch(`${API}/${path}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(20000) });
    if (!answer.ok) throw new Error(`SonarQube Cloud answered ${answer.status} to ${path}`);
    return answer.json();
}

// Every measurement → [{ date, ncloc, cognitive_complexity, … }], oldest first.
async function history() {
    const { measures } = await ask('measures/search_history', { component: PROJECT, metrics: METRICS.join(','), ps: '1000' });
    const byDate = new Map();
    for (const { metric, history: values } of measures)
        for (const { date, value } of values) byDate.set(date, { ...byDate.get(date), date, [metric]: Number(value) });
    return [...byDate.values()].filter(m => m.ncloc && Date.parse(m.date) >= FIRST).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

const openIssues = (more = {}) => ask('issues/search', { componentKeys: PROJECT, resolved: 'false', ps: '500', ...more });

// Text from the site as one plain line: line breaks and other control characters could change what the terminal shows.
const plain = text =>
    String(text ?? '')
        .replace(/[\n\r]/g, ' ')
        .replace(/\p{Cc}/gu, '');

const per1000 = (n, m) => ((1000 * n) / m.ncloc).toFixed(1);
const COLUMNS = [
    ['Measured', m => m.date.slice(0, 16).replace('T', ' ')],
    ['Lines', m => m.ncloc],
    ['Cognitive /1000', m => per1000(m.cognitive_complexity, m)],
    ['Cyclomatic /1000', m => per1000(m.complexity, m)],
    ['Issues /1000', m => per1000(m.code_smells, m)],
    ['Bugs', m => m.bugs],
    ['Vulnerabilities', m => m.vulnerabilities],
    ['Duplicated', m => `${m.duplicated_lines_density}%`],
];

function table(rows) {
    const cells = [COLUMNS.map(([name]) => name), ...rows.map(m => COLUMNS.map(([, show]) => String(show(m))))];
    const widths = COLUMNS.map((_, i) => Math.max(...cells.map(row => row[i].length)));
    cells.forEach(row => console.log(row.map((cell, i) => cell.padStart(widths[i])).join('  ')));
}

const all = await history();
if (!all.length) throw new Error('SonarQube Cloud has no measurements yet');
table(all.slice(-SHOWN));

const [{ analyses }, gate, tooComplex, open] = await Promise.all([
    ask('project_analyses/search', { project: PROJECT, ps: '1' }),
    ask('qualitygates/project_status', { projectKey: PROJECT }),
    openIssues({ rules: 'javascript:S3776' }),
    openIssues(),
]);
console.log(`\nLatest: commit ${plain(analyses[0].revision).slice(0, 7)} · quality gate ${plain(gate.projectStatus.status)}`);
console.log(`Functions over 15 (cognitive): ${Number(tooComplex.total)} · open issues, all kinds: ${Number(open.total)}`);
if (process.argv.includes('--issues'))
    for (const i of open.issues)
        console.log(plain(`  ${i.component.split(':')[1]}:${i.line ?? ''}  ${i.rule.split(':')[1]}  ${i.message}`));
else if (open.total) console.log('(--issues lists them)');
