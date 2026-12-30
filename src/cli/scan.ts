/* Usage: ascesa [scan] [--out <folder>] [--lang it|en] [--no-open] [--redact] [--summary] [--answers <file>] [--cloud <file>]
   Reads the agent clients of this machine (read-only, offline), writes snapshot, result and report,
   prints the findings and opens the report in the browser. Default output folder: ./ascesa-report
   Answers to the optional questionnaire (answers.json in the output folder, or the newest one downloaded from a report of this computer) are used when present.
   The state of the Claude account (cloud.json in the output folder, written there by the ascesa-cloud skill of Claude Code) is used too, for 30 days.
   --redact: the page, assessment.json and findings.sarif hide every name you or your company chose behind stable placeholders;
   snapshot.json, result.json, prev.json and history.json stay complete, for the next scan: do not share them.
   For an AI assistant: for-ai-assistant.md (real names, not written with --redact) and for-ai-assistant-anonymous.md (to share).
   Also kept in the output folder: assessment.json (everything the report shows, with versions and SHA-256 fingerprints), prev.json (causes, risks and knowledge of this scan, compared by the next one), history.json (one line per scan), findings.sarif (machine-readable findings). */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { readCloud } from '../collect/cloud.ts';
import type { CloudFile } from '../collect/cloud.ts';
import { checkSnapshot, collect, currentEnv, localSalt } from '../collect/collect.ts';
import type { Snapshot } from '../engine/types.ts';
import { readAnswers, readJsonIf, reports } from '../report/build.ts';
import { prevOf } from '../engine/analysis.ts';
import type { Analysis, HistoryEntry, Previous } from '../engine/analysis.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { lang, setLang } from '../engine/lang.ts';
import { loadRules } from '../engine/load.ts';
import { sarif } from '../report/sarif.ts';
import { cloudSaid, possibleNote, possibleOf } from '../report/scope.ts';
import { createHash } from 'node:crypto';
import { summaryOf } from '../engine/summary.ts';
import { REPORT_VERSION } from '../report/render.ts';
import { changesOf } from '../report/changes.ts';
import { historyEntries, historyFile, withSchema } from '../report/export.ts';
import { chooseLanguage } from './language.ts';

function missing(a: Analysis['assessed']): string[] {
  const name = (id: string) => { const c = (snap as unknown as Snapshot).clients.find(x => x.id === id); return c?.label ?? id; };
  const WHAT: Record<string, string> = { 'servers-only': 'its own tools, permissions and sandbox (only the MCP servers are read)', connectors: 'the connectors of the account', account: 'its tools and permissions' };
  const WHY: Record<string, string> = { unreadable: 'cannot be read', unparsable: 'cannot be interpreted', unsupported: 'not read by this version' };
  return [...a.partial.map(p => `${name(p.client)}: ${WHAT[p.gap]}`), ...a.unread.map(f => `${f.location}: ${WHY[f.status] ?? f.status}`)];
}
const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const args = process.argv.slice(2);
const language = chooseLanguage(args);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : 'ascesa-report');
const env = currentEnv();
// Everything is written in the output folder, the salt included: the rest of the computer is only read.
const salt = localSalt(out);
const now = new Date();
/* The state of the Claude account (cloud.json): the ascesa-cloud skill writes it in the output folder, or --cloud <file> names
   it and it is copied there for the next scans. One named on purpose that cannot be used stops the scan; one that was
   already in the folder is left out, and the terminal says why. */
function pickCloud(): CloudFile | undefined {
  const here = join(out, 'cloud.json'), named = args.includes('--cloud') ? resolve(args[args.indexOf('--cloud') + 1] ?? '') : undefined;
  if (!named && !existsSync(here)) return undefined;
  const given = readCloud(named ?? here, now);
  if (named && !given.state) { console.error(`${named}: not used, ${given.problem}`); process.exit(1); }
  if (named && named !== here) { mkdirSync(out, { recursive: true }); copyFileSync(named, here); }
  // By its name in the coverage: where the folder of the report is says nothing about the account.
  return { ...given, file: 'cloud.json' };
}
const cloud = pickCloud();
const snap = collect(env, salt, now, cloud);
const errors = checkSnapshot(snap);
if (errors.length) { console.error('Snapshot does not match its schema; not assessed:\n- ' + errors.join('\n- ')); process.exit(1); }

