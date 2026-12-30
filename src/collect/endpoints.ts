/* Where the content of the sessions goes when a configuration sends it to an address of its own (docs/clients.md, checked
   on 2026-12-30): the address of the model (a gateway), the one that collects the telemetry when the text of the requests
   is in it, the ones that receive the events of a session (HTTP hooks). Whether it is an address to trust is for the
   engine and the person to say. The addresses stay in memory: only the host, where it is and where it was read are kept. */
import type { Builder } from './builder.ts';
import { safeHost } from './safe.ts';
import { obj } from './util.ts';

type Rec = Record<string, unknown>;
export type Scope = 'user' | 'project' | 'plugin' | 'managed' | 'environment';
export interface Address { client: string; kind: 'model' | 'telemetry' | 'events'; key: string; url: string; file?: string; scope: Scope }

/* This computer; the network of the house or the company (a name nobody outside can answer to); anything else. */
const HERE = /^(?:localhost|(?:.+\.)?localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1?\]|host\.docker\.internal)$/i;
const NEAR = /^(?:10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)[\d.]+$|^\[f[cde][0-9a-f]{2}:|^[^.[]+$|\.(?:local|lan|home|internal|intranet|corp|home\.arpa)$/i;
export const placeOf = (host: string): 'this-computer' | 'local-network' | 'internet' => (HERE.test(host) ? 'this-computer' : NEAR.test(host) ? 'local-network' : 'internet');

/* What the snapshot keeps of an address. One written as a reference (${GATEWAY}) names no host: nothing to say. */
export function endpointOf({ kind, key, url, file, scope }: Address): Rec | undefined {
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`); } catch { return undefined; }
  if (!u.hostname || /[$%{}]/.test(url.split('/')[2] ?? url)) return undefined;
  const place = placeOf(u.hostname);
  return { kind, key, ...(file ? { file } : {}), scope, host: place === 'this-computer' ? `localhost${u.port ? `:${u.port}` : ''}` : safeHost(u.host), place };
}

const ON = /^(?:1|true|yes|on)$/i, MODEL = /^ANTHROPIC_(?:[A-Z_]+_)?BASE_URL$/, OTLP = /^OTEL_EXPORTER_OTLP_(?:(?:LOGS|TRACES)_)?ENDPOINT$/;
/* The switches that put the text of prompts, answers and tools in the telemetry of Claude Code: off by default. */
const CONTENT = ['OTEL_LOG_USER_PROMPTS', 'OTEL_LOG_ASSISTANT_RESPONSES', 'OTEL_LOG_TOOL_DETAILS', 'OTEL_LOG_TOOL_CONTENT', 'OTEL_LOG_RAW_API_BODIES'];
/* The variables of the terminal ASCESA is started from that hold an address or one of those switches: no other is read. */
export const ADDRESS_VARS = new RegExp(`${MODEL.source}|${OTLP.source}|^(?:CLAUDE_CODE_ENABLE_TELEMETRY|OTEL_(?:LOGS|TRACES)_EXPORTER|${CONTENT.join('|')}|GOOGLE_GEMINI_BASE_URL|GOOGLE_VERTEX_BASE_URL|CODE_ASSIST_ENDPOINT)$`);

/* A variable by its place: env.NAME in a settings file, its name alone in the terminal. */
const nameIn = (l: { file?: string }, k: string) => (l.file ? `env.${k}` : k);
/* Claude Code. levels: the env of the settings files, the first one in force. A project can choose the address of the
   model, not the one of the telemetry: Claude Code ignores it there. */
export function claudeAddresses(b: Builder, client: string, levels: { env: Rec; file?: string; scope: Scope }[]) {
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  for (const l of levels) for (const k of Object.keys(l.env).filter(k => MODEL.test(k)).sort()) b.address({ client, kind: 'model', key: nameIn(l, k), url: text(l.env[k]), scope: l.scope, file: l.file });
  const own = levels.filter(l => l.scope !== 'project'), at = (k: string) => own.find(l => text(l.env[k])), val = (k: string) => text(at(k)?.env[k]);
  if (!ON.test(val('CLAUDE_CODE_ENABLE_TELEMETRY')) || !CONTENT.some(k => ON.test(val(k)) || (k === 'OTEL_LOG_RAW_API_BODIES' && val(k)))) return;
  for (const [signal, exporter] of [['LOGS', 'OTEL_LOGS_EXPORTER'], ['TRACES', 'OTEL_TRACES_EXPORTER']]) {
    if (!/otlp/i.test(val(exporter))) continue;
    const k = [`OTEL_EXPORTER_OTLP_${signal}_ENDPOINT`, 'OTEL_EXPORTER_OTLP_ENDPOINT'].find(k => val(k)), l = k && at(k);
    if (l) b.address({ client, kind: 'telemetry', key: nameIn(l, k), url: val(k), scope: l.scope, file: l.file });
  }
}

/* Codex CLI: the provider chosen, the address of the built-in one, the telemetry with the text of the prompts. */
export function codexAddresses(b: Builder, client: string, cfg: Rec, file: string) {
  const provider = typeof cfg.model_provider === 'string' ? cfg.model_provider : 'openai', its = obj(obj(cfg.model_providers)[provider]).base_url;
  const add = (kind: Address['kind'], key: string, url: unknown) => { if (typeof url === 'string') b.address({ client, kind, key, url, scope: 'user', file }); };
  add('model', `model_providers.${provider}.base_url`, its);
  if (provider === 'openai') add('model', 'openai_base_url', cfg.openai_base_url);
  const otel = obj(cfg.otel);
  if (otel.log_user_prompt === true) for (const [k, v] of Object.entries(obj(otel.exporter)).sort()) add('telemetry', `otel.exporter.${k}.endpoint`, obj(v).endpoint);
}
/* Gemini CLI: the telemetry holds the prompts unless a setting takes them out. The address of the model comes only from
   the variables of the terminal. */
export function geminiAddresses(b: Builder, client: string, cfg: Rec, file: string) {
  const t = obj(cfg.telemetry);
  if (t.enabled === true && t.logPrompts !== false && typeof t.otlpEndpoint === 'string') b.address({ client, kind: 'telemetry', key: 'telemetry.otlpEndpoint', url: t.otlpEndpoint, scope: 'user', file });
  for (const k of ['GOOGLE_GEMINI_BASE_URL', 'GOOGLE_VERTEX_BASE_URL', 'CODE_ASSIST_ENDPOINT']) if (b.env.vars?.[k]) b.address({ client, kind: 'model', key: k, url: b.env.vars[k], scope: 'environment' });
}
/* VS Code: the telemetry of Copilot, only when it holds the text of the chats. */
export function vscodeAddresses(b: Builder, client: string, s: Rec, file: string) {
  const k = 'github.copilot.chat.otel.';
  if (s[`${k}enabled`] === true && s[`${k}captureContent`] === true && typeof s[`${k}otlpEndpoint`] === 'string') b.address({ client, kind: 'telemetry', key: `${k}otlpEndpoint`, url: s[`${k}otlpEndpoint`] as string, scope: 'user', file });
}
