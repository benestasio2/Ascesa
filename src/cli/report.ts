/* Usage: npm run report -- <snapshot.json> [<out.html>] [--answers <answers.json>] [--redact]
   Builds the report from a saved snapshot (for example the fictitious examples). --redact hides personal identifiers
   behind stable placeholders, with the salt of the output folder (<folder>/.salt, created if missing). */
import { writeFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { dirname, resolve } from 'node:path';
import { localSalt } from '../collect/collect.ts';
import { loadSnapshot } from '../engine/load.ts';
import { buildReport, readAnswers } from '../report/build.ts';

const args = process.argv.slice(2);
const answersFile = args.includes('--answers') ? args[args.indexOf('--answers') + 1] : undefined;
const [file, out = 'report.html'] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--answers');
if (!file) { console.error('usage: npm run report -- <snapshot.json> [<out.html>] [--answers <answers.json>] [--redact]'); process.exit(2); }
const redact = args.includes('--redact') ? { salt: localSalt(dirname(resolve(out))), username: userInfo().username } : undefined;
writeFileSync(out, buildReport(loadSnapshot(file), answersFile ? readAnswers(answersFile) : undefined, redact).html);
console.log(out);
