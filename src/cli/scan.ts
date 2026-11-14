/* Usage: npm run scan -- [--out <folder>] [--no-open] [--redact]
   Reads the agent clients of this machine (read-only, offline), writes snapshot, result and report,
   prints the findings and opens the report in the browser. Default output folder: ./ascesa-report
   Answers to the optional questionnaire, saved as answers.json in the output folder, are used when present.
   --redact: the report hides personal identifiers behind stable placeholders; snapshot.json and result.json stay complete.
   Also kept in the output folder: prev.json (the causes of this scan, compared by the next one), accepted.json (accepted
   risks, downloaded from the report), history.json (one line per scan), findings.sarif (machine-readable findings). */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { checkSnapshot, collect, currentEnv, localSalt } from '../collect/collect.ts';
import type { Snapshot } from '../engine/types.ts';
import { buildReport, readAnswers, readJsonIf } from '../report/build.ts';
import { prevOf } from '../engine/analysis.ts';
import type { Accepted, HistoryEntry, Previous } from '../engine/analysis.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { loadRules } from '../engine/load.ts';
import { sarif } from '../report/sarif.ts';

const args = process.argv.slice(2);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : 'ascesa-report');
const env = currentEnv();
// Everything is written in the output folder, the salt included: the rest of the computer is only read.
const salt = localSalt(out);
const snap = collect(env, salt, new Date());
const errors = checkSnapshot(snap);
if (errors.length) { console.error('Snapshot does not match its schema; not assessed:\n- ' + errors.join('\n- ')); process.exit(1); }

const answers = readAnswers(join(out, 'answers.json'));
const redact = args.includes('--redact') ? { salt, username: userInfo().username } : undefined;
const history = readJsonIf<HistoryEntry[]>(join(out, 'history.json')) ?? [];
const ctx = { prev: readJsonIf<Previous>(join(out, 'prev.json')), accepted: readJsonIf<Accepted>(join(out, 'accepted.json')) };
const at = String((snap as { collected_at?: string }).collected_at ?? '');
// The history includes this scan: the report is built again with it, so the trend shows today too.
const first = buildReport(snap as unknown as Snapshot, answers, redact, { ...ctx, history });
const LEVEL: Record<string, string> = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Info', review: 'Info' };
const lv = first.an.level;
const entry: HistoryEntry = { at, level: lv.severity ? LEVEL[lv.severity] + (lv.tentative ? ' (da confermare)' : '') : 'Nessuna esposizione',
  causes: Object.fromEntries(['critical', 'high', 'medium', 'low', 'review'].map(s => [s, lv.open.filter(c => c.severity === s).length])), knowledge: first.an.knowledge.score };
const hist = [...history.filter(h => h.at !== at), entry];
const { html, res } = buildReport(snap as unknown as Snapshot, answers, redact, { ...ctx, history: hist });
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'snapshot.json'), JSON.stringify(snap, null, 2) + '\n');
writeFileSync(join(out, 'result.json'), JSON.stringify(res, null, 2) + '\n');
writeFileSync(join(out, 'findings.sarif'), JSON.stringify(sarif(res, loadRules(), ENGINE_VERSION), null, 2) + '\n');
writeFileSync(join(out, 'prev.json'), JSON.stringify(prevOf(res, at), null, 2) + '\n');
writeFileSync(join(out, 'history.json'), JSON.stringify(hist, null, 2) + '\n');
const report = join(out, 'report.html');
writeFileSync(report, html);

const s = snap as { clients: { id: string }[]; coverage: { searched: { status: string }[] } };
console.log(`Clients found: ${s.clients.map(c => c.id).join(', ') || 'none'}; places checked: ${s.coverage.searched.length}${answers ? '; questionnaire answers used' : ''}`);
console.log(Object.entries(res.summary).map(([k, v]) => `${k}: ${v}`).join('  '));
for (const f of res.findings) console.log(`${f.severity.padEnd(8)} ${f.title} (${f.agent ?? '-'})\n         ${f.path.join(' > ')}`);
console.log(`\nReport: ${report}`);
if (!args.includes('--no-open')) {
  const [cmd, a] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '""', report]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [report]];
  spawn(cmd as string, a as string[], { detached: true, stdio: 'ignore' }).unref();
}
