/* What the report says of the cloud, in both languages: the traces that only the files of the computer know, which do not
   count in the level, and the state of the account collected with the ascesa-cloud skill. */
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { scanFiles } from '../conformance/levels.ts';
import { setLang } from '../engine/lang.ts';
import type { Lang } from '../engine/lang.ts';
import { root } from '../engine/load.ts';
import { aiOf, evaluate, pageOf } from './build.ts';

afterEach(() => setLang('it'));
const FILES = {
  '.claude.json': { claudeAiMcpEverConnected: ['claude.ai Gmail', 'claude.ai Google Drive'], projects: { '{home}/notes': {} } },
  '.claude/settings.json': { permissions: { defaultMode: 'default', deny: ['WebFetch', 'WebSearch', 'Bash', 'PowerShell', 'Monitor'] } },
  'notes/CLAUDE.md': 'Keep the notes in order.\n', 'notes/.git/config': '[remote "origin"]\n\turl = https://github.com/someone/notes.git\n', 'photos/x.txt': 'x',
  '{user}/Claude/claude_desktop_config.json': { preferences: { remoteSessionFolderGrants: { sess_1: ['{home}/notes'], sess_2: ['{home}/notes'] }, routineFolderGrants: { trig_1: { folders: ['{home}/notes'] }, trig_9: { folders: ['{home}/photos'] } } } },
};
const routine = (id: string, name: string, more = {}) => ({ id, name, enabled: true, allowed_tools: ['Read', 'Write'], connectors: [], repositories: [], ...more });
const ACCOUNT = { schema_version: '1.0.0', collected_at: '2026-12-29T09:00:00Z', connectors: { complete: true, items: [{ name: 'Gmail', state: 'connected' }] },
  routines: { complete: true, items: [routine('trig_1', 'Digest', { connectors: ['Gmail'], repositories: ['https://github.com/someone/notes'] }), routine('trig_2', 'Report', { repositories: ['https://github.com/someone/reports'] }), routine('trig_9', 'Photos', { enabled: false })] } };

