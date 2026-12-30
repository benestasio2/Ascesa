/* The browser copy of the engine must give the same result as the command line, and must be safe inline. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyAnswers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, loadSnapshot, root } from '../engine/load.ts';
import type { Snapshot } from '../engine/types.ts';
import { browserModules } from './bundle.ts';
import { aiDocument, buildReport } from './build.ts';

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
  /* The only address allowed: the issue form the person may open by hand to send the anonymous contribution (a link,
     never a request). The format of the contribution is a name, not an address. */
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(html.split('https://github.com/benestasio2/Ascesa/issues/new?').join('').replace(/github\.com\/[\w./-]+/g, '')), 'no network address in the page');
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
  assert.ok(plain.html.includes('Contiene i nomi reali'));
  // Stable: the same salt gives the same placeholders.
  assert.equal(buildReport(withGrant, undefined, { salt: 'test-salt' }).html, buildReport(withGrant, undefined, { salt: 'test-salt' }).html);
});

test('5.2 and 5.3 regression: a control is never implemented for lack of evidence; deviations use "scostamento rilevato"', () => {
  const { html, an } = buildReport(mock(), { version: 2, context: { use: 'organisation', personal_data: 'yes', card_data: 'no' } });
  const tab = html.slice(html.indexOf('id="tab-norme"'), html.indexOf('id="tab-conoscenza"'));
  assert.ok(!/\d+%/.test(tab), 'no percentages');
  assert.ok(!/non rispettat/i.test(tab), 'indicator wording only (official titles such as 42001 clause 10.2 may contain the word nonconformity)');
  assert.ok(tab.includes('scostamento rilevato'));
  const cs = an.compliance!.controls;
  assert.ok(cs.filter(c => c.state === 'evidence').every(c => c.proofHolds), 'evidence only with a positive proof');
  assert.ok(cs.filter(c => c.declarationOnly).every(c => c.state === 'not-evaluated'), 'no answer, no evaluation');
  assert.match(tab, /Valutati \d+ controlli su \d+/);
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

/* Tappa 1: regressions on what the page shows. Fictitious data only. */
const mock = () => loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
const section = (html: string, from: string, to: string) => html.slice(html.indexOf(`id="${from}"`), html.indexOf(`id="${to}"`));

test('1.8 regression: every platform shows its product next to its name', () => {
  const s = mock();
  s.clients.find(c => c.kind === 'claude-code')!.version = '2.0.14';
  const sintesi = section(buildReport(s, { version: 1, context: { use: 'personal' } }).html, 'tab-stato', 'tab-rilievi');
  assert.match(sintesi, /Coding assistant<\/span><span class="small">Claude Code 2\.0\.14</);
  assert.match(sintesi, /Support triage<\/span><span class="small">Claude Desktop</);
});

test('1.9 regression: one scenario per kind of cause, citing only the inputs the component has', () => {
  const sintesi = section(buildReport(mock(), { version: 1, context: { use: 'personal' } }).html, 'tab-rilievi', 'tab-rischi');
  // The stories are told inside the card of their cause, one per kind of cause, never in a section of their own.
  const cards = [...sintesi.matchAll(/<details class="[a-z]+ cause" id="causa-([^"]+)"[\s\S]*?<\/details><\/div><\/details>/g)];
  const told = cards.filter(m => m[0].includes('<ol class="story">')).map(m => m[1].split('-')[0]);
  assert.ok(told.length >= 2 && !sintesi.includes('<h2>Come potrebbe succedere</h2>'));
  assert.equal(new Set(told).size, told.length, 'no story repeated for the same kind of cause');
  // The code assistant reads the web and GitHub, not mail: its story must not mention an email.
  const first = sintesi.slice(sintesi.indexOf('<ol class="story">'), sintesi.indexOf('Guarda nel grafo'));
  assert.ok(first.includes('una pagina web') && !first.includes('email'));
});

test('1.10 regression: Italian of the generated texts', async () => {
  const { dateOf, prepA, STORE_IT } = await import('./glossary.ts');
  assert.equal(dateOf(new Date('2026-11-11T09:00:00Z')), 'dell’11 novembre 2026');
  assert.equal(dateOf(new Date('2026-11-08T09:00:00Z')), 'dell’8 novembre 2026');
  assert.equal(dateOf(new Date('2026-11-13T09:00:00Z')), 'del 13 novembre 2026');
  assert.equal(prepA('Assistente vendite'), 'ad Assistente vendite');
  assert.equal(prepA('Triage supporto'), 'a Triage supporto');
  assert.equal(STORE_IT.database[0], 'database');
  const html = buildReport(mock(), { version: 1, context: { use: 'personal' } }).html;
  assert.ok(html.includes('Scansione dell’11 novembre 2026'));
  assert.ok(!/ a Assistente/.test(section(html, 'tab-sintesi', 'tab-questionario')), '"ad" before a name starting with a');
  // A database is not shown as a folder.
  assert.match(section(html, 'tab-stato', 'tab-rilievi'), /tickets\.db · database/);
});

test('1.11 regression: the annex lists the answers', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
  const html = buildReport(mock(), answers).html;
  const annex = html.slice(html.indexOf('id="allegato"'), html.indexOf('<footer>'));
  assert.ok(annex.includes('Uso degli agenti') && annex.includes('per lavoro o per un’organizzazione'));
  assert.ok(!annex.includes('accettat'));
});

test('1.12 regression: the relations are chips the graph script builds from the kinds drawn', () => {
  const html = buildReport(mock()).html;
  assert.ok(html.includes('id="gtypes"'), 'the place of the chips');
  assert.ok(html.includes('window.ascesaOff') && html.includes("'gtype '"), 'the graph script makes one chip per kind drawn and switches it off');
});

test('graph phase 3: paths and choke points under the graph, a preview in the summary, the data the script lights up', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
  const { html, an } = buildReport(mock(), answers);
  assert.ok(an.paths.length && an.chokes.length, 'the mockup has paths and choke points');
  for (const p of an.paths) assert.ok(html.includes(`data-path="${p.id}"`), `path ${p.id} listed`);
  for (const c of an.chokes) assert.ok(html.includes(`data-choke="${c.id}"`), `choke ${c.id} listed`);
  assert.ok(!html.includes('id="graph-mini"') && !html.includes('Come si muove un attacco'), 'no preview in the summary (2026-12-12)');
  assert.ok(html.includes('class="gpanel"'), 'the dark panel');
  // Paths that do not count are drawn dashed and say why.
  const unc = an.paths.find(p => !p.counted);
  if (unc) assert.ok(html.includes(`class="gitem unc" data-path="${unc.id}"`));
  // The script receives paths and choke points, ids as the engine gives them.
  const tag = '<script type="application/json" id="data">', at = html.indexOf(tag) + tag.length;
  const data = JSON.parse(html.slice(at, html.indexOf('</script>', at)));
  assert.deepEqual(data.paths.map((p: { id: string }) => p.id), an.paths.map(p => p.id));
  assert.deepEqual(data.chokes.map((c: { id: string }) => c.id), an.chokes.map(c => c.id));
  // No paths, no lists and no preview (a configuration without findings).
  const quiet = { schema_version: '0.1.0', host: { os: 'macos' }, coverage: mock().coverage, clients: [{ id: 'cc', kind: 'claude-code', working_folders: ['~/notes'], builtin_tools: ['Read'], permissions: { mode: 'default' }, sandbox: { present: false, enabled: null } }] };
  const full = buildReport(quiet as never, answers).html, empty = full.slice(0, full.indexOf(tag));
  assert.ok(!empty.includes('id="graph-mini"') && !empty.includes('data-path='));
});

