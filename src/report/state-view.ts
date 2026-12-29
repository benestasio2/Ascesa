/* Stato attuale: the flow graph (2026-12-12), drawn by graph.js on a panel that follows the theme, with the list of the paths and
   the choke points that mirror what the drawing lights up (E6); then who reaches what, the tools, the components, the inventory. */
import type { Cap } from '../engine/types.ts';
import type { Risk } from '../engine/risk.ts';
import { CAP, esc } from './glossary.ts';
import { inventory } from './inventory.ts';
import { list, ORIGIN_IT, plural, RL_CLASS, RL_IT, SEV, SEV_CLASS, SEV_IT, stat, tentInline, uniqS } from './view.ts';
import type { Agent, View } from './view.ts';

const SOURCE_IT: Record<string, [string, string]> = { config: ['rilevato', 'observed'], catalog: ['dedotto dal catalogo', 'deduced'], trace: ['solo traccia', 'deduced'], declared: ['conosciuto', 'known'] };
const srcChip = (s: string) => `<span class="chip ${SOURCE_IT[s][1]}">${SOURCE_IT[s][0]}</span>`;
const APPROVAL_IT: Record<string, string> = { yes: 'confermi ogni azione', filtered: 'azioni controllate da un modello', partial: 'alcune azioni senza conferma', no: 'azioni senza conferma' };

