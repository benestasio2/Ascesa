/* Report: one self-contained HTML page, offline (nothing loaded from the network; a CSP forbids it). Here the frame: menu,
   header, footer and the data for the scripts; every tab is a file of its own (<tab>-view.ts) and what they share is in
   view.ts. The drawing of the graph is graph.js, the questionnaire and the recalculation in the page questionnaire.js. */
import { accessUse } from '../engine/engine.ts';
import type { AccessUse, Result } from '../engine/engine.ts';
import type { RuleSet } from '../engine/types.ts';
import type { Answers } from '../engine/answers.ts';
import type { Analysis } from '../engine/analysis.ts';
import { L, lang, words } from '../engine/lang.ts';
import { aboutTab, disclaimer } from './about-view.ts';
import { contributeTab } from './contribute-view.ts';
import { findingsTab } from './findings-view.ts';
import { knowledgeTab } from './knowledge-view.ts';
import { normsTab } from './norms-view.ts';
import { planTab } from './plan-view.ts';
import { questionnaire } from './questionnaire-view.ts';
import { risksTab } from './risks-view.ts';
import { stateTab } from './state-view.ts';
import { summaryTab } from './summary-view.ts';
import { esc, GRANTEE_IT, listedSays, OS_IT, writersIt } from './glossary.ts';
import { EXIT_IT, lcFirst, RL_CLASS, RL_IT, SEV, SEV_IT, tentInline, uniqS, viewOf } from './view.ts';
import type { Assets, Snap } from './view.ts';

export const REPORT_VERSION = '0.29.0';
const EDGE_IT = words<Record<string, string>>({ reads: 'legge', writes: 'scrive', instructs: 'dà istruzioni', delegates: 'delega il compito', egress: 'invia all’esterno', untrusted: 'legge contenuti non fidati', syncs: 'si sincronizza con (stesso repository remoto)', reaches: 'può leggere la credenziale', 'acts-as': 'agisce come' },
  { reads: 'reads', writes: 'writes', instructs: 'gives instructions', delegates: 'delegates the task', egress: 'sends data out', untrusted: 'reads untrusted content', syncs: 'is in sync with (same remote repository)', reaches: 'can read the credential', 'acts-as': 'acts as' });

