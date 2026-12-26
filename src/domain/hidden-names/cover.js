// Shows other words on a page than are in it. The texts themselves stay, so whoever reads them (this script, FBref's export)
// finds what was there: a span around such a text has what to show as an attribute, and the style (styles.js) shows that
// instead. What appears on the page later is covered too, before it can be seen.
const SHOWN = 'data-fd-shown';
const COVER = 'fd-cover';
const LEAVE = 'script, style, noscript, textarea, select';
const HINTS = ['title', 'aria-label'];

// swap(text)  what to show for a text
// silent      selector of elements that say too much in any words: no hover text
// mute        selector of elements whose whole text is replaced by `muted`
export function createCover({ swap, silent, mute, muted }) {
    /** Hover texts: element → { title: { was, shown }, … }. @type {Map<Element, Record<string, { was: string, shown: string }>>} */
    const hints = new Map();
    let observer = null;

    function texts() {
        const walker = document.createTreeWalker(document.body, window.NodeFilter.SHOW_TEXT);
        const found = [];
        while (walker.nextNode()) {
            const node = /** @type {Text} */ (walker.currentNode);
            if (node.data.trim() && !node.parentElement.closest(LEAVE)) found.push(node);
        }
        return found;
    }

    // Each text gets a span of its own, so the element around it keeps its text size, and with that its spacing.
    function coverText(node) {
        const around = node.parentElement;
        const shown = around.closest(mute) ? muted : swap(node.data);
        const covered = around.classList.contains(COVER);
        if (shown === node.data) {
            if (covered) uncover(around);
            return;
        }
        if (covered) {
            around.setAttribute(SHOWN, shown);
            return;
        }
        const { fontSize, lineHeight } = getComputedStyle(around);
        const cover = document.createElement('span');
        cover.className = COVER;
        cover.setAttribute(SHOWN, shown);
        cover.style.setProperty('--fd-size', fontSize);
        cover.style.setProperty('--fd-line', lineHeight);
        node.replaceWith(cover);
        cover.append(node);
    }
    const uncover = cover => cover.replaceWith(...cover.childNodes);

    function coverHints() {
        for (const e of document.body.querySelectorAll('[title], [aria-label]'))
            for (const name of HINTS) {
                const text = e.getAttribute(name);
                const shown = e.matches(silent) ? '' : swap(text || '');
                if (!text || shown === text) continue;
                hints.set(e, { ...hints.get(e), [name]: { was: text, shown } });
                e.setAttribute(name, shown);
            }
    }

    function coverAll() {
        texts().forEach(coverText);
        coverHints();
        observer.takeRecords(); // our own changes
    }

    function start() {
        if (observer) return;
        // Told of changes before the page is drawn again.
        observer = new MutationObserver(coverAll);
        observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: HINTS });
        coverAll();
    }
    function stop() {
        if (!observer) return;
        observer.disconnect();
        observer = null;
        document.querySelectorAll(`.${COVER}`).forEach(uncover);
        for (const [e, all] of hints)
            for (const [name, { was, shown }] of Object.entries(all)) if (e.getAttribute(name) === shown) e.setAttribute(name, was);
        hints.clear();
    }
    return { start, stop };
}
