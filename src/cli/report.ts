/* Usage: npm run report -- <snapshot.json> [<out.html>] [--answers <file>] [--prev <prev.json|result.json>] [--accepted <file>] [--history <file>] [--redact]
   Builds the report from a saved snapshot (for example the fictitious examples). --redact hides personal identifiers
   behind stable placeholders, with the salt of the output folder (<folder>/.salt, created if missing).
   Next to the page: <name>.result.json and <name>.sarif. */
import { writeFileSync } from 'node:fs';
import { prevOf } from '../engine/analysis.ts';
import type { Accepted, HistoryEntry, Previous } from '../engine/analysis.ts';
import type { Result } from '../engine/engine.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { loadRules } from '../engine/load.ts';
import { sarif } from '../report/sarif.ts';
import { userInfo } from 'node:os';
import { dirname, resolve } from 'node:path';
import { localSalt } from '../collect/collect.ts';
import { loadSnapshot } from '../engine/load.ts';
import { buildReport, readAnswers, readJsonIf } from '../report/build.ts';

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const answersFile = opt('--answers');
const [file, out = 'report.html'] = args.filter((a, i) => !a.startsWith('--') && !['--answers', '--prev', '--accepted', '--history'].includes(args[i - 1]));
if (!file) { console.error('usage: npm run report -- <snapshot.json> [<out.html>] [--answers <file>] [--prev <file>] [--accepted <file>] [--history <file>] [--redact]'); process.exit(2); }
// --prev takes a prev.json or a whole result.json of an earlier run.
const p = readJsonIf<Previous & { meta?: unknown }>(opt('--prev'));
const prev = p?.meta ? prevOf(p as unknown as Result) : p;
const redact = args.includes('--redact') ? { salt: localSalt(dirname(resolve(out))), username: userInfo().username } : undefined;
const built = buildReport(loadSnapshot(file), answersFile ? readAnswers(answersFile) : undefined, redact,
  { prev, accepted: readJsonIf<Accepted>(opt('--accepted')), history: readJsonIf<HistoryEntry[]>(opt('--history')) });
writeFileSync(out, built.html);
const base = out.replace(/\.html?$/i, '');
writeFileSync(base + '.result.json', JSON.stringify(built.res, null, 2) + '\n');
writeFileSync(base + '.sarif', JSON.stringify(sarif(built.res, loadRules(), ENGINE_VERSION), null, 2) + '\n');
console.log(out);
