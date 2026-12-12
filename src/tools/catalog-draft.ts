/* Drafts a catalog entry with the help of a language model. Developer tool: offline, the model is whatever you use
   (paste the prompt, save the answer). The scan never runs it and never calls a model.
   Usage:
     npm run catalog-draft -- prompt --package <name> --doc <file> [--kind mcp-server] [--tools <file>] [--out <file>]
     npm run catalog-draft -- import --package <name> --doc <file> --answer <file> --source-name <text> --source-version <text>
                                     [--kind mcp-server] [--tools <file>] [--write]
   Match: --package (repeatable), --url-host, --name. --tools: a text file with one tool name per line.
   import prints the review sheet and the YAML; with --write it creates catalog/<kind>/<id>.yaml (never overwrites). */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog, root } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';
import { importAnswer, parseAnswer, promptFor } from './draft.ts';

const [mode, ...rest] = process.argv.slice(2);
const opt = (k: string) => { const i = rest.indexOf('--' + k); return i >= 0 ? rest[i + 1] : undefined; };
const all = (k: string) => rest.flatMap((x, i) => x === '--' + k && rest[i + 1] ? [rest[i + 1]] : []);
const die = (m: string) => { console.error(m); process.exit(2); };

const kind = (opt('kind') ?? 'mcp-server') as CatalogEntry['kind'];
const match: CatalogEntry['match'] = {};
if (all('package').length) match.packages = all('package');
if (all('url-host').length) match.url_hosts = all('url-host');
if (all('name').length) match.names = all('name');
if (!Object.keys(match).length) die('give at least one of --package, --url-host, --name');
const docFile = opt('doc') ?? die('--doc <file> is required');
const doc = readFileSync(docFile!, 'utf8');
const tools = opt('tools') ? readFileSync(opt('tools')!, 'utf8').split(/\r?\n/).map(s => s.trim()).filter(Boolean) : undefined;
const inp = { kind, match, doc, docName: opt('source-name') ?? docFile!.split(/[\\/]/).pop()!, tools };

if (mode === 'prompt') {
  const p = promptFor(inp);
  if (opt('out')) { writeFileSync(opt('out')!, p); console.log(`prompt written: ${opt('out')} (${p.length} characters)`); }
  else process.stdout.write(p + '\n');
} else if (mode === 'import') {
  const ans = parseAnswer(readFileSync(opt('answer') ?? die('--answer <file> is required')!, 'utf8'));
  const source = { kind: 'documentation' as const, name: opt('source-name') ?? die('--source-name is required')!, version: opt('source-version') ?? die('--source-version is required')! };
  const r = importAnswer(inp, ans, { date: new Date().toISOString().slice(0, 10), source, catalog: loadCatalog() });
  console.log(r.sheet);
  if (r.problems.length) process.exit(1);
  console.log('\n```yaml\n' + r.yaml + '```');
  if (rest.includes('--write')) {
    const f = join(root, r.file!);
    if (existsSync(f)) die(`${r.file} exists: not overwritten`);
    writeFileSync(f, r.yaml!);
    console.log(`written: ${r.file}`);
  }
} else die('mode: prompt or import');
