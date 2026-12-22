// Saving many rows at once goes straight to the server, so the answer can get lost after the rows were stored.
// The same rows keep the same ids until the page confirms success; the server skips ids it already has.
const pending = new Map(); // rows as text -> { key, at }
const KEEP_MS = 10 * 60000; // later than this, identical text is a new entry, not a retry

export async function saveBulk(post, newId, body, now = Date.now()) {
  for (const [k, v] of pending) if (now - v.at > KEEP_MS) pending.delete(k);
  const sig = JSON.stringify(body);
  if (!pending.has(sig)) pending.set(sig, { key: newId(), at: now });
  const { key } = pending.get(sig);
  const tag = (list, p) => (list || []).map((r, i) => ({ ...r, client_id: `${key}-${p}${i}` }));
  return post('/api/c/bulk', { method: 'POST', body: { ...body, purchases: tag(body.purchases, 'p'), expenses: tag(body.expenses, 'e'), collections: tag(body.collections, 'c') } });
}
/** Everything the person submitted is saved: entering the same thing again now means a new entry. */
export const bulkDone = () => pending.clear();
