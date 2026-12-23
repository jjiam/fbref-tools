// Theme for the DD panel: reads the page's own colors and keeps text legible (contrast ≥ 4.5:1).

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

export function readTheme(table) {
    const fb = s => parseRGB(s);
    try {
        const bg = bgOf(table);
        const dark = lum(bg) < 0.35;
        const legible = (p, fallback) => (p && contrast(p, bg) >= 4.5 ? p : fb(fallback));

        const tcs = getComputedStyle(table);
        const text = legible(parseRGB(tcs.color), dark ? 'rgb(235, 235, 235)' : 'rgb(34, 34, 34)');
        const linkEl = table.querySelector('a[href]') || document.querySelector('a[href]');
        const accent = legible(linkEl && parseRGB(getComputedStyle(linkEl).color), dark ? 'rgb(138, 180, 255)' : 'rgb(0, 87, 184)');

        const th = table.querySelector('thead th');
        let headBg = th && opaque(getComputedStyle(th).backgroundColor);
        if (!headBg || contrast(headBg, bg) < 1.04 || contrast(text, headBg) < 4.5) {
            headBg = fb(dark ? 'rgb(48, 48, 48)' : 'rgb(236, 236, 236)');
        }
        let border = null;
        const td = table.querySelector('tbody td');
        if (td) {
            const s = getComputedStyle(td);
            if (parseFloat(s.borderBottomWidth) > 0) border = opaque(s.borderBottomColor);
        }
        if (!border || contrast(border, bg) < 1.2) border = fb(dark ? 'rgb(80, 80, 80)' : 'rgb(204, 204, 204)');

        const white = fb('rgb(255, 255, 255)');
        const res = dark
            ? { win: fb('rgb(111, 220, 140)'), draw: fb('rgb(242, 193, 78)'), loss: fb('rgb(255, 138, 128)') }
            : { win: fb('rgb(26, 127, 55)'), draw: fb('rgb(138, 90, 0)'), loss: fb('rgb(180, 35, 24)') };
        const teams = dark ? [fb('rgb(138, 180, 255)'), fb('rgb(215, 166, 240)')] : [fb('rgb(31, 78, 154)'), fb('rgb(123, 50, 148)')];

        return {
            dark,
            font: tcs.fontFamily || 'inherit',
            bg: rgb(bg),
            text: rgb(text),
            muted: rgb(mix(text, bg, 0.35)),
            accent: rgb(accent),
            onAccent: contrast(white, accent) >= 4.5 ? '#fff' : '#000',
            headBg: rgb(headBg),
            subtle: rgb(mix(bg, headBg, 0.5)),
            stripe: rgb(mix(bg, headBg, 0.35)),
            border: rgb(border),
            win: rgb(res.win),
            winBg: rgba(res.win, dark ? 0.18 : 0.12),
            draw: rgb(res.draw),
            drawBg: rgba(res.draw, dark ? 0.18 : 0.14),
            loss: rgb(res.loss),
            lossBg: rgba(res.loss, dark ? 0.18 : 0.1),
            teamA: rgb(teams[0]),
            teamB: rgb(teams[1]),
        };
    } catch (e) {
        // Plain light theme if the page's colors can't be read.
        return {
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