export function render(snap: Snap, res: Result, rules: RuleSet, assets: Assets, answers: Answers | undefined, an: Analysis): string {
  const view = viewOf(snap, res, rules, assets, answers, an);
  const { f, C, t, productLine, platforms, scenarios, paths, chokesL, scanOf, hasAnswers, company, blank, levelClass, levelWord, levelTent } = view;
  // The accesses from the cloud as the graph draws them: who, and whether they are in use. The ones left behind by a
  // routine that is off let nobody in: not drawn.
  const ACCESS: Record<Exclude<AccessUse, 'left'>, string> = L({ seen: 'accesso dal cloud', said: 'accesso dal cloud, confermato da te', trace: 'accesso dal cloud, da confermare' }, { seen: 'access from the cloud', said: 'access from the cloud, confirmed by you', trace: 'access from the cloud, to confirm' });
  const access = Object.fromEntries((snap.grants ?? []).flatMap(g => { const use = accessUse(snap.clients, g), other = g.grantee.kind === 'other';
    return use === 'left' ? [] : [[`grant:${g.id}`, { kind: g.grantee.kind, names: GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind, g.grantee.kind], ref: other ? writersIt(g.grantee.ref) : g.grantee.ref, says: other ? L('dichiarati nel questionario', 'declared in the questionnaire') : ACCESS[use] }]]; }));
  // Data for the graph script: only what it draws. "<" escaped so the JSON cannot close the script element.
  const data = JSON.stringify({
    agents: res.agents, graph: res.graph, findings: f.map(x => ({ rule: x.rule, agent: x.agent, severity: x.severity, path: x.path, evidence: x.evidence })),
    sevOrder: SEV, sevIt: SEV_IT, edgeIt: EDGE_IT, scenarios, products: Object.fromEntries(platforms.map(p => [p.id, productLine(p)])),
    access, exitIt: EXIT_IT, paths: paths.map(p => (p.counted ? p : { ...p, why: listedSays(p) })), chokes: chokesL, ruleIt: Object.fromEntries(uniqS(paths.map(p => p.rule)).map(r => [r, t(r).title])), level: an.risk.level ?? null, tentative: !!an.risk.tentative, levelIt: RL_IT, levelClass: RL_CLASS,
  }).replace(/</g, '\\u003c');
  // Personal identifiers (F2): said in the header and in the footer.
  const privacy = assets.redacted
    ? L('Ogni nome scelto da te o dalla tua azienda (cartelle, repository, account, agenti, server, indirizzi, pacchetti privati) è sostituito da un segnaposto stabile, per esempio nome1a2b3c; restano i nomi pubblici.', 'Every name chosen by you or by your company (folders, repositories, accounts, agents, servers, addresses, private packages) is replaced by a stable placeholder, for example name1a2b3c; public names stay.')
    : L('Contiene i nomi reali di cartelle, repository, account, agenti e server: condividilo con attenzione, oppure rigeneralo con l’opzione --redact.', 'It holds the real names of folders, repositories, accounts, agents and servers: share it with care, or make it again with the option --redact.');

  // Panels are tab-<id> so that #<id> in the address selects a tab without scrolling to it.
  const ICON: Record<string, string> = { questionario: '✎', sintesi: '◉', piano: '☰', rischi: '⚠', rilievi: '⌕', stato: '▦', conoscenza: '✦', norme: '§', contribuisci: '♡', metodo: 'ⓘ' };
  const COUNT: Record<string, number> = { piano: an.remediation.length, rischi: an.risks.length, rilievi: C.length };
  const NAME: Record<string, string> = L({ questionario: 'Questionario', sintesi: 'Sintesi', piano: 'Piano di rimedio', rischi: 'Rischi', rilievi: 'Rilievi', stato: 'Stato attuale', conoscenza: 'Conoscenza', norme: 'Compliance', contribuisci: 'Contribuisci', metodo: 'About' },
    { questionario: 'Questionnaire', sintesi: 'Summary', piano: 'Remediation plan', rischi: 'Risks', rilievi: 'Findings', stato: 'Current state', conoscenza: 'Knowledge', norme: 'Compliance', contribuisci: 'Contribute', metodo: 'About' });
  // The part for companies is in the menu of who answered that the agents are for work: the class of the body decides, so
  // that the menu follows the answers given in the page.
  const tab = (id: string) => `<button${id === 'norme' ? ' class="co"' : ''} role="tab" type="button" data-tab="${id}" aria-controls="tab-${id}"><span class="ic" aria-hidden="true">${ICON[id] ?? ''}</span>${NAME[id]}${COUNT[id] ? `<span class="n">${COUNT[id]}</span>` : ''}</button>`;
  const sep = (label: string, co = '') => `<span class="sep${co}" role="presentation">${label}</span>`;
  // Overall risk in the header, next to the date: redrawn with the meta line when the answers change.
  const hdrRisk = ` · <span class="hdr-risk ${levelClass}">${blank ? L('Rischio non valutabile', 'Risk not assessable') : an.risk.level ? L(`Rischio ${esc(lcFirst(levelWord))}`, `${esc(levelWord)} risk`) : L('Nessun rischio', 'No risk')}${tentInline(levelTent)}</span>`;
  return `<!DOCTYPE html>
<html lang="${lang()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
${L('<title>Assessment agenti AI</title>', '<title>AI agents assessment</title>')}
<style>${assets.css}</style>
</head>
<body class="${[hasAnswers ? '' : 'gated', company ? 'company' : ''].filter(Boolean).join(' ')}">
<div class="app">
<aside class="side">
<div class="brand">ASCESA<small>Agent Security &amp; Compliance: Exposure Self-Assessment</small></div>
<nav class="tabs" role="tablist" aria-orientation="vertical" data-start="${hasAnswers ? 'sintesi' : 'questionario'}">${tab('questionario')}${sep(L('Valutazione', 'Assessment'))}${tab('sintesi')}${tab('piano')}${tab('rischi')}${tab('rilievi')}${sep(L('Ambiente', 'Environment'))}${tab('stato')}${tab('conoscenza')}${sep(L('Per lavoro', 'For work'), ' co')}${tab('norme')}${sep(L('Altro', 'Other'))}${assets.contribution ? tab('contribuisci') : ''}${tab('metodo')}</nav>
<p class="side-foot">${esc(scanOf)}<br>Report ${REPORT_VERSION} · offline</p>
</aside>
<main>
<header>
  <div class="htitle">${L('<h1 id="vtitle">Assessment degli agenti AI</h1>', '<h1 id="vtitle">Assessment of the AI agents</h1>')}
  <p class="meta">${esc(scanOf)} · ${esc(OS_IT[snap.host.os] ?? snap.host.os)}${L(` · ASCESA, motore ${esc(res.meta.engine_version)}`, ` · ASCESA, engine ${esc(res.meta.engine_version)}`)}${assets.redacted ? ` · ${L('<span class="chip info">oscurato</span>', '<span class="chip info">redacted</span>')}` : ''}${hdrRisk}</p></div>
  <span class="hdr-sp"></span>
  <button class="btn" type="button" id="theme" ${L('aria-label="Tema chiaro o scuro">◐ Tema</button>', 'aria-label="Light or dark theme">◐ Theme</button>')}
  <button class="btn" type="button" ${L('id="print">Stampa</button>', 'id="print">Print</button>')}
  <button class="btn pri" type="button" data-ai-download="ai-doc" ${L(`title="Scarica il report ottimizzato per AI: lo stesso contenuto in testo semplice, per un assistente AI. ${assets.redacted ? 'Pagina oscurata: anche il file lo è.' : 'Contiene i nomi reali di cartelle e account, mai valori di password o token.'}">⇩ Report per AI</button>`, `title="Download the report made for AI: the same content in plain text, for an AI assistant. ${assets.redacted ? 'This page is redacted: the file is too.' : 'It holds the real names of folders and accounts, never the values of passwords or tokens.'}">⇩ Report for AI</button>`)}
</header>
<div class="wrap">
<div id="tab-sintesi" role="tabpanel" data-title="${NAME.sintesi}">${summaryTab(view)}</div>
<div id="tab-piano" role="tabpanel" data-title="${NAME.piano}">${planTab(view)}</div>
<div id="tab-stato" role="tabpanel" data-title="${NAME.stato}">${stateTab(view)}</div>
<div id="tab-rilievi" role="tabpanel" data-title="${NAME.rilievi}">${findingsTab(view)}</div>
<div id="tab-rischi" role="tabpanel" data-title="${NAME.rischi}">${risksTab(view)}</div>
<div id="tab-norme" role="tabpanel" data-title="${NAME.norme}">${normsTab(view)}</div>
<div id="tab-conoscenza" role="tabpanel" data-title="${NAME.conoscenza}">${knowledgeTab(view)}</div>
<div id="tab-questionario" role="tabpanel" data-title="${NAME.questionario}"><div id="qtab">${questionnaire(answers, an.questionnaire, an.stale)}</div></div>
${assets.contribution ? `<div id="tab-contribuisci" role="tabpanel" data-title="${NAME.contribuisci}">${contributeTab(assets.contribution)}</div>\n` : ''}<div id="tab-metodo" role="tabpanel" data-title="${NAME.metodo}">${aboutTab(view)}
<footer><dl>
  ${L(`<dt>Versioni</dt><dd>motore ${esc(res.meta.engine_version)} · regole ${esc(res.meta.rules_version)} · controlli ${esc(an.compliance?.version ?? '—')} · report ${REPORT_VERSION} · collettore ${esc(snap.collector?.version ?? '')}</dd>`, `<dt>Versions</dt><dd>engine ${esc(res.meta.engine_version)} · rules ${esc(res.meta.rules_version)} · controls ${esc(an.compliance?.version ?? '—')} · report ${REPORT_VERSION} · collector ${esc(snap.collector?.version ?? '')}</dd>`)}
  ${L('<dt>Impronte SHA-256</dt>', '<dt>SHA-256 fingerprints</dt>')}<dd>${(() => { const h = (label: string, v: string | null) => `${label} <code title="${esc(v ?? '')}">${v ? esc(v.slice(0, 16)) + '…' : '—'}</code>`; const g = assets.integrity;
    return g ? [h(L('snapshot raccolto', 'snapshot collected'), g.snapshot), h(L('catalogo', 'catalog'), g.catalog), h(L('regole', 'rules'), g.rules), h(L('archivio vulnerabilità', 'vulnerability archive'), g.advisories), h(L('controlli', 'controls'), g.controls), h(L('domande', 'questions'), g.questions), h(L('risposte', 'answers'), g.answers)].join(' · ') + L(` · file letti con impronta: ${g.files_read}, elencati nell’appendice delle evidenze. Impronte complete in assessment.json.`, ` · files read with a fingerprint: ${g.files_read}, listed in the appendix with the evidence. Complete fingerprints in assessment.json.`)
      : [h('snapshot', res.meta.snapshot_hash), h(L('catalogo', 'catalog'), res.meta.catalog_hash), h(L('regole', 'rules'), res.meta.rules_hash)].join(' · '); })()}</dd>
  <dt>${L('Nota', 'Note')}</dt><dd>${disclaimer()} ${L('Stesso snapshot, stesso catalogo e stesse regole danno sempre questo risultato. Il report è un file locale: non contiene segreti e non invia dati.', 'The same snapshot, catalog and rules always give this result. The report is a local file: it holds no secrets and sends no data.')} ${privacy}</dd>
</dl></footer></div>
</div>
</main>
</div>
<script type="application/json" id="data">${data}</script>
${assets.model ? `<script type="application/json" id="model">${assets.model.replace(/</g, '\\u003c')}</script>` : ''}
${assets.ai ? `<script type="application/json" id="ai-doc">${JSON.stringify(assets.ai).replace(/</g, '\\u003c')}</script>` : ''}
${assets.contribution ? `<script type="application/json" id="contrib-data">${JSON.stringify(assets.contribution).replace(/</g, '\\u003c')}</script>` : ''}
${assets.bundle ? `<script>${assets.bundle}</script>` : ''}
<script>${assets.js}</script>
</body>
</html>
`;
}
