/* The single glossary of the report: one term per concept in each language, used everywhere (texts, evidence, graph).
   Technical identifiers and configuration keys keep their original form. */
import { L, lang, list, locale, words } from '../engine/lang.ts';
import type { Cap, Severity } from '../engine/types.ts';

/* Text in the page: a name read from a file is never markup. */
export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/* Products and systems, as their makers write them. */
const PRODUCTS = { 'claude-code': 'Claude Code', 'claude-desktop': 'Claude Desktop', vscode: 'VS Code', cursor: 'Cursor', cline: 'Cline', windsurf: 'Windsurf', continue: 'Continue', 'gemini-cli': 'Gemini CLI', 'codex-cli': 'Codex CLI', zed: 'Zed', goose: 'Goose', 'lm-studio': 'LM Studio' };
export const CLIENT_IT = words<Record<string, string>>({ ...PRODUCTS, 'claude-account': 'Account Claude', environment: 'Terminale' }, { ...PRODUCTS, 'claude-account': 'Claude account', environment: 'Terminal' });
/* Addresses the sessions are sent to: what goes there, and where they are. */
export const ADDRESS_IT = words<Record<string, string>>({ model: 'indirizzo del modello', telemetry: 'telemetria con il testo delle richieste', events: 'eventi della sessione (hook HTTP)' }, { model: 'address of the model', telemetry: 'telemetry with the text of the requests', events: 'events of the session (HTTP hook)' });
export const PLACE_IT = words<Record<string, string>>({ 'this-computer': 'questo computer', 'local-network': 'rete locale', internet: 'internet' }, { 'this-computer': 'this computer', 'local-network': 'local network', internet: 'internet' });
export const addressFrom = (e: { file?: string; key: string }) => (e.file ? `${e.file} → ${e.key}` : L(`variabile del terminale ${e.key}`, `variable of the terminal ${e.key}`));
export const OS_IT: Record<string, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
/* Factors of the likelihood (engine/risk.ts, FACTORS). */
export const FACTOR_IT = words<Record<string, string>>({ 'exposure-direct': 'contenuti non fidati letti direttamente', 'exposure-indirect-1': 'contenuti non fidati attraverso un passaggio',
  'exposure-indirect-2': 'contenuti non fidati attraverso due o più passaggi', 'exposure-cloud': 'accesso dal cloud', 'exposure-address': 'sessioni inviate a un altro indirizzo', 'exposure-latent': 'esposizione latente', 'known-malicious': 'pacchetto malevolo noto',
  'approval-no': 'azioni senza conferma', 'approval-partial': 'alcune azioni non chiedono conferma', 'approval-filtered': 'le azioni le controlla un modello, che chiede a te solo per alcune',
  'approval-unverified': 'conferma delle azioni non letta nella configurazione', 'approval-yes': 'conferma di ogni azione', 'sandbox-confined': 'i comandi restano nella cartella di lavoro, senza rete',
  'no-network-sandbox': 'invio all’esterno senza sandbox di rete', 'auto-mcp': 'strumenti MCP approvati automaticamente',
  supply: 'pacchetti senza versione fissata o con vulnerabilità note' }, { 'exposure-direct': 'untrusted content read directly', 'exposure-indirect-1': 'untrusted content that arrives through one step',
  'exposure-indirect-2': 'untrusted content that arrives through two steps or more', 'exposure-cloud': 'access from the cloud', 'exposure-address': 'sessions sent to another address', 'exposure-latent': 'latent exposure', 'known-malicious': 'known malicious package',
  'approval-no': 'actions without confirmation', 'approval-partial': 'some actions do not ask for confirmation', 'approval-filtered': 'a model checks the actions and asks you only about some',
  'approval-unverified': 'how actions are confirmed is not in the configuration read', 'approval-yes': 'every action is confirmed', 'sandbox-confined': 'commands stay in the working folder, without network',
  'no-network-sandbox': 'data can be sent out, with no network sandbox', 'auto-mcp': 'MCP tools approved automatically',
  supply: 'packages without a fixed version or with known vulnerabilities' });

export const CAP = words<Record<Cap, string>>({ U: 'contenuti non fidati', P: 'dati privati', E: 'invio all’esterno', W: 'scrittura in spazi condivisi', A: 'azioni irreversibili' },
  { U: 'untrusted content', P: 'private data', E: 'sending data out', W: 'writing in shared spaces', A: 'irreversible actions' });
