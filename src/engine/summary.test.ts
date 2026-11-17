/* Tappa 6, point 6.4: the anonymous summary and the aggregation of several assessments. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildReport } from '../report/build.ts';
import { loadSnapshot, root } from './load.ts';
import { summaryOf } from './summary.ts';

const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));

test('6.4: the summary holds only scores, counts, dates and profile: no names, paths or identifiers', () => {
  const snap = mock(), answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
  const { res, an } = buildReport(snap, answers);
  const s = summaryOf(snap, res, an, answers, 'abc123def456', 'test');
  const text = JSON.stringify(s);
  const personal = [...snap.clients.flatMap(c => [c.id, c.label ?? '']), ...(snap.stores ?? []).flatMap(x => [x.id, x.label ?? '', x.location]),
    ...(snap.agents ?? []).flatMap(a => [a.id, a.name]), ...Object.values(answers.owners ?? {}) as string[], answers.meta.responder];
  for (const p of personal.filter(x => x && x.length > 3)) assert.ok(!text.includes(p), `leaks ${p}`);
  assert.equal(s.risk.above, an.risks.filter(r => r.above).length);
  assert.equal(s.knowledge, an.knowledge.score);
  assert.equal(s.profile, 'organisation');
});

test('6.4: aggregate compares the first session of each environment with its latest', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ascesa-agg-'));
  try {
    const base = { schema_version: 1, profile: 'organisation', questionnaire: 'targeted', counts: { platforms: 2, agents: 1, spaces: 3 }, findings: {},
      controls: { technical_evaluated: 10, technical_applicable: 20, common_deviations: 3 }, versions: { engine: 't', rules: 't', report: 't' } };
    const files = [
      ['a', '2026-10-01', 30, 6], ['a', '2026-11-01', 60, 2], ['b', '2026-10-05', 40, 5], ['b', '2026-11-05', 50, 4], ['c', '2026-10-07', 20, 7],
    ].map(([env, date, k, above], i) => {
      const f = join(dir, `s${i}.json`);
      writeFileSync(f, JSON.stringify({ ...base, env, date, knowledge: k, risk: { level: 'high', above, by_level: {} } }));
      return f;
    });
    const out = join(dir, 'agg.html');
    execFileSync(process.execPath, ['--disable-warning=ExperimentalWarning', join(root, 'src', 'cli', 'aggregate.ts'), ...files, '--out', out]);
    const html = readFileSync(out, 'utf8');
    assert.ok(html.includes('3 ambienti, 2 con almeno due sessioni'));
    assert.ok(html.includes('da <b>35</b> alla prima sessione a <b>55</b>'), 'median of the knowledge index');
    assert.ok(html.includes('Migliorati 2 ambienti su 2'));
    assert.ok(!/https?:\/\//.test(html.replace('http-equiv', '')), 'no network');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