/* The page as a person reads it, tab by tab, and the document for an assistant. */
function said(lang: Lang, cloud?: unknown) {
  setLang(lang);
  const e = evaluate(scanFiles(FILES, 'windows', cloud), { version: 2, context: { use: 'personal' } } as never), html = pageOf(e).html;
  const tab = (id: string) => { const i = html.indexOf(`<div id="tab-${id}"`), j = html.indexOf('<div id="tab-', i + 10); assert.ok(i > 0, id); return html.slice(i, j < 0 ? html.indexOf('<script type="application/json"') : j).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '); };
  return { an: e.an, html, tab, ai: aiOf(e) };
}
const all = (text: string, words: RegExp[]) => { for (const w of words) assert.match(text, w); };

test('traces of the cloud: listed, said next to the level they could give, not counted in it', () => {
  const it = said('it'), en = said('en');
  assert.deepEqual([it.an.risk.level, it.an.risk.worst_case_level], [null, 'medium']);
  all(it.tab('sintesi'), [/Non valutabile/, /4 tracce del cloud da confermare: se sono ancora valide il livello sarebbe medio\. Confermale nel questionario/, /non ha trovato rischi certi, ma/]);
  all(en.tab('sintesi'), [/Not assessable/, /4 traces of the cloud to confirm: if they still hold the level would be medium\. Confirm them in the questionnaire/, /found no certain risks, but/]);
  all(it.tab('rilievi'), [/traccia da confermare/, /si vede solo da una traccia/, /Le sessioni remote ricevono richieste da fuori|Le routine cloud ricevono richieste da fuori/]);
  assert.doesNotMatch(it.tab('rilievi'), /componente sconosciuto/);
  all(en.tab('rilievi'), [/trace to confirm/]);
  // What one change closes, when none of the paths counts.
  all(it.tab('stato'), [/percorsi chiusi su \d, ma non contano nel livello/, /resta non valutabile/, /se sia ancora usato non si vede dal PC/]);
  all(en.tab('stato'), [/paths closed out of \d, but they do not count in the level/, /still not assessable/]);
  all(it.ai, [/tracce del cloud/, /ascesa-cloud/]); all(en.ai, [/traces of the cloud/, /ascesa-cloud/]);
});

test('the state of the account: what is on counts, what is off is a permission left over, nobody confirms in a routine', () => {
  const it = said('it', ACCOUNT), en = said('en', ACCOUNT), day = { it: 'Stato dell’account Claude del 29 dicembre 2026, raccolto con la skill ascesa-cloud: 1 connettore collegato, 2 routine attive e 1 spenta', en: 'State of the Claude account of 29 December 2026, collected with the ascesa-cloud skill: 1 connector linked, 2 routines on and 1 off' };
  assert.equal(it.an.risk.level, 'high');
  assert.ok(it.tab('metodo').includes(day.it) && it.ai.includes(day.it) && en.tab('metodo').includes(day.en) && en.ai.includes(day.en));
  all(it.tab('sintesi'), [/in una routine del cloud dove nessuno conferma le azioni/, /può spingere Digest a cancellare, sovrascrivere o pubblicare/, /Togli Gmail dalla routine «Digest»/]);
  all(en.tab('sintesi'), [/in a cloud routine where nobody confirms the actions/, /can push Digest to delete, overwrite or publish/, /Remove Gmail from the routine “Digest”/]);
  all(it.tab('rilievi'), [/La routine «Digest» gira nel cloud, senza nessuno davanti allo schermo/, /Oggi nessuno lavora su photos con questo permesso: l’account dice che la routine è spenta o non c’è più/, /ridotta da critica perché le azioni le controlla un modello/, /ridotta da critica perché approvi ogni azione/, /nessuno le conferma, e alcune non le controlla nemmeno un modello/]);
  all(en.tab('rilievi'), [/The routine “Digest” runs in the cloud, with nobody in front of the screen/, /Today nobody works on photos with this permission: the account says that the routine is off or no longer there/, /lowered from critical because a model checks the actions/]);
  all(it.tab('stato'), [/nessuno conferma le azioni/, /permesso presente/, /permesso rimasto/]);
  // A person is asked only where there is one.
  const risks = it.tab('rischi').split(/(?=Probabilità (?:bassa|media|alta|molto alta))/).slice(1);
  assert.ok(risks.length > 3);
  for (const r of risks) assert.doesNotMatch(r, /che chiede a te solo per alcune/);
});

test('the scripts of the page have no words in one language only', () => {
  for (const file of ['graph.js', 'questionnaire.js']) {
    const s = readFileSync(join(root, 'src', 'report', file), 'utf8'), out: string[] = [];
    // The end of a string, a template with its own code inside included.
    const end = (i: number): number => { const q = s[i++]; while (s[i] !== q) { if (s[i] === '\\') i++; else if (q === '`' && s.startsWith('${', i)) { i += 2; for (let d = 1; d;) { if ('\'"`'.includes(s[i])) i = end(i); else { if (s[i] === '{') d++; if (s[i] === '}') d--; i++; } } continue; } i++; } return i + 1; };
    for (let i = 0; i < s.length;) {
      if (s.startsWith('//', i)) { i = s.indexOf('\n', i); continue; }
      if (s.startsWith('/*', i)) { i = s.indexOf('*/', i) + 2; continue; }
      if (s.startsWith('L(', i) && !/[\w$.]/.test(s[i - 1])) { i += 2; for (let d = 1; d;) { if ('\'"`'.includes(s[i])) i = end(i); else { if (s[i] === '(') d++; if (s[i] === ')') d--; i++; } } continue; }
      if ('\'"`'.includes(s[i])) { const j = end(i); out.push(s.slice(i + 1, j - 1)); i = j; continue; }
      i++;
    }
    // Words: a capital letter and more, or two in a row, once what is code inside a template is left out.
    const words = out.map(x => x.replace(/\$\{[\s\S]*\}/g, ' ')).filter(x => /\p{Lu}\p{Ll}{2,}|\p{Ll}{3,} \p{Ll}{2,}/u.test(x) && !/^https:/.test(x));
    assert.ok(out.length > 30, file);
    assert.deepEqual(words.filter(x => !['use strict', 'viewBox', 'Enter', 'Internet', '↺ Reset', '▶ Play', '#qtab input[data-k]'].includes(x)), [], file);
  }
});
