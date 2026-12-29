/* The calendar of the reviews of the catalog, and the table that shows it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { entryState, REVIEW_DAYS } from '../engine/engine.ts';
import { loadCatalog, root } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';
import { catalogDoc } from './catalog-doc.ts';
import { dueSoon, reviewCalendar, SAME_DAY } from './review.ts';

const entry = (i: number, reviewed: string, status: 'reviewed' | 'draft' = 'reviewed') => ({ id: `mcp-x${String(i).padStart(3, '0')}`, kind: 'mcp-server', title: `X ${i}`, match: { packages: [`x${i}`] }, capabilities: [], reviewed, status,
  ...(status === 'reviewed' ? { reviewer: 'Persona di prova', source: { kind: 'documentation', name: 'x', version: '1' } } : {}) }) as unknown as CatalogEntry;
const many = (n: number, day: string) => Array.from({ length: n }, (_, i) => entry(i, day));
const days = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

test('entries reviewed on the same day are spread, and none is due after its review has expired', () => {
  const cal = reviewCalendar(many(63, '2026-12-11')), dates = [...new Set(cal.map(d => d.by))];
  assert.equal(cal.length, 63);
  assert.ok(days(dates[0], dates.at(-1)!) >= 90, `${dates}`);
  for (const by of dates) assert.ok(cal.filter(d => d.by === by).length <= SAME_DAY, by);
  assert.equal(days('2026-12-11', dates.at(-1)!), REVIEW_DAYS);
  // On its last day every entry still counts as verified.
  for (const d of cal) assert.equal(entryState(many(63, '2026-12-11')[0], `${d.by}T12:00:00Z`), 'verified');
});

test('few entries keep the whole validity; the ones reviewed group by group do not bunch up again', () => {
  assert.deepEqual([...new Set(reviewCalendar(many(SAME_DAY, '2027-03-10')).map(d => d.by))], ['2027-09-09']);
  const again = [...many(16, '2027-03-10'), ...many(16, '2027-04-10').map(e => ({ ...e, id: e.id + 'b' }))];
  assert.deepEqual([...new Set(reviewCalendar(again).map(d => d.by))], ['2027-09-09', '2027-10-10']);
});

test('the warning comes a month before, and drafts are not in the calendar', () => {
  const es = [entry(1, '2026-12-11'), entry(2, '2026-12-11', 'draft')], by = reviewCalendar(es)[0].by;
  assert.deepEqual(reviewCalendar(es).map(d => d.id), ['mcp-x001']);
  const before = (n: number) => new Date(Date.parse(by) - n * 86_400_000).toISOString().slice(0, 10);
  assert.deepEqual(dueSoon(es, before(31)), []);
  assert.equal(dueSoon(es, before(30)).length, 1);
  assert.equal(dueSoon(es, '2028-01-01').length, 1);
});

test('the real catalog: at most a group a month, over at least three months; docs/catalog.md is up to date', () => {
  const cal = reviewCalendar(loadCatalog()), count = new Map<string, number>();
  for (const d of cal) count.set(d.by, (count.get(d.by) ?? 0) + 1);
  assert.ok([...count.values()].every(n => n <= SAME_DAY), JSON.stringify([...count]));
  assert.equal(readFileSync(join(root, 'docs', 'catalog.md'), 'utf8').replace(/\r\n/g, '\n'), catalogDoc(), 'npm run catalog-doc');
});
