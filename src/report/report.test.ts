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
