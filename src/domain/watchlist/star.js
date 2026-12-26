// The ☆ that saves a match: the same one on the day's matches and on head-to-head pages. Drawn by its style (styles.js).
import { button } from '../../infrastructure/dom/index.js';

export function starButton(onClick) {
    const click = e => {
        e.preventDefault();
        e.stopPropagation();
        onClick();
    };
    return button('', click, { class: 'fd-save-btn' });
}

// Filled when the match is in the watchlist.
export function fillStar(star, saved) {
    const label = saved ? 'Remove from watchlist' : 'Add to watchlist';
    star.classList.toggle('saved', saved);
    star.setAttribute('aria-pressed', String(saved));
    star.setAttribute('aria-label', label);
    star.title = label;
}
