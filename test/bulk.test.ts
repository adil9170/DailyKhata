import { it, expect } from 'vitest';
// @ts-ignore plain JS module shared with the browser
import { saveBulk, bulkDone } from '../public/js/bulk.js';

it('a retry reuses the row ids; a new entry after success or much later does not', async () => {
  let n = 0; const sent: string[] = [];
  const post = async (_p: string, o: any) => { sent.push(o.body.expenses[0].client_id); };
  const body = () => ({ date: '2026-12-22', purchases: [], expenses: [{ category: 'Tea', amount: '20' }], collections: [] });
  const go = (at: number) => saveBulk(post, () => `id-${++n}-xxxxxx`, body(), at);
  await go(0); await go(1000); expect(sent[1]).toBe(sent[0]);
  bulkDone(); await go(2000); expect(sent[2]).not.toBe(sent[0]);
  await go(2000 + 11 * 60000); expect(sent[3]).not.toBe(sent[2]);
});