export function stateTab(view: View): string {
  const { snap, res, an, f, C, byId, name, productLine, platforms, subagents, t, riskTitle, reasoning, pathNames, pathText, approvalWhy, paths, chokesL } = view;
  const countedN = paths.filter(p => p.counted).length;
  const worstOf = (id: string) => SEV.find(s => f.some(x => x.agent === id && x.severity === s));
  // Agents of the cloud account: what they can do is not visible from this machine, so it is shown as unknown, not as "no".
  const hidden = (a: Agent) => a.items.every(i => i.entry === 'declared') && (!a.runs_on.includes('local') || snap.clients.some(c => c.id === a.id && c.kind === 'claude-account'));
  const leg = (a: Agent, c: Cap) => {
    if (c !== 'U' && hidden(a)) return `<span class="leg unk" title="non visibile dal PC">${CAP[c]} ?</span>`;
    const on = c === 'U' ? a.ingress !== 'none' : a.caps.includes(c);
    // Outside input that rests only on an answer is "known", not "detected".
    const knownU = c === 'U' && a.ingress === 'direct' && a.items.filter(i => i.caps.includes('U')).every(i => i.entry === 'declared');
    const label = c === 'U' ? (knownU ? 'contenuti non fidati (conosciuto)' : a.ingress === 'indirect' ? 'contenuti non fidati (indiretti)' : 'contenuti non fidati') : CAP[c];
    return `<span class="leg ${c.toLowerCase()}${on ? ' on' : ''}" title="${esc(label)}${on ? '' : ': no'}">${esc(label)}</span>`;
  };
  // Why a component has its severity (B3): the title of its worst finding, marked when it is not confirmed.
  const reasonOf = (id: string) => {
    const x = f.filter(y => y.agent === id).sort((p, q) => SEV.indexOf(p.severity) - SEV.indexOf(q.severity))[0];
    return x ? `${t(x.rule).title}${x.confidence === 'uncertain' ? ' (da confermare)' : ''}` : '';
  };
  const tile = (a: Agent) => {
    const w = worstOf(a.id);
    const u = hidden(a);
    return `<a class="tile ${w ? SEV_CLASS[w] : u ? 'unk' : 'ok'}" href="#grafo" data-goto="stato" data-agent="${esc(a.id)}"><span class="tn">${esc(a.name)}</span>${productLine(a) ? `<span class="small">${esc(productLine(a))}</span>` : ''}${a.parent ? `<span class="small">agente su ${esc(name(a.parent))}</span>` : ''}
<span class="tsev">${w ? esc(SEV_IT[w]) : u ? 'Non visibile dal PC' : 'Nessun problema'}</span>${w ? `<span class="small why">${esc(reasonOf(a.id))}</span>` : ''}<span class="legs">${(['U', 'P', 'E'] as Cap[]).map(c => leg(a, c)).join('')}</span></a>`;
  };
  const causeOfPath = (id: string) => C.find(c => c.findings.includes(id));
  const planOf = (choke: string) => { const i = (an.remediation ?? []).findIndex(r => r.kind === 'change' && r.ids.includes(choke)); return i < 0 ? '' : `<a href="#raccomandazioni" data-goto="piano" data-scroll="raccomandazioni">Azione ${i + 1} del piano</a>`; };
  const PATH_SEV: Record<string, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Basso', review: 'Da rivedere' };
  const notCounted = (p: (typeof paths)[0]) => p.counted ? '' : `<span class="chip">non conta: ${p.experimental ? 'regola sperimentale' : 'componente sconosciuto, caso peggiore'}</span>`;
  const pathItem = (p: (typeof paths)[0]) => `<li><button type="button" class="gitem${p.counted ? '' : ' unc'}" data-path="${esc(p.id)}" aria-pressed="false"><span class="sev ${SEV_CLASS[p.severity]}">${esc(PATH_SEV[p.severity])}</span><span class="gtxt"><b>${esc(t(p.rule).title)}</b><span class="small">${esc(pathNames(p.nodes).join(' → '))}</span>${notCounted(p)}</span></button>${causeOfPath(p.id) ? `<a class="gback small" href="#causa-${esc(causeOfPath(p.id)!.id)}" data-goto="rilievi" data-scroll="causa-${esc(causeOfPath(p.id)!.id)}">Vedi la causa</a>` : ''}</li>`;
  const afterLv = (c: (typeof chokesL)[0]) => !c.level ? 'dopo: nessun rischio' : c.level === an.risk.level ? `il livello resta ${RL_IT[c.level].toLowerCase()}` : `il livello scende a ${RL_IT[c.level].toLowerCase()}`;
  const chokeItem = (c: (typeof chokesL)[0], i: number) => { const unc = c.closes.length - c.counted;
    return `<li class="gchoke"><span class="gnum">${i + 1}</span><div class="gtxt"><b>${esc(c.label)}</b>${c.loss ? `<span class="small">${esc(c.loss)}</span>` : ''}${c.avoid ? '<span class="small">Evita il rischio: toglie uno strumento.</span>' : ''}${c.tentative ? '<span class="small">Da confermare prima: riguarda un elemento non letto nella configurazione.</span>' : ''}</div>
<div class="gmeter"><span class="small"><b>${c.counted}</b> ${c.counted === 1 ? 'percorso chiuso' : 'percorsi chiusi'} su ${countedN}${unc ? ` (e ${unc} non ${unc === 1 ? 'contato' : 'contati'})` : ''}${c.lowers.length ? ` · ${c.lowers.length} ${c.lowers.length === 1 ? 'attenuato' : 'attenuati'}` : ''}</span><span class="sevtrack"><i style="width:${countedN ? Math.round(c.counted / countedN * 100) : 0}%"></i></span><span class="small">${esc(afterLv(c))}</span></div>
<div class="gacts"><button type="button" class="btn" data-choke="${esc(c.id)}" aria-pressed="false">Simula nel grafo</button>${planOf(c.id) ? `<span class="small">${planOf(c.id)}</span>` : ''}</div></li>`; };
  // The mitigations among the choke points applied together: what they close, the level after them and what keeps it there.
  const ca = an.chokes_all, caN = ca ? paths.filter(p => p.counted && ca.closes.includes(p.id)).length : 0;
  const allBox = !ca ? '' : `<div class="note wide gall" id="strozzature-insieme"><p><b>Applicate tutte insieme</b> (le ${ca.ids.length} modifiche qui sopra che non tolgono strumenti): chiudono ${caN} ${caN === 1 ? 'percorso' : 'percorsi'} su ${countedN}${ca.left.length ? `, ne ${ca.left.length === 1 ? 'resta' : 'restano'} ${ca.left.length}` : ''}; ${!ca.level ? 'dopo non resta nessun rischio tra quelli valutati' : ca.level === an.risk.level ? `il livello resta ${RL_IT[ca.level].toLowerCase()}` : `il livello scende a ${RL_IT[ca.level].toLowerCase()}`}.</p>${ca.level && ca.top.length ? `<p class="small">${ca.level === an.risk.level ? 'Lo tengono a questo livello' : 'Restano a questo livello'}: ${esc(list(ca.top.map(r => riskTitle(r as Risk))))}. Per questi guarda il piano di rimedio.</p>` : ''}<p class="small">Calcolato applicando le modifiche insieme a una copia della configurazione. Per altre combinazioni segna le azioni «Rimediato» nel piano: il riquadro «Situazione dopo le tue decisioni» ricalcola il rischio.</p></div>`;
  const chokeBox = !paths.length ? '' : `<section class="card" id="strozzature"><h2>Punti di strozzatura</h2><p class="small">Dove una sola modifica chiude più percorsi. Ogni modifica è applicata a una copia della configurazione e il motore rifà l’analisi: i numeri sono calcolati, non stimati.</p>${chokesL.length ? `<ol class="glist">${chokesL.map(chokeItem).join('')}</ol>` : '<p class="small">Nessuna modifica che ASCESA sa simulare chiude o attenua da sola un percorso: vedi il piano di rimedio.</p>'}${allBox}</section>`;
  const pathBox = !paths.length ? '' : `<section class="card" id="percorsi"><h2>${plural(paths.length, 'percorso pericoloso', 'percorsi pericolosi')}</h2><p class="small">Da dove entra un contenuto manipolato a dove fa danno.<span class="gclick"> Clicca un percorso per vederlo nel grafo.</span>${countedN < paths.length ? ` Quelli tratteggiati non contano nel livello: ${plural(paths.length - countedN, 'poggia', 'poggiano')} su una regola sperimentale o sul caso peggiore di un componente sconosciuto.` : ''}</p><ul class="glist">${paths.map(pathItem).join('')}</ul></section>`;
  const grafo = `
<div class="gpanel">
<div class="gtop"><div class="pick" id="pick" role="group" aria-label="Vista del grafo"></div>${an.risk.level ? `<span class="glevel">Rischio generale <b id="glevel" class="${RL_CLASS[an.risk.level]}">${esc(RL_IT[an.risk.level])}${tentInline(an.risk.tentative)}</b></span>` : ''}</div>
<p class="gcap" id="gcap" aria-live="polite"></p>
<div class="pick gtypes" id="gtypes" role="group" aria-label="Relazioni da mostrare"></div>
<div class="playbar" id="playbar" hidden><button class="btn primary" type="button" id="play">▶ Play</button><button class="btn" type="button" id="pprev" aria-label="Passo precedente">‹</button><button class="btn" type="button" id="pnext" aria-label="Passo successivo">›</button><span id="pstep" aria-live="polite"></span></div>
<figure class="graph"><svg id="graph" role="img" aria-label="Grafo dei flussi tra agenti, spazi di lavoro e uscite verso l’esterno" aria-describedby="gtext"></svg></figure>
<div class="sr-only" id="gtext"></div>
<div class="gsel" id="gsel" hidden></div>
<p class="small" id="gisol"></p>
<p class="small ghelp">Passa sopra un elemento per isolarne le relazioni; clicca un elemento per vedere da dove gli arriva qualcosa e dove può arrivare, una piattaforma o un agente anche per seguirne il lavoro con Play. «Reset» torna alla vista di partenza.</p>
</div>
<div class="dgrid gpc">${chokeBox}${pathBox}</div>
`;
  const tilesBox = `<section><h2>Piattaforme e agenti</h2><p class="lead">I tre elementi della trifecta: quando sono presenti tutti e tre, basta un contenuto manipolato per far uscire i dati.</p>
<h3 class="grp">Piattaforme <span class="small">eseguono gli agenti e ne possiedono strumenti e permessi</span></h3><div class="tiles">${platforms.map(tile).join('')}</div>
${subagents.length ? `<h3 class="grp">Agenti <span class="small">hanno istruzioni proprie e lavorano attraverso una piattaforma</span></h3><div class="tiles">${subagents.map(tile).join('')}</div>` : ''}</section>`;
  // Hooks: commands the client runs by itself; the origin says who wrote them.
  const hooksOf = (id: string) => {
    const hs = snap.clients.find(c => c.id === id)?.hooks ?? [];
    return hs.length ? `<p class="small"><b>Comandi automatici (hook)</b></p><table class="items"><tbody>${hs.map(h => `<tr><td>${esc(h.event)}${h.matcher ? ` · ${esc(h.matcher)}` : ''}</td><td><code>${esc(h.command)}</code>${h.script ? ` <code>${esc(h.script)}</code>` : ''}</td><td>${esc(ORIGIN_IT[h.origin] ?? h.origin)}${h.provenance ? ` (${esc(h.provenance)})` : ''}</td></tr>`).join('')}</tbody></table>` : '';
  };
  const approvalProof = (a: Agent) => a.approval.evidence.length || a.approval.source ? `<p class="small">Conferma delle azioni: ${approvalWhy(a)}</p>`
    : a.parent ? '' : '<p class="small">Conferma delle azioni: dalla configurazione non risulta se le azioni la chiedono.</p>';
  const agents = res.agents.map(a => {
    const par = a.inherits && a.parent ? byId.get(a.parent) : undefined;
    const own = par ? a.items.filter(it => !par.items.some(p => p.name === it.name && p.source === it.source)) : a.items;
    const why = a.ingress === 'indirect' && !par ? reasoning(a.taint_path) : [];
    return `
<details class="ag${a.ingress !== 'none' ? ' taint' : ''}"><summary><span class="nm">${esc(a.name)}${productLine(a) ? ` <span class="small">${esc(productLine(a))}</span>` : ''}${a.parent ? ` <span class="small">agente su ${esc(name(a.parent))}${a.origin ? `, costruito da ${esc(ORIGIN_IT[a.origin] ?? a.origin)}` : ''}</span>` : ''}</span>${a.approval.status === 'unverified' ? '' : `<span class="st ${a.approval.status === 'yes' ? 'yes' : 'no'}">${esc(APPROVAL_IT[a.approval.status])}</span>`}</summary>
<div class="body">${par ? '' : approvalProof(a)}${why.length ? `<p class="small"><b>Perché:</b> ${esc(why.join(' '))}</p>` : ''}${par ? `<p class="small assume"><b>Assunzione:</b> usa gli strumenti di ${esc(par.name)}, elencati sopra, perché la sua definizione non li limita.${own.length ? ' In più:' : ''}</p>` : ''}${own.length ? `<table class="items"><thead><tr><th>Strumento</th><th>Voce del catalogo</th><th>Capacità</th><th>Origine</th></tr></thead><tbody>
${own.map(it => `<tr><td>${esc(it.name)}</td><td>${it.entry ? `<code>${esc(it.entry)}</code>` : '<b>non classificato</b>'}</td><td>${esc(it.caps.join(' ') || '—')}</td><td>${srcChip(it.source)}</td></tr>`).join('')}
</tbody></table>` : ''}${hooksOf(a.id)}${a.indirect_path.length ? `<p class="small">Percorso indiretto: ${pathText(a.indirect_path)}</p>` : ''}</div></details>`;
  }).join('');
  // Who reaches what (dashboard): each component against each folder it reads (L), writes (S) or takes instructions from (I).
  const storesUsed = (snap.stores ?? []).filter(st => res.graph.edges.some(e => e.from === st.id || e.to === st.id));
  const reach = (a: string, st: string) => [res.graph.edges.some(e => e.from === st && e.to === a && e.type === 'reads') ? 'L' : '', res.graph.edges.some(e => e.from === a && e.to === st && e.type === 'writes') ? 'S' : '', res.graph.edges.some(e => e.from === st && e.to === a && e.type === 'instructs') ? 'I' : ''].join('');
  const reachRows = res.agents.filter(a => storesUsed.some(st => reach(a.id, st.id)));
  const reachBox = !reachRows.length ? '' : `<section class="card"><h2>Chi raggiunge cosa</h2><p class="small">Cartelle lette (L), scritte (S) e da cui l’agente prende istruzioni (I). In arancione le cartelle con istruzioni.</p>
<div class="heatwrap"><table class="heat reach"><thead><tr><th></th>${storesUsed.map(st => `<th>${esc(name(st.id))}</th>`).join('')}</tr></thead><tbody>${reachRows.map(a => `<tr><th scope="row"${a.parent ? ' class="sub"' : ''}>${esc(a.name)}</th>${storesUsed.map(st => { const v = reach(a.id, st.id); return `<td class="${v ? (v.includes('I') ? 'ins' : 'rw') : 'none'}" title="${esc(a.name)} · ${esc(name(st.id))}: ${v ? esc([v.includes('L') ? 'legge' : '', v.includes('S') ? 'scrive' : '', v.includes('I') ? 'prende istruzioni' : ''].filter(Boolean).join(', ')) : 'nessun accesso'}">${v}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  // Tools and capabilities: every tool of every component, with the five capabilities.
  const CAPS: Cap[] = ['U', 'P', 'E', 'W', 'A'];
  const toolRows = res.agents.flatMap(a => { const par = a.parent ? byId.get(a.parent) : undefined; return a.items.filter(it => !par || !par.items.some(p => p.name === it.name)).map(it => ({ a, it })); });
  const toolsBox = !toolRows.length ? '' : `<section class="card"><h2>Strumenti e capacità</h2><p class="small">Cosa permette ogni strumento: ${CAPS.map(k => `${esc(CAP[k])} (${k})`).join(', ')}.</p>
<div class="heatwrap"><table class="heat tcaps"><thead><tr><th>Strumento</th><th>di</th>${CAPS.map(k => `<th title="${esc(CAP[k])}">${k}</th>`).join('')}</tr></thead><tbody>${toolRows.map(({ a, it }) => `<tr><th scope="row">${esc(it.name)}${it.entry ? '' : ' <span class="chip med">non classificato</span>'}</th><td class="of">${esc(a.name)}</td>${CAPS.map(k => `<td class="${it.caps.includes(k) ? 'cap-' + k.toLowerCase() : 'none'}" title="${esc(it.name)}: ${it.caps.includes(k) ? '' : 'non '}${esc(CAP[k])}">${it.caps.includes(k) ? k : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  const storeN = (snap.stores ?? []).length, instrN = (snap.stores ?? []).filter(st => res.graph.edges.some(e => e.from === st.id && e.type === 'instructs')).length;
  const toolNames = uniqS(res.agents.flatMap(a => a.items.map(i => i.name)));
  return `<div class="kpis">${stat(String(platforms.length), platforms.length === 1 ? 'piattaforma' : 'piattaforme', esc(list(platforms.map(p => p.name))))}${stat(String(subagents.length), subagents.length === 1 ? 'agente' : 'agenti', subagents.length ? esc(list(uniqS(subagents.map(s => `su ${name(s.parent)}`)))) : 'nessun agente con istruzioni proprie')}${stat(String(toolNames.length), 'strumenti e connettori', esc(toolNames.slice(0, 5).join(', ') + (toolNames.length > 5 ? '…' : '')))}${stat(String(storeN), storeN === 1 ? 'cartella' : 'cartelle', plural(instrN, 'con istruzioni degli agenti', 'con istruzioni degli agenti'))}</div>
<section id="grafo"><h2>Grafo dei flussi</h2>${grafo}</section>
${reachBox}
${toolsBox}
${tilesBox}
<section id="componenti"><h2>Dettaglio per componente</h2><p class="small">Approvazione, voce del catalogo e origine di ogni strumento. Clicca un componente per aprirlo.</p>${agents}</section>
<section id="inventario"><h2>Inventario</h2>${inventory(snap as never, res)}</section>`;
}