// Anonymous id of this computer (local salt, not reversible): in the summary, in the contribution and in the answers the
// report saves.
const envId = createHash('sha256').update(salt + ':environment').digest('hex').slice(0, 12);
/* The report page cannot write in the output folder: the browser saves answers.json in the downloads folder. The scan takes
   from there the newest one saved by a report of this computer (it carries its id), when it is newer than the one in the
   output folder, and copies it here, where it stays frozen for the next scans. One without that id is left where it is: it
   may be about another computer, or not come from a report at all. --answers <file> names a file explicitly. */
function pickAnswers(): { taken?: string; ignored?: string } {
  const here = join(out, 'answers.json');
  const parsed = (f: string) => { try { const text = statSync(f).size < 5e6 ? readFileSync(f, 'utf8') : '', a = JSON.parse(text); return a && typeof a === 'object' && [1, 2].includes(a.version) ? { a, text } : undefined; } catch { return undefined; } };
  const keep = (f: string, text: string) => { mkdirSync(out, { recursive: true }); writeFileSync(here, text); return { taken: f }; };
  if (args.includes('--answers')) {
    const f = resolve(args[args.indexOf('--answers') + 1]), p = parsed(f);
    if (!p) { console.error(`${f}: not a file of answers written by the questionnaire`); process.exit(1); }
    return keep(f, p.text);
  }
  const dl = join(homedir(), 'Downloads'), since = existsSync(here) ? statSync(here).mtimeMs : 0;
  let names: string[] = [];
  try { names = readdirSync(dl).filter(n => /^answers( ?\(\d+\))?\.json$/i.test(n)); } catch { return {}; }
  const files = names.flatMap(n => { const f = join(dl, n); try { return [{ f, t: statSync(f).mtimeMs }]; } catch { return []; } }).filter(x => x.t > since).sort((a, b) => b.t - a.t);
  let ignored: string | undefined;
  for (const { f } of files) {
    const p = parsed(f);
    if (p?.a.meta?.env === envId) return keep(f, p.text);
    if (p) ignored ??= f;
  }
  return ignored ? { ignored } : {};
}
const { taken, ignored } = pickAnswers();
const answers = readAnswers(join(out, 'answers.json'));
const history = historyEntries<HistoryEntry>(readJsonIf<unknown>(join(out, 'history.json'))) ?? [];
const ctx = { prev: readJsonIf<Previous>(join(out, 'prev.json')) };
const at = String((snap as { collected_at?: string }).collected_at ?? '');
// The analysis adds this scan to the history, with the same counts as the report. The documents for an AI assistant are
// also embedded in the page: with the real names for the person's own assistant (not with --redact) and anonymous, to
// share. Neither holds secret values.
const { html, res: shown, doc, ai, aiAnon, named } = reports(snap as unknown as Snapshot, answers, { salt, username: userInfo().username }, args.includes('--redact'), { ...ctx, history }, envId);
const { res, an } = named;
const hist = an.history;
mkdirSync(out, { recursive: true });
// The folder describes this computer (names of folders, accounts, credentials): it must not end up in a repository.
if (!existsSync(join(out, '.gitignore'))) writeFileSync(join(out, '.gitignore'), '# Written by ASCESA: this folder describes your computer, keep it out of version control.\n*\n');
writeFileSync(join(out, 'snapshot.json'), JSON.stringify(snap, null, 2) + '\n');
writeFileSync(join(out, 'result.json'), JSON.stringify(withSchema('result', res), null, 2) + '\n');
// Everything the report shows, with versions and fingerprints (7.5, 7.10).
writeFileSync(join(out, 'assessment.json'), JSON.stringify(doc, null, 2) + '\n');
writeFileSync(join(out, 'findings.sarif'), JSON.stringify(sarif(shown, loadRules(), ENGINE_VERSION), null, 2) + '\n');
writeFileSync(join(out, 'prev.json'), JSON.stringify(withSchema('previous', prevOf(res, at, an, snap as unknown as Snapshot)), null, 2) + '\n');
writeFileSync(join(out, 'history.json'), JSON.stringify(historyFile(hist), null, 2) + '\n');
// Anonymous summary (6.4): only on purpose. The environment id comes from the local salt and cannot be reversed.
if (args.includes('--summary')) writeFileSync(join(out, 'summary.json'), JSON.stringify(summaryOf(snap as unknown as Snapshot, res, an, answers, envId, REPORT_VERSION), null, 2) + '\n');
// Document for an AI assistant (always redacted): to ask an assistant to explain the assessment.
// Until 0.8 these files had an Italian name: the old ones take the new name, so that no old copy stays next to the new.
for (const [old, now] of [['per-assistente-ai.md', 'for-ai-assistant.md'], ['per-assistente-ai-anonimo.md', 'for-ai-assistant-anonymous.md']])
  if (existsSync(join(out, old))) renameSync(join(out, old), join(out, now));
