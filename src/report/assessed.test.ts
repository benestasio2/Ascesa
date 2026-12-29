/* What the report says when nothing was found and something was not seen: "Non valutabile", never "Nessun rischio"; and
   next to a level, what could make it higher. In the page, in the document for an assistant, in the trend. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CASES } from '../conformance/cases.ts';
import { scanFiles } from '../conformance/levels.ts';
import type { HistoryEntry } from '../engine/analysis.ts';
import { summaryOf } from '../engine/summary.ts';
import type { Snapshot } from '../engine/types.ts';
import { aiOf, evaluate, pageOf } from './build.ts';

const given = { version: 2 as const, context: { use: 'personal' as const } };
function said(snap: Snapshot, history: HistoryEntry[] = []) {
  const e = evaluate(snap, given as never, undefined, { history }), html = pageOf(e).html, body = html.slice(0, html.indexOf('<script type="application/json"')), ai = aiOf(e);
  return { e, body, ai, hero: /<div class="stat hero (\w+)">[\s\S]*?<span class="level \w+">([^<]*)/.exec(body)!.slice(1, 3), note: /<p class="note gaps">([^<]*)</.exec(body)?.[1] ?? '' };
}
const of = (id: string) => CASES.find(c => c.id === id)!.snapshot;

test('nothing on the computer, or something not read: not assessable, with the reason', () => {
  for (const [what, snap, why] of [
    ['no platform', scanFiles({}, 'linux'), /nessuna piattaforma di agenti/],
    ['only the servers of a platform', scanFiles({ '.cursor/mcp.json': { mcpServers: {} } }, 'windows'), /di Cursor vede solo i server MCP/],
    ['a file that cannot be read', scanFiles({ '.codex/config.toml': 'approval_policy = [' }, 'linux'), /non ha potuto leggere ~\/\.codex\/config\.toml/],
  ] as [string, Snapshot, RegExp][]) {
    const { e, body, ai, hero, note } = said(snap);
    assert.deepEqual(hero, ['na', 'Non valutabile'], what);
    assert.match(note, why, what);
    assert.ok(!/Nessun rischio<|nessun rischio rilevato/.test(body.replace(/<table class="scale">[\s\S]*?<\/table>/g, '')) && ai.includes('**non valutabile**') && !ai.includes('**nessun rischio rilevato**'), what);
    assert.match(ai.slice(ai.indexOf('## Rischio generale'), ai.indexOf('## Rischio generale') + 900), why, what);
    assert.equal(summaryOf(e.snap, e.res, e.an, e.answers, 'abc', 't').risk.assessable, false, what);
  }
});

test('everything read and nothing found is a result; a level says what could make it higher', () => {
  const read = said(of('rk-11-letto-tutto'));
  assert.deepEqual([...read.hero, read.note], ['ok', 'Nessun rischio', '']);
  assert.ok(read.body.includes('Nessuna causa trovata nelle configurazioni lette.'));
  // Something found that does not count is said: never «no cause found» above a list with one.
  const experimental = said(of('r26-limite-approvazione')).body;
  assert.ok(!experimental.includes('Nessuna causa trovata') && experimental.includes('Nessuna causa conta nel livello'));
  assert.ok(read.ai.includes('**nessun rischio rilevato**') && !('assessable' in summaryOf(read.e.snap, read.e.res, read.e.an, read.e.answers, 'abc', 't').risk));
  // Nothing is higher than critical: there can only be more risks.
  for (const [mode, level, cls, note] of [['default', 'high', 'high', 'Il livello può essere più alto'], ['bypassPermissions', 'critical', 'crit', 'I rischi possono essere di più']]) {
    const partial = said(scanFiles({ '.claude/settings.json': { permissions: { defaultMode: mode } }, '.cursor/mcp.json': { mcpServers: {} } }, 'windows'));
    assert.deepEqual([partial.e.an.risk.level, partial.hero[0]], [level, cls]);
    assert.ok(partial.note.startsWith(`${note}: ASCESA di Cursor vede solo i server MCP`) && partial.ai.includes(note), partial.note);
  }
});

test('the trend keeps apart a scan without risks and one that could not tell', () => {
  const past = (at: string, more: object): HistoryEntry => ({ at, risk: null, above: 0, causes: {}, knowledge: null, ...more });
  const { body } = said(of('rk-11-letto-tutto'), [past('2026-12-01T10:00:00Z', {}), past('2026-12-02T10:00:00Z', { assessable: false })]);
  const rows = [...body.slice(body.indexOf('<h2>Andamento</h2>')).matchAll(/<tr><td>(2026-12-0\d)<\/td><td>([^<]*)<\/td>/g)].map(m => m.slice(1, 3));
  assert.deepEqual(rows.slice(0, 2), [['2026-12-01', 'Nessun rischio'], ['2026-12-02', 'Non valutabile']]);
});
