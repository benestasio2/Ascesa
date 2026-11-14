/* Questionnaire tab: optional questions generated from what the scan found, only about what the machine
   cannot show. Each input carries the path of its answer (data-k, a JSON array); questionnaire.js reads them. */
import type { CalQuestion } from '../engine/analysis.ts';
import type { Answers } from '../engine/answers.ts';
import type { Result } from '../engine/engine.ts';
import type { Snapshot } from '../engine/types.ts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const TRI: [string, string][] = [['yes', 'Sì'], ['no', 'No'], ['unknown', 'Non so']];

export function questionnaire(snap: Snapshot, res: Result, a: Answers = { version: 1 }, cal: CalQuestion[] = []): string {
  let n = 0;
  const get = (k: string[]): unknown => k.reduce<unknown>((o, x) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[x] : undefined), a);
  const radio = (k: string[], opts: [string, string][]) => {
    n++;
    const cur = get(k), name = `q${n}`;
    return `<div class="opts">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${esc(v)}" data-k="${esc(JSON.stringify(k))}"${cur === v ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>`;
  };
  const multi = (k: string[], opts: [string, string][]) => {
    n++;
    const cur = (get(k) as string[] | undefined) ?? [];
    return `<div class="opts">${opts.map(([v, l]) => `<label><input type="checkbox" value="${esc(v)}" data-k="${esc(JSON.stringify(k))}" data-multi="1"${cur.includes(v) ? ' checked' : ''}> ${esc(l)}</label>`).join('')}</div>`;
  };
  const q = (text: string, help: string, input: string) => `<div class="q"><p class="qt">${esc(text)}</p>${help ? `<p class="small">${esc(help)}</p>` : ''}${input}</div>`;

  const ctx = [
    q('Per cosa usi questi agenti?', 'Decide se GDPR e AI Act si applicano.', radio(['context', 'use'], [['personal', 'Solo per me, fuori dal lavoro'], ['organisation', 'Per lavoro o per un’organizzazione']])),
    q('Gli agenti trattano dati personali di altre persone?', 'Clienti, colleghi, familiari: nomi, email, documenti che li riguardano.', radio(['context', 'personal_data'], TRI)),
    q('Gli agenti possono raggiungere dati di carte di pagamento?', 'Numeri di carta, anche in file o email.', radio(['context', 'card_data'], TRI)),
    q('Gli agenti aiutano a decidere su persone in ambiti sensibili?', 'Lavoro e selezione, credito, assicurazioni, istruzione, sanità, servizi pubblici (AI Act, Allegato III).', radio(['context', 'high_risk_area'], TRI)),
  ];

  // Stores that hold instructions or are synced elsewhere: who else writes them cannot be seen from the machine.
  const instr = new Set(res.agents.flatMap(x => x.instruction_stores));
  const stores = (snap.stores ?? []).filter(s => instr.has(s.id) || (s.remotes?.length ?? 0) > 0);
  const storeQs = stores.map(s => `<fieldset><legend>${esc(s.label ?? s.location)} <span class="small">${esc(s.location)}${s.remotes?.length ? ' · sincronizzato con ' + esc(s.remotes.join(', ')) : ''}</span></legend>
${s.remotes?.length ? q('Il repository è pubblico o privato?', 'Lo prendiamo come dichiarato: verificalo nelle impostazioni del servizio.', radio(['stores', s.location, 'visibility'], [['public', 'Pubblico'], ['private', 'Privato'], ['unknown', 'Non so']])) : ''}
${q('Chi altro ci scrive, oltre agli agenti di questo PC?', instr.has(s.id) ? 'Qui ci sono istruzioni di agenti: chi ci scrive può cambiare cosa fanno.' : '', multi(['stores', s.location, 'other_writers'], [['none', 'Nessun altro'], ['people', 'Altre persone'], ['cloud', 'Routine o automazioni nel cloud'], ['unknown', 'Non so']]))}</fieldset>`);

  // Agents whose tools are not visible from the machine.
  const cloud = res.agents.filter(x => x.runs_on.some(r => r !== 'local'));
  const allStores = (snap.stores ?? []).map(s => [s.location, s.label ?? s.location] as [string, string]);
  const agentQs = cloud.map(x => `<fieldset><legend>${esc(x.name)} <span class="small">${esc(x.runs_on.filter(r => r !== 'local').map(r => (r === 'cloud-routine' ? 'routine cloud' : 'skill nella chat web')).join(', '))}</span></legend>
${q('Da dove legge contenuti non fidati, cioè scritti da altri?', 'Segna quelle che conosci; se potrebbero essercene altre, segna anche l’ultima voce.', multi(['agents', x.name, 'sources'], [['web', 'Pagine web'], ['email', 'Email'], ['files', 'File o documenti condivisi'], ['other', 'Altro'], ['none', 'Nessuna'], ['unknown', 'Potrebbe leggerne altre che non conosco']]))}
${allStores.length ? q('In quali di questi spazi scrive?', '', multi(['agents', x.name, 'writes'], allStores)) : ''}</fieldset>`);

  const traces = snap.clients.flatMap(c => (c.account_connectors ?? []).map(k => k.name));
  const connQs = [...new Set(traces)].map(name => q(`${name}: è ancora collegato?`, 'Sul PC c’è solo la traccia di un collegamento passato.', radio(['connectors', name], TRI)));
  const possQs = res.possible_agents.map(p => q(`${p.name}: è un agente?`, p.path, radio(['agents', p.name, 'is_agent'], [['yes', 'Sì'], ['no', 'No']])));

  // Calibration (M1): the scan knows these answers; they measure what the user knows, so they come first.
  const calQs = cal.map(c => q(c.text, `${c.help} Le voci non segnate valgono come “no”; se non sei sicuro, scegli “Non so”.`, multi(['calibration', c.id], [...c.options, ['none', 'Nessuna'], ['unknown', 'Non so']])));
  // Kinds of data in each space (M6): they weigh the impact of the findings and scope the GDPR.
  const DATA: [string, string][] = [['personal', 'Miei dati personali'], ['third', 'Dati personali di altre persone'], ['economic', 'Dati economici'], ['credentials', 'Credenziali'], ['none', 'Nessun dato sensibile'], ['unknown', 'Non so']];
  const dataQs = (snap.stores ?? []).map(s => q(`${s.label ?? s.location}: che dati contiene?`, s.location, multi(['stores', s.location, 'data'], DATA)));
  const block = (title: string, lead: string, qs: string[]) => (qs.length ? `<section><h2>${esc(title)}</h2><p class="small">${esc(lead)}</p>${qs.join('')}</section>` : '');
  return `
<div class="disclaimer">
  <p><b>Compila il questionario prima di guardare i risultati.</b> Una parte del report misura quanto conosci i tuoi agenti: se rispondi dopo aver visto i risultati, la misura non vale più. Le domande chiedono solo ciò che dal computer non si vede.</p>
  <p class="small">Facoltativo. <button class="linkbtn" type="button" id="qskip">Salta e vai al report</button></p>
</div>
<div class="qbar"><span id="qcount" data-total="${n}"></span><button class="btn" type="button" id="qsave">Scarica le risposte</button><button class="btn" type="button" id="qclear">Cancella le risposte</button></div>
<p class="small">Le risposte non vengono salvate da nessuna parte: per riusarle, scaricale come <b>answers.json</b> nella cartella del report.</p>
<form id="qform">
${block('Quanto conosci i tuoi agenti', 'Rispondi a memoria, senza controllare: la scansione conosce già le risposte e il report misura quanto quello che sai coincide con quello che vede. Una risposta sicura ma sbagliata pesa più di un “Non so”.', calQs)}
${block('Contesto', 'Serve alla scheda Compliance.', ctx)}
${block('Dati negli spazi', 'Pesa l’impatto dei rilievi e lega il GDPR ai singoli spazi.', dataQs)}
${block('Spazi con istruzioni o sincronizzati', 'Chi altro scrive dove gli agenti prendono istruzioni.', storeQs)}
${block('Agenti nel cloud', 'Quello che fanno le routine e le skill online non è nei file del PC.', agentQs)}
${block('Connettori degli account', 'Collegamenti visti solo come traccia.', connQs)}
${block('Possibili agenti', 'Trovati con un solo segnale.', possQs)}
</form>
<p><button class="btn primary" type="button" id="qdone">Vai al report</button></p>`;
}
