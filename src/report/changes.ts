/* What changed since the previous scan in what the agents obey (0.9): instruction files, skills, agents, commands that
   start by themselves, and MCP servers that now start something else under the same name. Not a finding, and no effect on
   the level: only the person knows whether a change is theirs. One list for the page, the document for an assistant and
   the terminal. */
import { obeyed } from '../engine/analysis.ts';
import type { Analysis, TextKind } from '../engine/analysis.ts';
import { L, list, platformName, words } from '../engine/lang.ts';
import type { Snapshot } from '../engine/types.ts';
import { esc } from './glossary.ts';

const KIND = words<Record<TextKind, string>>({ instructions: 'istruzioni', skill: 'skill', agent: 'agente', hook: 'comando automatico' }, { instructions: 'instructions', skill: 'skill', agent: 'agent', hook: 'automatic command' });
const FIELD = words<Record<string, string>>({ package: 'un altro pacchetto', version: 'un’altra versione', command: 'un altro comando', address: 'un altro indirizzo' }, { package: 'another package', version: 'another version', command: 'another command', address: 'another address' });
export interface News { kind: TextKind; name: string; path?: string; from: string; platforms: string[]; change: 'changed' | 'new' }
export interface Changes { texts: News[]; servers: { name: string; platform: string; fields: string[] }[] }
/* Undefined when there is no previous scan to compare with, or nothing changed. A file more than one platform reads is
   one text. */
export function changesOf(snap: Snapshot, an: Pick<Analysis, 'diff'>): Changes | undefined {
  const label = (id: string) => { const c = snap.clients.find(x => x.id === id); return c ? platformName(c) : id; };
  const now = new Map(obeyed(snap).map(x => [x.key, x])), texts: News[] = [];
  for (const { key, change } of an.diff?.texts ?? []) {
    const x = now.get(key);
    if (!x) continue;
    const same = x.path ? texts.find(y => y.kind === x.kind && y.path === x.path) : undefined;
    if (same) { same.platforms.push(label(x.client)); if (change === 'changed') same.change = change; }
    else texts.push({ kind: x.kind, name: x.name, ...(x.path ? { path: x.path } : {}), from: x.from, platforms: [label(x.client)], change });
  }
  const servers = (an.diff?.components ?? []).flatMap(c => { const m = (snap.mcp_servers ?? []).find(x => x.id === c.id); return m ? [{ name: m.name, platform: label(m.client), fields: c.fields.map(f => FIELD[f]) }] : []; });
  return texts.length || servers.length ? { texts, servers } : undefined;
}
/* Whose hands can write there. */
const from = (x: News) => (x.from === 'project' ? L('in una cartella di progetto, dove può scrivere anche chi lavora allo stesso repository', 'in a project folder, where whoever works on the same repository can write too')
  : x.from === 'user' ? L('nella tua cartella personale', 'in your home folder') : x.from === 'managed' ? L('messo da chi amministra il computer', 'set by whoever administers the computer')
  : x.from === 'extension' ? L('arriva da un’estensione', 'it comes from an extension') : x.from === 'plugin' ? L('arriva da un plugin', 'it comes from a plugin') : x.from.includes('@') ? L(`arriva dal plugin ${x.from}`, `it comes from the plugin ${x.from}`) : '');
/* what: the file, or what starts by itself; about: the rest of the line. */
export const newsLine = (x: News): { what: string; about: string } => ({ what: x.path ?? x.name, about: [`${KIND[x.kind]}${x.path && x.kind !== 'instructions' ? ` ${x.name}` : ''} ${L('di', 'of')} ${list(x.platforms)}`, from(x)].filter(Boolean).join(', ') });
export const serverLine = (s: Changes['servers'][0]) => ({ what: s.name, about: L(`server MCP di ${s.platform}, ora con ${list(s.fields)}`, `MCP server of ${s.platform}, now with ${list(s.fields)}`) });

const MANY = 8;
export function changesCard(snap: Snapshot, an: Analysis): string {
  const c = changesOf(snap, an);
  if (!c) return '';
  const row = ({ what, about }: { what: string; about: string }) => `<li><b>${esc(what)}</b> <span class="small">${esc(about)}</span></li>`;
  const changed = [...c.texts.filter(x => x.change === 'changed').map(newsLine), ...c.servers.map(serverLine)], fresh = c.texts.filter(x => x.change === 'new').map(newsLine);
  const rest = changed.length - MANY;
  return `<section class="card" id="novita"><h3>${L('Cosa è cambiato dall’ultima scansione', 'What has changed since the last scan')}</h3>
${changed.length ? `<p class="small">${L('Dicono agli agenti cosa fare, o fanno partire programmi. Se una modifica non è tua, guardala prima di usare di nuovo gli agenti: chi può scrivere lì li comanda. Non cambia il livello di rischio.', 'They tell the agents what to do, or start programs. If a change is not yours, look at it before you use the agents again: whoever can write there commands them. It does not change the level of risk.')}</p><ul class="news">${changed.slice(0, MANY).map(row).join('')}</ul>${rest > 0 ? `<details class="plain"><summary>${L(`Altri ${rest}`, `${rest} more`)}</summary><ul class="news">${changed.slice(MANY).map(row).join('')}</ul></details>` : ''}` : ''}
${fresh.length ? `<details class="plain"><summary>${fresh.length === 1 ? L('1 testo che prima non c’era', '1 text that was not there before') : L(`${fresh.length} testi che prima non c’erano`, `${fresh.length} texts that were not there before`)}</summary><ul class="news">${fresh.map(row).join('')}</ul></details>` : ''}</section>`;
}
