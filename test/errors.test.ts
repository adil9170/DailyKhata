import { describe, it, expect, vi, afterEach } from 'vitest';
// @ts-ignore plain JS module shared with the browser
import { friendly, isChunkError, isNetworkError, fetchWithTimeout } from '../public/js/errors.js';

afterEach(() => { vi.unstubAllGlobals(); });
describe('errors people can act on', () => {
  it('turns browser wording into plain words, keeps our own messages', () => {
    for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) expect(friendly(new TypeError(m))).toMatch(/No internet/);
    expect(friendly('Failed to fetch')).toMatch(/No internet/);
    expect(friendly(new TypeError("Cannot read properties of undefined (reading 'x')"))).toMatch(/Something went wrong/);
    expect(friendly(new Error('Your plan allows 5 users'))).toBe('Your plan allows 5 users');
  });
  it('a missing page chunk is not mistaken for being offline', () => {
    const e = new TypeError('Failed to fetch dynamically imported module: https://x/dist/chunks/a.js');
    expect(isChunkError(e)).toBe(true); expect(isNetworkError(e)).toBe(false);
  });
  it('a dead connection ends as a network error instead of hanging', async () => {
    vi.stubGlobal('fetch', (_u: string, o: any) => new Promise((_r, rej) => o.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
    const e = await fetchWithTimeout('/x', {}, 20).catch((x: unknown) => x);
    expect(isNetworkError(e)).toBe(true);
  });
});
