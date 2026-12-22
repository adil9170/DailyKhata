// One place for "what do we tell the person when something breaks", plus recovery from the two failures every
// web app meets: no connection, and a page chunk that no longer exists because a new version was deployed.
import { t as tx } from './i18n.js';

const NETWORK = /failed to fetch|load failed|networkerror|network request failed|internet connection appears|fetch failed|ERR_INTERNET|ERR_NETWORK/i;
const CHUNK = /dynamically imported module|importing a module script failed|error loading dynamically|ChunkLoadError|expected a JavaScript/i;
const textOf = (e) => String(e?.message ?? e ?? '');

export const isChunkError = (e) => CHUNK.test(textOf(e));
export const isNetworkError = (e) => !isChunkError(e) && (NETWORK.test(textOf(e)) || e?.name === 'TimeoutError');

/** Browser wording ("Failed to fetch", "x is undefined") -> something a shopkeeper can act on. Our own messages pass through. */
export function friendly(e) {
  const m = textOf(e);
  if (isChunkError(e)) return tx('This page could not load. Check your internet and try again.');
  if (isNetworkError(e)) return tx('No internet right now. Check your connection and try again.');
  if (e?.name === 'QuotaExceededError' || /quota/i.test(m)) return tx('This phone is out of storage space. Free some space and try again.');
  if (!m || e instanceof TypeError || e instanceof ReferenceError || e instanceof RangeError) return tx('Something went wrong. Please try again.');
  return m;
}

/** fetch() that always ends: a dead connection otherwise hangs forever and blocks everything queued behind it. */
export async function fetchWithTimeout(url, opts = {}, ms = 30000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const res = await fetch(url, { ...opts, signal: ctl.signal });
    // read the body inside the time limit too, then hand back an ordinary Response
    const body = await res.arrayBuffer();
    return new Response(res.status === 204 || res.status === 304 ? null : body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } catch (e) {
    if (e?.name === 'AbortError') { const x = new Error('Network request failed (timed out)'); x.name = 'TimeoutError'; throw x; }
    throw e;
  } finally { clearTimeout(t); }
}

/** A chunk from the previous version is gone: reload once to pick up the new one. False if we just tried that (or are offline). */
export function recoverFromChunkError(e) {
  if (!isChunkError(e) || navigator.onLine === false) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem('dk_reloaded') || 0) < 60000) return false;
    sessionStorage.setItem('dk_reloaded', String(Date.now()));
  } catch { return false; } // cannot remember that we tried: do not risk a reload loop
  location.reload();
  return true;
}

/** Last line of defence: failures no handler caught still tell the person something, instead of a button that does nothing. */
export function installErrorHandlers(show) {
  let last = '', at = 0;
  const report = (e) => {
    if (!e || e.name === 'AbortError' || e.name === 'InvalidStateError' || /ResizeObserver|transition was (skipped|aborted)/i.test(textOf(e))) return;
    if (recoverFromChunkError(e)) return;
    const m = friendly(e);
    if (m === last && Date.now() - at < 5000) return;
    last = m; at = Date.now(); show(m);
  };
  addEventListener('unhandledrejection', (ev) => report(ev.reason));
  addEventListener('error', (ev) => { if (ev.error) report(ev.error); });
}
