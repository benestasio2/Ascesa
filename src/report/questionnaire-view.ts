/* Questionnaire tab (Tappa 3): the questions the scan generated, in order: gates, knowledge block, targeted, extended.
   Each question says why it is asked (the trigger found) and what it changes. "Non so" is always there. The knowledge
   block comes before the targeted questions, which reveal the findings, and is locked once the user moves on.
   Each input carries the path of its answer (data-k, a JSON array); questionnaire.js reads them. */
import type { Answers } from '../engine/answers.ts';
import type { Question, Questionnaire } from '../engine/questions.ts';
import { L, words } from '../engine/lang.ts';
import { esc } from './glossary.ts';

const TRI = words<[string, string][]>([['yes', 'Sì'], ['no', 'No'], ['unknown', 'Non so']], [['yes', 'Yes'], ['no', 'No'], ['unknown', 'I don’t know']]);
const NORM_IT: Record<string, string> = { gdpr: 'GDPR', aiact: 'AI Act', dora: 'DORA', nis2: 'NIS2', pci: 'PCI DSS' };
const LEVEL_IT = words<Record<string, string>>({ base: 'Base', targeted: 'Mirato', extended: 'Esteso' }, { base: 'Base', targeted: 'Targeted', extended: 'Extended' });

export function questionnaire(a: Answers = { version: 2 }, qn?: Questionnaire, stale?: boolean): string {
  if (!qn) return L('<p>Questionario non disponibile.</p>', '<p>Questionnaire not available.</p>');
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
  const text = (k: string[], label: string) => `<input type="text" class="qtext" data-k="${esc(JSON.stringify(k))}" data-text="1" value="${esc(get(k) ?? '')}" aria-label="${esc(label)}" ${L('placeholder="Nome e ruolo"', 'placeholder="Name and role"')}>`;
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
  const areaOf = (q: Question) => q.area ?? L('Altre domande', 'Other questions');
  const areas = [...new Set(by('extended').map(areaOf))];
  const sz = qn.size;
  // The extended level is there only when it has something to ask.
  const levels = (['base', 'targeted', 'extended'] as const).filter(l => l !== 'extended' || by('extended').length), chosen = a.meta?.level ?? 'targeted', level = chosen === 'extended' && !by('extended').length ? 'targeted' : chosen;
  return `
<div class="disclaimer">
  ${L('<p><b>Compila il questionario prima di guardare i risultati.</b> Ogni domanda nasce da qualcosa che la scansione ha trovato nel tuo ambiente e dice perché viene posta. “Non so” è sempre una risposta valida.</p>', '<p><b>Fill in the questionnaire before you look at the results.</b> Every question comes from something the scan found in your environment and says why it is asked. “I don’t know” is always a valid answer.</p>')}
  ${L('<p class="small">Il blocco “Quanto conosci i tuoi agenti” misura quanto il sistema è documentato e seguito, non la persona che risponde: “Non so” non toglie mai punti. Una conoscenza alta non dice che esistono politiche o procedure: quelle sono valutate a parte.</p>', '<p class="small">The block “How well you know your agents” measures how well the system is documented and followed, not the person who answers: “I don’t know” never takes points away. High knowledge does not mean that policies or procedures exist: those are assessed separately.</p>')}
  ${L('<p class="small">Facoltativo. <button class="linkbtn" type="button" id="qskip">Salta e vai al report</button></p>', '<p class="small">Optional. <button class="linkbtn" type="button" id="qskip">Skip it and go to the report</button></p>')}
</div>
${stale ? L('<p class="note">Le risposte salvate sono più vecchie della soglia di riuso: non sono state applicate. Rispondi di nuovo.</p>', '<p class="note">The saved answers are older than the limit for using them again: they were not applied. Please answer again.</p>') : ''}
<div class="qlevels" role="radiogroup" ${L('aria-label="Livello del questionario"', 'aria-label="Level of the questionnaire"')}>${levels.map(l => `<label><input type="radio" name="qlevel" value="${l}" data-level-pick="1"${level === l ? ' checked' : ''}> <b>${LEVEL_IT[l]}</b> <span class="small">${L(`${sz[l].questions} domande`, `${sz[l].questions} questions`)}</span></label>`).join('')}</div>
<p class="small">${L('Base: contesto e conoscenza. Mirato (consigliato): in più, al massimo le domande più rilevanti per i rischi trovati.', 'Base: context and knowledge. Targeted (suggested): in addition, at most the questions that matter most for the risks found.')}${levels.length > 2 ? L(' Esteso: tutto il resto, per aree, saltabile a blocchi.', ' Extended: everything else, by area, and you can skip whole blocks.') : ''}${L(' Il report resta valido a qualunque punto ti fermi.', ' The report stays valid wherever you stop.')}</p>
<div class="qprog">${levels.map(l => `<div class="stat" data-qp="${l}"><span class="lbl">${L({ base: 'Domande di base', targeted: 'Domande mirate', extended: 'Domande estese' }, { base: 'Base questions', targeted: 'Targeted questions', extended: 'Extended questions' })[l]}</span><span class="v"><b>0</b>${L(`<small> su ${qn.questions.filter(q => lvOf(q) === l).length}</small>`, `<small> of ${qn.questions.filter(q => lvOf(q) === l).length}</small>`)}</span><span class="sevtrack"><i style="width:0%"></i></span></div>`).join('')}</div>
<div class="qbar"><span id="qcount" data-total="${n}"></span><button class="btn" type="button" ${L('id="qsave">Scarica le risposte</button><button class="btn" type="button" id="qclear">Cancella le risposte</button>', 'id="qsave">Download the answers</button><button class="btn" type="button" id="qclear">Clear the answers</button>')}</div>
${L(`<p class="small">Chi risponde: ${text(['meta', 'responder'], 'Chi risponde')} Le risposte non vengono salvate da nessuna parte: per riusarle, scarica <b>answers.json</b> e rilancia la scansione, che lo prende dalla cartella dei download e lo copia in <code>ascesa-report</code>.</p>`, `<p class="small">Who answers: ${text(['meta', 'responder'], 'Who answers')} The answers are not saved anywhere: to use them again, download <b>answers.json</b> and run the scan again, which takes it from the folder of your downloads and copies it into <code>ascesa-report</code>.</p>`)}<p class="small" id="qsaved" hidden></p>
<form id="qform" data-locked="${locked ? '1' : ''}">
<section class="qstep" data-step="gate">${L('<h2>1. Contesto</h2>', '<h2>1. Context</h2>')}${qn.profile === 'organisation' ? L(`<p class="small">Poche domande che decidono quali norme entrano nel report${qn.norms_off.length ? `: ora sono escluse ${esc(qn.norms_off.map(n => NORM_IT[n] ?? n).join(', '))}` : ''}.</p>`, `<p class="small">A few questions that decide which norms enter the report${qn.norms_off.length ? `: now ${esc(qn.norms_off.map(n => NORM_IT[n] ?? n).join(', '))} are left out` : ''}.</p>`) : L('<p class="small">Due domande che decidono cosa mostra il report e quali rischi vanno trattati.</p>', '<p class="small">Two questions that decide what the report shows and which risks have to be treated.</p>')}${by('gate').map(one).join('')}</section>
<section class="qstep" data-step="knowledge">${L(`<h2>2. Quanto conosci i tuoi agenti</h2><p class="small">Rispondi a memoria, voce per voce, senza controllare: la scansione conosce già le risposte. Le voci lasciate vuote non entrano nel calcolo.${locked ? ' <b>Risposte bloccate:</b> sono state date prima di vedere le domande mirate.' : ''}</p>`, `<h2>2. How well you know your agents</h2><p class="small">Answer from memory, item by item, without checking: the scan already knows the answers. Items left empty are not counted.${locked ? ' <b>Answers locked:</b> they were given before the targeted questions were shown.' : ''}</p>`)}${by('knowledge').map(one).join('')}
${locked ? '' : `<p><button class="btn primary" type="button" ${L('id="qlock">Ho finito questo blocco: blocca le risposte e vai avanti</button>', 'id="qlock">I have finished this block: lock the answers and go on</button>')}</p>`}</section>
<section class="qstep" data-step="targeted"${locked ? '' : ' hidden'}>${L('<h2>3. Domande mirate</h2><p class="small">Nate dai rilievi, dagli elementi incerti e dagli spazi trovati, ordinate per rischio.</p>', '<h2>3. Targeted questions</h2><p class="small">They come from the findings, the uncertain elements and the spaces found, in order of risk.</p>')}${by('targeted').map(one).join('') || L('<p class="small">Nessuna domanda mirata: la scansione non ha trovato motivi per farne.</p>', '<p class="small">No targeted questions: the scan found no reason to ask any.</p>')}</section>
<section class="qstep" data-step="extended"${locked && level === 'extended' ? '' : ' hidden'}>${L('<h2>4. Domande estese</h2><p class="small">Facoltative, per area: puoi saltare un blocco intero.</p>', '<h2>4. Extended questions</h2><p class="small">Optional, by area: you can skip a whole block.</p>')}${areas.map(ar => `<details class="plain"><summary>${esc(ar)} (${by('extended').filter(q => areaOf(q) === ar).length})</summary>${by('extended').filter(q => areaOf(q) === ar).map(one).join('')}</details>`).join('')}</section>
</form>
<p><button class="btn primary" type="button" ${L('id="qdone">Vai al report</button>', 'id="qdone">Go to the report</button>')}</p>`;
}
