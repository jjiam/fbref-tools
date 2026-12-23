// Requests to other sites through Violentmonkey (GM_xmlhttpRequest), the only place that calls it.
//   request           one GET, sent at once → { status, ok, headers, text }, whatever the status
//   getJSON, getText  the content, or an error; requests to one site run one after another

export const sleep = ms => new Promise(r => setTimeout(r, ms));

// "Name: value" lines → { name (lower case): value }
function parseHeaders(raw) {
    const out = {};
    String(raw || '')
        .split(/\r?\n/)
        .forEach(line => {
            const i = line.indexOf(':');
            if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim();
        });
    return out;
}

/** Rejects only when no answer came (offline, timeout).
 *  @param {string} url @param {{ headers?: Record<string, string>, timeout?: number }} [opts]
 *  @returns {Promise<{ status: number, ok: boolean, headers: Record<string, string>, text: string }>} */
export function request(url, { headers = {}, timeout = 20000 } = {}) {
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url,
            headers,
            timeout,
            onload: r =>
                resolve({
                    status: r.status,
                    ok: r.status >= 200 && r.status < 300,
                    headers: parseHeaders(r.responseHeaders),
                    text: r.responseText || '',
                }),
            onerror: () => reject(new Error('Network error')),
            ontimeout: () => reject(new Error('Request timed out')),
        });
    });
}

export function parseJSON(text) {
    try {
        return JSON.parse(text);
    } catch (err) {
        throw new Error('Unreadable response', { cause: err });
    }
}

const lastAt = new Map(); // host → time of the last request
const queues = new Map(); // host → promise chain

// The text of a page or answer; an error for any status but 2xx.
function queued(url, { headers = {}, gapMs = 0, timeout = 20000 } = {}) {
    const host = new URL(url).host;
    const run = async () => {
        const wait = (lastAt.get(host) || 0) + gapMs - Date.now();
        if (wait > 0) await sleep(wait);
        lastAt.set(host, Date.now());
        const answer = await request(url, { headers, timeout });
        if (!answer.ok) throw new Error(`HTTP ${answer.status}`);
        return answer.text;
    };
    const p = (queues.get(host) || Promise.resolve()).then(run, run);
    queues.set(
        host,
        p.catch(() => {}),
    );
    return p;
}

// getJSON(url, { headers, gapMs }) → parsed JSON. Requests to one host run one after another,
// at least gapMs apart (Nominatim allows one a second).
export const getJSON = (url, opts = {}) =>
    queued(url, { ...opts, headers: { Accept: 'application/json', ...opts.headers } }).then(parseJSON);

// getText(url, { headers, gapMs }) → the page as text (for sites without an API).
export const getText = (url, opts = {}) => queued(url, { ...opts, headers: { Accept: 'text/html', ...opts.headers } });
