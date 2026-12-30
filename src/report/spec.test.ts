/* Tappa 7: specification, complete export, fingerprints and signatures. Fictitious data only. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sha256 } from '../engine/sha256.ts';
import { loadSnapshot, root } from '../engine/load.ts';
import { buildReport } from './build.ts';
import { historyEntries } from './export.ts';
import { detailIt, NOT_COVERED_IT } from './glossary.ts';
import { checkManifest, manifest, signFile, verifyFile } from './signature.ts';
import { levelsDoc, rulesDoc } from '../tools/spec-doc.ts';

const ex = (n: string) => JSON.parse(readFileSync(join(root, 'examples', n), 'utf8'));

test('7.10: the SHA-256 of the engine matches the one of Node, on lengths around the block border and non-ASCII text', () => {
  for (const s of ['', 'abc', 'x'.repeat(55), 'x'.repeat(56), 'x'.repeat(64), 'à’'.repeat(300)])
    assert.equal(sha256(s), createHash('sha256').update(s).digest('hex'), `length ${s.length}`);
});

test('7.5 and 7.10: assessment.json carries the whole analysis, versions and the fingerprints of every input', () => {
  const { doc, an, res } = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), ex('mockup.answers.json'));
  assert.equal(doc.schema_version, '1.8.0');
  assert.deepEqual(doc.analysis.risks, an.risks);
  assert.equal(doc.result, res);
  for (const k of ['snapshot', 'catalog', 'rules', 'controls', 'questions', 'answers'] as const) assert.match(doc.integrity[k]!, /^[0-9a-f]{64}$/, k);
  assert.ok(doc.integrity.files_read > 0, 'the example lists files read with their fingerprint');
  assert.equal(res.meta.catalog_hash, doc.integrity.catalog);
});

test('7.10: the report shows the fingerprints and the files read', () => {
  const { html, doc } = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), ex('mockup.answers.json'));
  assert.ok(html.includes(doc.integrity.snapshot) && html.includes(doc.integrity.controls));
  assert.ok(html.includes('Per ogni file letto: impronta SHA-256'));
});

test('7.1: history.json as an object with its schema; plain lists of earlier versions still read', () => {
  assert.equal(historyEntries([{ at: 'x' }])!.length, 1);
  assert.equal(historyEntries({ $schema: 'h', entries: [{ at: 'x' }, { at: 'y' }] })!.length, 2);
  assert.equal(historyEntries({ nothing: true }), undefined);
});

/* 0.8.1: up to 0.8.0 the name of a format was an address, on a domain that never belonged to the project. */
test('a file format has a name, not an address, and the files written up to 0.8.0 are still valid', () => {
  const schemas = readdirSync(join(root, 'schemas')).map(f => [f.replace('.schema.json', ''), JSON.parse(readFileSync(join(root, 'schemas', f), 'utf8'))] as const);
  for (const [n, s] of schemas) assert.match(s.$id, new RegExp(`^urn:ascesa:schema:${n}:[\\d.]+$`), n);
  for (const [n, s] of schemas.filter(([n]) => ['answers', 'assessment', 'history', 'previous', 'result', 'contribution', 'summary'].includes(n))) {
    const ok = new RegExp(s.properties.$schema.pattern, 'u'), v = s.$id.split(':').pop();
    assert.ok(ok.test(s.$id) && ok.test(`https://ascesa.dev/schemas/${n}/${v}`), n);
    assert.ok(!ok.test(`https://example.com/schemas/${n}/${v}`) && !ok.test(`https://ascesa.dev/schemas/${n}/9`), n);
  }
  const { doc, html } = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), ex('mockup.answers.json'));
  assert.equal(doc.$schema, `urn:ascesa:schema:assessment:${doc.schema_version}`);
  assert.ok(!html.includes('ascesa.dev') && !JSON.stringify(doc).includes('ascesa.dev'));
});

