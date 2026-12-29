/* Compliance (Tappa 5): the common controls evaluated once, their impact on the norms, the gap analysis of ISO/IEC 42001 and
   27001, the OWASP categories. */
import { esc, OWASP_ASI, OWASP_UNCOVERED } from './glossary.ts';
import { SCOPE_NORMS } from './scope.ts';
import { APPLIES_IT, chip, plural, SEV, SEV_CLASS, SEV_IT, stat } from './view.ts';
import type { View } from './view.ts';

const CS_IT: Record<string, [string, string]> = { evidence: ['attuato con evidenza', 'ok'], declared: ['attuato (dichiarato)', 'known'], partial: ['parziale', 'med'],
  absent: ['assente', 'crit'], 'not-applicable': ['non applicabile', 'info'], 'not-evaluated': ['non valutato', 'info'], uncovered: ['non coperto', 'info'] };
const PROOF_IT: Record<string, string> = { 'approval-each-action': 'conferma di ogni azione impostata nella configurazione', 'network-restricted': 'rete limitata per le piattaforme che inviano all’esterno',
  'packages-pinned': 'tutti i pacchetti MCP con versione fissata e senza vulnerabilità note' };
const DEC_IT: Record<string, string> = { yes: 'sì, attuato', partial: 'in parte', no: 'no', unknown: 'non so' };

