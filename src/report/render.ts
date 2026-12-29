/* Report: one self-contained HTML page, offline (nothing loaded from the network; a CSP forbids it). Here the frame: menu,
   header, footer and the data for the scripts; every tab is a file of its own (<tab>-view.ts) and what they share is in
   view.ts. The drawing of the graph is graph.js, the questionnaire and the recalculation in the page questionnaire.js. */
import type { Result } from '../engine/engine.ts';
import type { RuleSet } from '../engine/types.ts';
import type { Answers } from '../engine/answers.ts';
import type { Analysis } from '../engine/analysis.ts';
import { aboutTab, DISCLAIMER } from './about-view.ts';
import { contributeTab } from './contribute-view.ts';
import { findingsTab } from './findings-view.ts';
import { knowledgeTab } from './knowledge-view.ts';
import { normsTab } from './norms-view.ts';
import { planTab } from './plan-view.ts';
import { questionnaire } from './questionnaire-view.ts';
import { risksTab } from './risks-view.ts';
import { stateTab } from './state-view.ts';
import { summaryTab } from './summary-view.ts';
import { esc, OS_IT } from './glossary.ts';
import { lcFirst, RL_CLASS, RL_IT, SEV, SEV_IT, tentInline, uniqS, viewOf } from './view.ts';
import type { Assets, Snap } from './view.ts';

export const REPORT_VERSION = '0.28.0';
const EDGE_IT: Record<string, string> = { reads: 'legge', writes: 'scrive', instructs: 'dà istruzioni', delegates: 'delega il compito', egress: 'invia all’esterno', untrusted: 'legge contenuti non fidati', syncs: 'si sincronizza con (stesso repository remoto)', reaches: 'può leggere la credenziale', 'acts-as': 'agisce come' };

