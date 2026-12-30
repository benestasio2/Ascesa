/* The report in Italian and in English (0.9): other words, the same assessment. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CASES } from '../conformance/cases.ts';
import { systemLanguage } from '../cli/language.ts';
import { analyse } from '../engine/analysis.ts';
import { applyAnswers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { setLang } from '../engine/lang.ts';
import type { Lang } from '../engine/lang.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from '../engine/load.ts';
import { aiExample, buildExample, EXAMPLES } from '../tools/examples.ts';
import { browserModules } from './bundle.ts';
import { aiDocument, buildReport } from './build.ts';
import { evidenceOf } from './evidence.ts';
import { sarif } from './sarif.ts';
import { viewOf } from './view.ts';

afterEach(() => setLang('it'));
const within = <T>(l: Lang, f: () => T): T => { setLang(l); try { return f(); } finally { setLang('it'); } };
/* What a person reads in the page: the text and the labels, not the scripts. */
const shown = (html: string) => html.slice(0, html.indexOf('<script type="application/json" id="data">')).replace(/<style>[\s\S]*?<\/style>/g, ' ')
  .replace(/<(?:[^>"]|"[^"]*")*>/g, t => ` | ${[...t.matchAll(/(?:title|aria-label|placeholder|data-title|alt)="([^"]*)"/g)].map(m => m[1]).join(' | ')} | `).replace(/\s+/g, ' ');
const ITALIAN = /(?<![\p{L}\p{N}_-])(?:il|lo|gli|della|delle|dello|degli|dei|del|dalla|dalle|dal|alla|alle|agli|nella|nelle|nel|sulla|sulle|sul|che|non|con|una|uno|sono|è|più|può|puoi|anche|cosa|quali|quale|questo|questa|questi|queste|chi|perché|poi|ogni|tutti|tutto|nessun|nessuna|altri|altre|senza|oppure|quando|dove|già|ancora|prima|dopo|verso|hai|rischio|rischi|causa|rilievo|rilievi|azione|azioni|spazio|spazi|cartella|cartelle|agente|agenti|piattaforma|contenuti|dati|scansione|domande|risposta|risposte|livello|controllo|controlli|regola|regole|norme|conferma|permesso|permessi)(?![\p{L}\p{N}_-])/gu;
const italian = (text: string) => [...text.matchAll(ITALIAN)].map(m => text.slice(Math.max(0, m.index - 50), m.index + 50));

test('the page in English has no Italian left, nor has the document for an assistant', () => {
  for (const e of [EXAMPLES[1], EXAMPLES[3]]) within('en', () => {
    const { html } = buildExample(e);
    assert.match(html, /^<!DOCTYPE html>\n<html lang="en">/);
    assert.deepEqual(italian(shown(html)), [], e.name);
    assert.deepEqual(italian(aiExample(e)), [], `${e.name}: document`);
  });
  // One case out of eight, from every rule: findings, remedies and controls the examples do not have.
  for (const c of CASES.filter((_, i) => i % 8 === 0)) within('en', () => {
    assert.deepEqual(italian(shown(buildReport(c.snapshot, c.answers).html)), [], c.id);
    assert.deepEqual(italian(aiDocument(c.snapshot, c.answers, null)), [], `${c.id}: document`);
  });
});

test('the language changes the words, not the assessment', () => {
  const bones = ({ res, an, doc }: ReturnType<typeof buildReport>) => ({
    integrity: doc.integrity, meta: res.meta, summary: res.summary,
    findings: res.findings.map(f => [f.id, f.rule, f.agent, f.path, f.evidence, f.severity, f.confidence, f.cause]),
    causes: res.causes.map(c => [c.id, c.rule, c.key, c.severity, c.worst_case]), controls: res.controls.map(c => [c.rule, c.subject, c.outcome]),
    nodes: res.graph.nodes.map(n => n.id), edges: res.graph.edges.map(x => [x.from, x.to, x.type]),
    risk: [an.risk.level, an.risk.tentative], risks: an.risks.map(r => [r.id, r.likelihood, r.consequence, r.score, r.level, r.above]),
    plan: an.remediation.map(r => [r.key, r.ids, r.closes, r.closesWith, r.after]), questions: an.questionnaire!.questions.map(q => [q.id, q.level, q.key, q.options?.map(o => o[0]), q.rows?.map(r => r[0])]),
    common: an.compliance!.controls.map(c => [c.id, c.state, c.refs.map(r => r.ref)]), norms: an.compliance!.norms.map(n => [n.id, n.applies, n.counts]), knowledge: [an.knowledge?.score, an.knowledge?.counts], history: an.history,
  });
  for (const e of [EXAMPLES[1], EXAMPLES[3]]) {
    const first = buildExample(e), english = within('en', () => buildExample(e));
    assert.deepEqual(bones(english), bones(first), e.name);
    assert.notEqual(english.html, first.html);
    assert.equal(buildExample(e).html, first.html, 'nothing of the English page is left in the next Italian one');
  }
});

test('what the scan read for each rule is said in the language of the report', () => {
  const ENGLISH = /(?<![\p{L}\p{N}_-])(?:the|of|and|with|is|are|can|not|which|this|that|by|to|has|have|its|runs?|does|only|agents?|written|from|for)(?![\p{L}\p{N}_-])/giu, plain = (h: string) => h.replace(/<code>[\s\S]*?<\/code>|“[^”]*”/g, '').replace(/<[^>]+>/g, ' ');
  for (const r of loadRules().rules) {
    const c = CASES.find(x => x.rule === r.id && x.kind === 'positive')!, rules = { ...loadRules(), ...(c.advisories ? { advisories: c.advisories } : {}), ...(c.malicious ? { malicious: c.malicious } : {}) };
    const say = (l: Lang) => within(l, () => { const snap = applyAnswers(c.snapshot, c.answers), res = assess(snap, loadCatalog(), rules), told = evidenceOf(viewOf(snap as never, res, rules, { css: '', js: '' }, c.answers, analyse(snap, loadCatalog(), rules, res, c.answers)));
      return res.findings.filter(f => f.rule === r.id).map(f => { const s = told(f); assert.ok(s && !/undefined|\[object/.test(s), `${r.id}: ${s}`); return plain(s); }); });
    const it = say('it'), en = say('en');
    assert.ok(it.length, `${c.id} has a finding of its rule`);
    assert.deepEqual(it.flatMap(s => [...s.matchAll(ENGLISH)].map(m => `${m[0]} in: ${s}`)), [], `${c.id}: Italian`);
    assert.deepEqual(italian(en.join(' | ')), [], `${c.id}: English`);
  }
});

test('the page recalculates in its own language', () => {
  const w: { ASCESA?: Record<string, (...a: unknown[]) => unknown> } = {};
  new Function('window', browserModules())(w);
  const B = w.ASCESA!, snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), catalog = loadCatalog(), rules = loadRules();
  const label = (l: Lang) => { B.setLang(l); const res = B.assess(snap, catalog, rules); return (B.analyse(snap, catalog, rules, res, undefined) as { remediation: { label: string }[] }).remediation.map(r => r.label).join('\n'); };
  assert.deepEqual(italian(label('en')), []);
  assert.ok(italian(label('it')).length > 0);
  assert.match(readFileSync(join(root, 'src', 'report', 'questionnaire.js'), 'utf8'), /setLang\(document\.documentElement\.lang/);
});

test('the findings for other tools are in the language of the report', () => {
  const { res } = buildExample(EXAMPLES[3]);
  assert.deepEqual(italian(within('en', () => JSON.stringify((sarif(res, loadRules(), 'test') as { runs: { tool: unknown }[] }).runs[0].tool))), []);
});

test('Italian on a computer in Italian, English on every other', () => {
  for (const [locale, want] of [['it-IT', 'it'], ['it', 'it'], ['it-CH', 'it'], ['en-US', 'en'], ['de-DE', 'en'], ['', 'en'], ['ita-extra', 'en']]) assert.equal(systemLanguage(locale), want, locale);
});
