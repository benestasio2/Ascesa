/* The commands Claude Code runs by itself, from the official formats: hooks (settings "hooks": { Event: [ { matcher,
   hooks: [ { type: "command", command } ] } ] }), the status line, the credential helpers, and what a skill runs while it
   is loaded. Only the name of the executable and the path of the script are kept, never the arguments (they can hold
   secrets). */
import type { Builder } from './builder.ts';
import { safeMatcher, safeProgram } from './safe.ts';
import { commandSignals, isFile, obj, read } from './util.ts';

const SCRIPT = /\.(js|mjs|cjs|ts|py|sh|bash|ps1|bat|cmd|rb|pl)$/i;

/* Splits a command line respecting quotes; expands the variables a hook can use for its own location. */
export function tokens(cmd: string, vars: Record<string, string>): string[] {
  const out = (cmd.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(t => t.replace(/^["']|["']$/g, ''));
  return out.map(t => t.replace(/\$\{?(\w+)\}?/g, (m, v) => vars[v] ?? m).replace(/^~(?=[\\/])/, vars.HOME ?? '~'));
}

/* The hooks of one file. One of type http runs nothing: it sends every event, with what is in it, to an address. */
export function hooksFrom(b: Builder, file: string, settings: Record<string, unknown> | undefined, origin: 'user' | 'project' | 'plugin' | 'managed', vars: Record<string, string>, provenance?: string) {
  const out: Record<string, unknown>[] = [];
  for (const [event, groups] of Object.entries(obj(obj(settings).hooks)).sort()) {
    for (const g of Array.isArray(groups) ? groups : []) {
      const matcher = typeof obj(g).matcher === 'string' ? obj(g).matcher as string : undefined;
      for (const h of Array.isArray(obj(g).hooks) ? obj(g).hooks as unknown[] : []) {
        const { type, command: cmd, url, headers } = obj(h);
        if (type === 'http' && typeof url === 'string') { b.address({ client: 'claude-code', kind: 'events', key: `hooks.${event}`, url, file, scope: origin }); b.headerSecrets('claude-code', headers, file); continue; }
        if (typeof cmd !== 'string') continue;
        const t = tokens(cmd, { HOME: b.env.home, ...vars });
        if (!t.length) continue;
        out.push(hookEntry(b, event, matcher, cmd, t, origin, provenance));
      }
    }
  }
  return out;
}

/* One command the client runs by itself: the executable name, the script it names, and the signals of the command and
   of the script (read only to look for them, never kept). */
export function hookEntry(b: Builder, event: string, matcher: string | undefined, cmd: string, t: string[], origin: string, provenance?: string) {
  const script = [t[0], ...t.slice(1)].find(x => SCRIPT.test(x) && isFile(x));
  let body = '';
  if (script) try { body = read(script); } catch { /* unreadable: the command alone */ }
  const signals = [...new Set([...commandSignals(cmd), ...commandSignals(body)])].sort();
  // Variables written before the program (KEY=value node hook.js) are not the program.
  const program = t.find(x => !/^[A-Za-z_]\w*=/.test(x) && x !== 'env') ?? '';
  return { event, ...(matcher ? { matcher: safeMatcher(matcher) } : {}), command: safeProgram(program),
    ...(script ? { script: b.tildePath(script) } : {}), origin, ...(provenance ? { provenance } : {}), ...(signals.length ? { signals } : {}), digest: b.print(`${cmd}\n${body}`) };
}

/* What runs even with the hooks turned off (disableAllHooks): the credential helpers, the commands of a skill. */
export const RUN_ANYWAY = new Set(['SkillLoad', 'apiKeyHelper', 'awsAuthRefresh', 'awsCredentialExport', 'otelHeadersHelper']);
/* Other settings that run a command by themselves (Claude Code): the status line and the credential helpers. */
const COMMAND_FIELDS: [string, (s: Record<string, unknown>) => unknown][] = [['statusLine', s => obj(s.statusLine).command], ['apiKeyHelper', s => s.apiKeyHelper],
  ['awsAuthRefresh', s => s.awsAuthRefresh], ['awsCredentialExport', s => s.awsCredentialExport], ['otelHeadersHelper', s => s.otelHeadersHelper]];
export function commandFieldsFrom(b: Builder, settings: Record<string, unknown> | undefined, origin: 'user' | 'project' | 'plugin' | 'managed', vars: Record<string, string>) {
  const out: Record<string, unknown>[] = [];
  for (const [event, get] of COMMAND_FIELDS) {
    const cmd = get(obj(settings));
    if (typeof cmd !== 'string') continue;
    const t = tokens(cmd, { HOME: b.env.home, ...vars });
    if (t.length) out.push(hookEntry(b, event, undefined, cmd, t, origin));
  }
  return out;
}
