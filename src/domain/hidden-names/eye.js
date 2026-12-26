import { button } from '../../infrastructure/dom/index.js';

// The eye beside a match. Drawn by its style, so it adds no text to FBref's cell (CSV export).
export function eyeButton(hidden, onToggle) {
    const title = hidden ? 'Show the team names of this match' : 'Hide the team names of this match';
    const click = e => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
    };
    return button('', click, { class: `fd-eye${hidden ? '' : ' fd-eye-open'}`, title, 'aria-label': title });
}
