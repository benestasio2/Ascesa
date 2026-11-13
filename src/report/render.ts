/* Report v0: one self-contained HTML page, offline (nothing loaded from the network; a CSP forbids it).
   Tabs: Sintesi (plain Italian, graphic, for readers outside the field), Grafo (with Play), Compliance, Dettagli.
   Style from docs/mockup/report-assessment-agenti.html; the graph script is src/report/graph.js. */
import type { FrameworkView } from '../engine/compliance.ts';
import type { Result } from '../engine/engine.ts';
import type { Cap, RuleSet, Severity, Snapshot } from '../engine/types.ts';
import type { Answers } from '../engine/answers.ts';
import { inventory } from './inventory.ts';
import { questionnaire } from './questionnaire-view.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const SEV_CLASS: Record<Severity, string> = { critical: 'crit', high: 'high', medium: 'med', low: 'info', review: 'info' };
const SEV_IT: Record<Severity, string> = { critical: 'Critica', high: 'Alta', medium: 'Media', low: 'Bassa', review: 'Da rivedere' };
const LEVEL_IT: Record<Severity, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Basso', review: 'Da rivedere' };
const CAP_IT: Record<Cap, string> = { U: 'contenuti esterni', P: 'dati privati', E: 'invio fuori', W: 'scrive in spazi condivisi', A: 'azioni irreversibili' };
const STATUS_IT: Record<string, string> = { found: 'trovato', absent: 'assente', unreadable: 'non leggibile', unparsable: 'non interpretabile', skipped: 'saltato', unsupported: 'non supportato' };
const OS_IT: Record<string, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
const ORIGIN_IT: Record<string, string> = { user: 'te', project: 'un repository', plugin: 'un plugin di terzi', extension: 'un’estensione di terzi', managed: 'l’organizzazione', unknown: 'non si sa' };
const EDGE_IT: Record<string, string> = { reads: 'legge', writes: 'scrive', instructs: 'dà istruzioni', delegates: 'delega il compito', egress: 'invia fuori', untrusted: 'legge contenuti esterni', syncs: 'si sincronizza con (stesso repository remoto)' };
const APPLIES_IT: Record<string, [string, string]> = { yes: ['si applica', 'high'], no: ['non si applica', 'info'], limited: ['obblighi limitati', 'info'], voluntary: ['volontaria', 'info'], unknown: ['da determinare', 'med'] };
const LEVELC_IT: Record<string, [string, string]> = { aligned: ['allineato', 'ok'], partially: ['parzialmente allineato', 'med'], 'not-aligned': ['non allineato', 'crit'], 'not-checked': ['non verificabile dalla configurazione', 'info'], 'not-applicable': ['—', 'info'] };
const STATUS_REQ: Record<string, [string, string]> = { met: ['rispettato', 'ok'], 'not-met': ['non rispettato', 'crit'], 'not-checked': ['da verificare', 'info'] };
/* Areas the collector could not cover, in plain Italian; unknown areas are shown as written. */
const NOT_COVERED_IT: Record<string, string> = {
  'Cloud routines and SaaS agents': 'Routine cloud e agenti online (visti solo dagli accessi alle cartelle)',
  'Runtime behaviour': 'Cosa fanno davvero gli agenti mentre lavorano',
  'Claude Code plugins': 'Plugin di Claude Code',
  'Claude Desktop extensions': 'Estensioni di Claude Desktop',
  'Connectors of the Claude Desktop account': 'Connettori dell’account di Claude Desktop (Gmail, Drive…)',
  'Connectors of web accounts': 'Connettori degli account web',
  'Agents running in the Claude account': 'Strumenti e permessi degli agenti che girano nell’account Claude (routine, skill)',
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (a: string[]) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);

type Snap = Snapshot & { collected_at?: string; collector?: { version: string }; host: { os: string; os_version?: string };
  coverage: { searched: { source: string; location: string; status: string; detail?: string }[]; not_covered: { area: string; reason: string }[] } };