test('graph phase 4: plan, risks and causes open the graph on their paths; paths and choke points lead back', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
  const { html, an, res } = buildReport(mock(), answers);
  const page = html.slice(0, html.indexOf('<script type="application/json" id="data">'));
  const tabOf = (id: string) => { const at = page.indexOf(`id="tab-${id}"`); return page.slice(at, page.indexOf('<div id="tab-', at + 1)); };
  const pathIds = new Set(an.paths.map(p => p.id));
  // Every link names paths that exist, or a change that is a choke point.
  const links = [...page.matchAll(/data-paths="([^"]+)"/g)].flatMap(m => m[1].split(' '));
  assert.ok(links.length && links.every(id => pathIds.has(id)));
  for (const m of page.matchAll(/data-choke-link="([^"]+)"/g)) assert.ok(an.chokes.some(c => c.id === m[1]));
  for (const t of ['piano', 'rischi', 'rilievi']) assert.ok(tabOf(t).includes('class="gsee"'), t);
  // A cause with a path links to it; one without does not.
  for (const c of res.causes) {
    const at = page.indexOf(`id="causa-${c.id}"`), card = page.slice(at, page.indexOf('</details>', at));
    assert.equal(card.includes('class="gsee"'), c.findings.some(f => pathIds.has(f)), c.id);
  }
  // Each path leads back to its cause.
  for (const p of an.paths) assert.ok(page.includes(`href="#causa-${res.causes.find(c => c.findings.includes(p.id))!.id}" data-goto="rilievi"`), p.id);
});

