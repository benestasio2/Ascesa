/* Questionnaire tab (Tappa 3): the questions the scan generated, in order: gates, knowledge block, targeted, extended.
   Each question says why it is asked (the trigger found) and what it changes. "Non so" is always there. The knowledge
   block comes before the targeted questions, which reveal the findings, and is locked once the user moves on.
   Each input carries the path of its answer (data-k, a JSON array); questionnaire.js reads them. */
import type { Answers } from '../engine/answers.ts';
import type { Question, Questionnaire } from '../engine/questions.ts';
import { esc } from './glossary.ts';

const TRI: [string, string][] = [['yes', 'Sì'], ['no', 'No'], ['unknown', 'Non so']];
const NORM_IT: Record<string, string> = { gdpr: 'GDPR', aiact: 'AI Act', dora: 'DORA', nis2: 'NIS2', pci: 'PCI DSS' };
const LEVEL_IT: Record<string, string> = { base: 'Base', targeted: 'Mirato', extended: 'Esteso' };

export function questionnaire(a: Answers = { version: 2 }, qn?: Questionnaire, stale?: boolean): string {
  if (!qn) return '<p>Questionario non disponibile.</p>';
  let n = 0;
  const get = (k: string[]): unknown => k.reduce<unknown>((o, x) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[x] : undefined), a);
  const locked = !!a.meta?.locked;
  const dis = (q: Question) => (locked && q.level === 'knowledge' ? ' disabled' : '');
  const radio = (q: Question, k: string[], opts: [string, string][]) => {
    n++;
    const cur = get(k), name = `q${n}`;
    // Version 1 knowledge answers are lists: shown as the per-item answer they mean.
    const v1 = q.level === 'knowledge' ? get(k.slice(0, 2)) : undefined;
    const curV = Array.isArray(v1) ? (v1.includes('unknown') ? 'unknown' : v1.includes(k[2]) ? 'yes' : 'no') : cur;
    return `<span class="opts">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${esc(v)}" data-k="${esc(JSON.stringify(k))}"${curV === v ? ' checked' : ''}${dis(q)}> ${esc(l)}</label>`).join('')}</span>`;
  };
  const multi = (q: Question) => {
    const cur = (get(q.key) as string[] | undefined) ?? [];
    return `<div class="opts">${(q.options ?? []).map(([v, l]) => `<label><input type="checkbox" value="${esc(v)}" data-k="${esc(JSON.stringify(q.key))}" data-multi="1"${cur.includes(v) ? ' checked' : ''}${dis(q)}> ${esc(l)}</label>`).join('')}</div>`;
  };
  const text = (k: string[], label: string) => `<input type="text" class="qtext" data-k="${esc(JSON.stringify(k))}" data-text="1" value="${esc(get(k) ?? '')}" aria-label="${esc(label)}" placeholder="Nome e ruolo">`;
  const input = (q: Question) => {
    if (q.input === 'multi') return multi(q);
    if (q.input === 'matrix-tri') return `<table class="qmatrix"><tbody>${(q.rows ?? []).map(([id, l]) => `<tr><td>${esc(l)}</td><td>${radio(q, [...q.key, id], TRI)}</td></tr>`).join('')}</tbody></table>`;
    if (q.input === 'matrix-text') return `<table class="qmatrix"><tbody>${(q.rows ?? []).map(([id, l]) => `<tr><td>${esc(l)}</td><td>${text([...q.key, id], l)}</td></tr>`).join('')}</tbody></table>`;
    return `<div>${radio(q, q.key, q.options ?? TRI)}</div>`;
  };
  // The level a question belongs to: context and knowledge are Base.
  const lvOf = (q: Question) => (q.level === 'targeted' || q.level === 'extended' ? q.level : 'base');
  const one = (q: Question) => `<div class="q" data-level="${q.level}" data-q="${esc(q.id)}"><span class="qlv lv-${lvOf(q)}">${LEVEL_IT[lvOf(q)]}</span><p class="qt">${esc(q.text)}</p><p class="small qwhy">${esc(q.why)}${q.effect ? ` <span class="qeffect">${esc(q.effect)}</span>` : ''}</p>${input(q)}</div>`;
  const by = (l: string) => qn.questions.filter(q => q.level === l);
  const areas = [...new Set(by('extended').map(q => q.area ?? 'Altre domande'))];
  const sz = qn.size;
  const level = a.meta?.level ?? 'targeted';
  return `
