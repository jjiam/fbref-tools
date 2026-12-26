// Small DOM helpers shared by every feature.

// Builds an element. Text children are added as text, never parsed as HTML.
//   el('a', { class: 'x', href: '/', on: { click: fn } }, 'label', childNode)
export function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
        if (k === 'class') node.className = v;
        else if (k === 'on') for (const [ev, fn] of Object.entries(v)) node.addEventListener(ev, fn);
        else if (k in node) node[k] = v;
        else node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
        if (c !== null && c !== undefined && c !== false && c !== '') node.append(c);
    }
    return node;
}

// A button: button('Save', save, { class: 'fd-solid', title: 'Keeps it' })
export const button = (label, click, props = {}) => el('button', { type: 'button', ...props, on: { click } }, label);

// Escapes text for the few places that still build HTML strings (the Day Numbers panel).
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// Collapses whitespace.
export const clean = s => (s || '').replace(/\s+/g, ' ').trim();

// A cell's text, whitespace collapsed ('' for a missing cell).
export const cellText = cell => (cell ? clean(cell.textContent) : '');
