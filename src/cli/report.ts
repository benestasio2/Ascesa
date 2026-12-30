/* Usage: ascesa report <snapshot.json> [<out.html>] [--answers <file>] [--prev <prev.json|result.json>] [--history <file>] [--lang it|en] [--redact]
   Builds the report from a saved snapshot (for example the fictitious examples). --redact hides personal identifiers
   behind stable placeholders, with the salt of the output folder (<folder>/.salt, created if missing).
   Next to the page: <name>.result.json, <name>.assessment.json (everything the report shows) and <name>.sarif. */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { prevOf } from '../engine/analysis.ts';
import type { HistoryEntry, Previous } from '../engine/analysis.ts';
import type { Result } from '../engine/engine.ts';
import { ENGINE_VERSION } from '../engine/engine.ts';
import { loadRules } from '../engine/load.ts';
import { sarif } from '../report/sarif.ts';
import { userInfo } from 'node:os';
import { dirname, resolve } from 'node:path';
import { localSalt } from '../collect/collect.ts';
import { cleanSnapshot } from '../collect/clean.ts';
import { loadSnapshot } from '../engine/load.ts';
import { readAnswers, readJsonIf, reports } from '../report/build.ts';
import { historyEntries, withSchema } from '../report/export.ts';
import { chooseLanguage } from './language.ts';

const args = process.argv.slice(2);
const opt = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
const answersFile = opt('--answers');
const [file, out = 'report.html'] = args.filter((a, i) => !a.startsWith('--') && !['--answers', '--prev', '--history', '--lang'].includes(args[i - 1]));
if (!file) { console.error('usage: ascesa report <snapshot.json> [<out.html>] [--answers <file>] [--prev <file>] [--history <file>] [--lang it|en] [--redact]'); process.exit(2); }
const language = chooseLanguage(args);
// --prev takes a prev.json or a whole result.json of an earlier run.
const p = readJsonIf<Previous & { meta?: unknown }>(opt('--prev'));
const prev = p?.meta ? prevOf(p as unknown as Result) : p;
const salt = localSalt(dirname(resolve(out)));
// A snapshot saved by an earlier version may hold credentials in its rules and commands: the safe forms of today.
const snap = cleanSnapshot(loadSnapshot(file));
// Documents for an AI assistant, also embedded in the page: real names (not with --redact) and anonymous.
const built = reports(snap, answersFile ? readAnswers(answersFile) : undefined, { salt, username: userInfo().username }, args.includes('--redact'), { prev, history: historyEntries<HistoryEntry>(readJsonIf<unknown>(opt('--history'))) },
  createHash('sha256').update(salt + ':environment').digest('hex').slice(0, 12));
writeFileSync(out, built.html);
const base = out.replace(/\.html?$/i, '');
if (built.ai) writeFileSync(base + '.ai.md', built.ai);
writeFileSync(base + '.ai-anonymous.md', built.aiAnon);
writeFileSync(base + '.result.json', JSON.stringify(withSchema('result', built.res), null, 2) + '\n');
writeFileSync(base + '.assessment.json', JSON.stringify(built.doc, null, 2) + '\n');
writeFileSync(base + '.sarif', JSON.stringify(sarif(built.res, loadRules(), ENGINE_VERSION), null, 2) + '\n');
console.log(`${out} (${language})`);
