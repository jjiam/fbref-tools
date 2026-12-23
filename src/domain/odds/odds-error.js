// A provider said no. (No answer at all, or an unreadable one, is a plain Error.)
export class OddsError extends Error {
    /** @param {'no key'|'refused'|'failed'} kind  refused: the key is not accepted or its credits are used up */
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}

// Statuses and error codes (of either provider) that mean "refused".
const STATUSES = [401, 429];
const CODES = /^(INVALID_KEY|OUT_OF_USAGE|REQUEST_LIMIT_EXCEEDED)/;
export const kindOf = (status, code) => (STATUSES.includes(status) || CODES.test(code || '') ? 'refused' : 'failed');

// Asking the same provider for the next league would fail too (and may cost).
export const stopsBuying = err => err instanceof OddsError && err.kind !== 'failed';
