// Theme for the Day Numbers panel: reads the page's own colors and keeps text legible (contrast ≥ 4.5:1).

function parseRGB(c) {
    const m = c && c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1]
        .split(/[\s,/]+/)
        .filter(Boolean)
        .map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
}
const rgb = p => `rgb(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)})`;
const rgba = (p, a) => `rgba(${Math.round(p.r)}, ${Math.round(p.g)}, ${Math.round(p.b)}, ${a})`;
const opaque = c => {
    const p = parseRGB(c);
    return p && p.a > 0.5 ? p : null;
};
const mix = (a, b, t) => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: 1 });
function lum({ r, g, b }) {
    const f = v => {
        v /= 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function contrast(a, b) {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}
function bgOf(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
        const p = opaque(getComputedStyle(n).backgroundColor);
        if (p) return p;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
}

// Used where the page's own colour is missing or hard to read, on a light and on a dark page.
const LIGHT = {
    text: parseRGB('rgb(34, 34, 34)'),
    accent: parseRGB('rgb(0, 87, 184)'),
    head: parseRGB('rgb(236, 236, 236)'),
    border: parseRGB('rgb(204, 204, 204)'),
    win: parseRGB('rgb(26, 127, 55)'),
    draw: parseRGB('rgb(138, 90, 0)'),
    loss: parseRGB('rgb(180, 35, 24)'),
    teamA: parseRGB('rgb(31, 78, 154)'),
    teamB: parseRGB('rgb(123, 50, 148)'),
    winBg: 0.12, // how strongly a result colours its background
    drawBg: 0.14,
    lossBg: 0.1,
};
const DARK = {
    text: parseRGB('rgb(235, 235, 235)'),
    accent: parseRGB('rgb(138, 180, 255)'),
    head: parseRGB('rgb(48, 48, 48)'),
    border: parseRGB('rgb(80, 80, 80)'),
    win: parseRGB('rgb(111, 220, 140)'),
    draw: parseRGB('rgb(242, 193, 78)'),
    loss: parseRGB('rgb(255, 138, 128)'),
    teamA: parseRGB('rgb(138, 180, 255)'),
    teamB: parseRGB('rgb(215, 166, 240)'),
    winBg: 0.18, // how strongly a result colours its background
    drawBg: 0.18,
    lossBg: 0.18,
};
const WHITE = parseRGB('rgb(255, 255, 255)');

// The table's heading background, and the line under its cells; null when it has none.
function headOf(table) {
    const th = table.querySelector('thead th');
    return th && opaque(getComputedStyle(th).backgroundColor);
}
function borderOf(table) {
    const td = table.querySelector('tbody td');
    const s = td && getComputedStyle(td);
    return s && Number.parseFloat(s.borderBottomWidth) > 0 ? opaque(s.borderBottomColor) : null;
}

function themeOf(table) {
    const bg = bgOf(table);
    const dark = lum(bg) < 0.35;
    const own = dark ? DARK : LIGHT;
    const legible = (p, fallback) => (p && contrast(p, bg) >= 4.5 ? p : fallback);

    const tcs = getComputedStyle(table);
    const text = legible(parseRGB(tcs.color), own.text);
    const link = table.querySelector('a[href]') || document.querySelector('a[href]');
    const accent = legible(link && parseRGB(getComputedStyle(link).color), own.accent);
    const head = headOf(table);
    const headBg = head && contrast(head, bg) >= 1.04 && contrast(text, head) >= 4.5 ? head : own.head;
    const line = borderOf(table);
    const border = line && contrast(line, bg) >= 1.2 ? line : own.border;

    return {
        dark,
        font: tcs.fontFamily || 'inherit',
        bg: rgb(bg),
        text: rgb(text),
        muted: rgb(mix(text, bg, 0.35)),
        accent: rgb(accent),
        onAccent: contrast(WHITE, accent) >= 4.5 ? '#fff' : '#000',
        headBg: rgb(headBg),
        subtle: rgb(mix(bg, headBg, 0.5)),
        stripe: rgb(mix(bg, headBg, 0.35)),
        border: rgb(border),
        win: rgb(own.win),
        winBg: rgba(own.win, own.winBg),
        draw: rgb(own.draw),
        drawBg: rgba(own.draw, own.drawBg),
        loss: rgb(own.loss),
        lossBg: rgba(own.loss, own.lossBg),
        teamA: rgb(own.teamA),
        teamB: rgb(own.teamB),
    };
}

// Plain light theme if the page's colors can't be read.
const PLAIN = {
    dark: false,
    font: 'inherit',
    bg: '#fff',
    text: '#222',
    muted: '#5c5c5c',
    accent: '#0057b8',
    onAccent: '#fff',
    headBg: '#ececec',
    subtle: '#f6f6f6',
    stripe: '#f8f8f8',
    border: '#ccc',
    win: '#1a7f37',
    winBg: 'rgba(26,127,55,.12)',
    draw: '#8a5a00',
    drawBg: 'rgba(138,90,0,.14)',
    loss: '#b42318',
    lossBg: 'rgba(180,35,24,.1)',
    teamA: '#1f4e9a',
    teamB: '#7b3294',
};

export function readTheme(table) {
    try {
        return themeOf(table);
    } catch (e) {
        return PLAIN;
    }
}

// Tileable fine-grain noise as an inline SVG (no network request).
export function grainURL(shade, alpha) {
    const svg =
        `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'>` +
        `<feTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/>` +
        `<feColorMatrix values='0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 0 ${shade} 0 0 0 ${alpha} 0'/></filter>` +
        `<rect width='100%' height='100%' filter='url(#n)'/></svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