export function render(snap: Snap, res: Result, rules: RuleSet, assets: Assets, answers: Answers | undefined, an: Analysis): string {
  const view = viewOf(snap, res, rules, assets, answers, an);
  const { f, C, t, productLine, platforms, scenarios, paths, chokesL, scanOf, hasAnswers, blank, levelClass, levelWord, levelTent } = view;
  // Data for the graph script: only what it draws. "<" escaped so the JSON cannot close the script element.
  const data = JSON.stringify({
    agents: res.agents, graph: res.graph, findings: f.map(x => ({ rule: x.rule, agent: x.agent, severity: x.severity, path: x.path, evidence: x.evidence })),
    sevOrder: SEV, sevIt: SEV_IT, edgeIt: EDGE_IT, scenarios, products: Object.fromEntries(platforms.map(p => [p.id, productLine(p)])),
    paths, chokes: chokesL, ruleIt: Object.fromEntries(uniqS(paths.map(p => p.rule)).map(r => [r, t(r).title])), level: an.risk.level ?? null, tentative: !!an.risk.tentative, levelIt: RL_IT, levelClass: RL_CLASS,
  }).replace(/</g, '\\u003c');
  // Personal identifiers (F2): said in the header and in the footer.
  const privacy = assets.redacted
    ? 'Ogni nome scelto da te o dalla tua azienda (cartelle, repository, account, agenti, server, indirizzi, pacchetti privati) è sostituito da un segnaposto stabile, per esempio nome1a2b3c; restano i nomi pubblici.'
    : 'Contiene i nomi reali di cartelle, repository, account, agenti e server: condividilo con attenzione, oppure rigeneralo con l’opzione --redact.';

  // Panels are tab-<id> so that #<id> in the address selects a tab without scrolling to it.
  const ICON: Record<string, string> = { questionario: '✎', sintesi: '◉', piano: '☰', rischi: '⚠', rilievi: '⌕', stato: '▦', conoscenza: '✦', norme: '§', contribuisci: '♡', metodo: 'ⓘ' };
  const COUNT: Record<string, number> = { piano: an.remediation.length, rischi: an.risks.length, rilievi: C.length };
  const tab = (id: string, label: string) => `<button role="tab" type="button" data-tab="${id}" aria-controls="tab-${id}"><span class="ic" aria-hidden="true">${ICON[id] ?? ''}</span>${label}${COUNT[id] ? `<span class="n">${COUNT[id]}</span>` : ''}</button>`;
  const sep = (label: string) => `<span class="sep" role="presentation">${label}</span>`;
  // Overall risk in the header, next to the date: redrawn with the meta line when the answers change.
  const hdrRisk = ` · <span class="hdr-risk ${levelClass}">${blank ? 'Rischio non valutabile' : an.risk.level ? `Rischio ${esc(lcFirst(levelWord))}` : 'Nessun rischio'}${tentInline(levelTent)}</span>`;
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Assessment agenti AI</title>
<style>${assets.css}</style>
</head>
<body${hasAnswers ? '' : ' class="gated"'}>
<div class="app">
<aside class="side">
<div class="brand">ASCESA<small>Agent Security &amp; Compliance: Exposure Self-Assessment</small></div>
<nav class="tabs" role="tablist" aria-orientation="vertical" data-start="${hasAnswers ? 'sintesi' : 'questionario'}">${tab('questionario', 'Questionario')}${sep('Valutazione')}${tab('sintesi', 'Sintesi')}${tab('piano', 'Piano di rimedio')}${tab('rischi', 'Rischi')}${tab('rilievi', 'Rilievi')}${sep('Ambiente')}${tab('stato', 'Stato attuale')}${tab('conoscenza', 'Conoscenza')}${sep('Conformità')}${tab('norme', 'Compliance')}${sep('Altro')}${assets.contribution ? tab('contribuisci', 'Contribuisci') : ''}${tab('metodo', 'About')}</nav>
<p class="side-foot">${esc(scanOf)}<br>Report ${REPORT_VERSION} · offline</p>
</aside>
<main>
<header>
  <div class="htitle"><h1 id="vtitle">Assessment degli agenti AI</h1>
  <p class="meta">${esc(scanOf)} · ${esc(OS_IT[snap.host.os] ?? snap.host.os)} · ASCESA, motore ${esc(res.meta.engine_version)}${assets.redacted ? ' · <span class="chip info">oscurato</span>' : ''}${hdrRisk}</p></div>
  <span class="hdr-sp"></span>
  <button class="btn" type="button" id="theme" aria-label="Tema chiaro o scuro">◐ Tema</button>
  <button class="btn" type="button" id="print">Stampa</button>
  <button class="btn pri" type="button" data-ai-download="ai-doc" title="Scarica il report ottimizzato per AI: lo stesso contenuto in testo semplice, per un assistente AI. ${assets.redacted ? 'Pagina oscurata: anche il file lo è.' : 'Contiene i nomi reali di cartelle e account, mai valori di password o token.'}">⇩ Report per AI</button>
</header>
<div class="wrap">
<div id="tab-sintesi" role="tabpanel" data-title="Sintesi">${summaryTab(view)}</div>
<div id="tab-piano" role="tabpanel" data-title="Piano di rimedio">${planTab(view)}</div>
<div id="tab-stato" role="tabpanel" data-title="Stato attuale">${stateTab(view)}</div>
<div id="tab-rilievi" role="tabpanel" data-title="Rilievi">${findingsTab(view)}</div>
<div id="tab-rischi" role="tabpanel" data-title="Rischi">${risksTab(view)}</div>
<div id="tab-norme" role="tabpanel" data-title="Compliance">${normsTab(view)}</div>
<div id="tab-conoscenza" role="tabpanel" data-title="Conoscenza">${knowledgeTab(view)}</div>
<div id="tab-questionario" role="tabpanel" data-title="Questionario"><div id="qtab">${questionnaire(answers, an.questionnaire, an.stale)}</div></div>
${assets.contribution ? `<div id="tab-contribuisci" role="tabpanel" data-title="Contribuisci">${contributeTab(assets.contribution)}</div>\n` : ''}<div id="tab-metodo" role="tabpanel" data-title="About">${aboutTab(view)}
<footer><dl>
  <dt>Versioni</dt><dd>motore ${esc(res.meta.engine_version)} · regole ${esc(res.meta.rules_version)} · controlli ${esc(an.compliance?.version ?? '—')} · report ${REPORT_VERSION} · collettore ${esc(snap.collector?.version ?? '')}</dd>
  <dt>Impronte SHA-256</dt><dd>${(() => { const h = (label: string, v: string | null) => `${label} <code title="${esc(v ?? '')}">${v ? esc(v.slice(0, 16)) + '…' : '—'}</code>`; const g = assets.integrity;
    return g ? [h('snapshot raccolto', g.snapshot), h('catalogo', g.catalog), h('regole', g.rules), h('archivio vulnerabilità', g.advisories), h('controlli', g.controls), h('domande', g.questions), h('risposte', g.answers)].join(' · ') + ` · file letti con impronta: ${g.files_read}, elencati nell’appendice delle evidenze. Impronte complete in assessment.json.`
      : [h('snapshot', res.meta.snapshot_hash), h('catalogo', res.meta.catalog_hash), h('regole', res.meta.rules_hash)].join(' · '); })()}</dd>
  <dt>Nota</dt><dd>${DISCLAIMER} Stesso snapshot, stesso catalogo e stesse regole danno sempre questo risultato. Il report è un file locale: non contiene segreti e non invia dati. ${privacy}</dd>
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