test('graph phase 5: each relation has its own stroke, the graph is also in words, print keeps no controls', () => {
  const css = readFileSync(join(root, 'src', 'report', 'style.css'), 'utf8');
  // Stroke of each kind of line: dash pattern and width, so that kinds differ without colour.
  const stroke = (k: string) => { const m = css.match(new RegExp(`\\.gpanel \\.ge\\.${k}\\{([^}]*)\\}`)); assert.ok(m, k); return `${m![1].match(/stroke-dasharray:([^;}]*)/)?.[1] ?? 'none'}|${m![1].match(/stroke-width:([^;}]*)/)?.[1] ?? ''}`; };
  const kinds = ['unt', 'scr', 'let', 'ins', 'del', 'egr', 'syn', 'cred', 'act'], strokes = kinds.map(stroke);
  assert.equal(new Set(strokes).size, kinds.length, strokes.join(' / '));
  // The graph in words for screen readers, tied to the drawing.
  const html = buildReport(mock()).html;
  assert.ok(html.includes('aria-describedby="gtext"') && html.includes('<div class="sr-only" id="gtext"></div>'));
  const js = readFileSync(join(root, 'src', 'report', 'graph.js'), 'utf8');
  assert.ok(js.includes("$('gtext')") && js.includes('aria-label'), 'the script writes the text version and names each node');
  // Print: the controls of the graph and of the lists are hidden.
  const print = [...css.matchAll(/@media print\{([\s\S]*?)\n\}/g)].map(m => m[1]).join('\n');
  for (const sel of ['.gpanel .gtypes', '.gpanel .playbar', '.gacts .btn', 'a.gsee']) assert.ok(print.includes(sel), sel);
});

const rulesCov = (cs: { rule: string; outcome: string }[]) => { const rs = [...new Set(cs.filter(c => c.outcome !== 'not-applicable').map(c => c.rule))];
  const ev = (r: string) => cs.filter(c => c.rule === r && (c.outcome === 'passed' || c.outcome === 'failed')).length, n = (r: string) => cs.filter(c => c.rule === r && c.outcome !== 'not-applicable').length;
  return { all: rs.length, full: rs.filter(r => ev(r) === n(r)).length, part: rs.filter(r => ev(r) && ev(r) < n(r)).length, none: rs.filter(r => !ev(r)).length }; };
/* Tappa 2: what the page shows of the vulnerability assessment. */
test('2.1 regression: the page lists the checks run and declares how many were evaluated', () => {
  const { html, res } = buildReport(mock(), { version: 1, context: { use: 'personal' } });
  // A control is a rule and counts once, not once per element (first real use: 36 of 64 elements read as 36 of 64 controls).
  const k = rulesCov(res.controls);
  assert.ok(html.includes(`${k.all} controlli applicabili: ${k.full} valutati per intero, ${k.part} in parte, ${k.none} non valutati.`));
  const box = html.slice(html.indexOf('id="controlli"'), html.indexOf('id="copertura"'));
  for (const r of loadRules().rules) assert.ok(box.includes(`<b>${r.id}</b>`), r.id);
  assert.ok(box.includes('non valutato') && box.includes('superato') && box.includes('fallito'));
});

test('2.3 regression: the page declares the source and the date of the archive of vulnerabilities', () => {
  const html = buildReport(mock()).html, adv = loadRules().advisories!;
  assert.ok(html.includes(`aggiornato al ${adv.updated}`) && html.includes('OSV'));
});

test('2.5 and 2.6 regression: unverified catalog entries and unchecked keys are said so', () => {
  // A scan long after every review: all catalog entries are expired, whatever the catalog holds today.
  const html = buildReport({ ...mock(), collected_at: '2099-01-01T00:00:00Z' }, { version: 1, context: { use: 'personal' } }).html;
  const det = html.slice(html.indexOf('id="tab-rilievi"'), html.indexOf('id="controlli"'));
  // Said once above the causes, not in every card.
  assert.ok(det.split('Voci del catalogo non verificate').length === 2, 'catalog entries not verified, once');
  assert.ok(det.includes('verificata sulla documentazione il 2026-12-29'));
  // A remedy for another operating system is not shown: the mockup runs on macOS.
  assert.ok(!det.includes('Su Windows nativo'));
});

/* Tappa 3: what the page shows of the questionnaire. */
test('3.4 and 3.7 regression: levels with the number of questions, the reason of every question, knowledge before the targeted ones', () => {
  const html = buildReport(mock()).html;
  const q = html.slice(html.indexOf('id="qtab"'), html.indexOf('id="tab-metodo"'));
  assert.match(q, /Mirato<\/b> <span class="small">\d+ domande<\/span>/);
  assert.ok(!/minuti/.test(q), 'no estimated time');
  const why = [...q.matchAll(/<p class="small qwhy">([^<]+)/g)].map(m => m[1]);
  assert.ok(why.length > 5 && why.every(w => w.trim().length > 10), 'every question says why');
  // Without locked answers the targeted step is hidden: it reveals the findings.
  assert.ok(q.indexOf('data-step="knowledge"') < q.indexOf('data-step="targeted"'));
  assert.match(q, /data-step="targeted" hidden/);
  assert.ok(q.includes('id="qlock"'));
  // "Non so" is always there.
  assert.ok(q.includes('Non so'));
});

