/* The browser copy of the engine must give the same result as the command line, and must be safe inline. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { applyAnswers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from '../engine/load.ts';
import { browserModules } from './bundle.ts';
import { buildReport } from './build.ts';

const browser = () => { const w: { ASCESA?: Record<string, (...a: unknown[]) => unknown> } = {}; new Function('window', browserModules())(w); return w.ASCESA!; };

test('the inline engine cannot end its own script element', () => {
  assert.ok(!/<\/script/i.test(browserModules()));
});

test('browser engine and command-line engine give the same result', () => {
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
  const answers = { version: 1 as const, stores: { '~/code/shop': { other_writers: ['cloud' as const] } } };
  const B = browser();
  const inBrowser = B.assess(B.applyAnswers(snap, answers), loadCatalog(), loadRules());
  assert.deepEqual(inBrowser, assess(applyAnswers(snap, answers), loadCatalog(), loadRules()));
});

test('the report page embeds the model, the engine and the questionnaire', () => {
  const html = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'))).html;
  for (const id of ['id="model"', 'window.ASCESA', 'id="qform"', 'id="tab-questionario"']) assert.ok(html.includes(id), id);
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html.replace(/github\.com\/[\w./-]+/g, '')), 'no network address in the page');
});

test('the report page stores nothing in the browser', () => {
  const html = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'))).html;
  assert.ok(!/localStorage|sessionStorage|indexedDB|document\.cookie/.test(html));
});

test('without answers the report opens on the questionnaire only; with answers it opens on the summary', () => {
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
  assert.match(buildReport(snap).html, /<body class="gated">/);
  assert.doesNotMatch(buildReport(snap, { version: 1, context: { use: 'personal' } }).html, /<body class="gated">/);
});

test('--redact hides personal identifiers and keeps the findings', () => {
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
  const withGrant = { ...snap, grants: [{ id: 'grant-session_abc123', client: 'claude-desktop', grantee: { kind: 'remote-session', ref: 'session_ABC123' }, folders: ['~/code/shop'] }] };
  const plain = buildReport(withGrant);
  const red = buildReport(withGrant, undefined, { salt: 'test-salt', username: 'mario' });
  assert.equal(red.res.findings.length, plain.res.findings.length);
  assert.deepEqual(red.res.findings.map(f => f.rule).sort(), plain.res.findings.map(f => f.rule).sort());
  for (const s of ['session_ABC123', '~/code/shop', 'example-srl', 'tickets.db']) assert.ok(!red.html.includes(s), s);
  assert.ok(red.html.includes('oscurato'));
  assert.ok(plain.html.includes('Contiene identificatori personali'));
  // Stable: the same salt gives the same placeholders.
  assert.equal(buildReport(withGrant, undefined, { salt: 'test-salt' }).html, buildReport(withGrant, undefined, { salt: 'test-salt' }).html);
});

test('compliance never counts conformity without a positive proof', () => {
  const html = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), { version: 1, context: { use: 'organisation', personal_data: true, card_data: false } } as never).html;
  const tab = html.slice(html.indexOf('id="tab-compliance"'), html.indexOf('id="tab-questionario"'));
  assert.ok(!/\d+%/.test(tab), 'no percentages');
  assert.ok(!tab.includes('rispettato, con prova') && tab.includes('non valutabile'), 'nothing met without proof in the mockup');
});

test('the page analyses answers like the command line, and SARIF lists every finding', async () => {
  const { analyse } = await import('../engine/analysis.ts');
  const { sarif } = await import('./sarif.ts');
  const snap = applyAnswers(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), { version: 1, calibration: { egress: ['cursor'] } });
  const B = browser(), res = assess(snap, loadCatalog(), loadRules());
  const a = { version: 1 as const, calibration: { egress: ['cursor'] } };
  assert.deepEqual(B.analyse(snap, loadCatalog(), loadRules(), res, a), analyse(snap, loadCatalog(), loadRules(), res, a));
  const s = sarif(res, loadRules(), 'test') as { version: string; runs: { results: unknown[] }[] };
  assert.equal(s.version, '2.1.0');
  assert.equal(s.runs[0].results.length, res.findings.length);
});