export function normsTab(view: View): string {
  const { an, res, rules, C, goto, causeTitle } = view;
  const cmpl = an.compliance;
  const normName = (id: string) => cmpl?.norms.find(n => n.id === id)?.name ?? id;
  const ctlRow = (c: NonNullable<typeof cmpl>['controls'][0]) => {
    // Norms in the order of the report (ISO/IEC 42001 first); a reference outside the scope of its norm is not listed.
    const inScope = (nid: string, ref: string) => !!cmpl!.norms.find(n => n.id === nid)?.refs.find(r => r.ref === ref)?.inScope;
    const byNorm = cmpl!.norms.map(n => n.id).filter(nid => c.refs.some(m => m.norm === nid && inScope(nid, m.ref)));
    const basisText = [
      c.causes.length ? `Rilievi: ${c.causes.map(id => goto('causa-' + id, esc(C.find(x => x.id === id)?.rule ?? id))).join(', ')}` : '',
      c.to_verify?.length ? `Da verificare, non contano: ${c.to_verify.map(id => { const x = C.find(y => y.id === id)!; return `${goto('causa-' + id, esc(x.rule))} (${x.experimental ? 'regola sperimentale' : 'componente sconosciuto'})`; }).join(', ')}` : '',
      c.proof ? `Prova cercata: ${esc(PROOF_IT[c.proof])} (${c.proofHolds ? 'presente' : 'assente'})` : '',
      c.declarationOnly ? 'Valutabile solo per dichiarazione: la configurazione non può mostrarlo' : '',
      c.declared ? `Dichiarato: ${esc(DEC_IT[c.declared] ?? c.declared)}` : '',
      c.subjects.passed + c.subjects.failed + c.subjects.notEvaluated ? `Elementi: ${c.subjects.failed} falliti, ${c.subjects.passed} superati, ${c.subjects.notEvaluated} non valutati` : '',
    ].filter(Boolean).join('<br>');
    return `<tr id="ctl-${esc(c.id)}"${c.deviation ? '' : ' class="nodev"'}><td><b>${esc(c.id)}</b> ${esc(c.title)}<br><span class="small">${esc(c.area)}</span></td><td>${chip(CS_IT[c.state])}${c.deviation ? '<br><span class="small"><b>scostamento rilevato</b></span>' : ''}${c.contradiction ? '<br><span class="chip crit">dichiarato attuato, ma la scansione mostra uno scostamento</span>' : ''}</td><td class="small">${basisText || '—'}</td><td class="small">${byNorm.map(nid => `<b class="nowrap">${esc(normName(nid))}</b> ${esc(c.refs.filter(m => m.norm === nid && inScope(nid, m.ref)).map(m => m.ref).join(', '))}`).join('<br>') || '—'}</td></tr>`;
  };

  // Dashboard: one card per norm, those that do not apply included, with the gaps found on the references in scope.
  const ST_ORDER = ['absent', 'partial', 'not-evaluated', 'not-applicable', 'declared', 'evidence'];
  const ST_BAR: Record<string, string> = { absent: 'crit', partial: 'med', 'not-evaluated': 'none', 'not-applicable': 'na', declared: 'known', evidence: 'ok' };
  const stBar = (rs: { state: string }[]) => `<div class="sbar" role="img" aria-label="${esc(ST_ORDER.filter(s => rs.some(r => r.state === s)).map(s => `${rs.filter(r => r.state === s).length} ${CS_IT[s][0]}`).join(', '))}">${ST_ORDER.map(s => { const k = rs.filter(r => r.state === s).length; return k ? `<span class="${ST_BAR[s]}" style="flex:${k}" title="${k} ${esc(CS_IT[s][0])}"></span>` : ''; }).join('')}</div>`;
  // A gap is a reference that is absent or partial: the scan found a deviation on it, or the person declared it.
  const isGap = (r: { state: string }) => r.state === 'absent' || r.state === 'partial';
  const normCard = (n: NonNullable<typeof cmpl>['norms'][0]) => {
    // A norm that does not apply is read on all its references, to show where one would stand if it did.
    const base = n.applies === 'no' ? n.refs : n.refs.filter(r => r.inScope), scope = base.filter(r => r.state !== 'uncovered'), gaps = scope.filter(isGap), seen = gaps.filter(r => r.deviation);
    const out = base.length - scope.length, notReq = n.refs.length - base.length;
    const title = n.applies === 'no' ? `<b>${esc(n.name)}</b>` : `<a href="#norma-${esc(n.id)}" data-scroll="norma-${esc(n.id)}"><b>${esc(n.name)}</b></a>`;
    return `<div class="ncard"><div class="nhead">${title}${n.applies === 'voluntary' ? '' : n.applies === 'no' ? chip(['Non applicabile', 'info']) : chip(APPLIES_IT[n.applies])}</div>
${n.applies === 'voluntary' ? '' : `<p class="small">${esc(n.reason)}</p>`}
<div class="nbig"><b class="${gaps.length ? 'bad' : ''}">${gaps.length}</b> <span class="small">gap su ${plural(scope.length, 'requisito', 'requisiti')}${n.applies === 'no' ? ', se si applicasse' : ''}</span></div>
${stBar(scope)}<p class="small">${ST_ORDER.filter(s => scope.some(r => r.state === s)).map(s => `${scope.filter(r => r.state === s).length} ${esc(CS_IT[s][0])}`).join(' · ')}${out ? ` · ${out} fuori dal perimetro di ASCESA` : ''}${notReq ? ` · ${notReq} non richiesti nel tuo caso` : ''}</p>
${gaps.length ? `<p class="small">${!seen.length ? 'Tutti dichiarati da te.' : seen.length === gaps.length ? 'Rilevati dalla scansione:' : `${seen.length} dalla scansione (qui sotto), ${plural(gaps.length - seen.length, 'dichiarato', 'dichiarati')} da te.`}</p>` : ''}${seen.length ? `<p class="ntags">${seen.map(r => `<span class="ntag" title="${esc(r.title)}">${esc(r.ref)}</span>`).join('')}</p>` : ''}</div>`;
  };
  const squares = (n: NonNullable<typeof cmpl>['norms'][0]) => {
    const scope = n.refs.filter(r => r.inScope), areas = [...new Set(scope.map(r => r.area ?? ''))];
    return `<div class="sqgrid">${areas.map(ar => { const rs = scope.filter(r => (r.area ?? '') === ar);
      return `<div class="sqrow"><span class="small"><b>${esc(ar || 'Riferimenti')}</b></span><span class="sqs">${rs.map(r => `<i class="${ST_BAR[r.state] ?? 'none'}${r.deviation ? ' dev' : ''}" title="${esc(r.ref)} ${esc(r.title)}: ${esc(CS_IT[r.state][0])}${r.deviation ? ', scostamento rilevato' : ''}"></i>`).join('')}</span></div>`; }).join('')}</div>
<p class="legend sqleg">${ST_ORDER.map(s => `<span><i class="${ST_BAR[s]}"></i>${esc(CS_IT[s][0])}</span>`).join('')}<span><i class="none dev"></i>scostamento rilevato</span></p>`;
  };
  const normSection = (n: NonNullable<typeof cmpl>['norms'][0]) => {
    const scope = n.refs.filter(r => r.inScope), touched = scope.filter(r => r.deviation);
    const areas = [...new Set(scope.map(r => r.area ?? ''))];
    const gap = n.gap ? `<div class="nodev"><h3>${n.gap === 'full' ? 'Gap analysis' : 'Gap analysis mirata'} ${esc(n.name)}</h3><p class="small">${n.gap === 'full' ? 'Tutti i controlli dell’Allegato A e le clausole 4-10.' : 'Valutati solo i controlli con un innesco nella scansione o una risposta. Per la gap analysis completa compila il livello Esteso del questionario.'} Copertura: ${scope.filter(r => ['evidence', 'declared', 'partial', 'absent'].includes(r.state)).length} riferimenti valutati su ${scope.length}.</p>
${areas.map(ar => `<details class="plain"${scope.some(r => (r.area ?? '') === ar && r.deviation) ? ' open' : ''}><summary>${esc(ar || 'Riferimenti')} · ${scope.filter(r => (r.area ?? '') === ar && ['evidence', 'declared', 'partial', 'absent'].includes(r.state)).length} su ${scope.filter(r => (r.area ?? '') === ar).length} valutati</summary><table class="scale"><tbody>${scope.filter(r => (r.area ?? '') === ar).map(r => `<tr><td><b>${esc(r.ref)}</b> ${esc(r.title)}</td><td>${chip(CS_IT[r.state])}${r.deviation ? ' <span class="small"><b>scostamento rilevato</b></span>' : ''}</td><td class="small">${r.controls.map(id => goto('ctl-' + id, esc(id))).join(', ') || '—'}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>` : '';
    return `<section class="fwsec${touched.length ? '' : ' nodev'}" id="norma-${n.id}"><h2>${esc(n.name)}</h2>
${n.applies === 'voluntary' ? '' : `<p class="small">${chip(APPLIES_IT[n.applies])} ${esc(n.reason)}</p>`}
${squares(n)}
${touched.length ? `<h3>Riferimenti con scostamento</h3><ul class="outcomes">${touched.map(r => `<li><b>${esc(r.ref)}</b> ${esc(r.title)}: <b>scostamento rilevato</b> <span class="small">(${r.controls.filter(id => cmpl!.controls.find(c => c.id === id)?.deviation).map(id => goto('ctl-' + id, esc(id))).join(', ')})</span></li>`).join('')}</ul>` : '<p class="small">Nessuno scostamento rilevato sui controlli valutati.</p>'}
${gap || `<details class="plain nodev"><summary>Tutti i riferimenti mappati (${scope.length})</summary><table class="scale"><tbody>${scope.map(r => `<tr><td><b>${esc(r.ref)}</b> ${esc(r.title)}</td><td>${chip(CS_IT[r.state])}</td><td class="small">${r.controls.map(id => goto('ctl-' + id, esc(id))).join(', ')}</td></tr>`).join('')}</tbody></table></details>`}
</section>`;
  };
  // Filter (first real use): by default only the deviations; "everything" adds what was not evaluated or does not apply.
  const devs = cmpl ? cmpl.controls.filter(c => c.deviation).length : 0;
  const asiCauses = (id: string) => C.filter(c => (rules.rules.find(r => r.id === c.rule)?.refs ?? []).includes('OWASP ' + id));
  const asiMax = Math.max(1, ...Object.keys(OWASP_ASI).map(id => asiCauses(id).length));
  // Basis of each category: the rules that cover it, evaluated in this scan from the configuration, experimental, or none.
  const asiRules = (id: string) => rules.rules.filter(r => (r.refs ?? []).includes('OWASP ' + id));
  const notEval = new Set(res.not_evaluated.map(x => x.rule));
  const asiBasis = (id: string) => { const rs = asiRules(id), ev = rs.filter(r => !notEval.has(r.id));
    const stable = ev.filter(r => r.status !== 'experimental'), exp = ev.filter(r => r.status === 'experimental');
    return { rs, stable, exp, kind: stable.length ? 'detected' : exp.length ? 'experimental' : 'none' as const }; };
  const asiBasisLine = (id: string) => { const b = asiBasis(id);
    if (b.kind === 'none') return `<span class="small"><span class="chip med">non coperta</span> ${esc(OWASP_UNCOVERED[id] ?? (b.rs.length ? 'Le regole di questa categoria non sono valutate in questa versione.' : 'Nessuna regola di ASCESA la controlla.'))}</span>`;
    return `<span class="small"><span class="chip ${b.kind === 'detected' ? 'observed' : 'deduced'}">${b.kind === 'detected' ? 'controllata dalla configurazione' : 'solo regole sperimentali'}</span> regole ${esc([...b.stable, ...b.exp].map(r => r.id + (r.status === 'experimental' ? ' (sperimentale)' : '')).join(', '))}${(() => { const cs = asiCauses(id), wc = cs.filter(c => c.worst_case).length, dc = cs.filter(c => c.basis === 'declared').length;
    return [wc ? ` · ${plural(wc, 'causa dedotta', 'cause dedotte')} da un componente sconosciuto` : '', dc ? ` · ${plural(dc, 'causa', 'cause')} solo dalle tue risposte` : ''].join(''); })()}</span>`; };
  const owasp = `<section id="owasp"><h2>OWASP Top 10 for Agentic Applications</h2><p class="small">Le dieci categorie e le cause da correggere che toccano ciascuna; una causa conta una volta per ogni categoria. Sotto ogni categoria, su cosa poggia: le regole che la controllano dalla configurazione, solo regole sperimentali, oppure nessuna, e allora “nessuna causa” non vuol dire che il rischio manca. Clicca una categoria per vedere le sue cause.</p>
<div class="asis">${Object.keys(OWASP_ASI).map(id => { const cs = asiCauses(id), n = cs.length;
    return `<div class="asi${n ? '' : ' zero'}"><span>${n ? `<button type="button" class="linkbtn" data-asi="${esc(id)}" aria-expanded="false" aria-controls="asi-${esc(id)}"><b>OWASP ${esc(id)}</b></button>` : `<b>OWASP ${esc(id)}</b>`}</span><span>${esc(OWASP_ASI[id][0])}<br><span class="small">${esc(OWASP_ASI[id][1])}</span><br>${asiBasisLine(id)}</span>
<span class="asibar">${n ? SEV.map(s => { const k = cs.filter(c => c.severity === s).length; return k ? `<i class="${SEV_CLASS[s]}" style="flex:${k}" title="${k} ${esc(SEV_IT[s].toLowerCase())}"></i>` : ''; }).join('') + `<i class="rest" style="flex:${asiMax - n}"></i>` : `<span class="small">${asiBasis(id).kind === 'none' ? 'non controllata' : 'nessuna causa trovata'}</span>`}</span><b class="asin">${n}</b></div>
${n ? `<div id="asi-${esc(id)}" class="asilist" hidden><ul class="small">${cs.map(c => `<li><span class="sev ${SEV_CLASS[c.severity]}">${SEV_IT[c.severity]}</span> ${goto('causa-' + c.id, esc(causeTitle(c.id)))}</li>`).join('')}</ul></div>` : ''}`; }).join('')}</div></section>`;
  return !cmpl ? '' : `
<div class="card amber"><p><b>Solo a titolo informativo.</b> È un self-assessment: indica dove guardare, non è una verifica di conformità né un parere legale. Per una valutazione ufficiale serve un auditor.</p><p>I controlli comuni sono valutati una volta e collegati alle norme. Un controllo è “attuato” solo con una prova nella configurazione; un rilievo su un controllo è uno <b>scostamento rilevato</b>. I rilievi che non contano nel livello, cioè quelli di regole sperimentali e quelli dovuti solo a un componente sconosciuto, sono da verificare e non sono scostamenti.</p></div>
<div class="pick cfilter" role="group" aria-label="Cosa mostrare"><span class="small">Mostra:</span><button type="button" data-cmpl="dev">Solo gli scostamenti (${devs})</button><button type="button" data-cmpl="all">Tutto, anche i controlli non valutati e le norme che non si applicano</button></div>
${devs ? '' : '<p class="note devonly">Nessuno scostamento rilevato sui controlli valutati. Scegli “Tutto” per vedere anche ciò che non è stato valutato o non si applica.</p>'}

${cmpl.norms.some(x => x.applies === 'unknown') ? '<p class="note">Senza le risposte sul contesto alcune norme restano “da determinare”. <a href="#questionario" data-goto="questionario">Rispondi al questionario</a>.</p>' : ''}
<div class="kpis">${stat(String(cmpl.norms.length), 'norme analizzate', `${cmpl.norms.filter(n => n.applies !== 'no').length} si applicano, ${cmpl.norms.filter(n => n.applies === 'no').length} non applicabili e mostrate comunque`)}${stat(`${cmpl.controls.filter(c => ['evidence', 'declared', 'partial', 'absent'].includes(c.state)).length}<small> su ${cmpl.controls.filter(c => c.state !== 'not-applicable').length}</small>`, 'controlli comuni valutati', 'gli altri si valutano solo per dichiarazione o non hanno inneschi')}${stat(String(devs), devs === 1 ? 'controllo con scostamento' : 'controlli con scostamento', esc(cmpl.controls.filter(c => c.deviation).map(c => c.id).join(', ')), devs ? 'crit' : '')}${stat(`${Object.keys(OWASP_ASI).filter(id => asiCauses(id).length).length}<small> su 10</small>`, 'categorie OWASP Agentic toccate', plural(new Set(Object.keys(OWASP_ASI).flatMap(id => asiCauses(id).map(c => c.id))).size, 'causa', 'cause'))}</div>
<section id="norme-schede"><h2>Norme</h2><p class="small">${esc(SCOPE_NORMS)}</p><p class="small">Gap: riferimenti della norma assenti o parziali, perché la scansione ha rilevato uno scostamento o perché lo hai dichiarato tu. Le norme che non si applicano al tuo contesto sono mostrate comunque, per sapere dove saresti.</p><div class="ncards">${cmpl.norms.map(normCard).join('')}</div></section>
${owasp}
<section id="controlli-comuni"><h2>Controlli comuni</h2><p class="small">Valutati ${cmpl.controls.filter(c => ['evidence', 'declared', 'partial', 'absent'].includes(c.state)).length} controlli su ${cmpl.controls.filter(c => c.state !== 'not-applicable').length} applicabili; ${cmpl.controls.filter(c => c.deviation).length} con scostamento rilevato.</p>
<div class="tablewrap"><table class="ctab"><thead><tr><th>Controllo</th><th>Stato</th><th>Su cosa si basa</th><th>Norme toccate</th></tr></thead><tbody>${cmpl.controls.map(ctlRow).join('')}</tbody></table></div></section>
${cmpl.norms.filter(n => n.applies !== 'no').map(normSection).join('')}`;
}