/* assets.model and assets.bundle are embedded only in the file written to disk; the page calls render again without them. */
export function render(snap: Snap, res: Result, rules: RuleSet, comp: { version: string; frameworks: FrameworkView[] },
  assets: { css: string; js: string; bundle?: string; model?: string }, answers?: Answers): string {
  const rule = (id: string) => rules.rules.find(r => r.id === id)!;
  const t = (id: string) => ({ fix: rule(id).title, ...(rule(id).it ?? { title: rule(id).title, summary: rule(id).summary, remediation: rule(id).remediation }) });
  const nodeName = new Map(res.graph.nodes.map(n => [n.id, n.label]));
  const name = (id: string | null) => (id ? nodeName.get(id) ?? id : '—');
  const pathText = (p: string[]) => p.map(x => `<b>${esc(name(x))}</b>`).join(' → ');
  const date = snap.collected_at ? new Date(snap.collected_at).toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const f = res.findings;
  const worstOf = (id: string) => SEV.find(s => f.some(x => x.agent === id && x.severity === s));
  const worst = SEV.find(s => res.summary[s] > 0);
  const known = f.filter(x => x.basis === 'declared').length;

  // ---- Sintesi: one sentence, a severity bar, one tile per agent, three short actions.
  const trif = [...new Set(f.filter(x => x.rule === 'R1' || x.rule === 'R2').map(x => x.agent!))];
  const n = res.agents.length;
  const headline = !f.length ? 'Nelle configurazioni lette non abbiamo trovato esposizioni.'
    : trif.length ? `${trif.length === n ? (n === 1 ? 'L’unico agente' : `Tutti e ${n} gli agenti`) : `${trif.length} agent${trif.length === 1 ? 'e' : 'i'} su ${n}`} ${trif.length === 1 ? 'può' : 'possono'} essere manovrat${trif.length === 1 ? 'o' : 'i'} da una pagina web o da un’email e far uscire i tuoi dati.`
    : `${plural(f.length, 'punto', 'punti')} da sistemare, nessuno con fuga di dati diretta.`;
  const bar = f.length ? `<div class="sevbar" role="img" aria-label="${esc(SEV.filter(s => res.summary[s]).map(s => `${res.summary[s]} ${SEV_IT[s].toLowerCase()}`).join(', '))}">${SEV.filter(s => res.summary[s]).map(s => `<span class="${SEV_CLASS[s]}" style="flex:${res.summary[s]}"><b>${res.summary[s]}</b> ${SEV_IT[s].toLowerCase()}</span>`).join('')}</div>` : '';
  // Agents of the cloud account: what they can do is not visible from this machine, so it is shown as unknown, not as "no".
  const hidden = (a: Result['agents'][0]) => a.items.every(i => i.entry === 'declared') && (!a.runs_on.includes('local') || snap.clients.some(c => c.id === a.id && c.kind === 'claude-account'));
  const leg = (a: Result['agents'][0], c: Cap) => {
    if (c !== 'U' && hidden(a)) return `<span class="leg unk" title="non visibile dal PC">${c === 'P' ? 'dati privati' : 'invio fuori'} ?</span>`;
    const on = c === 'U' ? a.ingress !== 'none' : a.caps.includes(c);
    // Outside input that rests only on an answer is "known", not "detected".
    const knownU = c === 'U' && a.ingress === 'direct' && a.items.filter(i => i.caps.includes('U')).every(i => i.entry === 'declared');
    const label = c === 'U' ? (knownU ? 'contenuti esterni (conosciuto)' : a.ingress === 'indirect' ? 'contenuti esterni (da altri)' : 'contenuti esterni') : c === 'P' ? 'dati privati' : 'invio fuori';
    return `<span class="leg ${c.toLowerCase()}${on ? ' on' : ''}" title="${esc(label)}${on ? '' : ': no'}">${esc(label)}</span>`;
  };
  const tiles = res.agents.map(a => {
    const w = worstOf(a.id);
    const u = hidden(a);
    return `<a class="tile ${w ? SEV_CLASS[w] : u ? 'unk' : 'ok'}" href="#grafo" data-goto="grafo" data-agent="${esc(a.id)}"><span class="tn">${esc(a.name)}</span>${a.parent ? `<span class="small">dentro ${esc(name(a.parent))}</span>` : ''}
<span class="tsev">${w ? esc(SEV_IT[w]) : u ? 'Non visibile dal PC' : 'Nessun problema'}</span><span class="legs">${(['U', 'P', 'E'] as Cap[]).map(c => leg(a, c)).join('')}</span></a>`;
  }).join('');
  const byRule = [...new Set(f.map(x => x.rule))].map(r => ({ r, items: f.filter(x => x.rule === r) }));
  const actions = byRule.slice(0, 3).map(({ r, items }) => `<li><span class="sev ${SEV_CLASS[items[0].severity]}">${SEV_IT[items[0].severity]}</span><b>${esc(t(r).fix)}</b><span class="small">${esc(list([...new Set(items.map(x => name(x.agent)))]))}</span></li>`).join('');
  const unseen = [...snap.coverage.not_covered.map(x => NOT_COVERED_IT[x.area] ?? x.area), ...res.not_evaluated.map(x => t(x.rule).title + ' (non valutato)')];
  const sintesi = `
<div class="exec">
  <span class="label">Livello di esposizione</span>
  <span class="level ${worst ? SEV_CLASS[worst] : 'ok'}">${worst ? LEVEL_IT[worst] : 'Nessuna esposizione'}</span>
  <p class="headline">${esc(headline)}</p>
  ${bar}
  ${f.length ? `<p class="small basis">${f.length - known} ${f.length - known === 1 ? 'punto rilevato' : 'punti rilevati'} dalla configurazione${known ? ` · <span class="chip known">conosciuto</span> ${known} ${known === 1 ? 'emerso' : 'emersi'} dalle tue risposte` : ''}</p>` : ''}
</div>
<section><h2>I tuoi agenti</h2><p class="lead">I tre ingredienti della fuga di dati: quando sono accesi tutti e tre, basta un contenuto manipolato.</p><div class="tiles">${tiles}</div></section>
${actions ? `<section><h2>Cosa fare per primo</h2><ol class="actions">${actions}</ol><p class="small"><a href="#dettagli" data-goto="dettagli">Tutti i ${f.length} punti nei dettagli →</a></p></section>` : ''}
<section><h2>Cosa non abbiamo visto</h2><p class="small">${esc(unseen.join(' · '))}. Il risultato vale solo per quello che abbiamo letto (<a href="#dettagli" data-goto="dettagli">copertura</a>).</p>${answers && Object.keys(answers).length > 1 ? '<p class="small">Il report tiene conto delle risposte al questionario, segnate come dichiarate.</p>' : '<p class="small">Il <a href="#questionario" data-goto="questionario">questionario</a> (facoltativo) aggiunge quello che dal PC non si vede: chi altro scrive negli spazi con istruzioni, cosa fanno gli agenti nel cloud, il contesto per la compliance.</p>'}</section>`;

  // ---- Grafo: drawn by graph.js
  const grafo = `
<p class="lead">Chi legge cosa, chi scrive dove, da dove entrano i contenuti esterni e da dove possono uscire i dati.</p>
<div class="pick" id="pick" role="group" aria-label="Vista del grafo"></div>
<div class="playbar" id="playbar" hidden><button class="btn primary" type="button" id="play">▶ Play</button><button class="btn" type="button" id="pprev" aria-label="Passo precedente">‹</button><button class="btn" type="button" id="pnext" aria-label="Passo successivo">›</button><span id="pstep" aria-live="polite"></span></div>
<figure class="graph"><svg id="graph" role="img" aria-label="Grafo dei flussi tra agenti, spazi di lavoro e Internet"></svg><figcaption id="gcap" class="small"></figcaption></figure>
<div class="legend"><span class="l-unt">contenuti esterni</span><span class="l-ins">istruzioni</span><span class="l-egr">invio fuori</span><span class="l-dat">lettura e scrittura</span></div>`;

  // ---- Compliance
  const chip = ([label, cls]: [string, string]) => `<span class="chip ${cls}">${esc(label)}</span>`;
  // Per framework: share of requirements met, then the non-conformities, then (on request) where conformity holds.
  const pct = (fw: FrameworkView) => {
    const checked = fw.requirements.filter(r => r.status !== 'not-checked');
    const met = checked.filter(r => r.status === 'met').length;
    return { checked: checked.length, met, p: checked.length ? Math.round(100 * met / checked.length) : null };
  };
  const why = (rules: string[], agents: string[]) => {
    const fs = f.filter(x => rules.includes(x.rule) && (x.agent ? agents.includes(x.agent) : x.path.some(p => agents.includes(p))));
    return { titles: [...new Set(fs.map(x => t(x.rule).title))], known: fs.length > 0 && fs.every(x => x.basis === 'declared') };
  };
  const summaryRows = comp.frameworks.map(fw => {
    const c = pct(fw), nc = fw.requirements.filter(r => r.status === 'not-met').length;
    return `<tr><td><a href="#fw-${fw.id}"><b>${esc(fw.name)}</b></a><br><span class="small">${esc(fw.kind)}</span></td><td>${chip(APPLIES_IT[fw.applies])}</td>
<td>${c.p === null ? '<span class="small">non verificabile dalla configurazione</span>' : `<div class="meter" role="img" aria-label="${c.p}% dei requisiti conformi"><i style="width:${c.p}%"></i></div><span class="small"><b>${c.p}%</b> · ${c.met} su ${c.checked} requisiti</span>`}</td>
<td>${fw.applies === 'no' ? '—' : nc ? `<b class="nc">${nc}</b>` : '0'}</td></tr>`;
  }).join('');
  const fwSections = comp.frameworks.filter(fw => fw.applies !== 'no').map(fw => {
    const c = pct(fw);
    const notMet = fw.requirements.filter(r => r.status === 'not-met'), met = fw.requirements.filter(r => r.status === 'met'), unchecked = fw.requirements.filter(r => r.status === 'not-checked');
    return `<section class="fwsec" id="fw-${fw.id}"><h2>${esc(fw.name)} <span class="small">${esc(fw.kind)}</span></h2>
<p class="chips">${chip(APPLIES_IT[fw.applies])} ${c.p !== null ? `<span class="chip ${c.p === 100 ? 'ok' : c.p >= 50 ? 'med' : 'crit'}">conformità ${c.p}% (${c.met} su ${c.checked})</span>` : ''}</p>
<p class="small">${esc(fw.reason)}</p>
${notMet.length ? `<h3>Non conformità (${notMet.length})</h3><div class="tablewrap"><table class="ctab"><thead><tr><th>Requisito</th><th>Dove</th><th>Perché</th></tr></thead><tbody>
${notMet.map(r => { const w = why(r.rules, r.failing); return `<tr><td><b>${esc(r.ref)}</b><br><span class="small">${esc(r.title)}</span></td><td class="small">${esc(list(r.failing.map(name)))}<br>${r.agents_ok}/${r.agents_judged} agenti conformi</td><td class="small">${esc(w.titles.join('; '))}${w.known ? ' <span class="chip known">conosciuto</span>' : ''}</td></tr>`; }).join('')}
</tbody></table></div>` : (c.checked ? '<p>Nessuna non conformità tra i requisiti verificabili.</p>' : '')}
${met.length ? `<details class="plain"><summary>Vedi conformità (${met.length})</summary><div class="tablewrap"><table class="ctab"><thead><tr><th>Requisito</th><th>Agenti</th></tr></thead><tbody>
${met.map(r => `<tr><td><b>${esc(r.ref)}</b><br><span class="small">${esc(r.title)}</span></td><td class="small">tutti conformi (${r.agents_ok}/${r.agents_judged})</td></tr>`).join('')}
</tbody></table></div></details>` : ''}
${unchecked.length || fw.verify.length ? `<details class="plain"><summary>Da verificare fuori dalla configurazione (${unchecked.length + fw.verify.length})</summary><ul class="small">${[...unchecked, ...fw.verify].map(v => `<li><b>${esc(v.ref)}</b> ${esc(v.title)}</li>`).join('')}</ul></details>` : ''}
</section>`;
  }).join('');
  const compliance = `
<p class="lead">In quali perimetri potresti ricadere e quanti requisiti verificabili dalla configurazione sono rispettati. Sono indicatori, non un parere legale.</p>
${comp.frameworks.some(x => x.applies === 'unknown') ? '<p class="note">Senza le risposte sul contesto non sappiamo se l’uso è personale o professionale né che dati trattano gli agenti: le leggi restano “da determinare” e la conformità è un riferimento. <a href="#questionario" data-goto="questionario">Rispondi al questionario</a>.</p>' : ''}
<div class="tablewrap"><table class="inv"><thead><tr><th>Norma</th><th>Si applica</th><th>Conformità</th><th>Non conformità</th></tr></thead><tbody>${summaryRows}</tbody></table></div>
${fwSections}`;

  // ---- Dettagli
  const capChips = (caps: Cap[]) => caps.map(c => `<span class="cap ${c.toLowerCase()}">${c} ${esc(CAP_IT[c])}</span>`).join('') || '<span class="cap x">nessuna capacità rilevante</span>';
  const ingressIt = (a: Result['agents'][0]) => a.ingress === 'direct' ? 'legge direttamente contenuti esterni' : a.ingress === 'indirect' ? 'riceve contenuti esterni tramite ' + a.taint_path.slice(0, -1).map(name).join(' → ') : 'nessun contenuto esterno';
  // Hooks: commands the client runs by itself; the origin says who wrote them.
  const hooksOf = (id: string) => {
    const hs = snap.clients.find(c => c.id === id)?.hooks ?? [];
    return hs.length ? `<p class="small"><b>Comandi automatici (hook)</b></p><table class="items"><tbody>${hs.map(h => `<tr><td>${esc(h.event)}${h.matcher ? ` · ${esc(h.matcher)}` : ''}</td><td><code>${esc(h.command)}</code>${h.script ? ` <code>${esc(h.script)}</code>` : ''}</td><td>${esc(ORIGIN_IT[h.origin] ?? h.origin)}${h.provenance ? ` (${esc(h.provenance)})` : ''}</td></tr>`).join('')}</tbody></table>` : '';
  };
  const agents = res.agents.map(a => `
<details class="ag${a.ingress !== 'none' ? ' taint' : ''}"><summary><span class="nm">${esc(a.name)}${a.parent ? ` <span class="small">dentro ${esc(name(a.parent))}${a.origin ? `, costruito da ${esc(ORIGIN_IT[a.origin] ?? a.origin)}` : ''}</span>` : ''}</span><span class="st ${a.per_action_approval ? 'yes' : 'no'}">${a.per_action_approval ? 'approvi ogni azione' : 'azioni senza approvazione'}</span><div class="caps">${capChips(a.caps)}<span class="fc">${esc(ingressIt(a))}</span></div></summary>
<div class="body"><table class="items"><thead><tr><th>Strumento</th><th>Voce del catalogo</th><th>Capacità</th></tr></thead><tbody>
${a.items.map(it => `<tr><td>${esc(it.name)}</td><td>${it.entry ? `<code>${esc(it.entry)}</code>` : '<b>non classificato</b>'}</td><td>${esc(it.caps.join(' ') || '—')}</td></tr>`).join('')}
</tbody></table>${hooksOf(a.id)}${a.indirect_path.length ? `<p class="small">Percorso indiretto: ${pathText(a.indirect_path)}</p>` : ''}</div></details>`).join('');
  const findings = f.map(x => `
<details class="${SEV_CLASS[x.severity]}"><summary><span class="sev ${SEV_CLASS[x.severity]}">${SEV_IT[x.severity]}</span><span class="title">${esc(t(x.rule).title)}${x.basis === 'declared' ? ' <span class="chip known" title="Dipende dalle tue risposte al questionario">conosciuto</span>' : ''}</span><span class="rule">${esc(x.rule)} · ${esc(name(x.agent))} · <code>${esc(x.id)}</code></span></summary>
<div class="body"><dl>
<dt>Cosa significa</dt><dd>${esc(t(x.rule).summary)}</dd>
<dt>Percorso</dt><dd class="path">${pathText(x.path)}</dd>
<dt>Evidenza</dt><dd><code>${esc(x.detail)}</code></dd>
<dt>Cosa fare</dt><dd>${esc(t(x.rule).remediation)}</dd>
${x.severity !== x.base_severity ? `<dt>Gravità</dt><dd>ridotta da ${SEV_IT[x.base_severity].toLowerCase()} perché approvi ogni azione</dd>` : ''}
<dt>Riferimenti</dt><dd>${esc(x.refs.join(', '))}</dd>
</dl></div></details>`).join('');
  const coverage = `<div class="tablewrap"><table><thead><tr><th>Client</th><th>Posizione</th><th>Esito</th></tr></thead><tbody>
${snap.coverage.searched.map(s => `<tr><td>${esc(s.source)}</td><td><code>${esc(s.location)}</code></td><td>${esc(STATUS_IT[s.status] ?? s.status)}${s.detail ? `<br><span class="small">${esc(s.detail)}</span>` : ''}</td></tr>`).join('')}
</tbody></table></div>`;
  const dettagli = `
<section><h2>Finding</h2><p class="lead">${plural(f.length, 'punto', 'punti')}, dal più grave.</p>${findings || '<p>Nessuno.</p>'}</section>
<section><h2>Agenti</h2><p class="lead">Cosa può fare ogni agente, dagli strumenti configurati e dal catalogo.</p>${agents}</section>
${res.possible_agents.length ? `<section><h2>Possibili agenti</h2><p class="lead">Un solo segnale: non li abbiamo valutati. Se sono agenti, confermalo nel questionario.</p><ul>${res.possible_agents.map(p => `<li><b>${esc(p.name)}</b> <code>${esc(p.path)}</code> <span class="small">${esc(p.evidence.join(', '))}</span></li>`).join('')}</ul></section>` : ''}
${res.notes.length ? `<section><h2>Note</h2><ul>${res.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
<section><h2>Copertura</h2><p class="lead">Ogni posizione controllata e il suo esito. Non coperto: ${esc(snap.coverage.not_covered.map(x => NOT_COVERED_IT[x.area] ?? x.area).join(' · '))}.</p>${coverage}</section>`;

  // Data for the graph script: only what it draws. "<" escaped so the JSON cannot close the script element.
  const data = JSON.stringify({
    agents: res.agents, graph: res.graph, findings: f.map(x => ({ rule: x.rule, agent: x.agent, severity: x.severity, path: x.path, evidence: x.evidence })),
    sevOrder: SEV, sevIt: SEV_IT, edgeIt: EDGE_IT,
  }).replace(/</g, '\\u003c');

  // Panels are tab-<id> so that #<id> in the address selects a tab without scrolling to it.
  const tab = (id: string, label: string) => `<button role="tab" type="button" data-tab="${id}" aria-controls="tab-${id}">${label}</button>`;
  return `<!DOCTYPE html>
<html lang="it">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:">
<title>Assessment agenti AI</title>
<style>${assets.css}</style>
</head>
<body${answers && Object.keys(answers).length > 1 ? '' : ' class="gated"'}>
<main>
<header>
  <h1>Assessment degli agenti AI</h1>
  <p class="meta">Scansione del ${esc(date)} · ${esc(OS_IT[snap.host.os] ?? snap.host.os)} · ASCESA ${esc(res.meta.engine_version)}</p>
</header>
<nav class="tabs" role="tablist" data-start="${answers && Object.keys(answers).length > 1 ? 'sintesi' : 'questionario'}">${tab('questionario', 'Questionario')}${tab('sintesi', 'Sintesi')}${tab('grafo', 'Grafo')}${tab('inventario', 'Inventario')}${tab('compliance', 'Compliance')}${tab('dettagli', 'Dettagli')}</nav>
<div id="tab-sintesi" role="tabpanel">${sintesi}</div>
<div id="tab-grafo" role="tabpanel">${grafo}</div>
<div id="tab-inventario" role="tabpanel">${inventory(snap as never, res)}</div>
<div id="tab-compliance" role="tabpanel">${compliance}</div>
<div id="tab-questionario" role="tabpanel">${questionnaire(snap, res, answers)}</div>
<div id="tab-dettagli" role="tabpanel">${dettagli}</div>
<footer><dl>
  <dt>Versioni</dt><dd>motore ${esc(res.meta.engine_version)} · regole ${esc(res.meta.rules_version)} · compliance ${esc(comp.version)} · collettore ${esc(snap.collector?.version ?? '')}</dd>
  <dt>Impronte</dt><dd>snapshot ${esc(res.meta.snapshot_hash)} · catalogo ${esc(res.meta.catalog_hash)} · regole ${esc(res.meta.rules_hash)}</dd>
  <dt>Nota</dt><dd>Stesso snapshot, stesso catalogo e stesse regole danno sempre questo risultato. Il report è un file locale: non contiene segreti e non invia dati.</dd>
</dl></footer>
</main>
<script type="application/json" id="data">${data}</script>
${assets.model ? `<script type="application/json" id="model">${assets.model.replace(/</g, '\u003c')}</script>` : ''}
${assets.bundle ? `<script>${assets.bundle}</script>` : ''}
<script>${assets.js}</script>
</body>
</html>
`;
}
