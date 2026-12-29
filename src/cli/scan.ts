/* Usage: npm run scan -- [--out <folder>] [--no-open] [--redact] [--summary] [--answers <file>]
   Reads the agent clients of this machine (read-only, offline), writes snapshot, result and report,
   prints the findings and opens the report in the browser. Default output folder: ./ascesa-report
   Answers to the optional questionnaire (answers.json in the output folder, or the newest one downloaded) are used when present.
   --redact: the report hides personal identifiers behind stable placeholders; snapshot.json and result.json stay complete.
   For an AI assistant: per-assistente-ai.md (real names, not written with --redact) and per-assistente-ai-anonimo.md (to share).
   Also kept in the output folder: assessment.json (everything the report shows, with versions and SHA-256 fingerprints), prev.json (causes, risks and knowledge of this scan, compared by the next one), history.json (one line per scan), findings.sarif (machine-readable findings). */
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir, userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { checkSnapshot, collect, currentEnv, localSalt } from '../collect/collect.ts';
import type { Snapshot } from '../engine/types.ts';
import { aiDocument, buildReport, readAnswers, readJsonIf } from '../report/build.ts';
import { prevOf } from '../engine/analysis.ts';
import type { HistoryEntry, Previous } from '../engine/analysis.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { loadRules } from '../engine/load.ts';
import { sarif } from '../report/sarif.ts';
import { createHash } from 'node:crypto';
import { summaryOf } from '../engine/summary.ts';
import { REPORT_VERSION } from '../report/render.ts';
import { historyEntries, historyFile, withSchema } from '../report/export.ts';

const newer = (a: string, b: string) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
const args = process.argv.slice(2);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : 'ascesa-report');
const env = currentEnv();
// Everything is written in the output folder, the salt included: the rest of the computer is only read.
const salt = localSalt(out);
const snap = collect(env, salt, new Date());
const errors = checkSnapshot(snap);
if (errors.length) { console.error('Snapshot does not match its schema; not assessed:\n- ' + errors.join('\n- ')); process.exit(1); }

/* The report page cannot write in the output folder: the browser saves answers.json in the downloads folder. The scan
   takes the newest one from there when it is newer than the one in the output folder, and copies it here, where it stays
   frozen for the next scans. --answers <file> names the file explicitly. Only that one file is read. */