<div class="disclaimer">
  <p><b>Compila il questionario prima di guardare i risultati.</b> Ogni domanda nasce da qualcosa che la scansione ha trovato nel tuo ambiente e dice perché viene posta. “Non so” è sempre una risposta valida.</p>
  <p class="small">Il blocco “Quanto conosci i tuoi agenti” misura quanto il sistema è documentato e seguito, non la persona che risponde: “Non so” non toglie mai punti. Una conoscenza alta non dice che esistono politiche o procedure: quelle sono valutate a parte.</p>
  <p class="small">Facoltativo. <button class="linkbtn" type="button" id="qskip">Salta e vai al report</button></p>
</div>
${stale ? '<p class="note">Le risposte salvate sono più vecchie della soglia di riuso: non sono state applicate. Rispondi di nuovo.</p>' : ''}
<div class="qlevels" role="radiogroup" aria-label="Livello del questionario">${(['base', 'targeted', 'extended'] as const).map(l => `<label><input type="radio" name="qlevel" value="${l}" data-level-pick="1"${level === l ? ' checked' : ''}> <b>${LEVEL_IT[l]}</b> <span class="small">${sz[l].questions} domande</span></label>`).join('')}</div>
<p class="small">Base: contesto e conoscenza. Mirato (consigliato): in più, al massimo le domande più rilevanti per i rischi trovati. Esteso: tutto il resto, per aree, saltabile a blocchi. Il report resta valido a qualunque punto ti fermi.</p>
<div class="qprog">${(['base', 'targeted', 'extended'] as const).map(l => `<div class="stat" data-qp="${l}"><span class="lbl">${({ base: 'Domande di base', targeted: 'Domande mirate', extended: 'Domande estese' })[l]}</span><span class="v"><b>0</b><small> su ${qn.questions.filter(q => lvOf(q) === l).length}</small></span><span class="sevtrack"><i style="width:0%"></i></span></div>`).join('')}</div>
<div class="qbar"><span id="qcount" data-total="${n}"></span><button class="btn" type="button" id="qsave">Scarica le risposte</button><button class="btn" type="button" id="qclear">Cancella le risposte</button></div>
<p class="small">Chi risponde: ${text(['meta', 'responder'], 'Chi risponde')} Le risposte non vengono salvate da nessuna parte: per riusarle, scarica <b>answers.json</b> e rilancia la scansione, che lo prende dalla cartella dei download e lo copia in <code>ascesa-report</code>.</p><p class="small" id="qsaved" hidden></p>
<form id="qform" data-locked="${locked ? '1' : ''}">
<section class="qstep" data-step="gate"><h2>1. Contesto</h2><p class="small">Poche domande che decidono quali norme entrano nel report${qn.norms_off.length ? `: ora sono escluse ${esc(qn.norms_off.map(n => NORM_IT[n] ?? n).join(', '))}` : ''}.</p>${by('gate').map(one).join('')}</section>
<section class="qstep" data-step="knowledge"><h2>2. Quanto conosci i tuoi agenti</h2><p class="small">Rispondi a memoria, voce per voce, senza controllare: la scansione conosce già le risposte. Le voci lasciate vuote non entrano nel calcolo.${locked ? ' <b>Risposte bloccate:</b> sono state date prima di vedere le domande mirate.' : ''}</p>${by('knowledge').map(one).join('')}
${locked ? '' : '<p><button class="btn primary" type="button" id="qlock">Ho finito questo blocco: blocca le risposte e vai avanti</button></p>'}</section>
<section class="qstep" data-step="targeted"${locked ? '' : ' hidden'}><h2>3. Domande mirate</h2><p class="small">Nate dai rilievi, dagli elementi incerti e dagli spazi trovati, ordinate per rischio.</p>${by('targeted').map(one).join('') || '<p class="small">Nessuna domanda mirata: la scansione non ha trovato motivi per farne.</p>'}</section>
<section class="qstep" data-step="extended"${locked && level === 'extended' ? '' : ' hidden'}><h2>4. Domande estese</h2><p class="small">Facoltative, per area: puoi saltare un blocco intero.</p>${areas.map(ar => `<details class="plain"><summary>${esc(ar)} (${by('extended').filter(q => (q.area ?? 'Altre domande') === ar).length})</summary>${by('extended').filter(q => (q.area ?? 'Altre domande') === ar).map(one).join('')}</details>`).join('')}</section>
</form>
<p><button class="btn primary" type="button" id="qdone">Vai al report</button></p>`;
}
