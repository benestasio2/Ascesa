/* Report: one self-contained HTML page, offline (nothing loaded from the network; a CSP forbids it).
   Tabs: Questionario, Sintesi (plain Italian, graphic, for readers outside the field), Grafo (with Play), Inventario,
   Compliance, Dettagli (findings by cause, components, coverage, method and scope).
   Style from the original report mockup (not published); the graph script is src/report/graph.js. */
import type { Finding, Result } from '../engine/engine.ts';
import type { Cap, RuleSet, Severity, Snapshot } from '../engine/types.ts';
import type { Answers } from '../engine/answers.ts';
import type { Analysis, Knowledge, Quadrant } from '../engine/analysis.ts';
import type { Risk } from '../engine/risk.ts';
import type { Contribution } from '../engine/contribution.ts';
import { unknownIn } from '../engine/engine.ts';
import { LEVELS, levelOfScore } from '../engine/risk.ts';
import { CAP, causeAction, dateOf, detailIt, GLOSSARY, GRANTEE_IT, inputKind, LEVEL, NOT_COVERED_IT, OWASP_ASI, OWASP_UNCOVERED, prepA, REMEDY_SAYS, SCALE, SEV_LABEL, SEV_PLURAL, STORE_IT, TOOL_NOTE, groupNotes } from './glossary.ts';
import { basisOf, basisParts, NOT_PROVEN, toConfirm } from './basis.ts';
import { inventory } from './inventory.ts';
import { questionnaire } from './questionnaire-view.ts';
import { gapNote, riskSplit, SCOPE_NORMS, SCOPE_NOT } from './scope.ts';

export const REPORT_VERSION = '0.27.0';
/* Exit channels (2026-12-14), as the graph names them. */
const EXIT_ORDER = ['web', 'message', 'share', 'unknown'];
const EXIT_IT: Record<string, string> = { web: 'Web', message: 'Messaggi a persone', share: 'Condivisione e pubblicazione', unknown: 'canale non noto' };
/* The one disclaimer of the report: in the method and in the footer, never repeated in the tabs. */
const DISCLAIMER = 'ASCESA è un assessment auto-eseguito e basato sulla configurazione: descrive ciò che la configurazione consente, non ciò che è stato osservato. Gli indicatori di compliance sono letture tecniche, non pareri legali.';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const SEV: Severity[] = ['critical', 'high', 'medium', 'low', 'review'];
const SEV_CLASS: Record<Severity, string> = { critical: 'crit', high: 'high', medium: 'med', low: 'info', review: 'info' };
const SEV_IT = SEV_LABEL, LEVEL_IT = LEVEL, CAP_IT = CAP;
const STATUS_IT: Record<string, string> = { found: 'trovato', absent: 'assente', unreadable: 'non leggibile', unparsable: 'non interpretabile', skipped: 'saltato', unsupported: 'non supportato' };
const OS_IT: Record<string, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
const ORIGIN_IT: Record<string, string> = { user: 'te', project: 'un repository', plugin: 'un plugin di terzi', extension: 'un’estensione di terzi', managed: 'l’organizzazione', unknown: 'non si sa' };
const EDGE_IT: Record<string, string> = { reads: 'legge', writes: 'scrive', instructs: 'dà istruzioni', delegates: 'delega il compito', egress: 'invia all’esterno', untrusted: 'legge contenuti non fidati', syncs: 'si sincronizza con (stesso repository remoto)', reaches: 'può leggere la credenziale', 'acts-as': 'agisce come' };
const APPLIES_IT: Record<string, [string, string]> = { yes: ['si applica', 'high'], no: ['non si applica', 'info'], limited: ['obblighi limitati', 'info'], voluntary: ['volontaria', 'info'], unknown: ['da determinare', 'med'] };
const CLIENT_IT: Record<string, string> = { 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Desktop', 'claude-account': 'Account Claude', vscode: 'VS Code', cursor: 'Cursor', cline: 'Cline', windsurf: 'Windsurf', continue: 'Continue', 'gemini-cli': 'Gemini CLI', 'codex-cli': 'Codex CLI', zed: 'Zed', goose: 'Goose', 'lm-studio': 'LM Studio' };
const SIGNAL_IT: Record<string, string> = { collection: 'in una raccolta di agenti', registry: 'in un elenco di agenti', 'routine-mentioned': 'citato come routine', 'skill-mentioned': 'citato come skill', 'skill-package': 'pacchetto di skill', 'role-content': 'descrive un ruolo', 'role-section': 'sezione di ruolo', 'trigger-phrase': 'frase di attivazione' };
/* Configuration keys of the folder grants, by kind of grantee (Claude Desktop). */
const GRANT_KEY: Record<string, string> = { 'remote-session': 'preferences.remoteSessionFolderGrants', routine: 'preferences.routineFolderGrants' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const list = (a: string[]) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]);
const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const uniqS = (a: string[]) => [...new Set(a)];

type Snap = Snapshot & { collected_at?: string; collector?: { version: string }; host: { os: string; os_version?: string };
  coverage: { searched: { source: string; location: string; status: string; detail?: string }[]; not_covered: { area: string; reason: string }[] } };
type Agent = Result['agents'][0];