if (ai) writeFileSync(join(out, 'for-ai-assistant.md'), ai);
writeFileSync(join(out, 'for-ai-assistant-anonymous.md'), aiAnon);
const report = join(out, 'report.html');
writeFileSync(report, html);

const s = snap as unknown as Snapshot & { coverage: { searched: unknown[] } };
// Sentences shared with the report, in English here whatever its language is.
const inEnglish = (f: () => string) => { const l = lang(); setLang('en'); try { return f(); } finally { setLang(l); } };
console.log(`Clients found: ${s.clients.map(c => c.id).join(', ') || 'none'}; places checked: ${s.coverage.searched.length}${answers ? '; questionnaire answers used' : ''}`);
if (s.cloud) console.log(`${inEnglish(() => cloudSaid(s.cloud!))} (cloud.json)`);
else if (cloud) console.log(`cloud.json not used: ${cloud.problem}`);
if (taken) console.log(`Questionnaire answers taken from ${taken} and copied to ${join(out, 'answers.json')}`);
if (ignored) console.log(`${ignored} was not saved by a report written in ${out}: ignored. To use it anyway: --answers "${ignored}"`);
if (!answers) console.log(`No questionnaire answers yet: fill in the questionnaire in the report, download answers.json and run the scan again (it is picked up from the downloads folder, or pass --answers <file>).`);
// The level, and what it leaves out: nothing found is «no risk» only when everything the level depends on was read.
const gaps = missing(an.assessed);
console.log(`\nLevel: ${an.risk.level ?? (an.assessed.complete ? 'no risk found' : 'cannot be assessed')}${an.risk.tentative ? ' (to be confirmed)' : ''}`);
// What is listed without counting in the level, when it could raise it: unknown components, and what only a local file says of the cloud.
const possible = possibleOf(res, an);
if (possible.unknown.length || (possible.traces.length && possible.level)) console.log(`${inEnglish(() => possibleNote(possible))}${possible.traces.length ? ` To confirm the traces: the questionnaire of the report${s.cloud ? '' : ', or the ascesa-cloud skill for Claude Code (see the README)'}.` : ''}`);
if (!an.assessed.platforms) console.log('No agent platform found on this computer: nothing to assess.');
if (gaps.length) console.log(`${!an.risk.level ? 'No risk found, but not seen' : an.risk.level === 'critical' ? 'There may be more risks: not seen' : 'It may be higher: not seen'}:\n- ${gaps.join('\n- ')}`);
// What the agents obey, changed since the last scan: whether a change is theirs, only the person knows.
const news = changesOf(snap as unknown as Snapshot, an), changed = (news?.texts ?? []).filter(x => x.change === 'changed').map(x => x.path ?? x.name).concat((news?.servers ?? []).map(x => `MCP server ${x.name}`));
if (changed.length) console.log(`\nChanged since the last scan (what tells the agents what to do, or starts programs):\n- ${changed.slice(0, 8).join('\n- ')}${changed.length > 8 ? `\n- and ${changed.length - 8} more, in the report` : ''}\nIf a change is not yours, look at it before you use the agents again.\n`);
console.log(Object.entries(res.summary).map(([k, v]) => `${k}: ${v}`).join('  '));
for (const f of res.findings) console.log(`${f.severity.padEnd(8)} ${f.title} (${f.agent ?? '-'})\n         ${f.path.join(' > ')}`);
// Files written until 0.6.0 (engine 0.18.0) could hold the credentials of rules and start commands: say it once, to who has them.
const old = ctx.prev && !(ctx.prev.versions && newer(ctx.prev.versions.engine, '0.18.0'));
const exposed = ((snap as unknown as Snapshot).secrets ?? []).filter(x => ['arg', 'permission-rule'].includes(x.kind)).map(x => `${x.name} in ${x.file}`);
if (old && exposed.length) console.log(`\nIMPORTANT: the files written here by ASCESA 0.6.0 or earlier could contain these credentials in clear:\n- ${[...new Set(exposed)].join('\n- ')}\nThis scan has replaced them. If you shared a report or snapshot.json made before, change those credentials.`);
console.log(`\nReport: ${report} (${language})`);
if (!args.includes('--no-open')) {
  // On Windows the path goes in quotes as written: a folder named "R&D" would otherwise be read as two commands.
  const [cmd, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', `"${report}"`]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [report]];
  spawn(cmd as string, a as string[], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).unref();
}
