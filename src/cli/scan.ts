/* Usage: npm run scan -- [--out <folder>] [--no-open] [--redact]
   Reads the agent clients of this machine (read-only, offline), writes snapshot, result and report,
   prints the findings and opens the report in the browser. Default output folder: ./ascesa-report
   Answers to the optional questionnaire, saved as answers.json in the output folder, are used when present.
   --redact: the report hides personal identifiers behind stable placeholders; snapshot.json and result.json stay complete. */
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join, resolve } from 'node:path';
import { checkSnapshot, collect, currentEnv, localSalt } from '../collect/collect.ts';
import type { Snapshot } from '../engine/types.ts';
import { buildReport, readAnswers } from '../report/build.ts';

const args = process.argv.slice(2);
const out = resolve(args.includes('--out') ? args[args.indexOf('--out') + 1] : 'ascesa-report');
const env = currentEnv();
// Everything is written in the output folder, the salt included: the rest of the computer is only read.
const salt = localSalt(out);
const snap = collect(env, salt, new Date());
const errors = checkSnapshot(snap);
if (errors.length) { console.error('Snapshot does not match its schema; not assessed:\n- ' + errors.join('\n- ')); process.exit(1); }

const answers = readAnswers(join(out, 'answers.json'));
const { html, res } = buildReport(snap as unknown as Snapshot, answers, args.includes('--redact') ? { salt, username: userInfo().username } : undefined);
mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'snapshot.json'), JSON.stringify(snap, null, 2) + '\n');
writeFileSync(join(out, 'result.json'), JSON.stringify(res, null, 2) + '\n');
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