/* Severity scale (D-2): low and review are shown as Info. */
export const SEV_LABEL = words<Record<Severity, string>>({ critical: 'Critica', high: 'Alta', medium: 'Media', low: 'Info', review: 'Info' }, { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Info', review: 'Info' });
export const SEV_PLURAL = words<Record<Severity, [string, string]>>({ critical: ['critica', 'critiche'], high: ['alta', 'alte'], medium: ['media', 'medie'], low: ['info', 'info'], review: ['info', 'info'] },
  { critical: ['critical', 'critical'], high: ['high', 'high'], medium: ['medium', 'medium'], low: ['info', 'info'], review: ['info', 'info'] });
export const LEVEL = words<Record<Severity, string>>({ critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Info', review: 'Info' }, { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Info', review: 'Info' });

export const GLOSSARY = words<[string, string][]>([
  ['Piattaforma', 'Il software o l’account che esegue gli agenti e ne possiede strumenti e permessi: Claude Code, Claude Desktop, VS Code, l’account Claude nel cloud.'],
  ['Agente', 'Un’entità con istruzioni proprie che lavora attraverso una piattaforma: sotto-agenti, skill, routine, ruoli definiti nelle istruzioni.'],
  ['Componente', 'Piattaforma o agente, quando la regola vale per entrambi.'],
  ['Contenuti non fidati', 'Testi che altri possono scrivere: pagine web, email, file e documenti condivisi, messaggi, issue, risultati di ricerca.'],
  ['Dati privati', 'File, posta, documenti e altri dati dell’utente o di terzi che uno strumento può leggere.'],
  ['Invio all’esterno', 'La possibilità di far uscire dati dal computer: richieste web, invio di email, pubblicazione, scrittura su un servizio remoto.'],
  ['Scrittura in spazi condivisi', 'Scrivere in uno spazio letto anche da altri componenti.'],
  ['Azioni irreversibili', 'Cancellare, sovrascrivere, unire, pubblicare.'],
  ['Spazio', 'Una cartella, un repository o un database che i componenti leggono o scrivono.'],
  ['Trifecta', 'Contenuti non fidati, dati privati e invio all’esterno sullo stesso componente: basta un contenuto manipolato per far uscire i dati.'],
  ['Rilievo', 'Un problema trovato da una regola, con il percorso, le evidenze e il rimedio.'],
  ['Rilevato', 'Letto nella configurazione del computer.'],
  ['Dedotto', 'Ricavato dal catalogo, non dalla configurazione (per esempio gli strumenti integrati di una piattaforma).'],
  ['Solo traccia', 'Un file di questo computer mostra che c’è stato in passato, non che esiste ora: un connettore usato una volta, un accesso dato a una sessione cloud. Non conta nel livello finché non lo confermi nel questionario o con la skill ascesa-cloud.'],
  ['Configurato, non attivo', 'Presente nei file ma spento o non approvato.'],
  ['Conosciuto', 'Dichiarato da te nel questionario. Affianca le evidenze, non le sostituisce.'],
], [
  ['Platform', 'The software or the account that runs the agents and holds their tools and permissions: Claude Code, Claude Desktop, VS Code, the Claude account in the cloud.'],
  ['Agent', 'Something with instructions of its own that works through a platform: sub-agents, skills, routines, roles defined in the instructions.'],
  ['Component', 'A platform or an agent, when the rule holds for both.'],
  ['Untrusted content', 'Text that other people can write: web pages, email, shared files and documents, messages, issues, search results.'],
  ['Private data', 'Files, mail, documents and other data, yours or of other people, that a tool can read.'],
  ['Sending data out', 'The ability to get data out of the computer: web requests, email, publishing, writing on a remote service.'],
  ['Writing in shared spaces', 'Writing in a space that other components read too.'],
  ['Irreversible actions', 'Deleting, overwriting, merging, publishing.'],
  ['Space', 'A folder, a repository or a database that the components read or write.'],
  ['Trifecta', 'Untrusted content, private data and sending data out on the same component: one manipulated text is enough to get the data out.'],
  ['Finding', 'A problem found by a rule, with its path, its evidence and its remedy.'],
  ['Detected', 'Read in the configuration of the computer.'],
  ['Inferred', 'Taken from the catalog, not from the configuration (for example the built-in tools of a platform).'],
  ['Trace only', 'A file of this computer shows that it was there in the past, not that it is there now: a connector used once, access given to a cloud session. It does not count in the level until you confirm it in the questionnaire or with the ascesa-cloud skill.'],
  ['Configured, not active', 'Present in the files, but turned off or not approved.'],
  ['Declared', 'Said by you in the questionnaire. It stands next to the evidence and does not replace it.'],
]);

/* The kinds of risk in two or three words: the same in the page and in the text for an assistant. */
export const RISK_KIND = words<Record<string, string>>({ leak: 'Uscita di dati', integrity: 'Azioni irreversibili', instructions: 'Istruzioni alterabili', cloud: 'Cartella aperta al cloud', credential: 'Credenziali esposte',
  supply: 'Componenti di terzi', accountability: 'Azioni non attribuibili', unknown: 'Strumento sconosciuto', governance: 'Elementi senza responsabile', weakness: 'Impostazioni non sicure' },
{ leak: 'Data leak', integrity: 'Irreversible actions', instructions: 'Instructions that can be altered', cloud: 'Folder open to the cloud', credential: 'Exposed credentials',
  supply: 'Third-party components', accountability: 'Actions nobody can attribute', unknown: 'Unknown tool', governance: 'Elements without an owner', weakness: 'Unsafe settings' });

/* The rows of the plan that point to a cause: the action (or what is left to decide, when the remedy is already in place)
   and what the simulation says of its remedies. what: the components to look into, when the action is to find out what
   they do. The same words in the page and in the text for an assistant. */
export const causeAction = (fix: string, names: string, remedy?: string, what: string[] = []) => `${remedy === 'applied' ? L('Decidi se accettare il rischio che resta: il rimedio c’è già', 'Decide whether to accept the risk that is left: the remedy is already in place') : `${fix}${what.length ? `: ${few(what)}` : ''}`}${names ? ` (${names})` : ''}`;
export const few = (xs: string[], n = 3) => (xs.length > n ? `${xs.slice(0, n).join(', ')} ${L('e altri', 'and')} ${xs.length - n}${L('', ' more')}` : list(xs));
/* Why something is listed and does not count in the level: a rule still on trial, a trace of the cloud that may be gone, a
   component ASCESA does not know. Findings name their traces; causes, risks and paths say whether they rest only on them. */
export interface Listed { experimental?: boolean; worst_case?: unknown; traces?: unknown }
export const byTrace = (x: Listed) => (Array.isArray(x.traces) ? x.traces.length === (x.worst_case as unknown[] | undefined)?.length : !!x.traces);
export const whyListed = (x: Listed) => x.experimental ? L('regola sperimentale', 'experimental rule') : byTrace(x) ? L('traccia da confermare', 'trace to confirm') : L('componente sconosciuto, caso peggiore', 'unknown component, worst case');
export const listedSays = (x: Listed) => x.experimental ? L('viene da una regola sperimentale', 'it comes from an experimental rule') : byTrace(x) ? L('poggia su una traccia del cloud, che oggi può non esserci più', 'it rests on a trace of the cloud, which may be gone today')
  : L('è il caso peggiore di un componente sconosciuto', 'it is the worst case of an unknown component');
/* What the ones in a list rest on, for the line above it: "poggiano su una regola sperimentale o su una traccia…". */
export function listedOn(xs: Listed[]): string {
  const on = [xs.some(x => x.experimental) ? L('su una regola sperimentale', 'on an experimental rule') : '', xs.some(x => !x.experimental && !byTrace(x)) ? L('sul caso peggiore di un componente sconosciuto', 'on the worst case of an unknown component') : '',
    xs.some(x => !x.experimental && byTrace(x)) ? L('su una traccia del cloud da confermare', 'on a trace of the cloud to confirm') : ''].filter(Boolean);
  return on.length < 2 ? on.join('') : `${on.slice(0, -1).join(', ')} ${L('o', 'or')} ${on[on.length - 1]}`;
}
/* Why a row of the plan does not count in the level. */
export const notCounted = (cs: Listed[]) => cs.length && cs.every(c => c.worst_case && byTrace(c)) ? L('Poggia solo su una traccia del cloud da confermare: non conta nel livello', 'It rests only on a trace of the cloud to confirm: it does not count in the level')
  : cs.length && cs.every(c => c.worst_case && !byTrace(c)) ? L('Rischio solo possibile, di un componente sconosciuto: non conta nel livello', 'Only a possible risk, of an unknown component: it does not count in the level')
  : cs.length && cs.every(c => c.experimental) ? L('Viene da una regola sperimentale: non conta nel livello', 'It comes from an experimental rule: it does not count in the level') : L('Riguarda solo rischi possibili: non cambia il livello', 'It concerns only possible risks: it does not change the level');
export const REMEDY_SAYS = words<Record<string, string>>({ closes: 'la chiudono i rimedi indicati, applicati tutti', partial: 'i rimedi indicati la riducono, non la chiudono', none: 'i rimedi indicati non bastano da soli',
  manual: 'se i rimedi indicati la chiudono lo dice la prossima scansione', applied: 'il rimedio c’è già e la gravità ne tiene conto' },
{ closes: 'the remedies listed close it, all applied', partial: 'the remedies listed reduce it, they do not close it', none: 'the remedies listed are not enough by themselves',
  manual: 'the next scan says whether the remedies listed close it', applied: 'the remedy is already in place and the severity takes it into account' });

/* The same for the first actions of the summary, where no cause has been named yet. */
export const REMEDY_START = words<Record<string, string>>({ closes: 'I rimedi indicati bastano, se applicati tutti', partial: 'I rimedi indicati riducono il rischio, non lo tolgono', none: 'I rimedi indicati da soli non bastano',
  manual: 'Se basta lo dice la prossima scansione', applied: 'Il rimedio c’è già' },
{ closes: 'The remedies listed are enough, if you apply them all', partial: 'The remedies listed reduce the risk, they do not remove it', none: 'The remedies listed are not enough by themselves',
  manual: 'The next scan says whether it is enough', applied: 'The remedy is already in place' });

/* The order of the remediation plan in words, the same in the page and in the document for an assistant: the actions to
   begin with (keys), when they change something; the others by severity; the ones that do not count in the level. Empty
   when there is nothing to order. */
export function planOrder(rows: { key: string; counts: boolean; remedy?: string }[], keys: string[] = []): string {
  const first = rows.filter(r => keys.includes(r.key)), main = rows.filter(r => r.counts).length;
  if (rows.length <= first.length) return '';
  const begin = !first.some(r => r.counts && r.remedy !== 'applied' && r.remedy !== 'none') ? '' : first.length === 1 ? L('quella che abbassa di più il rischio', 'the one that lowers the risk the most') : L(`le ${first.length === 2 ? 'due' : 'tre'} che insieme abbassano di più il rischio`, `the ${first.length === 2 ? 'two' : 'three'} that together lower the risk the most`);
  const rest = main <= (begin ? first.length : 1) ? '' : begin ? L('le altre, dalla causa più grave alla meno grave', 'the others, from the most severe cause to the least') : L('dalla causa più grave alla meno grave', 'from the most severe cause to the least');
  return [begin, rest, main && main < rows.length ? L('in fondo quelle che non contano nel livello', 'at the end the ones that do not count in the level') : ''].filter(Boolean).join('; ');
}

/* Severity scale (A2): criteria and an example for each level. */
export const SCALE = words<[string, string, string][]>([
  ['Critica', 'Basta un contenuto manipolato per far uscire i dati privati: contenuti non fidati, dati privati e invio all’esterno sullo stesso componente o lungo lo stesso percorso.', 'Una piattaforma legge pagine web, vede i file del progetto e può fare richieste di rete.'],
  ['Alta', 'Un contenuto manipolato può causare un danno duraturo o irreversibile, senza però un’uscita diretta dei dati.', 'Istruzioni di un agente modificabili da un componente esposto; azioni irreversibili senza conferma.'],
  ['Media', 'Un controllo manca o è più largo del necessario: da solo non basta a un attacco, ma lo rende più facile o più difficile da scoprire.', 'Sandbox scritta ma spenta; una cartella aperta a sessioni cloud.'],
  ['Info', 'Da rivedere: manca un’informazione per giudicare.', 'Uno strumento che non è nel catalogo.'],
], [
  ['Critical', 'One manipulated text is enough to get private data out: untrusted content, private data and sending data out on the same component or along the same path.', 'A platform reads web pages, sees the files of the project and can make network requests.'],
  ['High', 'A manipulated text can cause lasting or irreversible damage, but no direct leak of data.', 'Instructions of an agent that an exposed component can change; irreversible actions without confirmation.'],
  ['Medium', 'A control is missing or wider than it has to be: not enough for an attack by itself, but it makes one easier, or harder to notice.', 'A sandbox written but turned off; a folder open to cloud sessions.'],
  ['Info', 'To be reviewed: something needed to judge is missing.', 'A tool that is not in the catalog.'],
]);

/* Areas the collector could not cover, in plain words; unknown areas are shown as written. */
export const NOT_COVERED_IT = words<Record<string, string>>({
  'Cloud routines and SaaS agents': 'Routine cloud e agenti online (visti solo dagli accessi alle cartelle): lo stato vero delle routine e dei connettori lo raccoglie la skill ascesa-cloud per Claude Code',
  'Cloud sessions and agents of other services': 'Sessioni cloud (nessuno strumento dice se una sessione che ha avuto accesso a una cartella c’è ancora) e agenti di altri servizi; delle routine, il testo e la rete del loro ambiente',
  'Instruction files in subfolders': 'File di istruzioni nelle sottocartelle dei progetti: le piattaforme li leggono solo quando lavorano lì',
  'Runtime behaviour': 'Cosa fanno davvero gli agenti mentre lavorano',
  'Effective permissions of credentials': 'Permessi effettivi di token e account (cosa raggiungono, cosa possono fare): non sono scritti nei file',
  'VS Code project folders': 'Cartelle di progetto aperte in VS Code e i loro server MCP',
  Continue: 'Continue (installato, configurazione non letta)',
  'Claude Code plugins': 'Plugin di Claude Code',
  'Claude Desktop extensions': 'Estensioni di Claude Desktop',
  'Connectors of the Claude Desktop account': 'Connettori dell’account di Claude Desktop (Gmail, Drive…)',
  'Connectors of web accounts': 'Connettori degli account web',
  'Tool approvals given in the apps': 'Approvazioni date dalle finestre di Claude Desktop o claude.ai agli strumenti di server e connettori («consenti sempre», «chiedi sempre»): le tiene l’app o l’account, non i file. Per questo ASCESA non vede se un connettore chiede conferma prima di ogni invio, e per quei connettori il piano può proporre solo di scollegarli',
  'Agents running in the Claude account': 'Strumenti e permessi degli agenti che girano nell’account Claude (routine, skill)',
  'Agents of the web chat': 'Strumenti e permessi delle skill usate nella chat web di Claude',
  'Folders around the projects': 'Credenziali in sottocartelle profonde: nelle cartelle raggiunte dagli agenti si guarda un solo livello, e solo nomi e date dei file; le cartelle di altri computer in rete non si aprono',
}, {
  'Cloud routines and SaaS agents': 'Cloud routines and online agents (seen only through the access they have to your folders): the ascesa-cloud skill for Claude Code collects the real state of routines and connectors',
  'Cloud sessions and agents of other services': 'Cloud sessions (no tool says whether a session that was given a folder is still there) and agents of other services; of the routines, their text and the network of their environment',
  'Instruction files in subfolders': 'Instruction files in the subfolders of the projects: platforms read them only when they work there',
  'Runtime behaviour': 'What the agents really do while they work',
  'Effective permissions of credentials': 'What tokens and accounts can really reach and do: it is not written in the files',
  'VS Code project folders': 'Project folders opened in VS Code and their MCP servers',
  Continue: 'Continue (installed, configuration not read)',
  'Claude Code plugins': 'Plugins of Claude Code',
  'Claude Desktop extensions': 'Extensions of Claude Desktop',
  'Connectors of the Claude Desktop account': 'Connectors of the Claude Desktop account (Gmail, Drive…)',
  'Connectors of web accounts': 'Connectors of web accounts',
  'Tool approvals given in the apps': 'Approvals you gave in the windows of Claude Desktop or claude.ai to the tools of servers and connectors (“always allow”, “always ask”): the app or the account keeps them, not the files. This is why ASCESA cannot see whether a connector asks before it sends something, and for those connectors the plan can only suggest unlinking them',
  'Agents running in the Claude account': 'Tools and permissions of the agents that run in the Claude account (routines, skills)',
  'Agents of the web chat': 'Tools and permissions of the skills used in the web chat of Claude',
  'Folders around the projects': 'Credentials deep in subfolders: in the folders the agents reach only one level is looked at, and only names and dates of files; network folders of other computers are not opened',
});

/* Coverage notes written by the collector, in Italian; names and keys stay as they are. */
export const DETAILS: [RegExp, string][] = [
  [/^project folder listed by Claude Code no longer exists$/, 'cartella di progetto elencata da Claude Code ma non più esistente'],
  [/^server "(.+)" configured but not approved$/, 'server "$1" configurato ma non approvato'],
  [/^extension (.+) installed but disabled$/, 'estensione $1 installata ma disattivata'],
  [/^agent extensions: (.*)$/, 'estensioni con agenti: $1'],
  [/^client found, not read in this version$/, 'piattaforma trovata, non letta in questa versione'],
  [/^agents in instructions: (\d+) recognised, (\d+) possible \(generic signals; folders searched: (\d+) and their subfolders\)$/, 'agenti nelle istruzioni: $1 riconosciuti, $2 possibili (segnali generici; cartelle esaminate: $3 e sottocartelle)'],
  [/^marketplace catalogues only: no plugin enabled$/, 'solo cataloghi di marketplace: nessun plugin attivo'],
  [/^plugin (.+) enabled but not found on disk$/, 'plugin $1 attivo ma non trovato sul disco'],
  [/^plugin (.+)$/, 'plugin $1: letto'],
  [/^server "(.+)" turned off in the settings: not counted$/, 'server "$1" spento nelle impostazioni: non conta'],
  [/^(\d+) account connectors turned off in the settings: not counted$/, '$1 connettori dell’account spenti nelle impostazioni: non contano'],
  [/^(\d+) deny or ask rules hold in this project only: not counted for the whole platform$/, '$1 regole deny o ask valgono solo in questo progetto: non contano per tutta la piattaforma'],
  [/^(\d+) session transcripts: counted, never opened$/, '$1 trascrizioni di sessioni: contate, mai aperte'],
  [/^permissions\.defaultMode = "(.+)" has no effect in a project file: not counted$/, 'permissions.defaultMode = "$1" in un file di progetto non ha effetto: non conta'],
  [/^old path of the managed settings: Claude Code no longer reads it$/, 'vecchio percorso delle impostazioni gestite: Claude Code non lo legge più'],
  [/^folder synced by a cloud drive app$/, 'cartella sincronizzata da un’app di cloud'],
  [/^network folder, not looked into$/, 'cartella di rete, non guardata'],
  [/^(\d+) private key\(s\)$/, 'chiavi private: $1'],
  [/^not read by the app: it uses (.+)$/, 'non letto dall’app: usa $1'],
  [/^list of the folders opened in VS Code not found: .*$/, 'elenco delle cartelle aperte in VS Code non trovato: i server in .vscode/mcp.json si vedono solo nelle cartelle di progetto delle altre piattaforme'],
  [/^chat\.defaultConfiguration approvals = "(.+)" is not assessed in this version$/, 'chat.defaultConfiguration con approvals = "$1": non valutato in questa versione'],
  [/^approval_policy = "untrusted" is no longer accepted by Codex .*$/, 'approval_policy = "untrusted" non è più accettato da Codex (ritirato con la 0.149): Codex non parte, la conferma non è valutata'],
  [/^(\d+) profiles can change approval and sandbox when chosen: the top level is assessed$/, '$1 profili possono cambiare conferma e sandbox quando li scegli: valutate le impostazioni generali'],
  [/^(\d+) other files of the skill: compared with the previous scan by fingerprint, not kept$/, 'altri $1 file della skill: confrontati con la scansione precedente tramite un’impronta, non conservati'],
  [/^(\d+) hooks turned off in the settings: not counted$/, '$1 hook spenti nelle impostazioni: non contano'],
  [/^addresses of the model and of the telemetry: no other variable is read$/, 'indirizzi del modello e della telemetria: nessun’altra variabile viene letta'],
  [/^environment variables$/, 'variabili d’ambiente'],
  [/^version$/, 'versione'],
  [/^state of the account not used: too large$/, 'stato dell’account non usato: file troppo grande'],
  [/^state of the account not used: cannot be read as JSON$/, 'stato dell’account non usato: non si legge come JSON'],
  [/^state of the account not used: its date is in the future$/, 'stato dell’account non usato: la data è nel futuro'],
  [/^state of the account not used: collected (\d+) days ago, more than (\d+): collect it again$/, 'stato dell’account non usato: raccolto $1 giorni fa, più di $2: raccoglilo di nuovo'],
  [/^state of the account not used: (.+)$/, 'stato dell’account non usato: non è nel formato della skill ($1)'],
  [/^state of the account on (\S+): (\d+) connectors linked \(the list may be cut\)$/, 'stato dell’account al $1: connettori collegati $2 (l’elenco può essere incompleto)'],
  [/^state of the account on (\S+): (\d+) connectors linked$/, 'stato dell’account al $1: connettori collegati $2'],
  [/^(\d+) connectors have to sign in again: not usable until then, not counted$/, 'connettori che chiedono di nuovo l’accesso: $1 (fino ad allora non si usano e non contano)'],
  [/^(\d+) connectors seen before are no longer linked: not counted$/, 'connettori visti in passato e non più collegati: $1 (non contano)'],
  [/^state of the account on (\S+): (\d+) routines on, (\d+) off \(the list may be cut\)$/, 'stato dell’account al $1: routine attive $2, spente $3 (l’elenco può essere incompleto)'],
  [/^state of the account on (\S+): (\d+) routines on, (\d+) off$/, 'stato dell’account al $1: routine attive $2, spente $3'],
  [/^Claude account used by (.+)$/, 'Account Claude usato da $1'],
];
/* A value the scan did not keep, alone or in a list. */
export const valueIt = (v: string) => v.replace(/\(not recorded\)|\(non registrato\)/g, L('(non registrato)', '(not recorded)'));
export const detailIt = (s: string) => { if (lang() === 'en') return s; for (const [re, to] of DETAILS) if (re.test(s)) return s.replace(re, to); return s; };

/* The archives of advisories and of malicious packages, as the report names them. */
export const archive = (source = ''): string => L(source.replace('ecosystems npm and PyPI', 'npm e PyPI').replace('MAL- entries of npm and PyPI', 'voci MAL- di npm e PyPI'), source);
/* What the account says of a routine that was given a folder (Grant.grantee.state). */
export const STATE_IT = words<Record<string, string>>({ active: 'attiva', off: 'spenta', gone: 'non c’è più' }, { active: 'on', off: 'off', gone: 'no longer there' });
export const GRANTEE_IT = words<Record<string, [string, string]>>({ 'remote-session': ['sessione remota', 'sessioni remote'], routine: ['routine cloud', 'routine cloud'], extension: ['estensione', 'estensioni'], other: ['altri scrittori', 'altri scrittori'] },
  { 'remote-session': ['remote session', 'remote sessions'], routine: ['cloud routine', 'cloud routines'], extension: ['extension', 'extensions'], other: ['other writers', 'other writers'] });
/* The comparison with the previous scan also moves when ASCESA itself changes (new rules, new catalog entries). */
/* OWASP Top 10 for Agentic Applications: identifier, title and a description of our own (never the text of OWASP). */
export const OWASP_ASI = words<Record<string, [string, string]>>({
  ASI01: ['Agent Goal Hijack', 'Contenuti esterni deviano l’agente dal suo compito.'],
  ASI02: ['Tool Misuse and Exploitation', 'Strumenti legittimi usati in modo dannoso o oltre lo scopo.'],
  ASI03: ['Identity and Privilege Abuse', 'Credenziali, identità e permessi più ampi del necessario o riusati.'],
  ASI04: ['Agentic Supply Chain Vulnerabilities', 'Server, pacchetti e skill di terzi non verificati o vulnerabili.'],
  ASI05: ['Unexpected Code Execution', 'L’agente esegue codice o comandi che non dovrebbe.'],
  ASI06: ['Memory and Context Poisoning', 'Memoria, istruzioni o contesto alterati che influenzano le esecuzioni future.'],
  ASI07: ['Insecure Inter-Agent Communication', 'Agenti che si passano dati o istruzioni senza controlli.'],
  ASI08: ['Cascading Failures', 'Un errore in un agente si propaga agli altri.'],
  ASI09: ['Human-Agent Trust Exploitation', 'La fiducia dell’utente nell’agente sfruttata per far approvare azioni dannose.'],
  ASI10: ['Rogue Agents', 'Agenti che agiscono fuori dal controllo previsto.'],
}, {
  ASI01: ['Agent Goal Hijack', 'Outside content turns the agent away from its task.'],
  ASI02: ['Tool Misuse and Exploitation', 'Legitimate tools used to do harm, or beyond their purpose.'],
  ASI03: ['Identity and Privilege Abuse', 'Credentials, identities and permissions wider than needed, or reused.'],
  ASI04: ['Agentic Supply Chain Vulnerabilities', 'Servers, packages and skills of third parties, not checked or vulnerable.'],
  ASI05: ['Unexpected Code Execution', 'The agent runs code or commands it should not.'],
  ASI06: ['Memory and Context Poisoning', 'Altered memory, instructions or context that steer the runs to come.'],
  ASI07: ['Insecure Inter-Agent Communication', 'Agents that pass data or instructions to each other without checks.'],
  ASI08: ['Cascading Failures', 'A mistake of one agent spreads to the others.'],
  ASI09: ['Human-Agent Trust Exploitation', 'The trust of a person in the agent, used to have harmful actions approved.'],
  ASI10: ['Rogue Agents', 'Agents that act outside the control they should be under.'],
});

/* OWASP Agentic categories no rule covers: why, in our words. */
export const OWASP_UNCOVERED = words<Record<string, string>>({
  ASI10: 'Riguarda un agente che a runtime agisce fuori dal controllo previsto: ASCESA legge solo la configurazione e non osserva il comportamento.',
}, { ASI10: 'It is about an agent that acts outside its control while it runs: ASCESA only reads the configuration and does not watch behaviour.' });

export const TOOL_NOTE = words<Record<string, string>>({ same: '',
  changed: ' Attenzione: tra le due scansioni ASCESA è stato aggiornato (motore, regole o catalogo); una parte delle differenze può venire dall’aggiornamento e non da cambiamenti della configurazione.',
  unknown: ' Attenzione: la scansione precedente non registra la versione di ASCESA; se nel frattempo è stato aggiornato, una parte delle differenze può venire dall’aggiornamento e non dalla configurazione.' }, { same: '',
  changed: ' Note: ASCESA was updated between the two scans (engine, rules or catalog); some of the differences may come from the update and not from changes in the configuration.',
  unknown: ' Note: the previous scan does not say which version of ASCESA made it; if it was updated in the meantime, some of the differences may come from the update and not from the configuration.' });
/* "A uses the tools of X", "B uses the tools of X"... become one line per platform. */
const INHERIT = /^(.+) (?:usa gli strumenti di|uses the tools of) (.+): (?:la sua definizione non li limita|its definition does not limit them)\.$/;
export const groupNotes = (notes: string[]) => {
  const by = new Map<string, string[]>();
  for (const n of notes) { const m = INHERIT.exec(n); if (m) by.set(m[2], [...(by.get(m[2]) ?? []), m[1]]); }
  const grouped = [...by].map(([p, as]) => as.length === 1 ? L(`${as[0]} usa gli strumenti di ${p}: la sua definizione non li limita.`, `${as[0]} uses the tools of ${p}: its definition does not limit them.`)
    : L(`${list(as)} usano gli strumenti di ${p}: le loro definizioni non li limitano.`, `${list(as)} use the tools of ${p}: their definitions do not limit them.`));
  return [...grouped, ...notes.filter(n => !INHERIT.test(n))];
};
/* The writers declared in the questionnaire ("declared: people, cloud"), in plain words. */
export const writersIt = (ref: string) => ref.replace(/^declared:\s*/, '').replace('people', L('altre persone', 'other people')).replace('cloud', L('routine o automazioni nel cloud', 'routines or automations in the cloud'));
/* A grantee in plain words: "6 sessioni remote" instead of six ids; declared writers by kind. */
export const granteesIt = (gs: { kind: string; ref: string }[]) => {
  const by = new Map<string, number>();
  gs.forEach(g => by.set(g.kind, (by.get(g.kind) ?? 0) + 1));
  return [...by].map(([k, n]) => k === 'other' ? L('altri scrittori dichiarati nel questionario', 'other writers declared in the questionnaire') : `${n} ${(GRANTEE_IT[k] ?? [k, k])[n === 1 ? 0 : 1]}`).join(', ');
};

/* Helpers for generated texts (1.10). */
/* "a" before a name, "ad" before a word starting with a: "ad Assistente vendite", "a Claude Code"; "to" in English. */
export const prepA = (s: string) => L(/^[aA]/.test(s) ? 'ad ' : 'a ', '') + s;
/* Date of a scan: "del 13 novembre 2026", "dell’8 novembre 2026", "del 1° novembre 2026"; "of 13 November 2026". */
export const dateOf = (d: Date) => {
  const day = d.getUTCDate(), rest = d.toLocaleDateString(locale(), { month: 'long', year: 'numeric', timeZone: 'UTC' });
  if (lang() === 'en') return `of ${day} ${rest}`;
  return `${day === 8 || day === 11 ? 'dell’' : 'del '}${day === 1 ? '1°' : day} ${rest}`;
};
/* What kind of space a store is, as a noun with its article. */
export const STORE_IT = words<Record<string, [string, string]>>({
  folder: ['cartella', 'la cartella'], 'git-repo': ['repository', 'il repository'], database: ['database', 'il database'], mailbox: ['casella di posta', 'la casella di posta'],
  'cloud-drive': ['spazio cloud', 'lo spazio cloud'], web: ['sito', 'il sito'], other: ['spazio', 'lo spazio'],
}, {
  folder: ['folder', 'the folder'], 'git-repo': ['repository', 'the repository'], database: ['database', 'the database'], mailbox: ['mailbox', 'the mailbox'],
  'cloud-drive': ['cloud space', 'the cloud space'], web: ['site', 'the site'], other: ['space', 'the space'],
});
/* The kind of untrusted content a tool brings in, from its name: only what the component really reads (1.9). */
export const inputKind = (tool: string) => /web|fetch|search|browser|http/i.test(tool) ? L('una pagina web', 'a web page')
  : /mail/i.test(tool) ? L('un’email', 'an email') : /slack|teams|chat|message|discord/i.test(tool) ? L('un messaggio', 'a message')
  : /github|gitlab|issue|jira|linear/i.test(tool) ? L('una issue o una pull request', 'an issue or a pull request') : /drive|doc|file|notion|confluence/i.test(tool) ? L('un documento condiviso', 'a shared document')
  : /shell|bash|powershell|command/i.test(tool) ? L('l’output di un comando', 'the output of a command') : L('un contenuto esterno', 'some outside content');