/* Tappa 4: the risk register in the page. */
test('4.5 and 4.7 regression: the Risks tab has threshold, matrix, register with residual, and sets the level', () => {
  const { html, an } = buildReport(mock());
  const tab = html.slice(html.indexOf('id="tab-rischi"'), html.indexOf('id="tab-norme"'));
  assert.ok(tab.includes('Soglia di accettazione:</b> medio (predefinita)'));
  assert.ok(tab.includes('class="dotmx"'));
  for (const r of an.risks) assert.ok(tab.includes(`id="rischio-${r.id}"`), r.id);
  assert.ok(!tab.includes('Residuo') && !tab.includes('Ridurre') && !tab.includes('riesame'), 'assessment, not risk management');
  // The method of risk is in About, once; the Risks tab links to it.
  const about = html.slice(html.indexOf('id="tab-metodo"'), html.indexOf('<script type="application/json" id="data">'));
  assert.ok(!tab.includes('NIST AI RMF') && tab.includes('data-scroll="rischio-metodo"') && tab.includes('data-goto="metodo"'));
  assert.ok(about.includes('id="rischio-metodo"') && about.includes('NIST AI RMF') && about.includes('SP 800-30') && about.includes('ISO 31000'));
  assert.equal(about.split('Livello</b> = probabilità × impatto').length, 2, 'the rule of the level written once');
  const sintesi = html.slice(html.indexOf('id="tab-sintesi"'), html.indexOf('id="tab-stato"'));
  assert.ok(sintesi.includes('Rischio generale') && sintesi.includes('perché il rischio più alto è'), 'the level and its reason');
  assert.ok(about.includes('perché il rischio più alto è'), 'the reason of the level is in the method');
  // A higher threshold leaves fewer risks above it.
  const high = buildReport(mock(), { version: 2, risk_threshold: 'high' }).an;
  assert.ok(high.risks.filter(r => r.above).length <= an.risks.filter(r => r.above).length);
});

test('versions, fingerprints and note only in About; a legend of rules, capabilities and graph symbols', () => {
  const html = buildReport(mock()).html;
  const about = html.slice(html.indexOf('<div id="tab-metodo"'), html.indexOf('</main>'));
  assert.equal(html.slice(0, html.indexOf('<script type="application/json" id="data">')).split('<footer>').length - 1, 1);
  assert.ok(about.includes('<footer>') && about.includes('Impronte SHA-256'));
  const legend = about.slice(about.indexOf('id="legenda"'));
  for (const r of loadRules().rules) assert.ok(legend.includes(`<td><b>${r.id}</b></td>`), r.id);
  for (const k of ['U', 'P', 'E', 'W', 'A']) assert.ok(legend.includes(`<dt>${k}</dt>`), k);
  assert.ok(legend.includes('× rossa') && legend.includes('da solo'));
  assert.ok(html.includes('window.ascesaTip') && html.includes('.tip{position:fixed'));
});

