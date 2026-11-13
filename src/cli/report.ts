/* Usage: npm run report -- <snapshot.json> [<out.html>] [--answers <answers.json>]
   Builds the report from a saved snapshot (for example the fictitious examples). */
import { writeFileSync } from 'node:fs';
import { loadSnapshot } from '../engine/load.ts';
import { buildReport, readAnswers } from '../report/build.ts';

const args = process.argv.slice(2);
const answersFile = args.includes('--answers') ? args[args.indexOf('--answers') + 1] : undefined;
const [file, out = 'report.html'] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--answers');
if (!file) { console.error('usage: npm run report -- <snapshot.json> [<out.html>] [--answers <answers.json>]'); process.exit(2); }
writeFileSync(out, buildReport(loadSnapshot(file), answersFile ? readAnswers(answersFile) : undefined).html);
console.log(out);