function pickAnswers(): string | undefined {
  const here = join(out, 'answers.json');
  if (args.includes('--answers')) { const f = resolve(args[args.indexOf('--answers') + 1]); copyFileSync(f, here); return f; }
  const dl = join(homedir(), 'Downloads');
  let best: { f: string; t: number } | undefined;
  try {
    for (const n of readdirSync(dl)) {
      if (!/^answers( ?\(\d+\))?\.json$/i.test(n)) continue;
      const f = join(dl, n), t = statSync(f).mtimeMs;
      if (!best || t > best.t) best = { f, t };
    }
  } catch { return undefined; }
  if (!best || (existsSync(here) && statSync(here).mtimeMs >= best.t)) return undefined;
  try {
    const a = JSON.parse(readFileSync(best.f, 'utf8'));
    if (!a || typeof a !== 'object' || ![1, 2].includes(a.version)) return undefined;
  } catch { return undefined; }
  mkdirSync(out, { recursive: true });
  copyFileSync(best.f, here);
  return best.f;
}
const picked = pickAnswers();
const answers = readAnswers(join(out, 'answers.json'));
const redact = args.includes('--redact') ? { salt, username: userInfo().username } : undefined;
const history = historyEntries<HistoryEntry>(readJsonIf<unknown>(join(out, 'history.json'))) ?? [];
const ctx = { prev: readJsonIf<Previous>(join(out, 'prev.json')) };
const at = String((snap as { collected_at?: string }).collected_at ?? '');
// The analysis adds this scan to the history, with the same counts as the report.
// Documents for an AI assistant, also embedded in the page: with the real names for the person's own assistant
// (not with --redact) and anonymous, to share. Neither holds secret values.
const ai = redact ? undefined : aiDocument(snap as unknown as Snapshot, answers, null, { ...ctx, history });
const aiAnon = aiDocument(snap as unknown as Snapshot, answers, { salt, username: userInfo().username }, { ...ctx, history });
// Anonymous id of this computer (local salt, not reversible): the same for the summary and the contribution.
const envId = createHash('sha256').update(salt + ':environment').digest('hex').slice(0, 12);
const { html, res, an, doc } = buildReport(snap as unknown as Snapshot, answers, redact, { ...ctx, history }, { ai, aiAnon, env: envId });
const hist = an.history;
mkdirSync(out, { recursive: true });
// The folder describes this computer (names of folders, accounts, credentials): it must not end up in a repository.
if (!existsSync(join(out, '.gitignore'))) writeFileSync(join(out, '.gitignore'), '# Written by ASCESA: this folder describes your computer, keep it out of version control.\n*\n');
writeFileSync(join(out, 'snapshot.json'), JSON.stringify(snap, null, 2) + '\n');
writeFileSync(join(out, 'result.json'), JSON.stringify(withSchema('result', res), null, 2) + '\n');
// Everything the report shows, with versions and fingerprints (7.5, 7.10).
writeFileSync(join(out, 'assessment.json'), JSON.stringify(doc, null, 2) + '\n');
writeFileSync(join(out, 'findings.sarif'), JSON.stringify(sarif(res, loadRules(), ENGINE_VERSION), null, 2) + '\n');
writeFileSync(join(out, 'prev.json'), JSON.stringify(withSchema('previous', prevOf(res, at, an, snap as unknown as Snapshot)), null, 2) + '\n');
writeFileSync(join(out, 'history.json'), JSON.stringify(historyFile(hist), null, 2) + '\n');
// Anonymous summary (6.4): only on purpose. The environment id comes from the local salt and cannot be reversed.
if (args.includes('--summary')) writeFileSync(join(out, 'summary.json'), JSON.stringify(summaryOf(snap as unknown as Snapshot, res, an, answers, envId, REPORT_VERSION), null, 2) + '\n');
// Document for an AI assistant (always redacted): to ask an assistant to explain the assessment.
if (ai) writeFileSync(join(out, 'per-assistente-ai.md'), ai);
writeFileSync(join(out, 'per-assistente-ai-anonimo.md'), aiAnon);
const report = join(out, 'report.html');
writeFileSync(report, html);

const s = snap as { clients: { id: string }[]; coverage: { searched: { status: string }[] } };
console.log(`Clients found: ${s.clients.map(c => c.id).join(', ') || 'none'}; places checked: ${s.coverage.searched.length}${answers ? '; questionnaire answers used' : ''}`);
if (picked) console.log(`Questionnaire answers taken from ${picked} and copied to ${join(out, 'answers.json')}`);
if (!answers) console.log(`No questionnaire answers yet: fill in the questionnaire in the report, download answers.json and run the scan again (it is picked up from the downloads folder, or pass --answers <file>).`);
console.log(Object.entries(res.summary).map(([k, v]) => `${k}: ${v}`).join('  '));
for (const f of res.findings) console.log(`${f.severity.padEnd(8)} ${f.title} (${f.agent ?? '-'})\n         ${f.path.join(' > ')}`);
// Files written until 0.6.0 (engine 0.18.0) could hold the credentials of rules and start commands: say it once, to who has them.
const old = ctx.prev && !(ctx.prev.versions && newer(ctx.prev.versions.engine, '0.18.0'));
const exposed = ((snap as unknown as Snapshot).secrets ?? []).filter(x => ['arg', 'permission-rule'].includes(x.kind)).map(x => `${x.name} in ${x.file}`);
if (old && exposed.length) console.log(`\nIMPORTANT: the files written here by ASCESA 0.6.0 or earlier could contain these credentials in clear:\n- ${[...new Set(exposed)].join('\n- ')}\nThis scan has replaced them. If you shared a report or snapshot.json made before, change those credentials.`);
console.log(`\nReport: ${report}`);
if (!args.includes('--no-open')) {
  const [cmd, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', report]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [report]];
  spawn(cmd as string, a as string[], { detached: true, stdio: 'ignore' }).unref();
}