test('what the report is and is not: scope in Sintesi and in the AI document, risks in three groups', async () => {
  const { riskSplit } = await import('./scope.ts');
  const { html, an } = buildReport(mock(), JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8')));
  const split = riskSplit(an, 0);
  assert.equal(split.confirmed + split.toVerify, an.risks.length);
  // Not in the summary (2026-12-12): About says what the report is not, once; the AI document has the whole box.
  assert.ok(!html.includes('id="cosa-e"'));
  const about = html.slice(html.indexOf('id="tab-metodo"'), html.indexOf('<script type="application/json" id="data">'));
  assert.equal(about.split('Non è un penetration test').length, 2);
  const { aiDocument } = await import('./build.ts');
  const md = aiDocument(mock(), JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8')), null);
  assert.ok(md.includes('## Cosa è e cosa non è') && md.includes(`Rischi confermati dalla configurazione: ${split.confirmed}`));
});

test('one disclaimer only: in the method and in the footer, not repeated in the tabs', () => {
  const html = buildReport(mock()).html;
  const body = html.slice(html.indexOf('<main>'), html.indexOf('</main>'));
  assert.equal(body.split('non pareri legali').length - 1, 2, 'method and footer');
  assert.ok(!body.includes('non un parere legale'));
  assert.equal(body.split('non ciò che è stato osservato').length - 1, 2);
});

/* Tappa 6: the summary for whoever decides. */
test('6.1 and 6.2 regression: tabs in the new order; the summary has overall risk, what is at stake and numbers, no details', () => {
  const { html, an } = buildReport(mock(), JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8')));
  const nav = html.slice(html.indexOf('<nav class="tabs"'), html.indexOf('</nav>'));
  const tabs = [...nav.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['questionario', 'sintesi', 'piano', 'rischi', 'rilievi', 'stato', 'conoscenza', 'norme', 'metodo']);
  const s = section(html, 'tab-sintesi', 'tab-piano');
  assert.ok(s.includes('Rischio generale') && s.includes('Cosa si rischia'));
  assert.ok(s.includes(`${an.risks.filter(r => r.above && !r.experimental && !r.worst_case).length}<small> su ${an.risks.length}</small>`));
  const risks = section(html, 'tab-rischi', 'tab-norme');
  for (const w of ['Bassa', 'Media', 'Alta', 'Critica', 'Basso', 'Medio', 'Alto', 'Critico']) assert.ok(risks.includes(`>${w}<`), w);
  assert.ok(!/[Mm]olto alt/.test(html), 'the top level is called critico');
  assert.ok(!s.includes('class="cause"') && !s.includes('class="tile') && !s.includes('class="actions'), 'no details in the summary');
  assert.ok(!/ 1 alti| 1 medi\b| 1 bassi/.test(s), 'singular after 1');
});

/* 0.8: whoever reads only the summary knows what is at risk and what to do first. */
const mockAnswers = () => JSON.parse(readFileSync(join(root, 'examples', 'mockup.answers.json'), 'utf8'));
const summaryOf = (s: Snapshot, answers?: unknown, ctx?: unknown) => { const r = buildReport(s, answers as never, undefined, ctx as never); return { ...r, s: section(r.html, 'tab-sintesi', 'tab-piano') }; };
/* The text a reader sees: no tags, no attributes. */
const words = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

test('the summary goes in three steps: the level and why, what to do first, the numbers', () => {
  const { s, an } = summaryOf(mock(), mockAnswers());
  assert.deepEqual([...s.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map(m => m[1]), ['Quanto rischi', 'Cosa fare per primo', 'I numeri']);
  // The first actions of the plan, in its order, and the level if they were all applied: from the engine, not from the page.
  assert.deepEqual(an.start!.keys, an.remediation.slice(0, 3).map(r => r.key));
  assert.equal((s.match(/Decidi →/g) ?? []).length, 3);
  const all = buildReport(mock(), { ...mockAnswers(), treatment: Object.fromEntries(an.start!.keys.map(k => [k, 'remediated'])) }).an.treatment.after;
  assert.deepEqual(an.start!.after, all);
  // Every risk is there by name and opens in the register.
  for (const r of an.risks) assert.ok(s.includes(`data-scroll="rischio-${r.id}"`) || an.risks.some(x => x.id !== r.id && x.kind === r.kind && s.includes(`data-scroll="rischio-${x.id}"`)), r.id);
});

test('no codes in the summary: rules, controls and capabilities are called by name', () => {
  for (const [f, a] of [['mockup.snapshot.json', mockAnswers()], ['personale.snapshot.json', undefined]] as const) {
    const text = words(summaryOf(loadSnapshot(join(root, 'examples', f)), a).s);
    assert.ok(!/\bR\d{1,2}\b|\bCC-\d|\bASI\d/.test(text), text.match(/.{30}(\bR\d{1,2}\b|\bCC-\d|\bASI\d).{30}/)?.[0]);
  }
});

test('how the actions are confirmed is said once in the summary', () => {
  const { s } = summaryOf(mock(), mockAnswers());
  assert.equal((words(s).match(/conferm(?:i|a|ano)\b/g) ?? []).length, 1, words(s).match(/.{40}conferm(?:i|a|ano)\b.{20}/g)?.join(' | '));
});

test('norms and company controls are only in the report of who uses the agents for work', () => {
  const NORMS = /ISO\/IEC|GDPR|AI Act|NIS2|Controll[io] con scostamento/, body = (h: string) => h.slice(h.indexOf('<body'), h.indexOf('>', h.indexOf('<body')));
  for (const answers of [undefined, { version: 2 as const, context: { use: 'personal' as const } }]) {
    const { html, an } = buildReport(mock(), answers), tab = html.slice(html.indexOf('id="tab-norme"'), html.indexOf('id="tab-conoscenza"'));
    assert.ok(!NORMS.test(words(summaryOf(mock(), answers).s)), 'not in the summary');
    assert.ok(!/\bcompany\b/.test(body(html)) && /<button class="co" role="tab"[^>]*data-tab="norme"/.test(html), 'not in the menu');
    assert.ok(!/id="norma-|class="ncard"|id="ctl-/.test(tab) && tab.includes('Per lavoro o per un’organizzazione'), 'one line says how to see them');
    assert.ok(an.compliance!.controls.length > 0, 'the complete export keeps them');
    assert.ok(!/## Controlli comuni e norme|- Norme:/.test(aiDocument(mock(), answers, null)), 'not in the document for an assistant');
  }
  const work = buildReport(mock(), mockAnswers()).html;
  assert.ok(/\bcompany\b/.test(body(work)) && work.includes('id="norma-iso42001"') && summaryOf(mock(), mockAnswers()).s.includes('GDPR'));
  assert.match(aiDocument(mock(), mockAnswers(), null), /## Controlli comuni e norme/);
});

test('the risk that would remain is in the summary only after a decision in the plan', () => {
  const a = summaryOf(mock(), mockAnswers());
  assert.ok(!a.s.includes('Rischio che resterebbe'));
  assert.ok(summaryOf(mock(), { ...mockAnswers(), treatment: { [a.an.remediation[0].key]: 'remediated' } }).s.includes('Rischio che resterebbe'));
});

test('regression: risks above the threshold that are not a leak, an action or altered instructions have a whole sentence', () => {
  const { s, an } = summaryOf(loadSnapshot(join(root, 'conformance', 'cases', 'rk-03-credenziale', 'snapshot.json')));
  assert.ok(an.risks.some(r => r.above) && !an.risks.some(r => ['leak', 'integrity', 'instructions'].includes(r.kind)), 'only other kinds of risk');
  assert.match(words(s), /sopra la soglia di accettazione: credenziali esposte/);
  assert.ok(!/ può [.,;]/.test(words(s)));
});

test('a previous scan without its risks: not comparable, instead of all new', () => {
  const prev = { schema_version: '1.0.0', at: '2026-10-01T00:00:00Z', causes: [] } as never;
  const { html, an, s } = summaryOf(mock(), mockAnswers(), { prev });
  assert.equal(an.diff!.risksUnknown, true);
  assert.deepEqual(an.diff!.byRisk, {});
  assert.ok(s.includes('Rischi non confrontabili') && !html.includes('tutti nuovi') && !/\d+ rischi nuovi/.test(words(html)));
});

test('6.3 regression: the trend shows each measure on its own small chart once there are two scans', () => {
  const history = JSON.parse(readFileSync(join(root, 'examples', 'mockup.history.json'), 'utf8'));
  const html = buildReport(mock(), undefined, undefined, { history }).html;
  const k = section(html, 'tab-conoscenza', 'tab-questionario');
  assert.ok((k.match(/<figure class="tchart">/g) ?? []).length >= 2);
  assert.ok(buildReport(mock()).html.includes('L’andamento compare con le scansioni di almeno due giorni diversi.'));
  // One point per day, the last scan of the day; values written only where they change; every scan in the table.
  const h0 = history[history.length - 1], same = Array.from({ length: 6 }, (_, i) => ({ ...h0, at: `2026-12-0${1 + (i >> 1)}T1${i}:00:00Z` }));
  const k2 = section(buildReport(mock(), undefined, undefined, { history: same }).html, 'tab-conoscenza', 'tab-questionario');
  const fig = k2.slice(k2.indexOf('<figure class="tchart">'), k2.indexOf('</figure>'));
  assert.equal((fig.match(/<circle /g) ?? []).length, 4, 'three days and this scan, four points');
  assert.ok((fig.match(/class="tval"/g) ?? []).length <= 2, 'a flat line is labelled at the ends only');
  assert.ok(k2.includes('4 giorni, 7 scansioni'));
  assert.equal((k2.match(/<tr><td>2026-12-0/g) ?? []).length, 6, 'the table keeps every scan');
});

test('the bundle refuses imports it cannot translate (aliases): they would break the page', async () => {
  const src = browserModules();
  assert.ok(!/const \{[^}]* as [^}]*\} = M\[/.test(src));
});

test('one home for each piece of information: the causes do not repeat what is said once above or in another card', () => {
  const answers = JSON.parse(readFileSync(join(root, 'examples', 'mockup.esteso.answers.json'), 'utf8'));
  const html = buildReport(mock(), answers).html;
  const ril = section(html, 'tab-rilievi', 'tab-rischi');
  assert.ok(!ril.includes('Dettaglio del motore') && !ril.includes('<h2>Come potrebbe succedere</h2>') && !ril.includes('Piattaforme e agenti nel dettaglio'));
  // The meaning of a rule is written once; a second cause of the same rule points to the first.
  for (const r of loadRules().rules) { const s = (r.it?.summary ?? r.summary).replace(/[’'"&<>]/g, '').slice(0, 60); if (s) assert.ok(ril.replace(/&[a-z#0-9]+;|[’'"]/g, '').split(s).length <= 2, `${r.id} summary repeated`); }
  // No long sentence is repeated more than twice in the tab (visible text, controls table excluded).
  const text = ril.slice(0, ril.indexOf('id="controlli"')).replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, '\n');
  const seen = new Map<string, number>();
  for (const s of text.split(/\n|(?<=[.;:])\s+/).map(x => x.replace(/\s+/g, ' ').trim()).filter(x => x.length >= 80)) seen.set(s, (seen.get(s) ?? 0) + 1);
  const rep = [...seen].filter(([, n]) => n > 2);
  assert.deepEqual(rep, [], 'repeated sentences');
  // Components that use the tools of their platform say so in one line, in Stato attuale.
  const st = section(html, 'tab-stato', 'tab-rilievi');
  assert.ok(st.includes('id="componenti"'));
});

test('findings: the level of the risk stands next to the severity of the rule when they differ', () => {
  const { html, an } = buildReport(mock());
  const part = section(html, 'tab-rilievi', 'tab-rischi');
  const differ = an.risks.filter(r => r.causes.some(cid => an && html.includes(`id="causa-${cid}"`)));
  assert.ok(differ.length > 0);
  const notes = part.match(/class="small risklv"[^>]*>rischio (basso|medio|alto|critico)</g) ?? [];
  assert.ok(notes.length > 0, 'the example has risks whose level differs from the severity');
  // Every note names a level that one of the risks of that cause has.
  for (const n of notes) assert.ok(an.risks.some(r => n.endsWith(`rischio ${({ low: 'basso', medium: 'medio', high: 'alto', critical: 'critico' } as Record<string, string>)[r.level]}<`)));
  assert.ok(part.includes('Gravità della combinazione in sé'));
});

test('OWASP Agentic: each category says what it rests on; a category no rule checks is "not covered", not "no cause"', () => {
  const html = buildReport(mock(), mockAnswers()).html;
  const part = html.slice(html.indexOf('id="owasp"'), html.indexOf('</section>', html.indexOf('id="owasp"')));
  const row = (id: string) => part.slice(part.indexOf(`<b>OWASP ${id}</b>`), part.indexOf('<div class="asi', part.indexOf(`<b>OWASP ${id}</b>`)));
  assert.ok(row('ASI10').includes('non coperta') && row('ASI10').includes('non controllata'));
  assert.ok(/regole R2\b/.test(row('ASI08')) && /R13\b/.test(row('ASI09')), 'ASI08 rests on R2, ASI09 on R13');
  assert.ok(row('ASI01').includes('controllata dalla configurazione') && /regole R1\b/.test(row('ASI01')));
  assert.ok(!row('ASI01').includes('non coperta'));
});

test('comparison: the report says where the changes come from when the previous scan kept the fingerprints', async () => {
  const { prevOf } = await import('../engine/analysis.ts');
  const snap = mock(), res = assess(snap, loadCatalog(), loadRules());
  const p = prevOf(res, '2026-11-01', undefined, snap);
  const prev = { ...p, causes: p.causes.slice(1), versions: { ...p.versions!, rules: '0.0.1' } };
  const changed = (h: string) => h.slice(h.indexOf('<h2>Cosa è cambiato</h2>'), h.indexOf('</section>', h.indexOf('<h2>Cosa è cambiato</h2>')));
  const html = changed(buildReport(snap, undefined, undefined, { prev }).html);
  assert.ok(html.includes('Da dove vengono i cambiamenti: ') && html.includes('1 dall’aggiornamento di ASCESA'));
  assert.ok(!html.includes('una parte delle differenze può venire dall’aggiornamento'), 'the precise split replaces the general note');
  const old = changed(buildReport(snap, undefined, undefined, { prev: { ...prev, fingerprints: undefined } }).html);
  assert.ok(old.includes('una parte delle differenze può venire dall’aggiornamento'));
});

test('phase D: the comparison lists the servers whose package or version changed, by name and field only', async () => {
  const { prevOf } = await import('../engine/analysis.ts');
  const snap = mock(), res = assess(snap, loadCatalog(), loadRules());
  const prev = prevOf(res, '2026-11-01', undefined, snap);
  const changed = mock();
  const m = (changed.mcp_servers ?? []).find(x => x.package)!;
  m.version = '9.9.9';
  const html = buildReport(changed, undefined, undefined, { prev }).html;
  const part = html.slice(html.indexOf('<h2>Cosa è cambiato</h2>'), html.indexOf('</section>', html.indexOf('<h2>Cosa è cambiato</h2>')));
  assert.ok(part.includes('Componenti cambiati') && part.includes('versione'));
  assert.ok(!part.includes('9.9.9'), 'the value is not shown');
});

test('4: the register shows the confidence of each risk, with its reasons, and the method explains it', () => {
  const { html, an } = buildReport(mock());
  const reg = html.slice(html.indexOf('<table class="list reg">'), html.indexOf('</table>', html.indexOf('<table class="list reg">')));
  assert.ok(html.slice(html.indexOf('id="tab-rischi"'), html.indexOf('<table class="list reg">')).includes('L’affidabilità dice quanto ci si può fidare'));
  const cells = [...reg.matchAll(/affidabilità <span class="conf-lv (hi|med|low)" title="([^"]+)" tabindex="0">(alta|media|bassa)<\/span>/g)];
  assert.equal(cells.length, an!.risks.length);
  const IT = { high: 'alta', medium: 'media', low: 'bassa' } as const;
  assert.deepEqual(cells.map(c => c[3]).sort(), an!.risks.map(r => IT[r.confidence.level]).sort());
  assert.match(html, /<b>Affidabilità<\/b> di ogni rischio, nel registro/);
});

test('Contribuisci: its own tab with thanks and the anonymous summary, only when the scan gave one; About keeps the rest', () => {
  const plain = buildReport(mock()).html;
  assert.ok(!plain.includes('data-tab="contribuisci"') && plain.slice(plain.indexOf('<div id="tab-metodo"')).includes('id="grazie"'));
  const { html } = buildReport(mock(), undefined, undefined, {}, { env: 'env-test' });
  const nav = html.slice(html.indexOf('<nav class="tabs"'), html.indexOf('</nav>'));
  assert.deepEqual([...nav.matchAll(/data-tab="([a-z]+)"/g)].map(m => m[1]).slice(-2), ['contribuisci', 'metodo']);
  const contrib = html.slice(html.indexOf('<div id="tab-contribuisci"'), html.indexOf('<div id="tab-metodo"'));
  assert.ok(contrib.includes('id="grazie"') && contrib.includes('id="contribuisci"') && contrib.includes('data-contrib="issue"'));
  const about = html.slice(html.indexOf('<div id="tab-metodo"'), html.indexOf('</main>'));
  assert.ok(!about.includes('id="grazie"') && !about.includes('id="contribuisci"') && about.includes('id="copertura"') && about.includes('<footer>'));
});

test('norms: the gaps are the references absent or partial, the same count of the states under the bar', () => {
  const { html, an } = buildReport(mock(), JSON.parse(readFileSync(join(root, 'examples', 'mockup.esteso.answers.json'), 'utf8')));
  const cards = section(html, 'tab-norme', 'tab-conoscenza').split('<div class="ncard">').slice(1);
  assert.equal(cards.length, an.compliance!.norms.length);
  let declared = 0;
  for (const c of cards) {
    const text = words(c), n = Number(text.match(/(\d+) gap su/)![1]), of = (w: string) => Number(text.match(new RegExp(`(\\d+) ${w}`))?.[1] ?? 0);
    assert.equal(n, of('assente') + of('parziale'), text.slice(0, 200));
    if (/dichiarat[oi] da te/.test(text)) declared++;
  }
  assert.ok(declared > 0, 'the gaps declared in the answers are told apart from the ones the scan found');
});

test('the register of the risks has the reliability in the cell of the level, not in a column cut at 1280 pixels', () => {
  const t = section(buildReport(mock()).html, 'tab-rischi', 'tab-norme');
  assert.equal((t.slice(t.indexOf('<table class="list reg">')).match(/<th[ >]/g) ?? []).length, 5);
  assert.ok(/affidabilità <span class="conf-lv/.test(t));
});

test('the answers on the accesses show on the page: revocation first, access wanted, visibility as a note', () => {
  const snap = mock();
  snap.clients.push({ id: 'desk', kind: 'claude-desktop', permissions: { mode: 'unknown' } } as Snapshot['clients'][0]);
  snap.grants = [{ id: 'grant-s1', client: 'desk', grantee: { kind: 'remote-session', ref: 's1' }, folders: ['~/archivio'] }];
  const repo = snap.stores!.find(s => s.kind === 'git-repo')!;
  // Without the scripts: the page also carries the code that writes these sentences.
  const page = (needed: 'yes' | 'no') => buildReport(snap, { version: 2, context: { use: 'personal' }, grants_needed: { 'desk|~/archivio': needed }, stores: { [repo.location]: { visibility: 'public' } } }).html.split('<script')[0];
  const no = page('no'), yes = page('yes'), first = (html: string) => { const t = section(html, 'tab-sintesi', 'tab-piano'); return words(t.slice(t.indexOf('Cosa fare per primo'), t.indexOf('Cosa fare per primo') + 900)); };
  assert.match(first(no), /^Cosa fare per primo\s+1\s+Revoca gli accessi cloud su [^+]*hai indicato che non servono più\)/);
  assert.ok(!/hai indicato che non servono più/.test(yes));
  assert.ok(yes.includes('Hai indicato che serve ancora: accesso voluto.') && !no.includes('Hai indicato che serve ancora'));
  assert.ok(yes.includes('repository remoto pubblico (dichiarato da te)'));
});