test('7.10: Ed25519 signature: valid, bound to the key given, broken by any change of the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ascesa-sig-'));
  try {
    const a = generateKeyPairSync('ed25519'), b = generateKeyPairSync('ed25519');
    const pem = (k: typeof a) => ({ priv: k.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string, pub: k.publicKey.export({ type: 'spki', format: 'pem' }) as string });
    const f = join(dir, 'report.html');
    writeFileSync(f, '<p>report</p>');
    const sig = signFile(f, pem(a).priv);
    assert.deepEqual(verifyFile(f, sig, pem(a).pub).trusted, true);
    assert.equal(verifyFile(f, sig).ok, true, 'intact without a known key');
    assert.equal(verifyFile(f, sig).trusted, false);
    assert.equal(verifyFile(f, sig, pem(b).pub).ok, false, 'another key');
    writeFileSync(f, '<p>report.</p>');
    assert.equal(verifyFile(f, sig, pem(a).pub).ok, false, 'changed file');
    assert.equal(verifyFile(f, { ...sig, sha256: createHash('sha256').update('<p>report.</p>').digest('hex') }, pem(a).pub).ok, false, 'fingerprint swapped');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('7.10: the release manifest lists every published data file and notices a change', () => {
  const m = manifest();
  for (const p of ['rules/rules.yaml', 'controls/controls.yaml', 'questions/triggers.yaml', 'advisories/advisories.yaml', 'schemas/assessment.schema.json'])
    assert.ok(m.files.some(f => f.path === p), p);
  const dir = mkdtempSync(join(tmpdir(), 'ascesa-man-'));
  try {
    writeFileSync(join(dir, 'a.txt'), 'a');
    writeFileSync(join(dir, 'MANIFEST.json'), JSON.stringify({ files: [{ path: 'a.txt', sha256: sha256('a') }, { path: 'b.txt', sha256: sha256('b') }] }));
    assert.deepEqual(checkManifest(join(dir, 'MANIFEST.json')), ['b.txt: missing']);
    writeFileSync(join(dir, 'a.txt'), 'A');
    assert.deepEqual(checkManifest(join(dir, 'MANIFEST.json')), ['a.txt: changed', 'b.txt: missing']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('7.2: every rule has its normative text, and spec/rules.md is the one generated from the rules', () => {
  // Line endings may be converted on checkout (Windows): compared without them.
  assert.equal(readFileSync(join(root, 'spec', 'rules.md'), 'utf8').replace(/\r\n/g, '\n'), rulesDoc(), 'run npm run spec-doc');
  assert.equal(readFileSync(join(root, 'spec', 'levels.md'), 'utf8').replace(/\r\n/g, '\n'), levelsDoc(), 'run npm run spec-doc');
});

test('mojibake regression: no text decoded twice (â€™, Ã¨) in sources, data and documents', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
  const files = ['src', 'rules', 'controls', 'questions', 'catalog', 'spec', 'docs', 'schemas'].flatMap(d => walk(join(root, d))).filter(f => /\.(ts|js|ya?ml|md|json|css)$/.test(f));
  const bad = files.filter(f => !f.endsWith('spec.test.ts') && /â€|Ã[\u0080-¿]/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(bad.map(f => f.slice(root.length)), []);
});

test('7.11: the public examples cover the three levels and the two profiles, and their export matches the schema', async () => {
  const { EXAMPLES, buildExample } = await import('../tools/examples.ts');
  const { Ajv2020 } = await import('ajv/dist/2020.js');
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  for (const n of ['result', 'history']) ajv.addSchema(JSON.parse(readFileSync(join(root, 'schemas', `${n}.schema.json`), 'utf8')));
  const ok = ajv.compile(JSON.parse(readFileSync(join(root, 'schemas', 'assessment.schema.json'), 'utf8')));
  assert.deepEqual(new Set(EXAMPLES.map(e => e.level)), new Set(['base', 'targeted', 'extended']));
  assert.deepEqual(new Set(EXAMPLES.map(e => e.profile)), new Set(['personal', 'organisation']));
  for (const e of EXAMPLES) {
    const { doc } = buildExample(e);
    assert.ok(ok(JSON.parse(JSON.stringify(doc))), `${e.name}: ${JSON.stringify(ok.errors?.slice(0, 2))}`);
    assert.equal(doc.analysis.questionnaire?.profile, e.profile, e.name);
  }
});

test('every note of the coverage has its Italian text', () => {
  // Read from the source of the collector, so a new note without its translation is seen. Names and numbers become 7.
  const dir = join(root, 'src', 'collect'), missing: string[] = [];
  for (const f of readdirSync(dir).filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
    const src = readFileSync(join(dir, f), 'utf8');
    for (const m of src.matchAll(/'(?:found|skipped|absent|unreadable|unparsable|unsupported)', (?:`((?:[^`$]|\$\{[^}]*\})*)`|'([^']*)'( \+)?)/g)) { const text = m[1]?.replace(/\$\{[^}]*\}/g, '7') ?? m[2] + (m[3] ? '7' : ''); if (detailIt(text) === text) missing.push(`${f}: ${text}`); }
    for (const m of src.matchAll(/area: '([^']+)'/g)) if (!NOT_COVERED_IT[m[1]]) missing.push(`${f}: area ${m[1]}`);
  }
  assert.deepEqual(missing, []);
});

test('7.13: the version table of the specification is the one of the code', async () => {
  const spec = readFileSync(join(root, 'spec', 'README.md'), 'utf8');
  const { ENGINE_VERSION } = await import('../engine/engine.ts');
  const { REPORT_VERSION } = await import('./render.ts');
  const { loadControls, loadQuestions, loadRules } = await import('../engine/load.ts');
  // Plain text search: a regular expression built from a template string lost its escapes and matched anything.
  const rows = spec.split(/\r?\n/);
  for (const [what, v] of [['Engine', ENGINE_VERSION], ['Rules', loadRules().version], ['Report', REPORT_VERSION], ['Common controls and norms', loadControls().version], ['Questions', loadQuestions().version]] as const)
    assert.ok(rows.some(r => r.startsWith(`| ${what} |`) && r.endsWith(`| ${v} |`)), `${what}: ${v} not in the version table`);
});

test('references of the norms: all verified on the official texts; the report does not explain the standards', async () => {
  const { html } = buildReport(loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), ex('mockup.esteso.answers.json'));
  const tab = html.slice(html.indexOf('id="tab-norme"'), html.indexOf('id="tab-conoscenza"'));
  // Every norm is verified on its official text (the list is in docs/riferimenti-da-verificare.md), not in the page.
  const { loadControls } = await import('../engine/load.ts');
  assert.ok(loadControls().norms.every(n => n.verified));
  assert.ok(!tab.includes('Edizione:') && !tab.includes('vincolante solo se') && tab.includes('Solo a titolo informativo'));
});

test('document for an AI assistant: redacted, with the rules for the assistant, the overall risk and every cause', async () => {
  const { aiDocument, evaluate } = await import('./build.ts');
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), answers = ex('mockup.answers.json');
  const md = aiDocument(snap, answers, { salt: 'test-salt', username: 'someone' });
  const { res, an } = buildReport(snap, answers);
  assert.ok(md.includes('## Istruzioni per l’assistente') && md.includes('non dire che l’ambiente è sicuro'));
  assert.ok(md.includes(`Rischi sopra la soglia (medio): ${an.risks.filter(r => r.above && !r.experimental && !r.worst_case).length} su ${an.risks.length}`));
  for (const r of new Set(res.causes.map(c => c.rule))) assert.ok(md.includes(`(${r})`), r);
  for (const s of snap.stores ?? []) assert.ok(!md.includes(s.location), `leaks ${s.location}`);
  assert.ok(md.length < 200000, 'a file an assistant reads whole');
  // The whole page is at the end, tab by tab, as the person sees it (except the questionnaire, in the annex).
  const tabs = md.slice(md.indexOf('# Il report completo, scheda per scheda'));
  for (const t of ['Sintesi', 'Piano di rimedio', 'Stato attuale', 'Rilievi', 'Rischi', 'Compliance', 'Conoscenza', 'About']) assert.ok(tabs.includes(`## Scheda «${t}»`), t);
  for (const t of ['Chi raggiunge cosa', 'Controlli eseguiti', 'OWASP Top 10 for Agentic Applications', 'Gap analysis', 'Copertura', 'Legenda', 'Impronte SHA-256']) assert.ok(tabs.includes(t), t);
  assert.ok(!/<[a-z][^>]*>/i.test(tabs.replace(/`[^`]*`/g, '')), 'no HTML left');
  assert.ok(!tabs.includes('Contribuisci a migliorare') && !tabs.includes('Salva le decisioni'), 'no controls or contribution');
  // The risk table has the numeric score and the causes.
  for (const r of an.risks) assert.ok(md.includes(`${r.likelihood.value}×${r.consequence.value}=${r.score}`), r.id);
  // The choke points together, when there are two mitigations or more.
  if (an.chokes_all) assert.ok(md.includes('**Applicate tutte insieme**'));
  assert.equal(md, aiDocument(snap, answers, { salt: 'test-salt', username: 'someone' }), 'deterministic');
  // The paths and choke points under the graph are in the document too.
  assert.ok(an.paths.length && md.includes('## Percorsi di attacco') && md.includes(`Contano nel livello: ${an.paths.filter(x => x.counted).length} su ${an.paths.length}`));
  assert.equal(md.split('## Percorsi di attacco')[1].split('### Punti di strozzatura')[0].split('\n').filter(l => l.startsWith('- ')).length, an.paths.length);
  // The names given to the platforms are placeholders here: the labels are the ones of the redacted analysis.
  const red = evaluate(snap, answers, { salt: 'test-salt', username: 'someone' }).an;
  assert.ok(an.chokes.length && red.chokes.length === an.chokes.length); for (const c of red.chokes) assert.ok(md.includes(`**${c.label}**`), c.id);
});

test('document for an AI assistant: the same remediation plan as the report, rows, order and decisions', async () => {
  const { aiDocument } = await import('./build.ts');
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), answers = ex('mockup.esteso.answers.json');
  const md = aiDocument(snap, answers, null);
  const { an, html } = buildReport(snap, answers);
  const plan = md.slice(md.indexOf('## Piano di rimedio'), md.indexOf('## Controlli comuni'));
  assert.equal((plan.match(/^\d+\. \*\*/gm) ?? []).length, an.remediation.length);
  assert.ok(!md.includes('sforzo'), 'no effort, as in the report');
  an.remediation.filter(r => r.kind === 'change').forEach(r => assert.ok(plan.includes(`. **${r.label}**`), r.label));
  // Same order as the table in the report.
  const firsts = an.remediation.filter(r => r.kind === 'change').map(r => r.label);
  assert.deepEqual(firsts.map(l => plan.indexOf(l)), [...firsts.map(l => plan.indexOf(l))].sort((a, b) => a - b));
  assert.ok(html.indexOf(firsts[0]) < html.indexOf(firsts[firsts.length - 1]));
  // The decisions of the example are there, with the hypothetical situation.
  assert.equal((plan.match(/Decisione: rimediato/g) ?? []).length, Object.values(answers.treatment).filter(d => d === 'remediated').length);
  assert.ok(plan.includes('Situazione ipotetica dopo le decisioni'));
});

test('the situation after the decisions: to be confirmed when it rests on an action to be confirmed, never "no risk" alone', async () => {
  const { aiDocument } = await import('./build.ts');
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json')), base = ex('mockup.esteso.answers.json');
  const tentative = buildReport(snap, base).an.remediation.find(r => r.kind === 'change' && r.tentative)!;
  assert.ok(tentative, 'the example has an action to be confirmed');
  const withIt = { ...base, treatment: { ...base.treatment, [tentative.key]: 'remediated' } };
  assert.equal(buildReport(snap, withIt).an.treatment.after.tentative, true);
  // Everything remediated: the prediction speaks only of the risks assessed, in the page and in the text for an assistant.
  const all = Object.fromEntries(buildReport(snap, base).an.remediation.map(r => [r.key, 'remediated']));
  const { html } = buildReport(snap, { ...base, treatment: all });
  const tab = html.slice(html.indexOf('id="situazione"'), html.indexOf('data-treat-save', html.indexOf('id="situazione"')));
  assert.ok(tab.includes('tra i rischi valutati') && tab.includes('Vale solo per ciò che la scansione ha letto'));
  const md = aiDocument(snap, { ...base, treatment: all }, null);
  assert.ok(md.includes('non dire che l’ambiente è sicuro, i componenti della sezione «Cosa non è stato visto» restano fuori'));
  assert.ok(!/rischio generale nessuno\b/.test(md));
});

test('approval of each action with irreversible actions pre-approved in allow holds only in part', async () => {
  const { assess } = await import('../engine/engine.ts');
  const { loadCatalog, loadRules } = await import('../engine/load.ts');
  const snap = loadSnapshot(join(root, 'examples', 'personale.snapshot.json'));
  const cc = snap.clients.find(c => c.kind === 'claude-code')!;
  const ev = [{ file: '~/.claude/settings.json', key: 'permissions.defaultMode', value: 'default' }];
  const status = (allow: string[]) => {
    const s = JSON.parse(JSON.stringify(snap)) as typeof snap;
    s.clients.find(c => c.id === cc.id)!.permissions = { mode: 'ask', allow, evidence: [...ev, ...allow.map(a => ({ file: '~/.claude/settings.json', key: 'permissions.allow', value: a }))] };
    return assess(s, loadCatalog(), loadRules()).agents.find(a => a.id === cc.id)!.approval.status;
  };
  assert.equal(status([]), 'yes');
  assert.equal(status(['Bash(ls:*)']), 'yes');
  assert.equal(status(['Bash(git push*)']), 'partial');
  assert.equal(status(['PowerShell(Remove-Item *)']), 'partial');
});

test('regression: answering never changes the questions being answered (connector, space, cloud agent)', () => {
  const snap = loadSnapshot(join(root, 'examples', 'personale.snapshot.json'));
  const full = ex('personale.mirato.answers.json');
  const ids = (a: unknown) => buildReport(snap, a as never).an.questionnaire!.questions.map(q => q.id);
  // Same context (gates), with and without the other answers: the same questions.
  assert.deepEqual(ids(full), ids({ version: 2, meta: full.meta, context: full.context }));
  assert.ok(ids(full).some(q => q.startsWith('connector')), 'the connector question stays after answering it');
});

test('regression: answers without the knowledge block are not "questionario non compilato"', () => {
  const html = buildReport(loadSnapshot(join(root, 'examples', 'personale.snapshot.json')), { version: 2, context: { use: 'personal' } }).html;
  const s = html.slice(html.indexOf('id="tab-sintesi"'), html.indexOf('id="tab-stato"'));
  assert.ok(s.includes('senza risposte') && !s.includes('questionario non compilato'));
});

test('every cause says what it rests on: evidence, inference, declared, not available', async () => {
  const { basisOf, basisParts } = await import('./basis.ts');
  const snap = loadSnapshot(join(root, 'examples', 'personale.snapshot.json')), answers = ex('personale.mirato.answers.json');
  const { html, res } = buildReport(snap, answers);
  const tab = html.slice(html.indexOf('id="tab-rilievi"'), html.indexOf('id="tab-norme"'));
  assert.equal((tab.match(/<dt>Su cosa poggia<\/dt>/g) ?? []).length, res.causes.length);
  for (const c of res.causes) {
    const b = basisOf(res, res.findings.filter(f => c.findings.includes(f.id)), id => id);
    assert.ok(basisParts(b).length, `${c.id} rests on something`);
    // Uncertain elements are never shown as evidence.
    for (const u of res.findings.filter(f => c.findings.includes(f.id)).flatMap(f => f.uncertain)) assert.ok(!b.evidence.includes(u.item), u.item);
    if (c.confidence === 'uncertain') assert.ok(b.inference.length || b.declared.length || b.unavailable.length, c.id);
  }
});

test('an inference is never presented as a demonstrated vulnerability', async () => {
  const { toConfirm } = await import('./basis.ts');
  const { aiDocument } = await import('./build.ts');
  const { sarif } = await import('./sarif.ts');
  const { loadRules } = await import('../engine/load.ts');
  const snap = loadSnapshot(join(root, 'examples', 'personale.snapshot.json')), answers = ex('personale.mirato.answers.json');
  const { html, res } = buildReport(snap, answers);
  const unc = res.causes.filter(c => c.confidence === 'uncertain');
  assert.ok(unc.length, 'the example has uncertain causes');
  const tab = html.slice(html.indexOf('id="tab-rilievi"'), html.indexOf('id="tab-norme"'));
  // One "Da confermare" block per uncertain cause, none on confirmed ones; each one says what to check.
  assert.equal((tab.match(/<dt class="tbc">Da confermare<\/dt>/g) ?? []).length, unc.length);
  for (const c of unc) {
    assert.ok(toConfirm(res, res.findings.filter(f => c.findings.includes(f.id)), id => id).length, `${c.id} says what to check`);
    const card = tab.slice(tab.indexOf(`id="causa-${c.id}"`)); assert.ok(card.slice(0, card.indexOf('</details>')).includes('Non è una vulnerabilità dimostrata'), c.id);
  }
  // SARIF viewers show the message as a fact: an uncertain finding says first that it is to be confirmed.
  const s = sarif(res, loadRules(), 'test') as { runs: { results: { message: { text: string }; properties: { confidence: string } }[] }[] };
  for (const r of s.runs[0].results) assert.equal(r.message.text.startsWith('Da confermare'), r.properties.confidence === 'uncertain');
  // The document for an assistant tells it to present them as hypotheses, and each one says what to check.
  const ai = aiDocument(snap, answers, null);
  assert.ok(ai.includes('non è una vulnerabilità dimostrata: presentala come ipotesi'));
  assert.equal((ai.match(/incerta, non dimostrata \(per confermarla verifica: /g) ?? []).length, unc.length);
});

test('OWASP in Compliance: all ten categories, those hit with the number of unique causes and the list of them', async () => {
  const snap = loadSnapshot(join(root, 'examples', 'mockup.snapshot.json'));
  const { html, res } = buildReport(snap, ex('mockup.answers.json'));
  const { loadRules } = await import('../engine/load.ts');
  const refsOf = (rule: string) => loadRules().rules.find(r => r.id === rule)?.refs ?? [];
  const sec = html.match(/<section id="owasp">.*?<\/section>/s)![0];
  const hit = [...new Set(res.causes.flatMap(c => refsOf(c.rule)).filter(x => x.startsWith('OWASP ASI')))];
  assert.ok(hit.length);
  for (let i = 1; i <= 10; i++) { const id = `OWASP ASI${String(i).padStart(2, '0')}`; assert.ok(sec.includes(`<b>${id}</b>`), id); assert.equal(sec.includes(`data-asi="${id.slice(6)}"`), hit.includes(id), id); }
  // Each category: reference, description, number of causes whose rule cites it (0 when none).
  const rows = [...sec.matchAll(/<b>(OWASP ASI\d\d)<\/b>.*?<b class="asin">(\d+)<\/b>/gs)].map(m => [m[1], Number(m[2])]);
  assert.equal(rows.length, 10);
  for (const [id, n] of rows) assert.equal(n, res.causes.filter(c => refsOf(c.rule).includes(String(id))).length, String(id));
  // A click on a category hit opens, below it, the list of its causes, each a link to its card.
  for (const [id, n] of rows.filter(r => r[1])) {
    const list = sec.match(new RegExp(`<div id="asi-${String(id).slice(6)}" class="asilist" hidden>.*?</div>`, 's'))![0];
    assert.equal((list.match(/data-scroll="causa-/g) ?? []).length, n, String(id));
  }
});

/* 0.8: what is written by hand in the documents is what the files say. A sentence that changes shape fails too: every
   pattern must be found. */
test('the documents give the numbers, the lists and the versions of the files', async () => {
  const read = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
  const { ENGINE_VERSION, REVIEW_DAYS } = await import('../engine/engine.ts');
  const { REPORT_VERSION } = await import('./render.ts');
  const { FACTORS, SCENARIO } = await import('../engine/risk.ts');
  const { FACTOR_IT } = await import('./glossary.ts');
  const { loadControls, loadRules } = await import('../engine/load.ts');
  const rules = loadRules().rules, experimental = rules.filter(r => r.status === 'experimental').map(r => r.id), version = (JSON.parse(read('package.json')) as { version: string }).version;
  const all = (text: string, re: RegExp) => { const m = [...text.matchAll(re)].map(x => x[1]); assert.ok(m.length, `${re} not found`); return [...new Set(m)]; };
  const readme = read('README.md'), spec = read('spec', 'README.md'), limits = read('spec', 'limits.md'), method = read('spec', 'method.md');
  assert.deepEqual(all(readme, /(\d+) rules \(/g), [String(rules.length)]);
  assert.deepEqual(all(readme, /rules \((\d+) experimental\)/g), [String(experimental.length)]);
  assert.deepEqual(all(readme, /(\d+) common controls/g), [String(loadControls().controls.length)]);
  assert.deepEqual(all(readme, /(\d+) synthetic cases/g), [String(readdirSync(join(root, 'conformance', 'cases')).length)]);
  assert.deepEqual(all(limits, /(\d+) days before the scan/g), [String(REVIEW_DAYS)]);
  // Versions of the package.
  assert.deepEqual(all(readme, /ascesa@(\d+\.\d+\.\d+)/g), [version]);
  assert.deepEqual(all(readme, /^> Version (\d+\.\d+) /gm), [version.split('.').slice(0, 2).join('.')]);
  assert.deepEqual(all(spec, /Version (\d+\.\d+\.\d+), specification/g), [version]);
  assert.deepEqual(all(read('CITATION.cff'), /^version: "?([\d.]+)"?$/gm), [version]);
  assert.deepEqual(all(read('RELEASE-NOTES.md').split('\n')[0], /^# ASCESA (\S+):/g), [version]);
  assert.equal((JSON.parse(read('package-lock.json')) as { version: string }).version, version);
  // Experimental rules, and the scenario each rule opens (the others are weaknesses of the platform).
  const ids = (text: string) => text.match(/R\d+/g) ?? [];
  assert.deepEqual(ids(all(limits, /\(([R\d, ]+)\) are experimental/g)[0]), experimental);
  assert.deepEqual(ids(all(method, /^(R\d+[^\n]*) are experimental/gm)[0]), experimental);
  const table = Object.fromEntries([...method.matchAll(/^\| `([a-z]+)` [^|]+\| ((?:R\d+(?:, )?)+) \|/gm)].flatMap(([, kind, list]) => ids(list).map(r => [r, kind])));
  assert.deepEqual(table, SCENARIO);
  assert.deepEqual(ids(all(method, /\*\*weaknesses\*\* \(([R\d, ]+)\)/g)[0]), rules.map(r => r.id).filter(r => !SCENARIO[r]));
  // Factors of the likelihood: the same codes in the engine, in the words of the page and in the schema (which also reads the
  // one of older files); the same points in the method.
  const codes = Object.keys(FACTORS).sort(), schema = JSON.parse(read('schemas', 'assessment.schema.json')) as object;
  assert.deepEqual(Object.keys(FACTOR_IT).sort(), codes);
  const listed = (JSON.stringify(schema).match(/"code":\{"enum":\[([^\]]+)\]/)![1].match(/[\w-]+/g) ?? []).filter(c => c !== 'network-restricted').sort();
  assert.deepEqual(listed, codes);
  const points = Object.fromEntries([...method.matchAll(/^\| `([a-z0-9-]+)` \| ([+−]?[\d.]+) \|/gm)].map(([, c, n]) => [c, Number(n.replace('−', '-'))]));
  for (const c of codes) assert.ok(c in points ? points[c] === FACTORS[c] : new RegExp('`' + c + '`,? (?:\\+)?' + FACTORS[c] + '\\b').test(method), `${c}: ${FACTORS[c]} points in spec/method.md`);
  assert.ok(Object.keys(points).every(c => codes.includes(c)), 'no factor in the method that the engine does not know');
  // The published examples come from these versions.
  for (const f of readdirSync(join(root, 'docs', 'examples')).filter(x => x.endsWith('.assessment.json'))) {
    const a = JSON.parse(read('docs', 'examples', f)) as { versions: Record<string, string> };
    assert.deepEqual([a.versions.engine, a.versions.report], [ENGINE_VERSION, REPORT_VERSION], `${f}: npm run examples -- --out docs/examples`);
  }
});