/* assets.model and assets.bundle are embedded only in the file written to disk; the page calls render again without them. */
export function render(snap: Snap, res: Result, rules: RuleSet,
  assets: { css: string; js: string; bundle?: string; model?: string; redacted?: boolean; ai?: string; contribution?: Contribution; prevTreatment?: Answers['treatment']; integrity?: { snapshot: string; catalog: string; rules: string; advisories: string | null; controls: string; questions: string; answers: string | null; files_read: number } }, answers?: Answers, an?: Analysis): string {
  const rule = (id: string) => rules.rules.find(r => r.id === id)!;
  const t = (id: string) => ({ fix: rule(id).title, ...(rule(id).it ?? { title: rule(id).title, summary: rule(id).summary, remediation: rule(id).remediation }) });
  const clients = new Map(snap.clients.map(c => [c.id, c as typeof c & { config_files?: string[]; sandbox?: { filesystem?: Record<string, string[]> } }]));
  const grants = new Map((snap.grants ?? []).map(g => [`grant:${g.id}`, g]));
  const byId = new Map(res.agents.map(a => [a.id, a]));
  // Readable names (C6): grantees by kind and their original reference, identities and secrets by label, tools by name.
  const names = new Map<string, string>(res.graph.nodes.map(n => [n.id, n.label]));
  for (const [id, g] of grants) names.set(id, g.grantee.kind === 'other' ? 'altri scrittori dichiarati nel questionario' : `${(GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind])[0]} ${g.grantee.ref}`);
  (snap.identities ?? []).forEach(i => names.set(i.id, detailIt(i.label ?? i.kind)));
  (snap.secrets ?? []).forEach(s => names.set(s.id, s.name));
  (snap.mcp_servers ?? []).forEach(m => names.set(m.id, `server MCP ${m.name}`));
  res.agents.forEach(a => a.items.forEach(it => { if (!names.has(it.id)) names.set(it.id, it.name); }));
  const name = (id: string | null) => (id ? names.get(id) ?? id : '—');
  // Product and version of a platform, next to its name (1.8): "Assistente codice · Claude Code 2.0.14".
  const productOf = (clientId: string) => { const c = clients.get(clientId); return c ? `${CLIENT_IT[c.kind] ?? c.kind}${c.version ? ' ' + c.version : ''}` : ''; };
  const productLine = (a: { client: string; parent: string | null }) => (a.parent ? '' : productOf(a.client) || '');
  /* The exit of a path is named by the channels of the component before it (2026-12-14), as the graph draws them. */
  const exitName = (from: string | undefined) => {
    const ex = EXIT_ORDER.filter(x => (byId.get(from ?? '')?.items ?? []).some(it => it.caps.includes('E') && (it.channels ?? ['unknown']).includes(x as never)));
    return ex.length && !(ex.length === 1 && ex[0] === 'unknown') ? list(ex.map(x => (x === 'unknown' ? 'Internet' : EXIT_IT[x]))) : 'Internet';
  };
  const pathNames = (p: string[]) => p.map((x, i) => (x === 'internet' ? exitName(p[i - 1]) : name(x)));
  const pathText = (p: string[]) => pathNames(p).map(x => `<b>${esc(x)}</b>`).join(' → ');
  const at = snap.collected_at ? new Date(snap.collected_at) : null;
  const time = at ? `${at.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC` : '';
  const when = at ? `${at.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })}, ${time}` : 'non registrata';
  const scanOf = at ? `Scansione ${dateOf(at)}, ${time}` : 'Scansione senza data';
  const f = res.findings;
  const worstOf = (id: string) => SEV.find(s => f.some(x => x.agent === id && x.severity === s));
  const known = f.filter(x => x.basis === 'declared').length;
  const withCap = (a: Agent | undefined, c: Cap) => (a ? a.items.filter(i => i.caps.includes(c)).map(i => i.name) : []);
  const storeOf = (id: string) => (snap.stores ?? []).find(s => s.id === id);
  const spaceOf = (x: Finding) => x.rule === 'R6' ? x.evidence[0] : x.rule === 'R9' ? x.path[x.path.length - 1] : x.rule === 'R2' ? x.path.find(p => storeOf(p)) : undefined;
  // Tab holding an element (Tappa 6): findings and checks in Rilievi, controls in Norme, thanks and contribution in Contribuisci (About when there is nothing to send), method and coverage in About.
  const tabOf = (id: string) => id.startsWith('causa-') || id === 'controlli' ? 'rilievi' : id === 'raccomandazioni' || id === 'situazione' ? 'piano' : id.startsWith('ctl-') || id.startsWith('norma-') || id === 'controlli-comuni' ? 'norme'
    : id === 'contribuisci' || (id === 'grazie' && !!assets.contribution) ? 'contribuisci' : id === 'rischio-metodo' ? 'metodo' : id.startsWith('rischio') || id === 'rischi' ? 'rischi' : id === 'conoscenza' || id === 'andamento' ? 'conoscenza' : 'metodo';
  const goto = (id: string, _tab: string, label: string) => `<a href="#${esc(id)}" data-goto="${tabOf(id)}" data-scroll="${esc(id)}">${label}</a>`;

  // ---- Sintesi: one sentence, a severity bar, one tile per agent, three short actions.
  const trif = [...new Set(f.filter(x => x.rule === 'R1' || x.rule === 'R2').map(x => x.agent!))];
  // Taxonomy (B1): platforms run agents and own tools and permissions; agents have instructions of their own.
  const platforms = res.agents.filter(a => !a.parent), subagents = res.agents.filter(a => a.parent);
  const trifP = trif.filter(id => platforms.some(p => p.id === id)), trifA = trif.filter(id => subagents.some(p => p.id === id));
  const headline = !f.length ? 'Nelle configurazioni lette non abbiamo trovato esposizioni.'
    : trif.length ? `${trifP.length ? `${trifP.length} ${trifP.length === 1 ? 'piattaforma' : 'piattaforme'} su ${platforms.length}` : ''}${trifP.length && trifA.length ? ' e ' : ''}${trifA.length ? `${trifA.length} ${trifA.length === 1 ? 'agente' : 'agenti'} su ${subagents.length}` : ''} ${trif.length === 1 ? 'può' : 'possono'} essere ${trif.length === 1 ? (trifP.length ? 'manovrata' : 'manovrato') : trifA.length ? 'manovrati' : 'manovrate'} da contenuti non fidati, come una pagina web o un’email, e inviare all’esterno i tuoi dati. ${subagents.length ? `Su ${platforms.length === 1 ? 'questa piattaforma' : 'queste piattaforme'} ${subagents.length === 1 ? 'gira 1 agente' : `girano ${subagents.length} agenti`}.` : ''}`
    : `${plural(f.length, 'rilievo', 'rilievi')} da sistemare, nessuno con invio all’esterno diretto.`;
  // Counted by cause (B2): one thing to fix is one item, whatever the number of entities it touches.
  const C = res.causes;
  // One rule for level, bar and counts (1.6).
  const OPEN = C;
  const bySev = Object.fromEntries(SEV.map(s => [s, OPEN.filter(c => c.severity === s).length])) as Record<Severity, number>;
  // Low and review are both "info": one segment for the two.
  const shown = SEV.filter(s => bySev[s] && !(s === 'review' && bySev.low));
  const nOf = (s: Severity) => bySev[s] + (s === 'low' ? bySev.review : 0);
  const bar = OPEN.length ? `<div class="sevbar" role="img" aria-label="${esc(shown.map(s => `${nOf(s)} ${SEV_PLURAL[s][nOf(s) === 1 ? 0 : 1]}`).join(', '))}">${shown.map(s => `<span class="${SEV_CLASS[s]}" style="flex:${nOf(s)}"><b>${nOf(s)}</b> ${SEV_PLURAL[s][nOf(s) === 1 ? 0 : 1]}</span>`).join('')}</div>` : '';
  const entities = new Set(OPEN.flatMap(c => c.entities)).size;
  const uncertainC = OPEN.filter(c => c.confidence === 'uncertain').length;
  // Level (D-2): the worst confirmed cause; a worse cause that rests on uncertain elements is shown "to be confirmed".
  // Causes of experimental rules, and those resting only on the worst case of an unknown component, are listed but do not set the level.
  const COUNTED = OPEN.filter(c => !c.experimental && !c.worst_case);
  const worstAll = SEV.find(s => COUNTED.some(c => c.severity === s));
  const worstConf = SEV.find(s => COUNTED.some(c => c.severity === s && c.confidence === 'confirmed'));
  const tentative = !!worstAll && worstAll !== worstConf;
  const levelCause = worstAll ? COUNTED.find(c => c.severity === worstAll && (tentative || c.confidence === 'confirmed'))! : null;
  const levelText = !worstAll ? 'Nessuna esposizione' : LEVEL_IT[worstAll] + (tentative ? ' (da confermare)' : '');
  const levelWhy = levelCause ? `${LEVEL_IT[worstAll!]} perché${tentative ? ', se gli elementi incerti sono veri,' : ''} ${esc(list(levelCause.entities.map(name)) || 'un componente')}: ${esc(lcFirst(t(levelCause.rule).title))}.${tentative ? ` Dipende da elementi incerti; con i soli elementi confermati il livello sarebbe ${worstConf ? esc(LEVEL_IT[worstConf].toLowerCase()) : 'nessuna esposizione'}.` : ''}` : 'Nessuna causa trovata nelle configurazioni lette.';
  // Risks (Tappa 4): the level of the report comes from them (4.5) when the analysis is there.
  const RL_IT: Record<string, string> = { low: 'Basso', medium: 'Medio', high: 'Alto', critical: 'Critico' };
  // Probability and impact in words (Tappa 6): never the numbers of the scale in what the reader sees.
  const PL_IT: Record<number, string> = { 1: 'bassa', 2: 'media', 3: 'alta', 4: 'critica' }, IL_IT: Record<number, string> = { 1: 'basso', 2: 'medio', 3: 'alto', 4: 'critico' };
  const cap1 = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  const RL_CLASS: Record<string, string> = { low: 'info', medium: 'med', high: 'high', critical: 'crit' };
  const riskTitle = (r: Risk) => ({
    leak: `Uscita di dati da ${name(r.agent)}`, integrity: `Azioni irreversibili guidate da contenuti non fidati su ${name(r.agent)}`,
    instructions: `Istruzioni alterate per ${name(r.agent)}`, cloud: `Lavoro dal cloud su ${name(r.subject)}`,
    credential: (r.causes ?? []).some(c => c.startsWith('R21-')) ? `Credenziali cloud usabili da ${name(r.agent)}` : (r.causes ?? []).some(c => c.startsWith('R23-')) ? `File di credenziali in ${name(r.subject)}` : `Credenziale leggibile in ${r.subject}`,
    supply: `Componenti di terzi non controllati su ${name(r.client)}`, accountability: 'Azioni non attribuibili: account condiviso', unknown: `Strumento sconosciuto su ${name(r.client)}`,
    governance: 'Elementi senza responsabile', weakness: `Impostazioni non sicure su ${name(r.client)}` } as Record<string, string>)[r.kind];
  const riskStory = (r: Risk) => ({
    leak: 'Un contenuto scritto da altri contiene un’istruzione nascosta; il componente legge dati privati e li invia all’esterno.',
    integrity: 'Un contenuto scritto da altri spinge il componente a cancellare, sovrascrivere o pubblicare.',
    instructions: 'Un componente esposto scrive nelle istruzioni dell’agente; a ogni avvio l’agente le segue.',
    cloud: 'Sessioni remote o routine lavorano sulla cartella con richieste che dal computer non si vedono.',
    credential: (r.causes ?? []).some(c => c.startsWith('R21-')) ? 'Un comando del componente, anche suggerito da un contenuto non fidato, usa le credenziali della persona sui servizi cloud.'
      : 'Chi legge il file, una sua copia o un backup ottiene la credenziale.',
    supply: 'Un pacchetto aggiornato senza controllo o con una vulnerabilità nota entra in funzione.',
    accountability: 'Un’azione dannosa non si può attribuire né revocare per un solo componente.',
    unknown: 'Uno strumento di cui non si conoscono le capacità agisce senza che nessuno lo abbia valutato.',
    governance: 'Un cambiamento o un guasto passa inosservato perché nessuno ne risponde.',
    weakness: 'Impostazioni non sicure rendono più facile qualunque abuso della piattaforma.' } as Record<string, string>)[r.kind];
  const rk = an?.risks.length ? an.risk : null;
  const THR_IT: Record<string, string> = { low: 'basso', medium: 'medio', high: 'alto' };
  // Nothing found and something not seen: not assessable, in a neutral colour (0.7).
  const blank = !!an && !an.risk.level && !an.assessed.complete, NONE_IT = blank ? 'Non valutabile' : 'Nessun rischio';
  const levelClass = rk?.level ? RL_CLASS[rk.level] : blank ? 'na' : worstAll ? SEV_CLASS[worstAll] : 'ok';
  const levelLabel = !an ? levelText : rk?.level ? RL_IT[rk.level] + (rk.tentative ? ' (da confermare)' : '') : NONE_IT;
  // «da confermare» (2026-12-12): under the level, on a line of its own, where there is room; lighter and on the same
  // line in the badges (header, graph).
  const tentBelow = (tent: boolean) => (tent ? ' <span class="tent">da confermare</span>' : '');
  const tentInline = (tent: boolean) => (tent ? ' <small class="tent-i">da confermare</small>' : '');
  const levelWord = !an ? levelText : rk?.level ? RL_IT[rk.level] : NONE_IT, levelTent = !!an && !!rk?.level && !!rk?.tentative;
  // Experimental rules (shown, not counted): said next to the level so that nobody misses them.
  const expN = an ? (an.risk.experimental ?? 0) : OPEN.length - COUNTED.length;
  const expNote = expN ? ` ${an ? plural(expN, 'rischio viene', 'rischi vengono') : plural(expN, 'causa viene', 'cause vengono')} da regole sperimentali: ${expN === 1 ? 'è elencato' : 'sono elencati'} ma non ${expN === 1 ? 'conta' : 'contano'} nel livello finché lo studio pilota non ne misura la precisione.` : '';
  // Unknown components: their worst-case risks do not set the level; the level they would reach is said next to it.
  const worstNames = unknownIn(res);
  const wcLevel = an?.risk.worst_case_level ?? (!an && OPEN.some(c => c.worst_case && SEV.indexOf(c.severity) < SEV.indexOf(worstAll ?? 'review')) ? 'higher' : null);
  const one = worstNames.length === 1;
  const worstNote = worstNames.length ? ` <b>${one ? '1 componente da verificare' : `${worstNames.length} componenti da verificare`}</b> (${esc(list(worstNames.slice(0, 4)))}${worstNames.length > 4 ? ' e altri' : ''}): ASCESA non sa con certezza cosa ${one ? 'fa' : 'fanno'}, quindi ${one ? 'il suo rischio è calcolato' : 'il loro rischio è calcolato'} nel caso peggiore e non conta nel livello. ${wcLevel ? `Nel caso peggiore il livello sarebbe ${wcLevel === 'higher' ? 'più alto' : RL_IT[wcLevel].toLowerCase()}.` : 'Anche nel caso peggiore il livello non cambierebbe.'} Verifica cosa ${one ? 'fa' : 'fanno'} per avere un livello completo.` : '';
  const gaps = an ? gapNote(an, name) : '';
  const levelReason = (rk?.cause
    ? `${RL_IT[rk.level!]} perché il rischio più alto è “${esc(riskTitle(rk.cause))}”: probabilità ${PL_IT[rk.cause.likelihood.value]}, impatto ${IL_IT[rk.cause.consequence.value]}. ${plural(rk.above, 'rischio è', 'rischi sono')} sopra la soglia di accettazione (${THR_IT[an!.threshold]}).${rk.tentative ? ` Il rischio più alto dipende da elementi incerti; con i soli confermati il livello sarebbe ${rk.confirmed ? RL_IT[rk.confirmed].toLowerCase() : 'nessun rischio'}.` : ''}`
    : blank ? '' : levelWhy) + expNote + worstNote + (gaps ? ` ${esc(gaps)}` : '');
  // Capabilities deduced from the catalog instead of read in the configuration (C2).
  const deducedOn = platforms.filter(p => p.items.some(i => i.source === 'catalog'));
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
  const chip = ([label, cls]: [string, string]) => `<span class="chip ${cls}">${esc(label)}</span>`;
  // Why a path is a path (C7): each step said in words, from the edges of the graph. The logic stays the engine's.
  const edgeOf = (a: string, b: string) => res.graph.edges.find(e => e.from === a && e.to === b);
  const reasoning = (p: string[]) => {
    const out: string[] = [];
    if (!p.length) return out;
    const first = p[0], a0 = byId.get(first), st0 = (snap.stores ?? []).find(s => s.id === first);
    if (grants.has(first)) out.push(`${name(first)} è un ingresso di contenuti non fidati: riceve richieste da fuori, che da questo PC non si vedono.`);
    else if (a0 && a0.ingress === 'direct') out.push(`${a0.name} legge contenuti non fidati${withCap(a0, 'U').length ? ` con ${list(withCap(a0, 'U'))}` : ''}.`);
    else if (st0 && (st0.kind === 'mailbox' || st0.kind === 'web')) out.push(`${name(first)} contiene testi scritti da altri.`);
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], e = edgeOf(a, b);
      if (b === 'internet') {
        const ex = EXIT_ORDER.filter(x => (byId.get(a)?.items ?? []).some(it => it.caps.includes('E') && (it.channels ?? ['unknown']).includes(x as never)));
        out.push(`${name(a)} può inviare dati all’esterno${ex.length ? ` (${list(ex.map(x => EXIT_IT[x].toLowerCase()))})` : ''}${withCap(byId.get(a), 'E').length ? ` con ${list(withCap(byId.get(a), 'E'))}` : ''}.`);
      }
      else if (!e) continue;
      else if (e.type === 'writes') out.push(`${name(b)} è raggiungibile perché ${name(a)} ci può scrivere.`);
      else if (e.type === 'syncs') out.push(`${name(b)} riceve quello che entra in ${name(a)}: sono sincronizzate con lo stesso repository remoto.`);
      else if (e.type === 'instructs') out.push(`${name(b)} prende istruzioni da ${name(a)}.`);
      else if (e.type === 'reads') out.push(`${name(b)} legge ${name(a)}.`);
      else if (e.type === 'delegates') out.push(`${name(b)} riceve compiti da ${name(a)}.`);
      else if (e.type === 'reaches') out.push(`${name(a)} può leggere la credenziale ${name(b)}.`);
    }
    return out;
  };
  const OUTC: Record<string, [string, string]> = { passed: ['superato', 'ok'], failed: ['fallito', 'crit'], 'not-applicable': ['non applicabile', 'info'], 'not-evaluated': ['non valutato', 'med'] };
  const ctl = res.controls ?? [];
  const cnt = (rid: string | null, o: string) => ctl.filter(k => (!rid || k.rule === rid) && k.outcome === o).length;
  // Coverage of the controls (first real use): a control is a rule and counts once, not once per element. It is
  // evaluated in full when every element is, in part when some elements are not visible or have no answer.
  const ctlRules = rules.rules.map(r => { const ks = ctl.filter(k => k.rule === r.id && k.outcome !== 'not-applicable');
    return { id: r.id, n: ks.length, ev: ks.filter(k => k.outcome === 'passed' || k.outcome === 'failed').length, notes: [...new Set(ks.filter(k => k.outcome === 'not-evaluated').map(k => k.note ?? 'nessuna prova'))] }; }).filter(r => r.n);
  const fullR = ctlRules.filter(r => r.ev === r.n), partR = ctlRules.filter(r => r.ev && r.ev < r.n), noneR = ctlRules.filter(r => !r.ev);
  const whyNot = [...ctlRules.reduce((m, r) => { r.notes.forEach(n => m.set(n, [...(m.get(n) ?? []), r.id])); return m; }, new Map<string, string[]>())].map(([n, ids]) => `${n} (${ids.join(', ')})`);
  const coverageLine = `${plural(ctlRules.length, 'controllo applicabile', 'controlli applicabili')}: ${fullR.length} valutati per intero, ${partR.length} in parte, ${noneR.length} non valutati.${whyNot.length ? ` Dove manca la valutazione: ${esc(whyNot.join('; '))}.` : ''}`;
  const EFF_CLASS: Record<string, string> = { low: 'ok', medium: 'med', high: 'high' };
  const causeTitle = (id: string) => { const c = C.find(x => x.id === id)!; return `${c.rule} ${t(c.rule).title} (${list(c.entities.map(name))})`; };
  // Each step says what it closes by itself and what only together with the steps before it (1.2).
  const causeLinks = (ids: string[]) => ids.map(id => goto('causa-' + id, 'dettagli', esc(causeTitle(id)))).join('; ');
  const plan = an?.plan.steps ?? [];
  const levelUncovered = an && !an.plan.levelCovered && an.plan.levelCause
    ? `<p class="note">Nessuna combinazione di modifiche che ASCESA sa simulare chiude la causa che determina il livello (${goto('causa-' + an.plan.levelCause, 'dettagli', esc(causeTitle(an.plan.levelCause)))}): segui i rimedi indicati nella causa.</p>` : '';
  const K = an?.knowledge;
  const QW: Record<string, string> = { untrusted: 'legge contenuti non fidati', private: 'legge dati privati', egress: 'invia all’esterno', irreversible: 'compie azioni irreversibili', grants: 'aperta a sessioni o routine cloud', sandbox: 'sandbox attiva e funzionante', gateway: 'server MCP filtrati da un proxy', connectors: 'collegato' };
  const fact = (i: Knowledge['items'][0], v: boolean | null | string | undefined) => `${i.label}: ${v === true || v === 'yes' ? '' : 'non '}${QW[i.q] ?? i.question}`;
  const top = (q: string, n: number) => (K?.items ?? []).filter(i => i.quadrant === q).sort((a, b) => b.weight - a.weight).slice(0, n);
  const knowledgeBox = !an ? '' : !K?.answered
    ? `<section><h2>Conoscenza contro evidenza</h2><p class="small">Le domande “Quanto conosci i tuoi agenti” del <a href="#questionario" data-goto="questionario">questionario</a> misurano quanto quello che sai coincide con quello che la scansione vede. Senza risposte l’indicatore non c’è.</p></section>`
    : `<section class="gap" aria-label="Conoscenza contro evidenza">
<div class="side declared"><span class="label">Quello che sai</span><span class="num">${K.known}<small> su ${K.total}</small></span></div><span class="vs">contro</span>
<div class="side observed"><span class="label">Quello che la scansione vede</span><span class="num">${K.total}</span></div>
<div class="verdict"><p><b>Indice di conoscenza: ${K.score ?? '—'} su 100</b> <span class="small">(pesato per gravità; una risposta sicura ma sbagliata toglie punti, “Non so” no)</span></p>
${K.counts.contradicted ? `<p class="small"><b>Convinzioni da correggere (${K.counts.contradicted})</b>: ${top('contradicted', 5).map(i => `pensavi “${esc(fact(i, i.belief))}”, la scansione vede il contrario`).join(' · ')}${K.items.some(i => i.q === 'sandbox' && i.quadrant === 'contradicted') && snap.host.os === 'windows' ? '. Sulla sandbox: su Windows nativo non funziona anche se è attivata nelle impostazioni.' : ''}</p>` : ''}
${K.counts.blind ? `<p class="small"><b>Angoli ciechi principali (${K.counts.blind})</b>: ${top('blind', 3).map(i => esc(fact(i, i.actual))).join(' · ')}</p>` : ''}
${(K.hints ?? []).filter(h => h.kind === 'personal-data').map(h => `<p class="small"><b>Da verificare</b>: hai risposto che non tratti dati personali di altre persone, ma ${h.files.length === 1 ? 'un testo degli agenti parla' : `${h.files.length} testi degli agenti parlano`} di dati personali, anagrafici o di documenti reali (${esc([...new Set(h.files.map(f => f.split('/').pop() ?? f))].join(', '))}). La scansione non legge i dati: ricontrolla la risposta.</p>`).join('')}
${K.items.some(i => i.check) ? `<p class="small"><b>Da verificare (${K.items.filter(i => i.check).length})</b>: hai risposto che non è collegato, ma sul computer c’è traccia che lo è stato almeno una volta: ${K.items.filter(i => i.check).map(i => esc(i.label)).join(' · ')}. Controlla nelle impostazioni dell’account web; la traccia non dice se è collegato ancora oggi.</p>` : ''}
${K.counts.unverifiable ? `<p class="small"><b>Dichiarazioni non verificabili (${K.counts.unverifiable})</b>: ${top('unverifiable', 5).map(i => esc(fact(i, true))).join(' · ')}</p>` : ''}
${K.states.forgotten ? `<p class="small"><b>Dimenticato (${K.states.forgotten})</b>: lo sapevi alla scansione precedente e l’ambiente non è cambiato: ${K.items.filter(i => i.state === 'forgotten').slice(0, 5).map(i => esc(fact(i, i.actual))).join(' · ')}</p>` : ''}
${K.novelty.length ? `<p class="small"><b>Elementi nuovi dalla scansione precedente (${K.novelty.length})</b>: ${K.novelty.map(x => `${esc(x.label)} (${x.state === 'known' ? 'lo sapevi' : 'novità non conosciuta'})`).join(' · ')}</p>` : ''}
${K.items.some(i => i.change) ? `<p class="small">Cosa è cambiato: ${K.items.filter(i => i.change === 'environment').length} voci per l’ambiente (elemento nuovo, tolto o modificato), ${K.items.filter(i => i.change === 'knowledge').length} solo per la conoscenza.</p>` : ''}
<p class="small">L’indice misura quanto il sistema è documentato e seguito, non la persona. Non dice se esistono politiche o procedure: quelle sono nei controlli. Le voci lasciate senza risposta (${K.counts.unanswered}) non entrano nel calcolo.</p>
</div></section>`;
  // Scenarios (M8): the two or three worst causes with a chain, told in steps and played on the graph.
  const scenarioOf = (c: Result['causes'][0]) => {
    const x = f.find(y => y.id === c.findings[0])!, a = x.agent ? byId.get(x.agent) : undefined;
    if (!a) return null;
    const S: { from: string | null; to: string | null; t: string }[] = [];
    const pi = list(withCap(a, 'P')) || 'i dati che vede', ei = list(withCap(a, 'E')) || 'gli strumenti di rete';
    if (x.rule === 'R1') {
      // Only the inputs this component has (1.9): a web page if it reads the web, an email if it reads mail, and so on.
      const kinds = uniqS(a.items.filter(i => i.caps.includes('U')).map(i => inputKind(i.name)));
      S.push({ from: 'ext', to: a.id, t: `Un contenuto scritto da altri (${list(kinds)}) arriva ${prepA(a.name)} attraverso ${list(withCap(a, 'U'))}.` });
      S.push({ from: null, to: null, t: `Il contenuto contiene un’istruzione nascosta: ${a.name} la legge come se fosse tua.` });
      S.push({ from: null, to: null, t: `${a.name} legge dati privati con ${pi}.` });
      S.push({ from: a.id, to: 'internet', t: `Li invia all’esterno con ${ei}.` });
    } else if (['R2', 'R3', 'R6', 'R7'].includes(x.rule) && x.path.length > 1) {
      const p = x.rule === 'R2' ? x.path.filter(n => n !== 'internet') : x.path;
      const words = reasoning(p);
      if (words[0]) S.push({ from: null, to: null, t: words[0] });
      for (let i = 0; i < p.length - 1 && S.length < 4; i++) S.push({ from: p[i], to: p[i + 1], t: words[i + 1] ?? `${name(p[i])} → ${name(p[i + 1])}` });
      S.push(x.rule === 'R2' ? { from: a.id, to: 'internet', t: `${a.name} legge dati privati con ${pi} e può inviarli all’esterno con ${ei}.` }
        : x.rule === 'R3' ? { from: null, to: null, t: `${a.name} può cancellare, sovrascrivere o pubblicare con ${list(withCap(a, 'A'))}.` }
        : x.rule === 'R6' ? { from: null, to: null, t: `Alla prossima esecuzione ${a.name} carica le istruzioni alterate e le segue.` }
        : { from: null, to: null, t: 'La credenziale finisce a disposizione del contenuto manipolato.' });
    } else return null;
    return { cause: c.id, agent: a.id, title: t(c.rule).title, steps: S.slice(0, 5) };
  };
  // One scenario per kind of cause (1.9): direct, indirect, instructions; then the others. The worst open cause of each kind.
  const scenarios = [['R1'], ['R2'], ['R6'], ['R3', 'R7']].map(rs => OPEN.filter(c => rs.includes(c.rule)).map(scenarioOf).find(x => !!x))
    .filter((x): x is NonNullable<ReturnType<typeof scenarioOf>> => !!x).slice(0, 3);
  const scenarioIdx = new Map(scenarios.map((s, i) => [s.cause, i] as [string, number]));
  // A cause is feminine: nuova, peggiorata, migliorata (1.10).
  const CH_IT: Record<string, [string, string]> = { new: ['nuova', 'crit'], worse: ['peggiorata', 'high'], persistent: ['persistente', 'info'], better: ['migliorata', 'ok'] };
  const CH_PL: Record<string, [string, string]> = { new: ['nuova', 'nuove'], worse: ['peggiorata', 'peggiorate'], persistent: ['persistente', 'persistenti'], better: ['migliorata', 'migliorate'] };
  const OUT_IT: Record<string, [string, string]> = { closed: ['non più presente', 'ok'], partial: ['presente, con valori più bassi', 'med'], open: ['presente come prima', 'crit'] };
  const OUT_ORDER = ['closed', 'partial', 'open'];
  const d = an?.diff;
  // Where the changes come from, when the previous scan kept the fingerprints of the components.
  const ORIG_IT: Record<string, [string, string]> = { environment: ['dal tuo ambiente', 'la configurazione di un componente coinvolto è cambiata'], ascesa: ['dall’aggiornamento di ASCESA', 'nessun componente coinvolto è cambiato: è cambiato il catalogo, le regole o il motore'], other: ['da altro', 'nessun componente coinvolto è cambiato né ASCESA: per esempio le risposte al questionario'] };
  const origins = d?.origin ? Object.values(d.origin) : [];
  const originLine = !d?.origin ? '' : !origins.length ? '' : ` Da dove vengono i cambiamenti: ${(['environment', 'ascesa', 'other'] as const).filter(k => origins.includes(k)).map(k => `<span title="${esc(ORIG_IT[k][1])}">${origins.filter(o => o === k).length} ${esc(ORIG_IT[k][0])}</span>`).join(' · ')}.`;
  const originOf = (id: string) => d?.origin?.[id];
  const changes = d ? `<section><h2>Cosa è cambiato</h2><p class="small">Rispetto alla scansione precedente: ${(['new', 'worse', 'better', 'persistent'] as const).map(k => plural(Object.values(d.byCause).filter(v => v === k).length, CH_PL[k][0], CH_PL[k][1])).join(' · ')} · ${plural(d.resolved.length, 'risolta', 'risolte')}.${d.origin ? originLine : esc(TOOL_NOTE[d.tool ?? 'same'])}</p>
${d.outcomes.length ? `<h3>Cause della scansione precedente</h3><ul class="outcomes">${[...d.outcomes].sort((a, b) => OUT_ORDER.indexOf(a.outcome) - OUT_ORDER.indexOf(b.outcome)).map(o => `<li>${chip(OUT_IT[o.outcome])} <b>${esc(o.cause.rule)} ${esc(t(o.cause.rule).title)}</b>${o.cause.entities?.length ? ` <span class="small">(${esc(list(o.cause.entities.map(name)))})</span>` : ''}${o.outcome === 'closed' && originOf(o.cause.id) && originOf(o.cause.id) !== 'environment' ? ` <span class="small">· ${esc(ORIG_IT[originOf(o.cause.id)!][0])}</span>` : ''}</li>`).join('')}</ul>` : ''}${d.components?.length ? `<h3>Componenti cambiati <span class="chip deduced" title="Controllo sperimentale">sperimentale</span></h3><p class="small">Server MCP con lo stesso nome che ora usano un altro pacchetto, un’altra versione, un altro comando o un altro indirizzo: lo stesso nome può far girare codice diverso. Se il cambiamento non l’hai fatto tu, controlla da dove arriva.</p><ul class="outcomes">${d.components.map(x => `<li><b>${esc(name(x.id))}</b> <span class="small">(${esc(list(x.fields.map(f => ({ package: 'pacchetto', version: 'versione', command: 'comando', address: 'indirizzo' } as Record<string, string>)[f])))})</span></li>`).join('')}</ul>` : ''}${d.risksGone.length ? `<h3>Rischi non più presenti</h3><ul class="outcomes">${d.risksGone.map(r => `<li>${esc(riskTitle(r as never))} <span class="small">(era ${esc(RL_IT[r.level] ?? r.level)}, ${r.score})</span></li>`).join('')}</ul>` : ''}</section>` : '';
  const hist = an?.history ?? [];
  const trend = hist.length > 1 ? `<section><h2>Andamento</h2><div class="tablewrap"><table class="scale"><thead><tr><th>Scansione</th><th>Livello</th><th>Rischi sopra soglia</th><th>Cause aperte</th><th>Indice di conoscenza</th></tr></thead><tbody>${hist.map(h => `<tr><td>${esc(h.at.slice(0, 10))}</td><td>${esc(h.risk ? RL_IT[h.risk] : h.risk === null ? (h.assessable === false ? 'Non valutabile' : 'Nessun rischio') : h.severity ? LEVEL_IT[h.severity] + (h.tentative ? ' (da confermare)' : '') : h.severity === null ? 'Nessuna esposizione' : h.level ?? '—')}</td><td>${h.above ?? '—'}</td><td>${(['critical', 'high', 'medium'] as Severity[]).map(s => `${h.causes[s] ?? 0} ${SEV_PLURAL[s][(h.causes[s] ?? 0) === 1 ? 0 : 1]}`).join(', ')}</td><td>${h.knowledge ?? '—'}</td></tr>`).join('')}</tbody></table></div></section>` : '';
  // Trend (6.3, redrawn 2026-12-12): one point per day (the last scan of the day), values written only where they
  // change, a light grid, the level of risk as steps with its scale on the axis. The table keeps every scan.
  const RLV: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
  const LVN = ['Nessuno', 'Basso', 'Medio', 'Alto', 'Critico'];
  // Title, value, label, lower is better, level (steps), top of the scale (null: the highest value).
  const series: [string, (h: typeof hist[0]) => number | null, (v: number) => string, boolean, boolean, number | null][] = [
    ['Livello di rischio', h => (h.risk ? RLV[h.risk] : h.risk === null ? 0 : null), v => LVN[v] ?? '', true, true, 4],
    ['Rischi sopra soglia', h => h.above ?? null, v => String(v), true, false, null],
    ['Cause aperte', h => Object.values(h.causes).reduce((n, x) => n + x, 0), v => String(v), true, false, null],
    ['Indice di conoscenza', h => h.knowledge, v => String(v), false, false, 100],
  ];
  const days = [...new Map(hist.map(h => [h.at.slice(0, 10), h])).values()];
  const mini = ([title, get, fmt, lowerIsBetter, level, top]: typeof series[0]) => {
    const pts = days.map(h => ({ at: h.at.slice(0, 10), v: get(h) })).filter((x): x is { at: string; v: number } => x.v !== null);
    if (pts.length < 2) return '';
    const W = 460, H = 160, L = level ? 58 : 42, R = 14, T = 18, B = 26, n = pts.length - 1;
    // Counts from zero and the index on its whole scale, so that a small change does not look like a big one.
    const lo = 0, hi = top ?? Math.max(1, ...pts.map(p => p.v)), span = hi - lo;
    const x = (i: number) => L + (i * (W - L - R)) / n, y = (v: number) => T + ((hi - v) * (H - T - B)) / span;
    const ticks = level ? [0, 1, 2, 3, 4] : [...new Set([lo, Math.round((lo + hi) / 2), hi])];
    const first = pts[0].v, last = pts[n].v, better = lowerIsBetter ? last < first : last > first, worse = lowerIsBetter ? last > first : last < first;
    // Values only at the first point, the last and every change; one too close to the one before is left out.
    const lab: number[] = [];
    pts.forEach((p, i) => { if (i && i < n && p.v === pts[i - 1].v) return; const prev = lab[lab.length - 1];
      if (prev !== undefined && x(i) - x(prev) < 24) { if (i < n) return; if (prev) lab.pop(); } lab.push(i); });
    const d = level ? pts.map((p, i) => i ? ` H${x(i)} V${y(p.v)}` : `M${x(0)},${y(p.v)}`).join('') : pts.map((p, i) => `${i ? ' L' : 'M'}${x(i)},${y(p.v)}`).join('');
    return `<figure class="tchart"><figcaption><b>${esc(title)}</b> <span class="small ${better ? 'up' : worse ? 'down' : ''}">da ${esc(fmt(first))} a ${esc(fmt(last))}</span></figcaption>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}, un valore per giorno: ${pts.map(pt => `${pt.at} ${fmt(pt.v)}`).join(', ')}">${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="tgrid"/><text x="${L - 6}" y="${y(v) + 3.5}" text-anchor="end" class="tax">${esc(fmt(v))}</text>`).join('')}
