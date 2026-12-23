// Requests to other sites through Violentmonkey (GM_xmlhttpRequest): JSON or page text, one at a time
// per site, with a minimum gap between requests to the same site.

const lastAt = new Map(); // host → time of the last request
const queues = new Map(); // host → promise chain

const sleep = ms => new Promise(r => setTimeout(r, ms));

function send(url, headers, timeout, asText = false) {
    return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
            method: 'GET',
            url,
            headers: { Accept: asText ? 'text/html' : 'application/json', ...headers },
            timeout,
            onload: r => {
                if (r.status < 200 || r.status >= 300) return reject(new Error(`HTTP ${r.status}`));
                if (asText) return resolve(r.responseText || '');
                try {
                    resolve(JSON.parse(r.responseText));
                } catch (e) {
                    reject(new Error('Unreadable response'));
                }
            },
            onerror: () => reject(new Error('Network error')),
            ontimeout: () => reject(new Error('Request timed out')),
        });
    });
}

// getJSON(url, { headers, gapMs }) → parsed JSON. Requests to one host run one after another,
// at least gapMs apart (Nominatim allows one a second).
export function getJSON(url, opts = {}) {
    return queued(url, opts, false);
}

// getText(url, { headers, gapMs }) → the page as text (for sites without an API).
export function getText(url, opts = {}) {
    return queued(url, opts, true);
}

function queued(url, { headers = {}, gapMs = 0, timeout = 20000 } = {}, asText) {
    const host = new URL(url).host;
    const run = async () => {
        const wait = (lastAt.get(host) || 0) + gapMs - Date.now();
        if (wait > 0) await sleep(wait);
        lastAt.set(host, Date.now());
        return send(url, headers, timeout, asText);
    };
    const p = (queues.get(host) || Promise.resolve()).then(run, run);
    queues.set(
        host,
        p.catch(() => {}),
    );
    return p;
}