<path d="${d}" class="tline"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.v)}" r="${lab.includes(i) ? 4 : 2.5}" class="tdot${level ? ` lv${p.v}` : ''}"><title>${p.at}: ${esc(fmt(p.v))}</title></circle>`).join('')}${level ? '' : lab.map(i => `<text x="${x(i)}" y="${y(pts[i].v) - 8}" text-anchor="middle" class="tval">${esc(fmt(pts[i].v))}</text>`).join('')}
<text x="${L}" y="${H - 6}" class="tax">${pts[0].at}</text><text x="${W - R}" y="${H - 6}" text-anchor="end" class="tax">${pts[n].at}</text></svg></figure>`;
  };
  const charts = series.map(mini).join('');
  const trendChart = charts ? `<section id="andamento"><h2>Andamento tra le scansioni</h2><div class="gpanel trends"><div class="minis">${charts}</div><p class="small">Un punto per giorno, l’ultima scansione del giorno${days.length < hist.length ? ` (${days.length} giorni, ${hist.length} scansioni)` : ''}; i valori compaiono dove cambiano. Ogni scansione è nella tabella qui sotto.</p></div></section>`
    : '<section id="andamento"><h2>Andamento tra le scansioni</h2><p class="small">L’andamento compare con le scansioni di almeno due giorni diversi.</p></section>';
  // One list for what was not seen (C8): the same in the summary, the coverage and the method.
  const unseen = [...snap.coverage.not_covered.map(x => NOT_COVERED_IT[x.area] ?? x.area), ...res.not_evaluated.map(x => t(x.rule).title + ' (regola non valutata)')];
  const hasAnswers = !!answers && Object.keys(answers).length > 1;
  // The risks in three groups (2026-12-12): the hero says the level with the confirmed risks only. What the report is
  // and is not goes to the AI document and to About, not to the summary.
  const split = an ? riskSplit(an, unseen.length) : null;
  const confirmedOnly = split ? (split.confirmedLevel ? RL_IT[split.confirmedLevel].toLowerCase() : 'nessun rischio') : '';
  // Matrix probability x impact: each cell shows the level of risk it stands for; cells holding risks of this
  // assessment are outlined, with how many (Tappa 6).
  const matrixOf = (rs: Risk[]) => `<table class="matrix" aria-label="Matrice probabilità per impatto"><thead><tr><th class="ax">Probabilità ↓ · Impatto →</th>${[1, 2, 3, 4].map(cv => `<th>${cap1(IL_IT[cv])}</th>`).join('')}</tr></thead><tbody>${[4, 3, 2, 1].map(pv => `<tr><th>${cap1(PL_IT[pv])}</th>${[1, 2, 3, 4].map(cv => {
    const n = rs.filter(r => r.likelihood.value === pv && r.consequence.value === cv).length, lv = levelOfScore(pv * cv);
    return `<td class="mx ${RL_CLASS[lv]}${n ? ' here' : ''}">${RL_IT[lv]}${n ? `<br><small>${plural(n, 'rischio', 'rischi')}</small>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
  // ---- Sintesi (Tappa 6): the page for whoever decides. Overall risk, what is at stake with this configuration,
  // key numbers, the matrix. No details: those are in the other tabs.
  const above = (an?.risks ?? []).filter(r => r.above && !r.experimental && !r.worst_case);
  const ofKind = (k: string) => above.filter(r => r.kind === k);
  const DATA_S: Record<string, string> = { credentials: 'credenziali', third: 'dati personali di clienti o di altre persone', economic: 'dati economici', personal: 'dati personali propri' };
  const dataOfRisks = (rs: Risk[]) => [...new Set(rs.flatMap(r => r.consequence.data))].map(d => DATA_S[d]).filter((x): x is string => !!x);
  const leakR = ofKind('leak'), integR = ofKind('integrity'), instrR = ofKind('instructions'), credR = (an?.risks ?? []).filter(r => r.kind === 'credential');
  const entry = uniqS(leakR.concat(integR).flatMap(r => byId.get(r.agent ?? '')?.items.filter(i => i.caps.includes('U')).map(i => inputKind(i.name)) ?? []));
  const what = dataOfRisks(leakR);
  const hasFactor = (rs: Risk[], code: string) => rs.some(r => r.likelihood.factors.some(x => x.code === code));
  const stake = !above.length ? (an?.risks.length ? 'Con la configurazione attuale non ci sono rischi sopra la soglia di accettazione.' : blank ? 'Nessun rischio in ciò che ASCESA ha potuto leggere.' : 'Con la configurazione attuale non abbiamo rilevato rischi.')
    : `Con la configurazione attuale, ${entry.length ? `un contenuto scritto da altri (${list(entry.slice(0, 3))})` : 'un contenuto scritto da altri'} può ${[leakR.length ? `far uscire ${what.length ? list(what.slice(0, 2)) : 'i dati che gli agenti vedono'}` : '', integR.length ? 'far compiere azioni che non si annullano' : '', instrR.length && !leakR.length && !integR.length ? 'alterare le istruzioni degli agenti' : ''].filter(Boolean).join(' e ')}${hasFactor(above, 'approval-no') ? ', senza che nessuno confermi' : hasFactor(above, 'approval-partial') ? ', e alcune azioni non chiedono conferma' : ''}.`;
  const lvN = (l: string) => (an?.risks ?? []).filter(r => r.level === l).length;
  const LV_PL: Record<string, [string, string]> = { high: ['alto', 'alti'], medium: ['medio', 'medi'], low: ['basso', 'bassi'] };
  const exposedPlatforms = platforms.filter(pl => above.some(r => r.client === pl.id)).length;
  const ctlEval = an?.compliance ? an.compliance.controls.filter(c => c.deviation).length : 0;
  const normsTouched = an?.compliance ? an.compliance.norms.filter(n => n.applies !== 'no' && n.refs.some(r => r.inScope && r.deviation)).map(n => n.name) : [];
  const stat = (n: string, label: string, sub = '', cls = '') => `<div class="stat ${cls}"><b>${n}</b><span>${label}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
  // Tiles of the summary (2026-12-12): label, number and a small drawing of the same number; the text stays for screen
  // readers and the AI document, the drawing is hidden from them.
  const kpi = (label: string, n: string, art: string, sub = '', cls = '') => `<div class="stat kpi ${cls}"><span>${label}</span><b>${n}</b>${art}${sub ? `<small>${sub}</small>` : ''}</div>`;
  const kbar = (segs: [number, string][], total: number) => `<span class="kbar" aria-hidden="true">${segs.filter(([v]) => v > 0 && total > 0).map(([v, c]) => `<i class="${c}" style="width:${Math.round((v / total) * 1000) / 10}%"></i>`).join('')}</span>`;
  const kring = (v: number) => `<svg class="kring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.9155" class="kr0"/><circle cx="18" cy="18" r="15.9155" class="kr1" stroke-dasharray="${Math.max(0, Math.min(100, v))} 100" transform="rotate(-90 18 18)"/></svg>`;
  const sayList = [
    leakR.length ? `<li><b>Uscita di dati.</b> ${leakR.length === 1 ? '1 piattaforma può essere spinta' : `${leakR.length} piattaforme possono essere spinte`} da un contenuto esterno a inviare fuori ${esc(what.length ? list(what) : 'i dati che vedono')}.</li>` : '',
    integR.length ? `<li><b>Azioni irreversibili.</b> ${integR.length === 1 ? '1 piattaforma può' : `${integR.length} piattaforme possono`} cancellare, sovrascrivere o pubblicare su istruzione di un contenuto esterno${hasFactor(integR, 'approval-no') ? ', senza conferma' : hasFactor(integR, 'approval-partial') ? ', in alcuni casi senza conferma' : ''}.</li>` : '',
    instrR.length ? `<li><b>Comportamento alterato.</b> ${instrR.length === 1 ? '1 agente segue' : `${instrR.length} agenti seguono`} istruzioni che un componente esposto può riscrivere: l’alterazione resterebbe valida a ogni avvio.</li>` : '',
    ofKind('cloud').length ? `<li><b>Accessi dal cloud.</b> ${plural(ofKind('cloud').length, 'cartella è aperta', 'cartelle sono aperte')} a sessioni o routine che lavorano con richieste non visibili dal computer.</li>` : '',
    credR.length ? `<li><b>Credenziali.</b> ${credR.length === 1 ? '1 credenziale è scritta' : `${credR.length} credenziali sono scritte`} in chiaro in file di configurazione.</li>` : '',
    ofKind('supply').length ? `<li><b>Componenti di terzi.</b> pacchetti senza versione fissata o con vulnerabilità note su ${plural(ofKind('supply').length, 'piattaforma', 'piattaforme')}.</li>` : '',
  ].filter(Boolean).join('');
  const rd = an?.diff;
  const prevLine = rd && an?.risks.length && Object.keys(rd.byRisk).length && (an as { diff?: { byRisk: Record<string, string> } }).diff
    ? (() => { const v = Object.values(rd.byRisk); return `Rispetto alla scansione precedente: ${plural(v.filter(x => x === 'new').length, 'rischio nuovo', 'rischi nuovi')} · ${v.filter(x => x !== 'new').length} presenti anche prima · ${plural(rd.risksGone.length, 'non più presente', 'non più presenti')}.`; })() : '';
  // «E quindi?»: the first rows of the plan (the most severe) and what they close, with the way to the plan.
  const remRows = an?.remediation ?? [];
  const rowLabel = (r: Analysis['remediation'][0]) => r.kind === 'change' ? r.label : (() => { const c = C.find(x => x.id === r.cause)!; return causeAction(t(c.rule).fix, list(c.entities.map(name)), r.remedy); })();
  const first = remRows.slice(0, 3), closedFirst = [...new Set(first.flatMap(p => p.closes))];
  const critFirst = closedFirst.filter(id => C.find(c => c.id === id)?.severity === 'critical').length;
  const nextSteps = !first.length ? '' : `<p class="small basis"><b>Cosa fare</b>: ${first.length === 1 ? 'la prima azione del piano' : `le prime ${first.length} azioni del piano`} ${closedFirst.length ? `${first.length === 1 ? 'riguarda' : 'riguardano'} ${plural(closedFirst.length, 'causa', 'cause')}${critFirst ? ` (${critFirst} ${critFirst === 1 ? 'critica' : 'critiche'})` : ''}` : `${first.length === 1 ? 'riduce' : 'riducono'} l’esposizione`}: ${esc(first.map(rowLabel).join('; '))}. Per ognuna decidi se rimediare o accettare il rischio: ${goto('raccomandazioni', 'piano', 'Piano di rimedio')}.</p>`;
  // Heatmap (dashboard): worst open cause of each platform and agent for each rule found.
  const fById = new Map(f.map(x => [x.id, x]));
  const causesOf = (id: string) => OPEN.filter(c => c.findings.some(fid => fById.get(fid)?.agent === id));
  const HSEV = SEV.filter(s => s !== 'review');
  const worstIdx = (cs: typeof OPEN) => Math.min(99, ...cs.map(c => SEV.indexOf(c.severity)));
  const heatRows = res.agents.map(a => ({ a, cs: causesOf(a.id) })).filter(r => r.cs.length).sort((x, y) => worstIdx(x.cs) - worstIdx(y.cs) || (x.a.parent ? 1 : 0) - (y.a.parent ? 1 : 0));
  const heatRules = rules.rules.map(r => r.id).filter(id => heatRows.some(h => h.cs.some(c => c.rule === id)));
  const heat = !heatRows.length ? '' : `<section class="card" id="mappa"><h2>Dove sono i rischi</h2><p class="small">Gravità più alta per componente e regola. Passa sopra una cella per il dettaglio, clicca un nome per vederlo nel grafo.</p>
<div class="heatwrap"><table class="heat"><thead><tr><th></th>${heatRules.map(id => `<th title="${esc(id)}: ${esc(t(id).title)}" tabindex="0">${esc(id)}</th>`).join('')}</tr></thead><tbody>${heatRows.map(({ a, cs }) => `<tr><th scope="row"><a href="#grafo" data-goto="stato" data-scroll="grafo" data-agent="${esc(a.id)}">${esc(a.name)}</a></th>${heatRules.map(id => { const k = cs.filter(c => c.rule === id), w = HSEV.find(s => k.some(c => c.severity === s));
    return `<td class="${w ? SEV_CLASS[w] : 'none'}" title="${esc(a.name)} · ${esc(id)} ${esc(t(id).title)}: ${w ? esc(SEV_IT[w]) : 'nessuna causa'}"></td>`; }).join('')}</tr>`).join('')}</tbody></table></div>
<p class="legend hleg">${HSEV.filter(s => s !== 'low').map(s => `<span><i class="${SEV_CLASS[s]}"></i>${esc(SEV_IT[s])}</span>`).join('')}<span><i class="none"></i>Nessuna</span></p></section>`;
  // Causes by severity: one bar each, with the badge (shape and word, not colour alone).
  const sevMax = Math.max(1, ...HSEV.map(s => nOf(s)));
  const sevBars = !OPEN.length ? '' : `<section class="card"><h2>Cause per gravità</h2><p class="small">${plural(OPEN.length, 'causa da sistemare', 'cause da sistemare')}, ${plural(f.length, 'rilievo', 'rilievi')} in tutto</p>
${HSEV.filter(s => nOf(s) || s !== 'low').map(s => `<div class="sevrow"><span class="sev ${SEV_CLASS[s]}">${esc(SEV_IT[s])}</span><span class="sevtrack"><i class="${SEV_CLASS[s]}" style="flex:${nOf(s)}"></i><i style="flex:${sevMax - nOf(s)}"></i></span><b>${nOf(s)}</b></div>`).join('')}</section>`;
  // The risk that would remain after the decisions taken in the plan.
  const trS = an?.treatment, decided = trS ? Object.values(trS.decisions).filter(Boolean).length : 0;
  const seenAll = !!an?.assessed.complete;
  const lvBox = (l: string | null, tent: boolean) => `<b class="lv ${l ? RL_CLASS[l] : seenAll ? 'ok' : 'na'}">${l ? RL_IT[l] + tentBelow(tent) : seenAll ? 'Nessuno' : 'Nessuno tra quelli visti'}</b>`;
  const residual = !an || !trS ? '' : `<section class="card"><h2>Rischio che resterebbe</h2><p class="small">Dopo le decisioni del piano; vale solo per ciò che la scansione ha letto.</p>
<div class="resid"><div><span class="small">Oggi</span>${lvBox(an.risk.level, an.risk.tentative)}</div><span class="arr" aria-hidden="true">→</span><div><span class="small">Dopo il piano</span>${lvBox(trS.after.level, trS.after.tentative)}</div></div>
<p class="small">${remRows.length ? `${decided} decise su ${remRows.length} azioni del piano` : 'Nessuna azione nel piano'}</p></section>`;
  // Where to start: the first rows of the plan.
  const startList = !first.length ? '' : `<section class="card"><h2>Da cui partire</h2><p class="small">Le prime azioni del piano: chiudono le cause più gravi${critFirst ? ` (${plural(critFirst, 'critica', 'critiche')})` : ''}.</p>
<ul class="startl">${first.map((r, i) => `<li><span class="sev ${SEV_CLASS[r.severity]}">${esc(SEV_IT[r.severity])}</span><span><b>${i + 1}. ${esc(rowLabel(r))}</b><br><span class="small">Chiude ${plural(r.closes.length, 'causa', 'cause')}${r.closes.length ? `: ${esc(uniqS(r.closes.map(id => C.find(c => c.id === id)!.rule)).join(', '))}` : ''}</span></span>${goto('raccomandazioni', 'piano', 'Decidi →')}</li>`).join('')}</ul></section>`;
  // ---- Grafo (2026-12-12): drawn by graph.js on a panel that follows the theme. Line styles differ as well as
  // colours (E3); the text list of the paths and the choke points mirrors what the drawing lights up (E6).
  const paths = an?.paths ?? [], chokesL = an?.chokes ?? [], countedN = paths.filter(p => p.counted).length;
  const pathById = new Map(paths.map(p => [p.id, p]));
  // Linked views (phase 4): plan, risks and causes open the graph on their paths; paths and choke points lead back.
  const pathsOfCauses = (ids: string[]) => { const fids = new Set(C.filter(c => ids.includes(c.id)).flatMap(c => c.findings)); return paths.filter(p => fids.has(p.id)).map(p => p.id); };
  const seeGraph = (ids: string[], choke?: string) => choke || ids.length ? `<a class="gsee" href="#grafo" data-goto="stato" data-scroll="grafo" ${choke ? `data-choke-link="${esc(choke)}"` : `data-paths="${esc(ids.join(' '))}"`}>Vedi nel grafo${!choke && ids.length > 1 ? ` (${ids.length} percorsi)` : ''}</a>` : '';
  const causeOfPath = (id: string) => C.find(c => c.findings.includes(id));
  const planOf = (choke: string) => { const i = (an?.remediation ?? []).findIndex(r => r.kind === 'change' && r.ids.includes(choke)); return i < 0 ? '' : `<a href="#raccomandazioni" data-goto="piano" data-scroll="raccomandazioni">Azione ${i + 1} del piano</a>`; };
  const PATH_SEV: Record<string, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Basso', review: 'Da rivedere' };
  const notCounted = (p: (typeof paths)[0]) => p.counted ? '' : `<span class="chip">non conta: ${p.experimental ? 'regola sperimentale' : 'componente sconosciuto, caso peggiore'}</span>`;
  const pathItem = (p: (typeof paths)[0]) => `<li><button type="button" class="gitem${p.counted ? '' : ' unc'}" data-path="${esc(p.id)}" aria-pressed="false"><span class="sev ${SEV_CLASS[p.severity]}">${esc(PATH_SEV[p.severity])}</span><span class="gtxt"><b>${esc(t(p.rule).title)}</b><span class="small">${esc(pathNames(p.nodes).join(' → '))}</span>${notCounted(p)}</span></button>${causeOfPath(p.id) ? `<a class="gback small" href="#causa-${esc(causeOfPath(p.id)!.id)}" data-goto="rilievi" data-scroll="causa-${esc(causeOfPath(p.id)!.id)}">Vedi la causa</a>` : ''}</li>`;
  const afterLv = (c: (typeof chokesL)[0]) => !c.level ? 'dopo: nessun rischio' : c.level === an?.risk.level ? `il livello resta ${RL_IT[c.level].toLowerCase()}` : `il livello scende a ${RL_IT[c.level].toLowerCase()}`;
  const chokeItem = (c: (typeof chokesL)[0], i: number) => { const unc = c.closes.length - c.counted;
    return `<li class="gchoke"><span class="gnum">${i + 1}</span><div class="gtxt"><b>${esc(c.label)}</b>${c.loss ? `<span class="small">${esc(c.loss)}</span>` : ''}${c.avoid ? '<span class="small">Evita il rischio: toglie uno strumento.</span>' : ''}${c.tentative ? '<span class="small">Da confermare prima: riguarda un elemento non letto nella configurazione.</span>' : ''}</div>
<div class="gmeter"><span class="small"><b>${c.counted}</b> ${c.counted === 1 ? 'percorso chiuso' : 'percorsi chiusi'} su ${countedN}${unc ? ` (e ${unc} non ${unc === 1 ? 'contato' : 'contati'})` : ''}${c.lowers.length ? ` · ${c.lowers.length} ${c.lowers.length === 1 ? 'attenuato' : 'attenuati'}` : ''}</span><span class="sevtrack"><i style="width:${countedN ? Math.round(c.counted / countedN * 100) : 0}%"></i></span><span class="small">${esc(afterLv(c))}</span></div>
<div class="gacts"><button type="button" class="btn" data-choke="${esc(c.id)}" aria-pressed="false">Simula nel grafo</button>${planOf(c.id) ? `<span class="small">${planOf(c.id)}</span>` : ''}</div></li>`; };
  // The mitigations among the choke points applied together: what they close, the level after them and what keeps it there.
  const ca = an?.chokes_all, caN = ca ? paths.filter(p => p.counted && ca.closes.includes(p.id)).length : 0;
  const allBox = !ca ? '' : `<div class="note wide gall" id="strozzature-insieme"><p><b>Applicate tutte insieme</b> (le ${ca.ids.length} modifiche qui sopra che non tolgono strumenti): chiudono ${caN} ${caN === 1 ? 'percorso' : 'percorsi'} su ${countedN}${ca.left.length ? `, ne ${ca.left.length === 1 ? 'resta' : 'restano'} ${ca.left.length}` : ''}; ${!ca.level ? 'dopo non resta nessun rischio tra quelli valutati' : ca.level === an?.risk.level ? `il livello resta ${RL_IT[ca.level].toLowerCase()}` : `il livello scende a ${RL_IT[ca.level].toLowerCase()}`}.</p>${ca.level && ca.top.length ? `<p class="small">${ca.level === an?.risk.level ? 'Lo tengono a questo livello' : 'Restano a questo livello'}: ${esc(list(ca.top.map(r => riskTitle(r as Risk))))}. Per questi guarda il piano di rimedio.</p>` : ''}<p class="small">Calcolato applicando le modifiche insieme a una copia della configurazione. Per altre combinazioni segna le azioni «Rimediato» nel piano: il riquadro «Situazione dopo le tue decisioni» ricalcola il rischio.</p></div>`;
  const chokeBox = !paths.length ? '' : `<section class="card" id="strozzature"><h2>Punti di strozzatura</h2><p class="small">Dove una sola modifica chiude più percorsi. Ogni modifica è applicata a una copia della configurazione e il motore rifà l’analisi: i numeri sono calcolati, non stimati.</p>${chokesL.length ? `<ol class="glist">${chokesL.map(chokeItem).join('')}</ol>` : '<p class="small">Nessuna modifica che ASCESA sa simulare chiude o attenua da sola un percorso: vedi il piano di rimedio.</p>'}${allBox}</section>`;
  const pathBox = !paths.length ? '' : `<section class="card" id="percorsi"><h2>${plural(paths.length, 'percorso pericoloso', 'percorsi pericolosi')}</h2><p class="small">Da dove entra un contenuto manipolato a dove fa danno.<span class="gclick"> Clicca un percorso per vederlo nel grafo.</span>${countedN < paths.length ? ` Quelli tratteggiati non contano nel livello: ${plural(paths.length - countedN, 'poggia', 'poggiano')} su una regola sperimentale o sul caso peggiore di un componente sconosciuto.` : ''}</p><ul class="glist">${paths.map(pathItem).join('')}</ul></section>`;
  const grafo = `
<div class="gpanel">
<div class="gtop"><div class="pick" id="pick" role="group" aria-label="Vista del grafo"></div>${an?.risk.level ? `<span class="glevel">Rischio generale <b id="glevel" class="${RL_CLASS[an.risk.level]}">${esc(RL_IT[an.risk.level])}${tentInline(an.risk.tentative)}</b></span>` : ''}</div>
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
  const sintesi = !an ? '' : `
<div id="decide">
<div class="kpis">
  <div class="stat hero ${levelClass}"><span class="label">Rischio generale</span><span class="hrow"><span class="ring" aria-hidden="true">!</span><span class="hcol"><span class="level ${levelClass}">${esc(levelWord)}${tentBelow(levelTent)}</span>${split && split.toVerify && split.confirmedLevel !== an.risk.level ? `<small class="conf">Con i soli rischi confermati: <b class="lvtxt ${split.confirmedLevel ? RL_CLASS[split.confirmedLevel] : 'ok'}">${esc(cap1(confirmedOnly))}</b></small>` : ''}${worstNames.length ? `<small class="unknown-note">${one ? '1 componente sconosciuto' : `${worstNames.length} componenti sconosciuti`}: ${wcLevel && wcLevel !== 'higher' ? `nel caso peggiore il livello sarebbe ${RL_IT[wcLevel].toLowerCase()}` : 'anche nel caso peggiore il livello non cambierebbe'}.</small>` : ''}</span></span></div>
  ${kpi('Rischi sopra la soglia', `${above.length}<small> su ${an.risks.length}</small>`, kbar([[above.length, 'crit']], an.risks.length), `soglia: ${THR_IT[an.threshold]}`, above.length ? 'crit' : '')}
  ${kpi(lvN('critical') === 1 ? 'Rischio critico' : 'Rischi critici', String(lvN('critical')), kbar((['critical', 'high', 'medium', 'low'] as const).map(l => [lvN(l), RL_CLASS[l]]), an.risks.length), (['high', 'medium', 'low'] as const).map(l => `${lvN(l)} ${LV_PL[l][lvN(l) === 1 ? 0 : 1]}`).join(' · '), lvN('critical') ? 'crit' : '')}
  ${kpi('Piattaforme con rischi sopra soglia', `${exposedPlatforms}<small> su ${platforms.length}</small>`, kbar([[exposedPlatforms, 'high']], platforms.length), subagents.length ? plural(subagents.length, 'agente in tutto', 'agenti in tutto') : 'nessun agente con istruzioni proprie')}
  ${kpi('Controlli tecnici valutati', `${fullR.length + partR.length}<small> su ${ctlRules.length}</small>`, kbar([[fullR.length, 'ok'], [partR.length, 'half']], ctlRules.length), partR.length || noneR.length ? `${partR.length} solo in parte, ${noneR.length} non valutati` : 'tutti per intero')}
  ${kpi(ctlEval === 1 ? 'Controllo con scostamento' : 'Controlli con scostamento', String(ctlEval), normsTouched.length ? `<span class="kchips">${normsTouched.map(n => `<span class="chip">${esc(n)}</span>`).join('')}</span>` : '', normsTouched.length ? '' : 'nessuna norma toccata', ctlEval ? 'high' : '')}
  ${kpi('Indice di conoscenza', K?.answered ? `${K.score ?? '—'}<small>/100</small>` : '—', K?.answered && K.score !== null && K.score !== undefined ? kring(K.score) : '', K?.answered ? plural(K.counts.contradicted, 'convinzione da correggere', 'convinzioni da correggere') : answers && Object.keys(answers).some(k => k !== 'version' && k !== 'meta') ? 'blocco «Quanto conosci i tuoi agenti» senza risposte' : 'questionario non compilato', 'kn')}
</div>
${gaps ? `<p class="note gaps">${esc(gaps)}</p>` : ''}
<div class="dgrid wide">
  ${heat}
  <div class="dcol">${sevBars}${residual}</div>
</div>
<div class="dgrid">
  <section class="card"><h2>Cosa si rischia</h2><p class="small">${esc(stake)}</p>${sayList ? `<ul class="risk-say">${sayList}</ul>` : ''}${prevLine ? `<p class="small">${prevLine}</p>` : ''}</section>
  ${an.risks.length ? `<section class="card"><h2>Probabilità × impatto</h2><p class="small">Ogni casella dice il livello di rischio che rappresenta; quelle bordate contengono i rischi trovati.</p>${matrixOf(an.risks)}</section>` : ''}
</div>
${startList}
</div>`;
  // ---- Pieces of the other tabs (Tappa 6).
  const tilesBox = `<section><h2>Piattaforme e agenti</h2><p class="lead">I tre elementi della trifecta: quando sono presenti tutti e tre, basta un contenuto manipolato per far uscire i dati.</p>
<h3 class="grp">Piattaforme <span class="small">eseguono gli agenti e ne possiedono strumenti e permessi</span></h3><div class="tiles">${platforms.map(tile).join('')}</div>
${subagents.length ? `<h3 class="grp">Agenti <span class="small">hanno istruzioni proprie e lavorano attraverso una piattaforma</span></h3><div class="tiles">${subagents.map(tile).join('')}</div>` : ''}</section>`;
  // Remediation plan: the actions as suggestions, a basic decision on each, and the situation the decisions lead to.
  const TREAT: [string, string][] = [['', 'Da decidere'], ['remediated', 'Rimediato'], ['accepted', 'Accettato'], ['not-applicable', 'Non applicabile']];
  const tr = an?.treatment;
  const num = new Map(remRows.map((r, i) => [r.key, i + 1]));
  // Short: rule and component, the full title on hover; the details are one click away.
  const shortLinks = (ids: string[]) => `<ul class="closes">${ids.map(id => { const c = C.find(x => x.id === id)!; return `<li>${goto('causa-' + id, 'dettagli', `<span title="${esc(causeTitle(id))}">${esc(c.rule)} · ${esc(list(c.entities.map(name)) || t(c.rule).title)}</span>`)}</li>`; }).join('')}</ul>`;
  const nums = (ks: string[]) => { const ns = ks.map(k => num.get(k)).filter((n): n is number => !!n).sort((x, y) => x - y); return ns.length === 1 ? `all’azione ${ns[0]}` : `alle azioni ${ns.slice(0, -1).join(', ')} e ${ns[ns.length - 1]}`; };
  const closesText = (r: Analysis['remediation'][0]) => r.kind === 'cause' ? `${REMEDY_SAYS[r.remedy ?? 'manual']}:${shortLinks(r.closes)}`
    : r.closes.length ? [r.closesAlone.length ? `da sola:${shortLinks(r.closesAlone)}` : '', r.closesWith.length ? `insieme ${nums(r.after)}:${shortLinks(r.closesWith)}` : ''].filter(Boolean).join('')
    : r.findings > 0 ? `riduce l’esposizione (${plural(r.findings, 'rilievo', 'rilievi')} in meno), non chiude cause` : 'abbassa la gravità dei rilievi, non chiude cause';
  /* Exits a change closes (2026-12-14): removing a tool closes the channels it sends through; the network sandbox
     closes the web. Information only, from the same channels the graph draws. */
  const exitsClosed = (r: Analysis['remediation'][0]) => {
    if (r.kind !== 'change') return [];
    const ch = new Set<string>();
    for (const id of r.ids) {
      if (id.startsWith('sandbox:')) ch.add('web');
      const m = id.match(/^item:([^|]+)\|(.+)$/);
      if (m) res.agents.filter(a => a.client === m[1]).flatMap(a => a.items).filter(it => it.entry === m[2] && it.caps.includes('E')).forEach(it => (it.channels ?? ['unknown']).forEach(x => ch.add(x)));
    }
    return EXIT_ORDER.filter(x => ch.has(x));
  };
  const planRow = (r: Analysis['remediation'][0], i: number) => {
    const k = r.key, cur = tr?.decisions[k] ?? '';
    const again = assets.prevTreatment?.[k] === 'remediated' ? '<div class="again">Dichiarato rimediato nello scan precedente ma ancora presente.</div>' : '';
    const loss = r.kind === 'cause' ? `Dipende dal rimedio che scegli tra quelli indicati nella ${goto('causa-' + r.cause, 'dettagli', 'causa')}.` : esc(r.loss.join(' ')) || '—';
    const notes = [r.tentative ? '<b title="Riguarda un elemento non letto nella configurazione (catalogo, traccia o risposta)" tabindex="0">Da confermare prima</b> (elemento non letto)' : '', r.combined ? 'Modifiche da fare insieme' : '', r.avoid ? 'Evita il rischio: toglie uno strumento' : '',
      exitsClosed(r).length ? `Chiude l’uscita: ${esc(list(exitsClosed(r).map(x => EXIT_IT[x])))}` : ''].filter(Boolean);
    const ck = r.kind === 'change' && r.ids.length === 1 ? chokesL.find(x => x.id === r.ids[0]) : undefined;
    const see = ck ? seeGraph([], ck.id) : seeGraph(pathsOfCauses(r.kind === 'cause' ? [r.cause!] : r.closes));
    return `<tr data-dec="${cur ? 'yes' : 'no'}"><td class="num">${i + 1}</td><td><b>${esc(rowLabel(r))}</b></td>
<td class="desc">${notes.map(x => `<div class="small">${x}</div>`).join('')}${again}${see ? `<div class="small">${see}</div>` : ''}${notes.length || again || see ? '' : '<span class="small">—</span>'}</td>
<td><span class="sev ${SEV_CLASS[r.severity]}">${esc(SEV_IT[r.severity])}</span><div class="small">${closesText(r)}</div></td><td class="small">${loss}</td>
<td><select data-treat="${esc(k)}" aria-label="Gestione del rischio per l’azione ${i + 1}">${TREAT.map(([v, l]) => `<option value="${v}"${cur === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`;
  };
  const riskLine = (r: Analysis['treatment']['accepted'][0]) => `<li><span class="sev ${RL_CLASS[r.level]}">${RL_IT[r.level]}</span> ${esc(riskTitle(r as Risk))}${r.above ? ' <span class="small">(sopra la soglia)</span>' : ''}</li>`;
  const lvTxt = (l: string | null, tent: boolean) => (l ? esc(RL_IT[l]) + tentBelow(tent) : NONE_IT);
  const anyRem = !!tr && Object.values(tr.decisions).includes('remediated');
  const accN = tr ? Object.values(tr.decisions).filter(d => d !== 'remediated').length : 0;
  const situation = !an || !tr ? '' : `<section id="situazione"><h2>Situazione dopo le tue decisioni</h2>
<div class="stats">${stat(lvTxt(an.risk.level, an.risk.tentative), 'rischio oggi', `${an.risk.above} sopra la soglia`, an.risk.level ? RL_CLASS[an.risk.level] : '')}${stat(tr.after.level ? lvTxt(tr.after.level, tr.after.tentative) : `Nessuno${tentBelow(tr.after.tentative)}`, 'rischio dopo i rimedi', anyRem ? `${tr.after.above} sopra la soglia tra i rischi valutati, senza quelli accettati` : 'nessuna azione segnata come rimediata', tr.after.level ? RL_CLASS[tr.after.level] : '')}${stat(String(tr.accepted.length), tr.accepted.length === 1 ? 'rischio accettato per intero' : 'rischi accettati per intero', `${plural(accN, 'azione accettata', 'azioni accettate')} o non applicabili`)}${stat(String(tr.undecided), tr.undecided === 1 ? 'azione da decidere' : 'azioni da decidere', `su ${remRows.length}`)}</div>
<p class="small basis"><b>Rischi accettati per intero</b>: quelli di cui hai accettato (o segnato non applicabili) tutte le azioni. Restano tali e quali e restano nel registro. Un rischio con anche una sola azione non accettata resta aperto.</p>${tr.accepted.length ? `<ul class="risk-say">${tr.accepted.map(riskLine).join('')}</ul>` : '<p class="small">Nessuno.</p>'}
<p class="small">Situazione ipotetica, come se le azioni segnate «Rimediato» fossero fatte: quella reale la dice la prossima scansione. Il rischio dopo i rimedi non conta i rischi accettati, che però non spariscono. Vale solo per ciò che la scansione ha letto: quello che non ha visto (per esempio connettori dell’account, routine e skill nel cloud) resta fuori, vedi «Cosa non abbiamo visto». Se poggia su azioni «da confermare prima», è da confermare anche la previsione.</p>
<p><button class="btn" type="button" data-treat-save>Salva le decisioni</button> <span class="small" id="treat-msg" role="status"></span></p></section>`;
  const recommendations = remRows.length ? `<section id="raccomandazioni"><h2>Piano di rimedio: ${plural(remRows.length, 'azione consigliata', 'azioni consigliate')}</h2><p class="lead">Sono suggerimenti, dalla causa più grave: prima di applicarli guarda cosa cambiano e se vanno bene per come usi gli agenti. Per ogni azione scegli come gestisci il rischio.</p><div class="planbar"><div class="pick" role="group" aria-label="Azioni da mostrare"><span class="small">Mostra:</span><button type="button" data-planf="" aria-pressed="true">Tutte</button><button type="button" data-planf="no" aria-pressed="false">Da decidere (${remRows.filter(r => !tr?.decisions[r.key]).length})</button><button type="button" data-planf="yes" aria-pressed="false">Decise (${remRows.filter(r => tr?.decisions[r.key]).length})</button></div><button class="btn pri" type="button" data-treat-save>Salva decisioni (answers.json)</button></div>
<div class="tablewrap flat"><table class="plan list"><thead><tr><th>#</th><th>Azione</th><th>Descrizione</th><th>Cosa chiude</th><th>Cosa perdi</th><th class="treat">Gestione</th></tr></thead><tbody>${remRows.map(planRow).join('')}</tbody></table></div>
<p class="small"><b>Rimediato</b>: hai fatto la modifica; la prossima scansione lo verifica. <b>Accettato</b>: lasci le cose come stanno e accetti il rischio. <b>Non applicabile</b>: per qualunque motivo l’azione non si può applicare nel tuo caso; indicandolo ti assumi il rischio che resta.</p></section>${situation}`
    : '<section id="raccomandazioni"><h2>Piano di rimedio</h2><p>Nessuna azione da fare: non ci sono cause aperte.</p></section>';
  const unseenBox = `<section><h2>Cosa non abbiamo visto</h2><p class="small">${esc(unseen.join(' · '))}. Il risultato vale solo per quello che abbiamo letto: ${goto('copertura', 'metodo', 'copertura')}.</p>${hasAnswers ? '<p class="small">Il report tiene conto delle risposte al questionario, segnate come conosciute.</p>' : '<p class="small">Il <a href="#questionario" data-goto="questionario">questionario</a> aggiunge quello che dal PC non si vede: chi altro scrive negli spazi con istruzioni, cosa fanno gli agenti nel cloud, il contesto per le norme.</p>'}</section>`;
  const severityBox = C.length ? `<p class="small basis">${plural(OPEN.length, 'causa da sistemare', 'cause da sistemare')} · ${plural(entities, 'componente coinvolto', 'componenti coinvolti')} · ${plural(f.length, 'rilievo', 'rilievi')} in tutto · <span class="chip observed">confermate</span> ${OPEN.length - uncertainC} · <span class="chip deduced">dipendono da elementi incerti</span> ${uncertainC}${known ? ` · <span class="chip known">conosciuto</span> ${known}` : ''}</p>${bar}
${deducedOn.length ? `<p class="small basis deduced-note">Le capacità di ${esc(list(deducedOn.map(pl => pl.name)))} sono <b>dedotte dal catalogo</b>: i suoi strumenti integrati non sono elencati nei file di configurazione. I rilievi che ne dipendono sono marcati “dipendono da elementi incerti”.</p>` : ''}` : '';


  // ---- Rischi (Tappa 4): register, matrix, method.
  const FACT_IT: Record<string, string> = { 'exposure-direct': 'contenuti non fidati letti direttamente', 'exposure-indirect-1': 'contenuti non fidati attraverso un passaggio',
    'exposure-indirect-2': 'contenuti non fidati attraverso due o più passaggi', 'exposure-cloud': 'accesso dal cloud', 'exposure-latent': 'esposizione latente', 'known-malicious': 'pacchetto malevolo noto',
    'approval-no': 'azioni senza conferma', 'approval-partial': 'alcune azioni non chiedono conferma', 'approval-filtered': 'le azioni le controlla un modello, che chiede a te solo per alcune',
    'approval-unverified': 'conferma delle azioni non letta nella configurazione', 'approval-yes': 'conferma di ogni azione', 'sandbox-confined': 'i comandi restano nella cartella di lavoro, senza rete',
    'no-network-sandbox': 'invio all’esterno senza sandbox di rete', 'network-restricted': 'rete limitata (provata)', 'auto-mcp': 'strumenti MCP approvati automaticamente',
    supply: 'pacchetti senza versione fissata o con vulnerabilità note' };
  const DATA_IT: Record<string, string> = { credentials: 'credenziali', third: 'dati personali di altre persone', economic: 'dati economici', personal: 'dati personali propri', none: 'nessun dato sensibile' };
  // Confidence of each risk (4): how much it can be relied on, with the reasons in plain words.
  const CONF_IT: Record<string, [string, string]> = { high: ['Alta', 'hi'], medium: ['Media', 'med'], low: ['Bassa', 'low'] };
  const CREASON_IT: Record<string, string> = { tentative: 'poggia solo su elementi non letti nella configurazione (capacità dal catalogo, tracce, risposte)',
    'worst-case': 'viene da un componente sconosciuto, con le capacità supposte nel caso peggiore', experimental: 'viene solo da regole sperimentali, che interpretano testi o nomi',
    'partly-uncertain': 'una parte delle cause poggia su elementi non letti nella configurazione', declared: 'una parte poggia sulle risposte al questionario',
    'unverified-catalog': 'usa voci del catalogo non ancora verificate', 'approval-unverified': 'la modalità di conferma non è impostata in un file: vale quella predefinita della piattaforma, o una stima' };
  const confWhy = (r: Risk) => (r.confidence.reasons.length ? cap1(r.confidence.reasons.map(x => CREASON_IT[x] ?? x).join('; ')) : 'Tutto ciò su cui poggia è stato letto nella configurazione, con voci del catalogo verificate') + '.';
  const pts = (n: number) => (n > 0 ? `+${String(n).replace('.', ',')}` : String(n).replace('.', ','));
  const rsk = an?.risks ?? [];
  // Comparison with the previous scan (a picture of each moment): present before or new, and how the values moved.
  const RISK_CH: Record<string, string> = { new: 'nuovo rispetto alla scansione precedente', persistent: '',
    better: 'presente anche nella scansione precedente, con valori più bassi', worse: 'presente anche nella scansione precedente, con valori più alti' };
  const matrix = `<div class="tablewrap">${matrixOf(rsk)}</div>`;
  const chs = [...new Set(rsk.map(r => d?.byRisk[r.id]).filter(Boolean))], sameCh = rsk.length > 1 && chs.length === 1 && rsk.every(r => d?.byRisk[r.id]) ? chs[0] : '';
  // Matrix with one numbered point per risk, and the register in the same order (dashboard).
  const rskSorted = [...rsk].sort((a, b) => b.score - a.score);
  const rnum = new Map(rskSorted.map((r, i) => [r.id, i + 1]));
  const dotMx = `<div class="dotmx" role="img" aria-label="Matrice dei rischi: ${esc(rskSorted.map(r => `${rnum.get(r.id)} ${riskTitle(r)}, probabilità ${PL_IT[r.likelihood.value]}, impatto ${IL_IT[r.consequence.value]}`).join('; '))}">${[4, 3, 2, 1].map(pv => `<span class="ax">${cap1(PL_IT[pv])}</span>${[1, 2, 3, 4].map(cv => { const lv = levelOfScore(pv * cv), here = rskSorted.filter(r => r.likelihood.value === pv && r.consequence.value === cv);
    return `<span class="cell ${RL_CLASS[lv]}" title="Probabilità ${PL_IT[pv]}, impatto ${IL_IT[cv]}: livello ${RL_IT[lv].toLowerCase()}">${here.map(r => `<a class="dotr ${RL_CLASS[r.level]}" href="#rischio-${esc(r.id)}" data-scroll="rischio-${esc(r.id)}" title="${rnum.get(r.id)}. ${esc(riskTitle(r))}">${rnum.get(r.id)}</a>`).join('')}</span>`; }).join('')}`).join('')}<span></span>${[1, 2, 3, 4].map(cv => `<span class="ax">${cap1(IL_IT[cv])}</span>`).join('')}</div><div class="axl"><span>↑ probabilità</span><span>impatto →</span></div>`;
  const ruleLinks = (ids: string[]) => ids.map(id => goto('causa-' + id, 'dettagli', esc(C.find(c => c.id === id)!.rule))).join(', ');
  const regRow = (r: Risk) => `<tr id="rischio-${esc(r.id)}"><td class="num">${rnum.get(r.id)}</td><td><b>${esc(riskTitle(r))}</b>${pathsOfCauses(r.causes).length ? `<div class="small">${seeGraph(pathsOfCauses(r.causes))}</div>` : ''}${r.assets.length ? `<div class="small">Beni: ${esc(list(r.assets.map(name)))}</div>` : ''}${r.channels?.length ? `<div class="small">Da dove escono i dati: ${esc(list(r.channels.map(x => EXIT_IT[x])))}</div>` : ''}${an!.blindRisks.includes(r.id) ? '<div><span class="chip deduced">angolo cieco o convinzione errata su questo componente</span></div>' : ''}
<details class="plain why"><summary>Perché</summary><div class="small"><p>${esc(riskStory(r))}</p>
<p><b>Probabilità ${PL_IT[r.likelihood.value]}</b>: ${r.likelihood.factors.map(x => `${esc(FACT_IT[x.code] ?? x.code)} ${pts(x.points)}`).join('; ')}${r.likelihood.cap && r.likelihood.points > r.likelihood.cap ? ` (al massimo ${r.likelihood.cap}: esposizione indiretta)` : ''}</p>
<p><b>Impatto ${IL_IT[r.consequence.value]}</b>: ${r.consequence.data.length ? esc(list(r.consequence.data.map(d => DATA_IT[d] ?? d))) : r.kind === 'credential' ? 'credenziale' : 'dati non dichiarati'}${r.consequence.irreversible ? ', azioni irreversibili possibili' : ''}</p>
<p><b>Affidabilità ${CONF_IT[r.confidence.level][0].toLowerCase()}</b>: ${esc(confWhy(r))}</p>
<p>Cause: ${ruleLinks(r.causes)}${r.worst_case_causes ? `; nel caso peggiore di un componente sconosciuto anche ${ruleLinks(r.worst_case_causes)}` : ''}</p></div></details></td>
<td>${esc(name(r.agent ?? r.client ?? r.subject))}</td><td class="nowrap">${r.likelihood.value}×${r.consequence.value} = <b>${r.score}</b></td>
<td><span class="sev ${RL_CLASS[r.level]}">${RL_IT[r.level]}</span><div class="small">${r.above ? 'sopra la soglia' : 'entro la soglia'}</div>${r.worst_case_level ? `<div class="small" title="Se il componente che ASCESA non conosce facesse il peggio: non conta nel livello del report">nel caso peggiore: ${RL_IT[r.worst_case_level].toLowerCase()}</div>` : ''}${r.tentative ? '<span class="chip deduced">da confermare</span>' : ''}${r.experimental ? '<span class="chip deduced" title="Regola sperimentale: elencato, non conta nel livello">sperimentale</span>' : ''}${r.worst_case ? '<span class="chip deduced" title="Componente che ASCESA non conosce: livello calcolato nel caso peggiore, non conta nel livello del report">componente sconosciuto</span>' : ''}${!sameCh && d?.byRisk[r.id] && RISK_CH[d.byRisk[r.id]] ? `<div class="small">${esc(RISK_CH[d.byRisk[r.id]])}</div>` : ''}</td>
<td><span class="conf-lv ${CONF_IT[r.confidence.level][1]}" title="${esc(confWhy(r))}" tabindex="0">${CONF_IT[r.confidence.level][0]}</span></td></tr>`;
  const rischi = !an ? '' : `
<section class="card"><p class="small">Rischi possibili, ciascuno con i rilievi che lo causano, analizzati e confrontati con la tua soglia di accettazione. La gestione del rischio resta a te: la prossima scansione mostrerà se si è ridotto.${d ? ` ${sameCh === 'new' ? 'Tutti i rischi sono nuovi rispetto alla scansione precedente.' : sameCh === 'persistent' ? 'Tutti i rischi sono presenti come nella scansione precedente, con gli stessi valori.' : 'Rispetto alla scansione precedente sono segnati solo i rischi nuovi o con valori cambiati; gli altri sono presenti come prima.'}` : ''}</p>
<p class="small"><b>Soglia di accettazione:</b> ${THR_IT[an.threshold]}${answers?.risk_threshold ? ' (dalle tue risposte)' : ' (predefinita)'}. ${plural(rk?.above ?? 0, 'rischio è', 'rischi sono')} sopra la soglia. Come si calcola: ${goto('rischio-metodo', 'metodo', 'metodo di rischio')}.</p></section>
<div class="dgrid rk">
<section class="card" id="rischi"><h2>Matrice dei rischi</h2><p class="small">Probabilità × impatto. Ogni punto è un rischio del registro: passaci sopra o cliccalo.</p>${dotMx}</section>
<section class="card"><h2>Registro</h2><p class="small">${plural(rsk.length, 'rischio', 'rischi')}, dal punteggio più alto. «Perché» apre scenario, probabilità, impatto e cause.</p>
<div class="tablewrap flat"><table class="list reg"><thead><tr><th>#</th><th>Rischio</th><th>Su</th><th>P×I</th><th>Livello</th><th><span title="Quanto ci si può fidare del rischio: alta se tutto è stato letto nella configurazione, media se una parte poggia su risposte, voci non verificate o elementi non letti, bassa se poggia solo su questi o su un componente sconosciuto" tabindex="0">Affidabilità</span></th></tr></thead><tbody>${rskSorted.map(regRow).join('')}</tbody></table></div></section>
</div>`;

  // ---- Norme (Tappa 5): common controls evaluated once, impact on the norms, gap analysis ISO/IEC 42001.
  const CS_IT: Record<string, [string, string]> = { evidence: ['attuato con evidenza', 'ok'], declared: ['attuato (dichiarato)', 'known'], partial: ['parziale', 'med'],
    absent: ['assente', 'crit'], 'not-applicable': ['non applicabile', 'info'], 'not-evaluated': ['non valutato', 'info'], uncovered: ['non coperto', 'info'] };
  const PROOF_IT: Record<string, string> = { 'approval-each-action': 'conferma di ogni azione impostata nella configurazione', 'network-restricted': 'rete limitata per le piattaforme che inviano all’esterno',
    'packages-pinned': 'tutti i pacchetti MCP con versione fissata e senza vulnerabilità note' };
  const DEC_IT: Record<string, string> = { yes: 'sì, attuato', partial: 'in parte', no: 'no', unknown: 'non so' };
  const cmpl = an?.compliance;
  const normName = (id: string) => cmpl?.norms.find(n => n.id === id)?.name ?? id;
  const ctlRow = (c: NonNullable<typeof cmpl>['controls'][0]) => {
    // Norms in the order of the report (ISO/IEC 42001 first); a reference outside the scope of its norm is not listed.
    const inScope = (nid: string, ref: string) => !!cmpl!.norms.find(n => n.id === nid)?.refs.find(r => r.ref === ref)?.inScope;
    const byNorm = cmpl!.norms.map(n => n.id).filter(nid => c.refs.some(m => m.norm === nid && inScope(nid, m.ref)));
    const basisText = [
      c.causes.length ? `Rilievi: ${c.causes.map(id => goto('causa-' + id, 'dettagli', esc(C.find(x => x.id === id)?.rule ?? id))).join(', ')}` : '',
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
  const normCard = (n: NonNullable<typeof cmpl>['norms'][0]) => {
    // A norm that does not apply is read on all its references, to show where one would stand if it did.
    const base = n.applies === 'no' ? n.refs : n.refs.filter(r => r.inScope), scope = base.filter(r => r.state !== 'uncovered'), gaps = scope.filter(r => r.deviation);
    const out = base.length - scope.length, notReq = n.refs.length - base.length;
    const title = n.applies === 'no' ? `<b>${esc(n.name)}</b>` : `<a href="#norma-${esc(n.id)}" data-scroll="norma-${esc(n.id)}"><b>${esc(n.name)}</b></a>`;
    return `<div class="ncard"><div class="nhead">${title}${n.applies === 'voluntary' ? '' : n.applies === 'no' ? chip(['Non applicabile', 'info']) : chip(APPLIES_IT[n.applies])}</div>
${n.applies === 'voluntary' ? '' : `<p class="small">${esc(n.reason)}</p>`}
<div class="nbig"><b class="${gaps.length ? 'bad' : ''}">${gaps.length}</b> <span class="small">${gaps.length === 1 ? 'gap riscontrato' : 'gap riscontrati'} su ${plural(scope.length, 'requisito', 'requisiti')}${n.applies === 'no' ? ', se si applicasse' : ''}</span></div>
${stBar(scope)}<p class="small">${ST_ORDER.filter(s => scope.some(r => r.state === s)).map(s => `${scope.filter(r => r.state === s).length} ${esc(CS_IT[s][0])}`).join(' · ')}${out ? ` · ${out} fuori dal perimetro di ASCESA` : ''}${notReq ? ` · ${notReq} non richiesti nel tuo caso` : ''}</p>
${gaps.length ? `<p class="ntags">${gaps.map(r => `<span class="ntag" title="${esc(r.title)}">${esc(r.ref)}</span>`).join('')}</p>` : ''}</div>`;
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
${areas.map(ar => `<details class="plain"${scope.some(r => (r.area ?? '') === ar && r.deviation) ? ' open' : ''}><summary>${esc(ar || 'Riferimenti')} · ${scope.filter(r => (r.area ?? '') === ar && ['evidence', 'declared', 'partial', 'absent'].includes(r.state)).length} su ${scope.filter(r => (r.area ?? '') === ar).length} valutati</summary><table class="scale"><tbody>${scope.filter(r => (r.area ?? '') === ar).map(r => `<tr><td><b>${esc(r.ref)}</b> ${esc(r.title)}</td><td>${chip(CS_IT[r.state])}${r.deviation ? ' <span class="small"><b>scostamento rilevato</b></span>' : ''}</td><td class="small">${r.controls.map(id => goto('ctl-' + id, 'compliance', esc(id))).join(', ') || '—'}</td></tr>`).join('')}</tbody></table></details>`).join('')}</div>` : '';
    return `<section class="fwsec${touched.length ? '' : ' nodev'}" id="norma-${n.id}"><h2>${esc(n.name)}</h2>
${n.applies === 'voluntary' ? '' : `<p class="small">${chip(APPLIES_IT[n.applies])} ${esc(n.reason)}</p>`}
${squares(n)}
${touched.length ? `<h3>Riferimenti con scostamento</h3><ul class="outcomes">${touched.map(r => `<li><b>${esc(r.ref)}</b> ${esc(r.title)}: <b>scostamento rilevato</b> <span class="small">(${r.controls.filter(id => cmpl!.controls.find(c => c.id === id)?.deviation).map(id => goto('ctl-' + id, 'compliance', esc(id))).join(', ')})</span></li>`).join('')}</ul>` : '<p class="small">Nessuno scostamento rilevato sui controlli valutati.</p>'}
${gap || `<details class="plain nodev"><summary>Tutti i riferimenti mappati (${scope.length})</summary><table class="scale"><tbody>${scope.map(r => `<tr><td><b>${esc(r.ref)}</b> ${esc(r.title)}</td><td>${chip(CS_IT[r.state])}</td><td class="small">${r.controls.map(id => goto('ctl-' + id, 'compliance', esc(id))).join(', ')}</td></tr>`).join('')}</tbody></table></details>`}
</section>`;
  };
  // Filter (first real use): by default only the deviations; "everything" adds what was not evaluated or does not apply.
  const devs = cmpl ? cmpl.controls.filter(c => c.deviation).length : 0;
  // OWASP references hit by the causes: one cause counts once per reference.
  const asiHits = [...new Set(C.flatMap(c => (rules.rules.find(r => r.id === c.rule)?.refs ?? []).filter(x => x.startsWith('OWASP ASI')).map(x => x.slice(6))))].sort()
    .map(id => [id, C.filter(c => (rules.rules.find(r => r.id === c.rule)?.refs ?? []).includes('OWASP ' + id)).length] as [string, number]);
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
${n ? `<div id="asi-${esc(id)}" class="asilist" hidden><ul class="small">${cs.map(c => `<li><span class="sev ${SEV_CLASS[c.severity]}">${SEV_IT[c.severity]}</span> ${goto('causa-' + c.id, 'rilievi', esc(causeTitle(c.id)))}</li>`).join('')}</ul></div>` : ''}`; }).join('')}</div></section>`;
  const compliance = !cmpl ? '' : `
<div class="card amber"><p><b>Solo a titolo informativo.</b> È un self-assessment: indica dove guardare, non è una verifica di conformità né un parere legale. Per una valutazione ufficiale serve un auditor.</p><p>I controlli comuni sono valutati una volta e collegati alle norme. Un controllo è “attuato” solo con una prova nella configurazione; un rilievo su un controllo è uno <b>scostamento rilevato</b>.</p></div>
<div class="pick cfilter" role="group" aria-label="Cosa mostrare"><span class="small">Mostra:</span><button type="button" data-cmpl="dev">Solo gli scostamenti (${devs})</button><button type="button" data-cmpl="all">Tutto, anche i controlli non valutati e le norme che non si applicano</button></div>
${devs ? '' : '<p class="note devonly">Nessuno scostamento rilevato sui controlli valutati. Scegli “Tutto” per vedere anche ciò che non è stato valutato o non si applica.</p>'}

${cmpl.norms.some(x => x.applies === 'unknown') ? '<p class="note">Senza le risposte sul contesto alcune norme restano “da determinare”. <a href="#questionario" data-goto="questionario">Rispondi al questionario</a>.</p>' : ''}
<div class="kpis">${stat(String(cmpl.norms.length), 'norme analizzate', `${cmpl.norms.filter(n => n.applies !== 'no').length} si applicano, ${cmpl.norms.filter(n => n.applies === 'no').length} non applicabili e mostrate comunque`)}${stat(`${cmpl.controls.filter(c => ['evidence', 'declared', 'partial', 'absent'].includes(c.state)).length}<small> su ${cmpl.controls.filter(c => c.state !== 'not-applicable').length}</small>`, 'controlli comuni valutati', 'gli altri si valutano solo per dichiarazione o non hanno inneschi')}${stat(String(devs), devs === 1 ? 'controllo con scostamento' : 'controlli con scostamento', esc(cmpl.controls.filter(c => c.deviation).map(c => c.id).join(', ')), devs ? 'crit' : '')}${stat(`${Object.keys(OWASP_ASI).filter(id => asiCauses(id).length).length}<small> su 10</small>`, 'categorie OWASP Agentic toccate', plural(new Set(Object.keys(OWASP_ASI).flatMap(id => asiCauses(id).map(c => c.id))).size, 'causa', 'cause'))}</div>
<section id="norme-schede"><h2>Norme</h2><p class="small">${esc(SCOPE_NORMS)}</p><p class="small">Gap riscontrati: riferimenti della norma su cui è stato rilevato uno scostamento. Le norme che non si applicano al tuo contesto sono mostrate comunque, per sapere dove saresti.</p><div class="ncards">${cmpl.norms.map(normCard).join('')}</div></section>
${owasp}
<section id="controlli-comuni"><h2>Controlli comuni</h2><p class="small">Valutati ${cmpl.controls.filter(c => ['evidence', 'declared', 'partial', 'absent'].includes(c.state)).length} controlli su ${cmpl.controls.filter(c => c.state !== 'not-applicable').length} applicabili; ${cmpl.controls.filter(c => c.deviation).length} con scostamento rilevato.</p>
<div class="tablewrap"><table class="ctab"><thead><tr><th>Controllo</th><th>Stato</th><th>Su cosa si basa</th><th>Norme toccate</th></tr></thead><tbody>${cmpl.controls.map(ctlRow).join('')}</tbody></table></div></section>
${cmpl.norms.filter(n => n.applies !== 'no').map(normSection).join('')}`;

  // ---- Dettagli
  // Parallel accesses (C5): several sources on one destination are a list, not a chain.
  const parallel = (x: Finding): [string[], string] | null => x.rule === 'R9' ? [x.path.slice(0, -1), x.path[x.path.length - 1]] : x.rule === 'R8' ? [x.path.slice(1), x.path[0]] : null;
  const pathView = (x: Finding) => {
    const pl = parallel(x);
    return pl ? `<ul class="ents">${pl[0].map(s => `<li><b>${esc(name(s))}</b> → <b>${esc(name(pl[1]))}</b></li>`).join('')}</ul>` : `<span class="path">${pathText(x.path)}</span>`;
  };
  // Writers: components by name; sessions and routines grouped by kind, their original references in small type.
  const writers = (ids: string[]) => {
    const own = ids.filter(id => !grants.has(id)).map(id => esc(name(id)));
    const kinds = [...new Set(ids.filter(id => grants.has(id)).map(id => grants.get(id)!.grantee.kind))];
    const groups = kinds.map(k => { const gs = ids.filter(id => grants.get(id)?.grantee.kind === k).map(id => grants.get(id)!);
      return k === 'other' ? 'altri scrittori dichiarati nel questionario' : `${gs.length} ${esc((GRANTEE_IT[k] ?? [k, k])[gs.length === 1 ? 0 : 1])} <span class="small">(${gs.map(g => `<code>${esc(g.grantee.ref)}</code>`).join(', ')})</span>`; });
    return list([...own, ...groups]);
  };
  // Evidence in Italian, from the structured fields (C6); keys and values in their original form.
  // who: for R6, every agent the store gives instructions to (one line per cause).
  // Where the confirmation of the actions comes from: files and keys, or the mode the installed version starts with.
  const approvalWhy = (a: Agent | undefined): string => {
    const c = clients.get(a?.client ?? ''), ev = a?.approval.evidence ?? [];
    return [...ev.slice(0, 6).map(e => `<code>${esc(e.file)}</code> → <code>${esc(e.key)}</code> = <code>${esc(e.value)}</code>`), ...(ev.length > 6 ? [`e altre ${ev.length - 6} regole`] : []),
      ...(a?.approval.source ? [`modalità predefinita di ${esc(c?.label ?? c?.kind ?? '')}${c?.version ? ` ${esc(c.version)}` : ''}: nessun file la imposta`] : [])].join('; ');
  };
  const ACT_IT: Record<string, string> = { yes: 'ognuna chiede conferma', filtered: 'le controlla un modello, che chiede a te solo per alcune', partial: 'alcune non chiedono conferma', no: 'nessuna chiede conferma', unverified: 'dalla configurazione non risulta se chiedono conferma' };
  const evidenceIt = (x: Finding, who?: string[]): string => {
    const a = x.agent ? byId.get(x.agent) : undefined, c = a ? clients.get(a.client) : undefined;
    const legsOf = (ag: Agent | undefined) => `dati privati: ${esc(list(withCap(ag, 'P')) || '—')}; invio all’esterno: ${esc(list(withCap(ag, 'E')) || '—')}`;
    switch (x.rule) {
      case 'R1': return `Contenuti non fidati: ${esc(list(withCap(a, 'U')) || '—')}; ${legsOf(a)}.`;
      case 'R2': return `Contenuti non fidati attraverso ${pathText(a?.indirect_path.slice(0, -1) ?? [])}; ${legsOf(a)}.`;
      case 'R3': return `Azioni irreversibili: ${esc(list(withCap(a, 'A')))}; ${ACT_IT[a?.approval.act ?? 'unverified']}${a?.confined ? '; la sandbox tiene i comandi nella cartella di lavoro, senza rete' : ''}.`;
      case 'R5': return `“${esc(name(x.evidence[0]))}” non è nel catalogo.`;
      case 'R6': {
        const s = x.evidence[0], hop = x.path[x.path.indexOf(s) - 1], sync = hop && edgeOf(hop, s)?.type === 'syncs';
        return `${esc(name(s))} <code>${esc(storeOf(s)?.location ?? '')}</code> dà istruzioni ${esc(prepA(list(who ?? [name(x.agent)])))} e ci può scrivere ${writers(x.evidence.slice(1))}${sync ? ` (attraverso ${esc(name(hop))}, sincronizzata con lo stesso repository remoto)` : ''}.`;
      }
      case 'R7': { const s = (snap.secrets ?? []).find(y => y.id === x.evidence[0]) as { name: string; kind: string; file?: string } | undefined; return s ? `Credenziale <code>${esc(s.name)}</code>${s.file ? ` in <code>${esc(s.file)}</code>` : ''}, valore non conservato.` : esc(x.detail); }
      case 'R8': return `${plural(x.path.length - 1, 'piattaforma usa', 'piattaforme usano')} lo stesso account: ${esc(name(x.path[0]))}.`;
      case 'R9': {
        const gs = x.evidence.map(id => grants.get(id)!).filter(Boolean), g = gs[0], cl = clients.get(x.agent ?? '');
        const folder = g?.folders.find(fo => storeOf(x.path[x.path.length - 1])?.location === fo) ?? g?.folders[0] ?? '';
        const key = g && cl?.kind === 'claude-desktop' ? GRANT_KEY[g.grantee.kind] : undefined;
        return `${gs.length} ${esc((GRANTEE_IT[g?.grantee.kind ?? ''] ?? ['accesso', 'accessi'])[gs.length === 1 ? 0 : 1])} su <code>${esc(folder)}</code>${key ? `: <code>${esc(cl?.config_files?.[0] ?? '')}</code> → <code>${esc(key)}</code>` : ''}. Riferimenti: ${gs.map(y => `<code>${esc(y.grantee.ref)}</code>`).join(', ')}.`;
      }
      case 'R10': { const n = Object.values(c?.sandbox?.filesystem ?? {}).flat().length; return `<code>${esc(c?.config_files?.[0] ?? '')}</code> → <code>sandbox.enabled</code> = <code>false</code>${n ? `, con ${n} regole sui file scritte` : ''}.`; }
      case 'R11': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]); return `Il server <code>${esc(m?.name ?? '')}</code> avvia il pacchetto <code>${esc(m?.package ?? '')}</code> senza una versione fissata.`; }
      case 'R12': { const sec = (snap.secrets ?? []).find(y => y.id === x.evidence[0]); return `Credenziale <code>${esc(sec?.name ?? '')}</code> scritta in <code>${esc(x.evidence[1] || 'un file di configurazione')}</code>; il valore non viene conservato.${sec?.kind === 'permission-rule' ? ' È dentro un comando salvato tra i permessi.' : ''}`; }
      case 'R13': return approvalWhy(a);
      case 'R14': return (c?.auto_approved_mcp ?? []).map(e => `<code>${esc(e.file)}</code> → <code>${esc(e.key)}</code> = <code>${esc(e.value)}</code>`).join('; ') || esc(x.detail);
      case 'R15': return `${esc(name(x.path[0]))}: nessun responsabile dichiarato nel questionario.`;
      case 'R16': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), ad = rules.advisories?.advisories.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code> ${esc(m?.version ?? '')}: avviso <code>${esc(x.evidence[1])}</code>${ad?.aliases?.length ? ` (${esc(ad.aliases.join(', '))})` : ''}${ad?.ranges[0]?.fixed ? `, corretto dalla versione ${esc(ad.ranges[0].fixed)}` : ''}. Archivio ${esc(rules.advisories?.source ?? '')}, aggiornato al ${esc(rules.advisories?.updated ?? '')}.`; }
      case 'R25': { const m = (snap.mcp_servers ?? []).find(y => y.id === x.evidence[0]), e = rules.malicious?.entries.find(y => y.id === x.evidence[1]);
        return `<code>${esc(m?.package ?? '')}</code>${m?.version ? ` ${esc(m.version)}` : ''}: segnalato come malevolo in <code>${esc(x.evidence[1])}</code>${e ? (e.versions === '*' ? ', in tutte le versioni' : ', in questa versione') : ''}. Elenco ${esc(rules.malicious?.source ?? '')}, aggiornato al ${esc(rules.malicious?.updated ?? '')}.`; }
      case 'R17': { const f = [...(snap.instructions ?? []), ...(snap.skills ?? [])].find(y => y.id === x.evidence[0]); return `<code>${esc(f?.path ?? x.evidence[0])}</code> dice di scaricare codice ed eseguirlo; il testo non è stato conservato.`; }
      case 'R18': { const ag = (snap.agents ?? []).find(y => y.id === x.agent); return `${esc(ag?.name ?? x.agent ?? '')} si descrive di sola lettura, ma ${ag?.tools ? `ha gli strumenti <code>${esc(ag.tools.join(', '))}</code>` : 'ha tutti gli strumenti della piattaforma'}.`; }
      default: return esc(x.detail);
    }
  };
  // Concrete remedies (F1): the platform's file, key, value and block; the space involved by name.
  const kindOf = (id: string | null) => { if (!id) return undefined; const a = byId.get(id), g = grants.get(id); return a ? clients.get(a.client)?.kind : g ? clients.get(g.client)?.kind : clients.get(id)?.kind; };
  const fileFor = (file: string, kinds: string[] | undefined) => snap.clients.filter(c => !kinds || kinds.includes(c.kind)).flatMap(c => (clients.get(c.id)?.config_files ?? [])).find(p => p.endsWith(file)) ?? file;
  // The remedy checked by the engine on a copy of the snapshot (1.3).
  const REMEDY_IT: Record<string, [string, string]> = { closes: ['rimedio verificato: chiude la causa', 'ok'], partial: ['parziale: riduce, non chiude', 'med'],
    none: ['non chiude nella simulazione: va completato', 'crit'], manual: ['effetto non calcolabile in anticipo: applica il rimedio e rilancia la scansione per verificarlo', 'info'],
    applied: ['rimedio già applicato: la gravità mostrata ne tiene conto', 'ok'] };
  const shownFix = new Map<string, [string, string]>();
  const remedy = (rid: string, fs: Finding[], cid: string, again = '') => {
    const kinds = new Set(fs.flatMap(x => [x.agent, ...x.path, ...x.evidence]).map(kindOf).filter((k): k is string => !!k));
    const rs = an?.remedies[cid];
    const all = t(rid).fixes ?? [];
    const fixes = all.filter(fx => (!fx.os || fx.os.includes(snap.host.os)) && (!fx.clients || fx.clients.some(k => kinds.has(k))));
    const docs = (fx: (typeof all)[0]) => !fx.key ? '' : fx.docs ? ` <span class="small" title="${esc(fx.docs.source)}">(verificata sulla documentazione il ${esc(fx.docs.checked)})</span>` : ' <span class="small">(non verificata sulla documentazione)</span>';
    const space = spaceOf(fs[0]);
    const note = (s: string) => esc(s).replace(/\{spazio\}/g, space ? `<b>${esc(name(space))}</b>` : 'lo spazio indicato');
    return `<dt>Cosa fare</dt><dd>${rs ? `${chip(REMEDY_IT[rs])} ` : ''}${again ? `Come per ${again}.` : esc(t(rid).remediation)}${fixes.length ? `<ul class="fixes">${[...new Set(fixes.map(fx => { const sig = [fx.file, fx.key, fx.value, fx.note, fx.block].join('|'), seen = shownFix.get(sig);
      // Only a change with a file, a key or a block is pointed to; a one-line advice is shorter than the pointer.
      // A cause of a rule met again already points to the first one: its one-line advice is not repeated.
      if (seen && again && !fx.key && !fx.block) return '';
      if (seen && (fx.key || fx.block)) return `<li class="small">Stessa modifica descritta in ${goto('causa-' + seen[1], 'rilievi', seen[0])}${fx.key ? `: chiave <code>${esc(fx.key)}</code>` : ''}.</li>`;
      if (!seen) shownFix.set(sig, [`${rid} (${list([...new Set(fs.map(x => name(x.agent)))])})`, cid]); return `<li>${fx.file ? `File <code>${esc(fileFor(fx.file, fx.clients))}</code>` : ''}${fx.key ? `${fx.file ? ' · ' : ''}chiave <code>${esc(fx.key)}</code>` : ''}${fx.value ? ` = <code>${esc(fx.value)}</code>` : ''}${docs(fx)}${fx.file || fx.key ? '<br>' : ''}${note(fx.note)}${fx.block ? `<pre class="block"><code>${esc(fx.block.trimEnd())}</code></pre>` : ''}</li>`; }))].join('')}</ul>` : ''}</dd>
${space ? `<dt>Spazio coinvolto</dt><dd><b>${esc(name(space))}</b> <code>${esc(storeOf(space)?.location ?? '')}</code></dd>` : ''}`;
  };
  // Hooks: commands the client runs by itself; the origin says who wrote them.
  const hooksOf = (id: string) => {
    const hs = snap.clients.find(c => c.id === id)?.hooks ?? [];
    return hs.length ? `<p class="small"><b>Comandi automatici (hook)</b></p><table class="items"><tbody>${hs.map(h => `<tr><td>${esc(h.event)}${h.matcher ? ` · ${esc(h.matcher)}` : ''}</td><td><code>${esc(h.command)}</code>${h.script ? ` <code>${esc(h.script)}</code>` : ''}</td><td>${esc(ORIGIN_IT[h.origin] ?? h.origin)}${h.provenance ? ` (${esc(h.provenance)})` : ''}</td></tr>`).join('')}</tbody></table>` : '';
  };
  const SOURCE_IT: Record<string, [string, string]> = { config: ['rilevato', 'observed'], catalog: ['dedotto dal catalogo', 'deduced'], trace: ['solo traccia', 'deduced'], declared: ['conosciuto', 'known'] };
  const srcChip = (s: string) => `<span class="chip ${SOURCE_IT[s][1]}">${SOURCE_IT[s][0]}</span>`;
  const APPROVAL_IT: Record<string, string> = { yes: 'confermi ogni azione', filtered: 'azioni controllate da un modello', partial: 'alcune azioni senza conferma', no: 'azioni senza conferma' };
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
  // Each list of tools is spelled out once in the tab, the first time (the worst cause); later sentences point back to it.
  const saidOnce = new Set<string>();
  const ruleFirst = new Map<string, [string, string]>();
  const once = (s: string) => { if (!saidOnce.has(s)) { saidOnce.add(s); return s; } return / con /.test(s) ? s.replace(/ con .*?(?= e può |\.$)/g, '').replace(/\.$/, ' (strumenti elencati sopra).') : s; };
  // What every cause rests on: evidence, inference, declared, not available. Grants by kind, not one by one.
  const basisName = (id: string) => { const g = grants.get(id); return g ? (g.grantee.kind === 'other' ? 'altri scrittori dichiarati nel questionario' : `permessi a ${(GRANTEE_IT[g.grantee.kind] ?? [g.grantee.kind, g.grantee.kind])[1]}`) : name(id); };
  const basisLine = (fs: Finding[]) => { const html = basisParts(basisOf(res, fs, basisName)).map(([k, v]) => `<b>${k}:</b> ${esc(v)}`).join('<br>');
    if (saidOnce.has(html)) return 'Gli stessi elementi della causa sopra.'; saidOnce.add(html); return html; };
  const confChip = (c: string) => c === 'confirmed' ? '<span class="chip observed" title="Regge con i soli elementi rilevati nella configurazione">confermato</span>' : '<span class="chip deduced" title="Senza gli elementi incerti il rilievo non regge">dipende da elementi incerti</span>';
  // An uncertain cause is never presented as a demonstrated vulnerability: it says so first, and what to check.
  const tbcBlock = (fs: Finding[]) => { const xs = toConfirm(res, fs, basisName);
    return `<dt class="tbc">Da confermare</dt><dd class="tbc">${esc(NOT_PROVEN)} ${xs.length ? `Per confermarla verifica: ${esc(xs.join('; '))}.` : 'Per confermarla verifica gli elementi indicati in «Su cosa poggia».'}</dd>\n`; };
  // One line on why, from the evidence of the first finding, for the row of the cause (the full text is inside).
  const shortWhy = (x: Finding) => { const s = evidenceIt(x).replace(/<br>/g, ' · ').replace(/<[^>]+>/g, ''); return s.length > 160 ? s.slice(0, s.lastIndexOf(' ', 157)).replace(/&[a-z#0-9]*$/i, '') + '…' : s; };
  // Severity of the rule against the level of the risk it causes: different when likelihood or impact move it.
  const riskOf = (cid: string) => (an?.risks ?? []).flatMap(r => (r.causes.includes(cid) ? [r.level] : r.worst_case_causes?.includes(cid) ? [r.worst_case_level ?? r.level] : [])).sort((a, b) => LEVELS.indexOf(b) - LEVELS.indexOf(a))[0];
  const levelNote = (c: typeof res.causes[0]) => { const level = riskOf(c.id);
    return level && level !== c.severity ? `<span class="small risklv" title="Gravità: quanto è seria in sé questa combinazione. Rischio: quanto è probabile qui e quanto danno farebbe, ed è ciò che conta nel livello del report">rischio ${esc(RL_IT[level].toLowerCase())}</span>` : ''; };
  const findings = res.causes.map(c => {
    const fs = f.filter(x => c.findings.includes(x.id));
    const asm = groupNotes([...new Set(fs.flatMap(x => x.assumptions))]);
    const ents = c.entities.map(name);
    const pl = parallel(fs[0]);
    const who = (GRANTEE_IT[grants.get(fs[0].path[0])?.grantee.kind ?? ''] ?? ['', 'sessioni remote e routine cloud'])[1];
    const why = fs[0].rule === 'R9' && pl ? [`Le ${who} ricevono richieste da fuori, che da questo PC non si vedono: per questo sono trattate come ingresso di contenuti non fidati. ${name(pl[1])} è raggiungibile perché il permesso consente loro di lavorarci.`]
      : pl ? [] : reasoning(fs[0].path);
    const ch = d?.byCause[c.id], imp = an?.impact.byCause[c.id], sc = scenarioIdx.get(c.id);
    const first = ruleFirst.get(c.rule), again = first ? goto('causa-' + first[1], 'rilievi', first[0]) : '';
    if (!first) ruleFirst.set(c.rule, [`${c.rule} (${list(ents)})`, c.id]);
    const storyOrWhy = sc !== undefined ? `<dt>Come potrebbe succedere</dt><dd><ol class="story">${scenarios[sc].steps.map(st => `<li>${esc(once(st.t))}</li>`).join('')}</ol><a class="btn" href="#grafo" data-goto="stato" data-agent="${esc(scenarios[sc].agent)}" data-scenario="${sc}">▶ Guarda nel grafo</a></dd>`
      : why.length ? `<dt>Perché</dt><dd>${esc(why.map(once).join(' '))}</dd>` : '';
    const restates = (c.rule === 'R1' || c.rule === 'R2') && !!storyOrWhy;
    const IMP_IT: Record<string, [string, string]> = { high: ['impatto alto: dati sensibili', 'high'], low: ['impatto basso: nessun dato sensibile', 'ok'] };
    // What rests on the answers (M2): declared items, declared writers, the effect of a declaration on a space.
    // Declared items are in "Su cosa poggia": here only declared writers and the effect of a declaration.
    const decl = [...[...new Set(fs.flatMap(x => x.path))].filter(id => grants.get(id)?.grantee.kind === 'other').map(id => esc(name(id))),
      ...fs.filter(x => x.declared).slice(0, 1).map(x => x.declared!.effect === 'lowered'
        ? `Hai dichiarato che in ${esc(name(x.declared!.store))} scrivi solo tu e la configurazione non mostra altri scrittori esposti: gravità abbassata da ${esc(SEV_IT[x.base_severity].toLowerCase())} a ${esc(SEV_IT[x.severity].toLowerCase())}.`
        : `Hai dichiarato che in ${esc(name(x.declared!.store))} scrivi solo tu, ma la configurazione mostra che ci possono scrivere ${esc(list(x.declared!.writers.map(name)))}: la gravità resta.`)];
    return `
<details class="${SEV_CLASS[c.severity]} cause" id="causa-${esc(c.id)}" data-ents="${esc(uniqS(fs.map(x => x.agent ?? '')).filter(Boolean).join(' '))}"><summary class="crow"><span><span class="sev ${SEV_CLASS[c.severity]}">${SEV_IT[c.severity]}</span>${levelNote(c) ? `<br>${levelNote(c)}` : ''}</span><span class="title"><b>${esc(c.rule)}</b> ${esc(t(c.rule).title)}</span><span>${esc(list(ents))}</span><span class="small cwhy">${shortWhy(fs[0])}</span><span class="small">${c.confidence === 'confirmed' ? 'confermato' : 'da confermare'}${c.basis === 'declared' ? '<br><span class="chip known" title="Esiste solo per le tue risposte al questionario">conosciuto</span>' : ''}${c.experimental ? '<br><span class="chip deduced" title="Regola sperimentale: elencata, non conta nel livello finché lo studio pilota non ne misura la precisione">sperimentale</span>' : ''}${fs.some(x => x.worst_case?.length) ? `<br><span class="chip deduced" title="${c.worst_case ? 'Componente che ASCESA non conosce: gravità nel caso peggiore, non conta nel livello del report' : 'In parte si basa sul caso peggiore assunto per un componente che ASCESA non conosce'}">componente sconosciuto</span>` : ''}${ch ? `<br>${chip(CH_IT[ch])}${originOf(c.id) && originOf(c.id) !== 'environment' ? ` <span class="small" title="${esc(ORIG_IT[originOf(c.id)!][1])}">${esc(ORIG_IT[originOf(c.id)!][0])}</span>` : ''}` : ''}${imp && IMP_IT[imp] ? `<br>${chip(IMP_IT[imp])}` : ''}</span></summary>
<div class="body"><dl>
${c.confidence === 'uncertain' ? tbcBlock(fs) : ''}<dt>Cosa significa</dt><dd>${again ? `<span class="small">Come per ${again}.</span>` : esc(t(c.rule).summary)}</dd>
<dt>${fs.length > 1 ? 'Componenti coinvolti' : pl ? 'Accessi' : 'Percorso'}</dt><dd>${fs.length > 1 ? `<ul class="ents">${fs.map(x => `<li><b>${esc(name(x.agent))}</b>: ${pathView(x)}</li>`).join('')}</ul>` : pathView(fs[0])}${pathsOfCauses([c.id]).length ? `<div class="small">${seeGraph(pathsOfCauses([c.id]))}</div>` : ''}</dd>
${storyOrWhy}
<dt>Su cosa poggia</dt><dd class="small">${basisLine(fs)}</dd>
${restates ? '' : `<dt class="obs">Dalla scansione</dt><dd class="obs">${c.rule === 'R6' ? evidenceIt(fs[0], fs.map(x => name(x.agent))) : fs.map(x => evidenceIt(x)).join('<br>')}</dd>`}
${asm.length ? `<dt>Da sapere</dt><dd>${asm.map(esc).join('<br>')}</dd>` : ''}
${decl.length ? `<dt class="decl">Dalle tue risposte</dt><dd class="decl">${decl.join('<br>')}</dd>` : ''}
${remedy(c.rule, fs, c.id, again)}
${t(c.rule).check && !again ? `<dt>Quando non è più presente</dt><dd class="small">${esc(t(c.rule).check!)}</dd>` : ''}
${fs.some(x => x.severity !== x.base_severity) ? `<dt>Gravità</dt><dd>ridotta da ${SEV_IT[fs[0].base_severity].toLowerCase()} perché approvi ogni azione</dd>` : ''}
<dt>Riferimenti</dt><dd>${esc(fs[0].refs.join(', '))}</dd>
</dl><details class="plain tech"><summary>Identificativi tecnici</summary><p class="small">Causa <code>${esc(c.id)}</code> · regola ${esc(c.rule)} · rilievi ${fs.map(x => `<code>${esc(x.id)}</code>`).join(', ')}<br>Componenti: ${[...new Set(fs.flatMap(x => [...(x.agent ? [x.agent] : []), ...x.path]))].map(id => `<code>${esc(id)}</code>`).join(' ')}</p></details></div></details>`;
  }).join('');
  // Controls run (2.1): every rule with the outcome on each subject. No findings means something only next to this list.
  const adv = rules.advisories;
  const controlsBox = `<section id="controlli"><h2>Controlli eseguiti</h2><p class="lead">${coverageLine} I controlli falliti sono le cause elencate sopra. “Superato” vale solo per ciò che la configurazione mostra; un componente non visibile dal computer è “non valutato”, mai superato.</p>
<p class="small">${adv ? `Vulnerabilità note: archivio ${esc(adv.source)}, aggiornato al ${esc(adv.updated)}, ${plural(adv.advisories.length, 'avviso', 'avvisi')} per ${plural(adv.packages_checked.length, 'pacchetto', 'pacchetti')} del catalogo. Un avviso pubblicato dopo quella data non è nel confronto.` : 'Archivio delle vulnerabilità note non disponibile: il confronto delle versioni non è stato fatto.'} ${rules.malicious ? `Pacchetti malevoli noti: elenco ${esc(rules.malicious.source)}, aggiornato al ${esc(rules.malicious.updated)}, controllato su tutti i pacchetti dei server, anche fuori dal catalogo.` : 'Elenco dei pacchetti malevoli non disponibile: il controllo non è stato fatto.'}</p>
<details class="plain"><summary>Esito di ogni controllo</summary><div class="tablewrap"><table class="scale"><thead><tr><th>Regola</th><th>Controllo</th><th>Esito per elemento</th></tr></thead><tbody>${rules.rules.map(r => {
    const mine = ctl.filter(k => k.rule === r.id);
    const groups = new Map<string, { o: string; note?: string; subs: string[] }>();
    for (const k of mine) { const key = `${k.outcome}|${k.note ?? ''}`, g = groups.get(key) ?? { o: k.outcome, note: k.note, subs: [] }; if (k.subject !== '-') g.subs.push(name(k.subject)); groups.set(key, g); }
    return `<tr><td><b>${esc(r.id)}</b></td><td class="small">${esc(t(r.id).title)}<br>${(['failed', 'passed', 'not-evaluated', 'not-applicable'] as const).filter(o => cnt(r.id, o)).map(o => `${cnt(r.id, o)} ${OUTC[o][0]}`).join(' · ')}</td><td class="small">${[...groups.values()].map(g => `${chip(OUTC[g.o])} ${esc(list(g.subs))}${g.note ? ` <span class="small">(${esc(g.note)})</span>` : ''}`).join('<br>')}</td></tr>`;
  }).join('')}</tbody></table></div></details></section>`;
  // Coverage (C8): one row per place, with the instruction files and the spaces the findings rest on.
  const rows = new Map<string, { source: string; location: string; status: string; details: string[] }>();
  const addRow = (source: string, location: string, status: string, detail?: string) => {
    if (!location) return;
    const r = rows.get(location) ?? { source, location, status, details: [] };
    if (detail && !r.details.includes(detail)) r.details.push(detail);
    rows.set(location, r);
  };
  snap.coverage.searched.forEach(s => addRow(CLIENT_IT[s.source] ?? s.source, s.location, s.status, s.detail ? detailIt(s.detail) : undefined));
  (snap.instructions ?? []).forEach(i => addRow(name(i.client), i.path, 'found', 'file di istruzioni'));
  (snap.agents ?? []).forEach(a => a.path && addRow(name(a.client), a.path, 'found', `istruzioni dell’agente ${a.name}${a.confidence === 'possible' ? ' (possibile)' : ''}`));
  (snap.skills ?? []).forEach(k => k.path && addRow(name(k.client), k.path, 'found', `skill ${k.name}`));
  (snap.stores ?? []).forEach(s => addRow('spazio', s.location, 'found', `spazio “${s.label ?? s.location}”${s.kind === 'git-repo' ? ', repository' : ''}`));
  const coverage = `<div class="tablewrap"><table><thead><tr><th>Fonte</th><th>Posizione</th><th>Esito</th></tr></thead><tbody>
${[...rows.values()].map(s => `<tr><td>${esc(s.source)}</td><td><code>${esc(s.location)}</code></td><td>${esc(STATUS_IT[s.status] ?? s.status)}${s.details.length ? `<br><span class="small">${esc(s.details.join(' · '))}</span>` : ''}</td></tr>`).join('')}
</tbody></table></div>`;
  // Method and scope (A1, A2): reachable from the summary.
  const found = [...rows.values()].filter(r => r.status === 'found').length;
  const searchedKinds = [...new Set(snap.coverage.searched.map(s => s.source))].filter(k => !snap.clients.some(c => c.kind === k));
  const metodo = `
<section id="metodo"><h2>Metodo e perimetro</h2>
<dl class="method">
<dt>Obiettivo</dt><dd>Capire quanto sono esposti gli agenti AI di questo computer: cosa possono leggere, dove possono scrivere, da dove entrano contenuti non fidati e da dove i dati possono uscire.</dd>
<dt>Perimetro</dt><dd>Computer: ${esc(OS_IT[snap.host.os] ?? snap.host.os)}${snap.host.os_version ? ` ${esc(snap.host.os_version)}` : ''} · utente: Utente locale (nome non registrato)<br>Piattaforme analizzate: ${esc(list(platforms.map(p => productLine(p) && productLine(p) !== p.name ? `${p.name} (${productLine(p)})` : p.name)) || 'nessuna')}${subagents.length ? ` · agenti: ${subagents.length}` : ''}${searchedKinds.length ? `<br>Cercate ma non trovate o non lette: ${esc(list(searchedKinds.map(k => CLIENT_IT[k] ?? k)))}` : ''}</dd>
<dt>Data e ora</dt><dd>${esc(when)}</dd>
<dt>Eseguita da</dt><dd>Utente locale (nome non registrato), con ASCESA in sola lettura: nessun file del computer è stato modificato e nessun dato è stato inviato.</dd>
<dt>Fonti lette</dt><dd>${plural(found, 'posizione letta', 'posizioni lette')}: file di configurazione delle piattaforme, file di istruzioni, definizioni degli agenti e spazi. Elenco completo nella ${goto('copertura', 'dettagli', 'copertura')}.</dd>
<dt>Cosa è escluso</dt><dd>Elencato più sotto, in «Cosa non abbiamo visto».</dd>
<dt>Cosa non è</dt><dd>${esc(SCOPE_NOT)}</dd>
<dt>Avvertenza</dt><dd>${esc(DISCLAIMER)}</dd>
<dt>Limiti noti</dt><dd><ul class="small"><li>Legge la configurazione, non osserva cosa fanno gli agenti: ogni rilievo dice cosa la configurazione consente.</li><li>Quando la configurazione non elenca gli strumenti integrati, le capacità vengono dal catalogo e possono essere incomplete per le versioni più recenti.</li><li>Gli agenti nel cloud e i connettori degli account si vedono solo in parte dal computer.</li><li>Gli accessi concessi a sessioni e routine restano finché non vengono revocati: dal computer non si vede se sono ancora usati.</li><li>Le capacità di una voce del catalogo sono verificate solo se una persona le ha controllate su una fonte dichiarata negli ultimi sei mesi; le altre voci sono bozze e i rilievi che ne dipendono lo dicono.</li><li>Le regole sperimentali (${esc(rules.rules.filter(r => r.status === 'experimental').map(r => r.id).join(', ') || 'nessuna')}) interpretano testi o nomi: i loro rilievi sono elencati ma non contano nel livello finché lo studio pilota non ne misura la precisione.</li><li>Il risultato vale alla data della scansione.</li></ul></dd>
</dl>
<h3 id="scala">Scala di gravità</h3>
<div class="tablewrap"><table class="scale"><thead><tr><th>Gravità</th><th>Quando</th><th>Esempio</th></tr></thead><tbody>${SCALE.map(([g, crit, ex]) => `<tr><td><b>${esc(g)}</b></td><td class="small">${esc(crit)}</td><td class="small">${esc(ex)}</td></tr>`).join('')}</tbody></table></div>
<p class="small"><b>Gravità dei rilievi</b>: la scala qui sopra classifica le vulnerabilità. Una gravità si riduce solo con la prova, nella configurazione, che ogni azione viene approvata.</p>
<h3 id="rischio-metodo">Metodo di rischio</h3><p class="small">Valutazione del rischio secondo la ISO 31000: contesto (questionario), identificazione (scenari dai rilievi), analisi (probabilità e impatto), ponderazione (soglia di accettazione). Il trattamento lo decide chi usa lo strumento, nel ${goto('raccomandazioni', 'piano', 'piano di rimedio')}, dove per ogni azione sceglie se rimediare o accettare il rischio; la scansione successiva ne misura l’effetto. ISO 31000 non prescrive un metodo: questo è il metodo di ASCESA. Attività corrispondenti nel NIST AI RMF: GOVERN 1.3, MAP 5.1, MEASURE 2.7. Etichette dei livelli sul modello del NIST SP 800-30.</p>
<p class="small"><b>Probabilità</b> (bassa, media, alta, critica = 1-4), solo da esposizione e impostazioni lette nella configurazione: trifecta diretta 3 punti; indiretta 2 con un passaggio, 1 con più passaggi (al massimo probabilità 3); approvazione assente +1, non verificata +0,5, provata −1; invio all’esterno senza sandbox di rete +1, rete limitata −1; strumenti MCP approvati automaticamente +1; pacchetti senza versione o con vulnerabilità note +1. Fino a 1,5 punti = 1, fino a 2,5 = 2, fino a 3,5 = 3, oltre = 4. La conoscenza non entra nella probabilità: è un indicatore a parte, segnalato accanto al rischio.</p>
<p class="small"><b>Impatto</b> (basso, medio, alto, critico = 1-4): credenziali o dati personali di altre persone 4; dati economici o personali propri 3; dati non dichiarati 2; nessun dato sensibile 1; +1 se il componente può compiere azioni irreversibili.</p>
<p class="small"><b>Livello</b> = probabilità × impatto: basso 1-3, medio 4-6, alto 8-9, critico 12-16. Il livello del report è quello del rischio più alto.</p>
<p class="small"><b>Incertezza</b>: un rischio che poggia solo su elementi incerti (capacità dedotte dal catalogo, voci non verificate) è «da confermare», e accanto al livello si dice quale sarebbe con i soli rischi confermati. I rischi di regole sperimentali e quelli calcolati nel caso peggiore per componenti sconosciuti sono elencati ma non fissano il livello. Ciò che non è stato visto non entra nel calcolo: non è né sicuro né insicuro.</p>
<p class="small"><b>Affidabilità</b> di ogni rischio, nel registro: <b>alta</b> se tutto ciò su cui poggia è stato letto nella configurazione, con voci del catalogo verificate; <b>media</b> se una parte poggia su risposte al questionario, su voci del catalogo non verificate, su elementi non letti o su un’approvazione che non si legge in un file; <b>bassa</b> se poggia solo su elementi non letti, solo su regole sperimentali o su un componente sconosciuto supposto nel caso peggiore. Non cambia il livello: dice quanto verificarlo prima di agire.</p>
<p class="small"><b>In questo report:</b> ${levelReason}</p>
<h3>Glossario</h3><dl class="gloss">${GLOSSARY.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
<h3 id="legenda">Legenda</h3>
<p class="small">I codici e i simboli che compaiono nelle schede.</p>
<h4>Regole</h4>
<div class="tablewrap"><table class="scale legend-rules"><thead><tr><th>Codice</th><th>Cosa segnala</th></tr></thead><tbody>${rules.rules.map(r => `<tr><td><b>${esc(r.id)}</b></td><td class="small">${esc(t(r.id).title)}${r.status === 'experimental' ? ' <span class="chip">sperimentale: non conta nel livello</span>' : ''}</td></tr>`).join('')}</tbody></table></div>
<h4>Capacità degli strumenti</h4><dl class="gloss legend-dl">${(Object.keys(CAP_IT) as Cap[]).map(k => `<dt>${k}</dt><dd>${esc(CAP_IT[k])}</dd>`).join('')}</dl>
<h4>Simboli del grafo</h4><dl class="gloss legend-dl"><dt>Linea tratteggiata</dt><dd>Un percorso che non conta nel livello: viene da una regola sperimentale o dal caso peggiore di un componente sconosciuto.</dd><dt>× rossa</dt><dd>Un collegamento che la modifica simulata toglie.</dd><dt>da solo</dt><dd>Un agente che lavora nel cloud senza nessuno davanti allo schermo.</dd><dt>Lettere sul nodo</dt><dd>Le capacità della piattaforma o dell’agente, con le lettere qui sopra.</dd><dt>Dove esce</dt><dd>Le uscite dei dati, secondo il catalogo: Web (richieste a qualsiasi indirizzo: browser, fetch, comandi), Messaggi a persone (email, chat, commenti, inviti), Condivisione e pubblicazione (permessi, link pubblici, siti e repository pubblicati). Internet quando il canale non è noto: componente sconosciuto o voce senza canale.</dd></dl>
</section>`;
  type Cov = { location: string; status: string; sha256?: string; modified?: string; keys?: { key: string; value: string }[] };
  const withProof = (snap.coverage.searched as Cov[]).filter(s => s.sha256);
  const appendix = `<section id="appendice"><h2>Appendice delle evidenze</h2>${withProof.length
    ? `<p class="lead">Per ogni file letto: impronta SHA-256, data di modifica e le sole chiavi usate con il loro valore (mai i segreti). Chi ha accesso agli stessi file può verificare senza rifare la scansione.</p><div class="tablewrap"><table class="scale"><thead><tr><th>File</th><th>Impronta e modifica</th><th>Chiavi usate</th></tr></thead><tbody>${withProof.map(s => `<tr><td><code>${esc(s.location)}</code></td><td class="small"><code>${esc(s.sha256!.slice(0, 16))}…</code><br>${esc(s.modified ?? '')}</td><td class="small">${(s.keys ?? []).map(k => `<code>${esc(k.key)}</code> = <code>${esc(k.value)}</code>`).join('<br>') || '—'}</td></tr>`).join('')}</tbody></table></div>`
    : `<p class="small">Questo snapshot viene dal collettore ${esc(snap.collector?.version ?? '')}, che non registra impronte e chiavi dei file letti. Una nuova scansione le aggiunge.</p>`}</section>`;
  // Annex (1.11): the answers the report rests on, so that the printed copy shows them too.
  const TRI_IT: Record<string, string> = { yes: 'sì', no: 'no', unknown: 'non so', personal: 'solo per me', organisation: 'per lavoro o per un’organizzazione',
    public: 'pubblico', private: 'privato', none: 'nessuno', people: 'altre persone', cloud: 'routine o automazioni nel cloud',
    web: 'pagine web', email: 'email', files: 'file condivisi', other: 'altro', third: 'dati personali di altre persone', economic: 'dati economici', credentials: 'credenziali' };
  const CTX_IT: Record<string, string> = { use: 'Uso degli agenti', personal_data: 'Dati personali di altre persone', card_data: 'Dati di carte di pagamento', high_risk_area: 'Decisioni su persone in ambiti sensibili' };
  const v = (x: unknown) => (Array.isArray(x) ? x : [x]).map(y => TRI_IT[String(y)] ?? String(y)).join(', ');
  const ans: [string, string][] = !answers ? [] : [
    // Knowledge block: the answer given for each item, as the knowledge index reads it.
    ...(K?.items ?? []).filter(i => i.belief !== undefined).map(i => [`${i.question} · ${i.label}`, TRI_IT[i.belief!] ?? i.belief!] as [string, string]),
    ...(K?.novelty ?? []).map(x => [`Elemento nuovo: ${x.label}`, x.state === 'known' ? 'lo sapevo' : 'non lo sapevo o nessuna risposta'] as [string, string]),
    ...Object.entries(answers.owners ?? {}).map(([id, o]) => [`Responsabile di ${name(id)}`, o] as [string, string]),
    ...Object.entries(answers.needs ?? {}).flatMap(([p, m]) => Object.entries(m).map(([e, x]) => [`${name(p)} ha bisogno di ${e}`, v(x)] as [string, string])),
    ...(answers.meta?.responder ? [['Chi ha risposto', `${answers.meta.responder}${answers.meta.date ? `, il ${answers.meta.date}` : ''}`] as [string, string]] : []),
    ...Object.entries(answers.context ?? {}).map(([k, x]) => [CTX_IT[k] ?? k, v(x)] as [string, string]),
    ...Object.entries(answers.stores ?? {}).flatMap(([loc, x]) => Object.entries(x).map(([k, y]) => [`${loc}: ${k === 'other_writers' ? 'chi altro scrive' : k === 'visibility' ? 'visibilità' : 'dati contenuti'}`, v(y)] as [string, string])),
    ...Object.entries(answers.agents ?? {}).flatMap(([n, x]) => Object.entries(x).map(([k, y]) => [`${n}: ${k === 'sources' ? 'da dove legge' : k === 'writes' ? 'dove scrive' : k}`, v(y)] as [string, string])),
    ...Object.entries(answers.connectors ?? {}).map(([n, x]) => [`${n}: ancora collegato`, v(x)] as [string, string]),
  ];
  const annex = `<section id="allegato" class="printonly"><h2>Allegato: risposte al questionario</h2>${ans.length ? `<div class="tablewrap"><table class="scale"><thead><tr><th>Domanda</th><th>Risposta</th></tr></thead><tbody>${ans.map(([q, a]) => `<tr><td class="small">${esc(q)}</td><td class="small">${esc(a)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="small">Nessuna risposta: il report si basa solo sulla scansione.</p>'}
</section>`;
  // Said once for all the causes: uncertain elements, catalog entries without a source, how declarations count.
  const allUnc = [...new Map(f.flatMap(x => x.uncertain).filter(u => u.source !== 'declared').map(u => [`${u.item}|${u.source}`, u] as [string, typeof u])).values()];
  const allUnver = [...new Set(f.flatMap(x => x.unverified ?? []))];
  const uncBy = (s: string) => allUnc.filter(u => u.source === s).map(u => u.item);
  const onceNote0 = [allUnc.length ? `<b>Elementi incerti</b>, da cui dipendono le cause marcate così: ${[['catalog', 'dedotti dal catalogo'], ['trace', 'visti solo come traccia'], ['config', 'rilevati']].filter(([s]) => uncBy(s).length).map(([s, l]) => `${l}: ${esc(list(uncBy(s)))}`).join('; ')}.` : '',
    allUnver.length ? `<b>Voci del catalogo non verificate</b> (bozze, senza fonte dichiarata o con la revisione più vecchia di sei mesi), da confermare sulla documentazione dello strumento: ${allUnver.map(e => `<code>${esc(e)}</code>`).join(', ')}.` : '',
    f.some(x => x.uncertain.some(u => u.source === 'declared') || x.declared) || [...grants.values()].some(g => g.grantee.kind === 'other') ? 'Le tue risposte al questionario affiancano le evidenze: non ne alzano la confidenza.' : '']
    .filter(Boolean).map(s => `<p class="small">${s}</p>`).join('');
  const onceNote = onceNote0 ? `<details class="plain"><summary>Elementi incerti e voci da confermare</summary>${onceNote0}</details>` : '';
  const expand = '<p class="expand"><button class="btn" type="button" data-expand="open">Espandi tutti</button> <button class="btn" type="button" data-expand="close">Comprimi tutti</button></p>';
  const compIds = uniqS(f.map(x => x.agent ?? '').filter(Boolean));
  const compFilter = compIds.length > 1 ? `<label class="small cfsel">Componente: <select data-compf><option value="">Tutti</option>${compIds.map(id => `<option value="${esc(id)}">${esc(name(id))}</option>`).join('')}</select></label>` : '';
  // Filter by severity (dashboard): the choice sits on the body, so it survives a redraw.
  const SEVF_PL: Record<string, string> = { crit: 'Critiche', high: 'Alte', med: 'Medie', info: 'Info' };
  const sevPresent = uniqS(OPEN.map(c => SEV_CLASS[c.severity]));
  const sevFilter = sevPresent.length > 1 ? `<div class="pick" role="group" aria-label="Filtra per gravità"><span class="small">Gravità:</span><button type="button" data-sevf="" aria-pressed="true">Tutte</button>${sevPresent.map(k => `<button type="button" data-sevf="${k}" aria-pressed="false">${SEVF_PL[k]} (${OPEN.filter(c => SEV_CLASS[c.severity] === k).length})</button>`).join('')}</div>` : '';
  const rilievi = `
<section id="rilievi-cause"><h2>Rilievi</h2><p class="lead">${plural(res.causes.length, 'causa', 'cause')} (${plural(f.length, 'rilievo', 'rilievi')}), dalla più grave. I rilievi con la stessa causa sono raggruppati; clicca una riga per il dettaglio.</p>${severityBox}<div class="filters">${sevFilter}${compFilter}</div>${onceNote}${expand}${findings ? `<div class="chead"><span title="Gravità della combinazione in sé; sotto, quando è diverso, il livello del rischio che ne deriva qui">Gravità</span><span>Rilievo</span><span>Componente</span><span>Perché</span><span>Certezza</span></div>${findings}` : '<p>Nessuno.</p>'}</section>
${controlsBox}
${res.possible_agents.length ? `<section><h2>Possibili agenti</h2><p class="lead">Un solo segnale: non li abbiamo valutati. Se sono agenti, confermalo nel questionario.</p><ul>${res.possible_agents.map(pa => `<li><b>${esc(pa.name)}</b> <code>${esc(pa.path)}</code> <span class="small">${esc(pa.evidence.map(e => SIGNAL_IT[e] ?? e).join(', '))}</span></li>`).join('')}</ul></section>` : ''}`;
  // Who reaches what (dashboard): each component against each folder it reads (L), writes (S) or takes instructions from (I).
  const storesUsed = (snap.stores ?? []).filter(st => res.graph.edges.some(e => e.from === st.id || e.to === st.id));
  const reach = (a: string, st: string) => [res.graph.edges.some(e => e.from === st && e.to === a && e.type === 'reads') ? 'L' : '', res.graph.edges.some(e => e.from === a && e.to === st && e.type === 'writes') ? 'S' : '', res.graph.edges.some(e => e.from === st && e.to === a && e.type === 'instructs') ? 'I' : ''].join('');
  const reachRows = res.agents.filter(a => storesUsed.some(st => reach(a.id, st.id)));
  const reachBox = !reachRows.length ? '' : `<section class="card"><h2>Chi raggiunge cosa</h2><p class="small">Cartelle lette (L), scritte (S) e da cui l’agente prende istruzioni (I). In arancione le cartelle con istruzioni.</p>
<div class="heatwrap"><table class="heat reach"><thead><tr><th></th>${storesUsed.map(st => `<th>${esc(name(st.id))}</th>`).join('')}</tr></thead><tbody>${reachRows.map(a => `<tr><th scope="row"${a.parent ? ' class="sub"' : ''}>${esc(a.name)}</th>${storesUsed.map(st => { const v = reach(a.id, st.id); return `<td class="${v ? (v.includes('I') ? 'ins' : 'rw') : 'none'}" title="${esc(a.name)} · ${esc(name(st.id))}: ${v ? esc([v.includes('L') ? 'legge' : '', v.includes('S') ? 'scrive' : '', v.includes('I') ? 'prende istruzioni' : ''].filter(Boolean).join(', ')) : 'nessun accesso'}">${v}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  // Tools and capabilities: every tool of every component, with the five capabilities.
  const CAPS: Cap[] = ['U', 'P', 'E', 'W', 'A'];
  const toolRows = res.agents.flatMap(a => { const par = a.parent ? byId.get(a.parent) : undefined; return a.items.filter(it => !par || !par.items.some(p => p.name === it.name)).map(it => ({ a, it })); });
  const toolsBox = !toolRows.length ? '' : `<section class="card"><h2>Strumenti e capacità</h2><p class="small">Cosa permette ogni strumento: ${CAPS.map(k => `${esc(CAP_IT[k])} (${k})`).join(', ')}.</p>
<div class="heatwrap"><table class="heat tcaps"><thead><tr><th>Strumento</th><th>di</th>${CAPS.map(k => `<th title="${esc(CAP_IT[k])}">${k}</th>`).join('')}</tr></thead><tbody>${toolRows.map(({ a, it }) => `<tr><th scope="row">${esc(it.name)}${it.entry ? '' : ' <span class="chip med">non classificato</span>'}</th><td class="of">${esc(a.name)}</td>${CAPS.map(k => `<td class="${it.caps.includes(k) ? 'cap-' + k.toLowerCase() : 'none'}" title="${esc(it.name)}: ${it.caps.includes(k) ? '' : 'non '}${esc(CAP_IT[k])}">${it.caps.includes(k) ? k : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  const storeN = (snap.stores ?? []).length, instrN = (snap.stores ?? []).filter(st => res.graph.edges.some(e => e.from === st.id && e.type === 'instructs')).length;
  const toolNames = uniqS(res.agents.flatMap(a => a.items.map(i => i.name)));
  const stato = `<div class="kpis">${stat(String(platforms.length), platforms.length === 1 ? 'piattaforma' : 'piattaforme', esc(list(platforms.map(p => p.name))))}${stat(String(subagents.length), subagents.length === 1 ? 'agente' : 'agenti', subagents.length ? esc(list(uniqS(subagents.map(s => `su ${name(s.parent)}`)))) : 'nessun agente con istruzioni proprie')}${stat(String(toolNames.length), 'strumenti e connettori', esc(toolNames.slice(0, 5).join(', ') + (toolNames.length > 5 ? '…' : '')))}${stat(String(storeN), storeN === 1 ? 'cartella' : 'cartelle', plural(instrN, 'con istruzioni degli agenti', 'con istruzioni degli agenti'))}</div>
<section id="grafo"><h2>Grafo dei flussi</h2>${grafo}</section>
${reachBox}
${toolsBox}
${tilesBox}
<section id="componenti"><h2>Dettaglio per componente</h2><p class="small">Approvazione, voce del catalogo e origine di ogni strumento. Clicca un componente per aprirlo.</p>${agents}</section>
<section id="inventario"><h2>Inventario</h2>${inventory(snap as never, res)}</section>`;
  // Knowledge at a glance (dashboard): score ring, quadrants, contradictions, answers per question and component.
  const QD: [Quadrant, string, string][] = [['confirmed', 'Confermate', 'ok'], ['contradicted', 'Contraddette', 'crit'], ['blind', 'Angoli ciechi', 'high'], ['unverifiable', 'Non verificabili dal PC', 'low'], ['neither', 'Senza rischio', 'none']];
  const yn = (v: unknown) => v === true || v === 'yes' ? 'sì' : v === 'unknown' ? 'non so' : v === undefined ? '—' : 'no';
  const kTop = !K?.answered ? '' : (() => {
    const sc = K.score ?? 0, C = 2 * Math.PI * 42, maxQ = Math.max(1, ...QD.map(([q]) => K.counts[q] ?? 0));
    const contra = K.items.filter(i => i.quadrant === 'contradicted').sort((a, b) => b.weight - a.weight);
    const byQ = [...new Map(K.items.map(i => [i.q, i.question] as [string, string])).entries()];
    return `<div class="dgrid kn"><section class="card"><h2>Indice di conoscenza</h2><div class="kscore"><svg viewBox="0 0 100 100" class="donut" role="img" aria-label="Indice ${sc} su 100"><circle cx="50" cy="50" r="42" class="trk"/><circle cx="50" cy="50" r="42" class="val" stroke-dasharray="${(sc / 100 * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="50" class="big">${sc}</text><text x="50" y="66" class="sm">su 100</text></svg>
<div class="kbars">${QD.map(([q, l, c]) => `<div class="sevrow"><span class="lbl">${l}</span><span class="sevtrack"><i class="q-${c}" style="width:${((K.counts[q] ?? 0) / maxQ * 100).toFixed(0)}%"></i></span><b>${K.counts[q] ?? 0}</b></div>`).join('')}</div></div>
<p class="small">${K.known} su ${K.total} elementi conosciuti. Pesato per gravità: una risposta sicura ma sbagliata toglie punti, “Non so” no.</p></section>
<section class="card"><h2>Dove la scansione ti contraddice</h2>${contra.length ? `<ul class="contra">${contra.slice(0, 8).map(i => `<li><span class="sev crit">Contraddetta</span><div><b>${esc(i.label)}</b> <span class="small">${esc(QW[i.q] ?? i.question)}</span><br><span class="small">Hai risposto ${yn(i.belief)}, la scansione dice ${yn(i.actual)}.</span></div></li>`).join('')}</ul>${contra.length > 8 ? `<p class="small">E altre ${contra.length - 8}.</p>` : ''}` : '<p class="small">Nessuna: quello che hai dichiarato coincide con quello che la scansione vede, o non è verificabile.</p>'}</section></div>
<section class="card"><h2>Risposte per domanda e componente</h2><p class="small">Ogni voce colorata secondo l’esito: <span class="kq q-ok">confermata</span> <span class="kq q-crit">contraddetta</span> <span class="kq q-high">angolo cieco</span> <span class="kq q-low">non verificabile</span> <span class="kq q-none">senza rischio o senza risposta</span></p>
<div class="kgrid">${byQ.map(([q, text]) => `<div class="kq-row"><div class="kq-q">${esc(text)}</div><div class="kq-a">${K.items.filter(i => i.q === q).map(i => { const c = QD.find(([x]) => x === i.quadrant)?.[2] ?? 'none'; return `<span class="kq q-${c}" title="${esc(i.label)}: risposta ${yn(i.belief)}, scansione ${i.actual === null ? 'non verificabile' : yn(i.actual)}">${esc(i.label)}</span>`; }).join('')}</div></div>`).join('')}</div></section>`;
  })();
  const conoscenza = `<div id="conoscenza">${kTop}<div class="card kbox">${knowledgeBox}</div></div>
${trendChart}
${changes}
${trend}`;
  // What each part of the anonymous summary says in this scan, and what it is used for (dashboard).
  const contribTable = (k: Contribution) => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((n, x) => n + x, 0);
    const unk = k.unclassified.packages.length + sum(k.unclassified.other);
    const cov = k.coverage.reduce((m, c) => { for (const [s, n] of Object.entries(c.status)) m[s] = (m[s] ?? 0) + n; return m; }, {} as Record<string, number>);
    const qs = k.questionnaire?.questions ?? [], over = qs.reduce((n, q) => n + q.overclaim, 0), under = qs.reduce((n, q) => n + q.underclaim, 0), unv = qs.reduce((n, q) => n + q.unverifiable, 0);
    const rk = k.risk, kt = k.connector_traces, gr = k.grants, pl = k.plan;
    const LV: Record<string, [string, string]> = { critical: ['critico', 'critici'], high: ['alto', 'alti'], medium: ['medio', 'medi'], low: ['basso', 'bassi'] };
    const CF: Record<string, string> = { high: 'alta', medium: 'media', low: 'bassa' };
    const ORDER = ['critical', 'high', 'medium', 'low'];
    const byLv = (o: Record<string, number>) => ORDER.filter(x => o[x]).map(x => `${o[x]} ${LV[x][o[x] === 1 ? 0 : 1]}`).join(', ');
    const GK: Record<string, [string, string]> = { 'remote-session': ['sessione remota', 'sessioni remote'], routine: ['routine', 'routine'] };
    const rows: [string, string, string][] = [
      ['Strumenti che ASCESA non conosce', unk ? `${plural(k.unclassified.packages.length, 'pacchetto pubblico', 'pacchetti pubblici')}${sum(k.unclassified.other) ? `, ${sum(k.unclassified.other)} altri senza nome` : ''}` : 'nessuno', 'scrivere le voci del catalogo che mancano'],
      ['Copertura per fonte', Object.entries(cov).map(([s, n]) => `${n} ${STATUS_IT[s] ?? s}`).join(', ') || '—', 'correggere i punti in cui ASCESA non trova o non legge i file'],
      ['Deduzioni incerte', String(sum(k.uncertain.by_source)), 'capire quali voci del catalogo verificare per prime'],
      ['Rilievi per regola', `${k.findings.reduce((n, x) => n + x.total, 0)} su ${plural(k.findings.length, 'regola', 'regole')}, di cui ${k.findings.reduce((n, x) => n + x.uncertain, 0)} incerti`, 'trovare le regole che segnalano troppo o troppo poco'],
      ...(rk ? [['Rischio', `${rk.level ? LV[rk.level][0] : 'nessuno'}${rk.tentative ? `, da confermare (${rk.confirmed ? LV[rk.confirmed][0] : 'nessuno'} con i soli confermati)` : ''}; ${plural(sum(rk.by_level), 'rischio', 'rischi')}${sum(rk.by_level) ? `: ${byLv(rk.by_level)}; affidabilità ${['low', 'medium', 'high'].filter(x => rk.by_confidence[x]).map(x => `${rk.by_confidence[x]} ${CF[x]}`).join(', ')}` : ''}`, 'capire se il livello che ASCESA dà è tarato bene'] as [string, string, string]] : []),
      ...(kt ? [['Tracce dei connettori', kt.traces || kt.declared_without_trace ? `${plural(kt.traces, 'traccia', 'tracce')}${kt.traces ? `: ${[kt.confirmed && `${plural(kt.confirmed, 'confermata', 'confermate')} dalle risposte`, kt.denied && plural(kt.denied, 'smentita', 'smentite'), kt.unknown && `${kt.unknown} con «non so»`, kt.not_in_answers && `${kt.not_in_answers} senza risposta`].filter(Boolean).join(', ')}` : ''}${kt.declared_without_trace ? `; ${plural(kt.declared_without_trace, 'connettore dichiarato attivo', 'connettori dichiarati attivi')} senza traccia sul computer` : ''}` : 'nessuna traccia e nessun connettore dichiarato', 'decidere quanto pesare un connettore visto solo come traccia'] as [string, string, string]] : []),
      ...(gr ? [['Permessi alle cartelle', gr.total ? `${plural(gr.total, 'permesso', 'permessi')} (${Object.entries(gr.by_kind).map(([x, n]) => `${n} ${(GK[x] ?? [x, x])[n === 1 ? 0 : 1]}`).join(', ')}): ${gr.folder_missing} su cartelle che non esistono più` : 'nessuno', 'capire quanti permessi sono residui, per pesare meglio la regola R9'] as [string, string, string]] : []),
      ...(pl ? [['Decisioni del piano', pl.decided ? `${plural(pl.decided, 'decisione', 'decisioni')} su ${pl.decided + pl.undecided} azioni${pl.by_rule.length ? `: ${pl.by_rule.map(r => `${r.rule} ${[r.remediated && plural(r.remediated, 'risolta', 'risolte'), r.accepted && plural(r.accepted, 'accettata', 'accettate'), r.not_applicable && `${r.not_applicable} non applicabil${r.not_applicable === 1 ? 'e' : 'i'}`].filter(Boolean).join(', ')}`).join('; ')}` : ''}` : 'nessuna decisione presa nel piano', 'le azioni segnate «non applicabile», sommate su molti computer, indicano le regole che fanno falsi allarmi'] as [string, string, string]] : []),
      ['Questionario', k.questionnaire ? `${plural(over, 'risposta sovrastimata', 'risposte sovrastimate')}, ${plural(under, 'sottostimata', 'sottostimate')}${unv ? `, ${unv} non verificabili` : ''}` : 'non compilato', 'trovare le domande che si fraintendono'],
      ['Versioni, sistema e piattaforme', `${OS_IT[k.os] ?? k.os}; ${k.clients.map(c => `${CLIENT_IT[c.kind] ?? c.kind}${c.version ? ' ' + c.version : ''}`).join(', ') || '—'}`, 'sapere dove gira ASCESA e non contare due volte lo stesso computer'],
    ];
    return `<div class="tablewrap"><table class="scale"><thead><tr><th>Cosa contiene</th><th>Nel tuo caso</th><th>A cosa serve</th></tr></thead><tbody>${rows.map(([a, b, c]) => `<tr><td><b>${esc(a)}</b></td><td>${esc(b)}</td><td class="small">${esc(c)}</td></tr>`).join('')}</tbody></table></div>`;
  };
  // Anonymous contribution: shown here, never written by the scan. A file exists only if the person downloads it.
  const contribute = assets.contribution ? `<section id="contribuisci" class="card"><h2>Invia un riepilogo anonimo</h2>
<p class="lead">Dice dove ASCESA ha fatto fatica e se i suoi risultati sembrano tarati bene. Nessuna domanda: è preparato dalla scansione, dalle risposte che hai già dato e dalle decisioni prese nel piano.</p>
<p class="small">Niente parte da solo: lo invii tu. Non contiene nomi di cartelle, file, account, connettori, progetti o agenti, né percorsi, contenuti, risposte o segreti. Gli unici nomi in chiaro sono quelli dei pacchetti pubblici che ASCESA non conosce; quelli di un editore sconosciuto (<code>@nome/…</code>) possono essere privati e sono solo contati. Il codice <code>env</code> è anonimo e serve solo a non contare due volte lo stesso computer.</p>
<div class="contrib-actions"><button class="btn pri" type="button" data-contrib="issue">Apri una segnalazione su GitHub</button><button class="btn" type="button" data-contrib="copy">Copia il riepilogo</button><button class="btn" type="button" data-contrib="download">Scarica il file</button><span class="small" id="contrib-msg" role="status"></span></div>
<p class="small">GitHub: serve un account, il modulo si apre già compilato e lo invii tu (se il riepilogo è troppo lungo, viene copiato e basta incollarlo). Copia: da incollare in una mail o in un messaggio. Scarica: <code>contributo.json</code> da allegare.</p></section>
<details class="card contrib-what"><summary><b>Cosa invii</b> <span class="small">· apri per vedere ogni voce e il contenuto esatto</span></summary>
${contribTable(assets.contribution)}
<details class="plain"><summary>Contenuto esatto del riepilogo</summary><pre class="contrib">${esc(JSON.stringify(assets.contribution, null, 2))}</pre></details></details>` : '';
  const thanks = `<section id="grazie"><h2>Grazie</h2><p class="lead">Grazie per aver usato ASCESA. È un progetto open source e gratuito: ogni riepilogo inviato, segnalazione o strumento aggiunto al catalogo lo rende più preciso per chi lo usa dopo di te.</p></section>`;
  const covCard = `<section><h2>Metodo e copertura</h2><p class="small">${plural(found, 'posizione letta', 'posizioni lette')} su ${rows.size} controllate, in sola lettura: nessun file modificato, nessun dato inviato. ${goto('metodo', 'metodo', 'Metodo e perimetro')} · ${goto('legenda', 'metodo', 'Legenda')} · ${goto('copertura', 'metodo', 'Copertura completa')} · ${goto('appendice', 'metodo', 'Appendice delle evidenze')}</p></section>`;
  // Contribuisci: thanks and the anonymous summary, only when a scan gave one; otherwise the thanks stay in About.
  const contribTab = assets.contribution ? `${thanks}\n${contribute}` : '';
  const metodoTab = `${assets.contribution ? '' : thanks}
<div class="dgrid">${unseenBox}${covCard}</div>
${metodo}
<section id="copertura"><h2>Copertura</h2><p class="lead">Ogni posizione controllata e il suo esito.</p>${coverage}${res.notes.length ? `<h3 id="note-scansione">Note della scansione</h3><ul class="small">${res.notes.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</section>
${appendix}
${annex}`;

  // Data for the graph script: only what it draws. "<" escaped so the JSON cannot close the script element.
  const data = JSON.stringify({
    agents: res.agents, graph: res.graph, findings: f.map(x => ({ rule: x.rule, agent: x.agent, severity: x.severity, path: x.path, evidence: x.evidence })),
    sevOrder: SEV, sevIt: SEV_IT, edgeIt: EDGE_IT, scenarios, products: Object.fromEntries(platforms.map(p => [p.id, productLine(p)])),
    paths, chokes: chokesL, ruleIt: Object.fromEntries(uniqS(paths.map(p => p.rule)).map(r => [r, t(r).title])), level: an?.risk.level ?? null, tentative: !!an?.risk.tentative, levelIt: RL_IT, levelClass: RL_CLASS,
  }).replace(/</g, '\\u003c');
  // Personal identifiers (F2): said in the header and in the footer.
  const privacy = assets.redacted
    ? 'Ogni nome scelto da te o dalla tua azienda (cartelle, repository, account, agenti, server, indirizzi, pacchetti privati) è sostituito da un segnaposto stabile, per esempio nome1a2b3c; restano i nomi pubblici.'
    : 'Contiene i nomi reali di cartelle, repository, account, agenti e server: condividilo con attenzione, oppure rigeneralo con l’opzione --redact.';

  // Panels are tab-<id> so that #<id> in the address selects a tab without scrolling to it.
  const ICON: Record<string, string> = { questionario: '✎', sintesi: '◉', piano: '☰', rischi: '⚠', rilievi: '⌕', stato: '▦', conoscenza: '✦', norme: '§', contribuisci: '♡', metodo: 'ⓘ' };
  const COUNT: Record<string, number> = { piano: remRows.length, rischi: an?.risks.length ?? 0, rilievi: OPEN.length };
  const tab = (id: string, label: string) => `<button role="tab" type="button" data-tab="${id}" aria-controls="tab-${id}"><span class="ic" aria-hidden="true">${ICON[id] ?? ''}</span>${label}${COUNT[id] ? `<span class="n">${COUNT[id]}</span>` : ''}</button>`;
  const sep = (label: string) => `<span class="sep" role="presentation">${label}</span>`;
  // Overall risk in the header, next to the date: redrawn with the meta line when the answers change.
  const hdrRisk = an ? ` · <span class="hdr-risk ${levelClass}">${blank ? 'Rischio non valutabile' : an.risk.level ? `Rischio ${esc(lcFirst(levelWord))}` : 'Nessun rischio'}${tentInline(levelTent)}</span>` : '';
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
<nav class="tabs" role="tablist" aria-orientation="vertical" data-start="${hasAnswers ? 'sintesi' : 'questionario'}">${tab('questionario', 'Questionario')}${sep('Valutazione')}${tab('sintesi', 'Sintesi')}${tab('piano', 'Piano di rimedio')}${an ? tab('rischi', 'Rischi') : ''}${tab('rilievi', 'Rilievi')}${sep('Ambiente')}${tab('stato', 'Stato attuale')}${tab('conoscenza', 'Conoscenza')}${sep('Conformità')}${tab('norme', 'Compliance')}${sep('Altro')}${contribTab ? tab('contribuisci', 'Contribuisci') : ''}${tab('metodo', 'About')}</nav>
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
<div id="tab-sintesi" role="tabpanel" data-title="Sintesi">${sintesi}</div>
<div id="tab-piano" role="tabpanel" data-title="Piano di rimedio">${recommendations}</div>
<div id="tab-stato" role="tabpanel" data-title="Stato attuale">${stato}</div>
<div id="tab-rilievi" role="tabpanel" data-title="Rilievi">${rilievi}</div>
${an ? `<div id="tab-rischi" role="tabpanel" data-title="Rischi">${rischi}</div>` : ''}
<div id="tab-norme" role="tabpanel" data-title="Compliance">${compliance}</div>
<div id="tab-conoscenza" role="tabpanel" data-title="Conoscenza">${conoscenza}</div>
<div id="tab-questionario" role="tabpanel" data-title="Questionario"><div id="qtab">${questionnaire(answers, an?.questionnaire, an?.stale)}</div></div>
${contribTab ? `<div id="tab-contribuisci" role="tabpanel" data-title="Contribuisci">${contribTab}</div>\n` : ''}<div id="tab-metodo" role="tabpanel" data-title="About">${metodoTab}
<footer><dl>
  <dt>Versioni</dt><dd>motore ${esc(res.meta.engine_version)} · regole ${esc(res.meta.rules_version)} · controlli ${esc(an?.compliance?.version ?? '—')} · report ${REPORT_VERSION} · collettore ${esc(snap.collector?.version ?? '')}</dd>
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
