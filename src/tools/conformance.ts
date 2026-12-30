/* Conformance suite (7.6). Usage:
     npm run conformance              runs every case in conformance/cases/ and reports the ones that do not conform
     npm run conformance -- --write   writes the cases from src/conformance/cases.ts with the expected results of
                                      the reference implementation (review the diff before committing)
   A second implementation conforms when, for every case, its result keeps the intent in case.json and gives the
   findings, controls, risks and level in expected.json (see conformance/README.md). */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadCatalog, loadRules, root } from '../engine/load.ts';
import { schemaName } from '../engine/schema-name.ts';
import { CASES } from '../conformance/cases.ts';
import type { Case } from '../conformance/cases.ts';
import { intentProblems, runCase } from '../conformance/run.ts';
import type { Expected } from '../conformance/run.ts';

export const DIR = join(root, 'conformance', 'cases');
const json = (x: unknown) => JSON.stringify(x, null, 2) + '\n';

/* The files of one case, as written on disk. */
export function caseFiles(c: Case): Record<string, string> {
  return {
    'case.json': json({ $schema: schemaName('conformance-case', '1.1.0'), id: c.id, title: c.title, rule: c.rule, kind: c.kind, expect: c.expect }),
    'snapshot.json': json(c.snapshot),
    ...(c.answers ? { 'answers.json': json(c.answers) } : {}),
    ...(c.advisories ? { 'advisories.json': json(c.advisories) } : {}),
    ...(c.malicious ? { 'malicious.json': json(c.malicious) } : {}),
  };
}

const read = (dir: string, f: string) => (existsSync(join(dir, f)) ? JSON.parse(readFileSync(join(dir, f), 'utf8')) : undefined);
export function runDir(dir: string) {
  return runCase(read(dir, 'snapshot.json'), loadCatalog(), loadRules(), read(dir, 'answers.json'), read(dir, 'advisories.json'), read(dir, 'malicious.json'));
}

if (process.argv[1]?.endsWith('conformance.ts')) {
  if (process.argv.includes('--write')) {
    rmSync(DIR, { recursive: true, force: true });
    for (const c of CASES) {
      const d = join(DIR, c.id);
      mkdirSync(d, { recursive: true });
      for (const [f, text] of Object.entries(caseFiles(c))) writeFileSync(join(d, f), text);
      writeFileSync(join(d, 'expected.json'), json(runDir(d)));
    }
    console.log(`${CASES.length} cases written in conformance/cases`);
  }
  let bad = 0;
  for (const id of readdirSync(DIR).sort()) {
    const d = join(DIR, id), got = runDir(d);
    const problems = [...intentProblems(read(d, 'case.json').expect, got), ...(JSON.stringify(got) === JSON.stringify(read(d, 'expected.json') as Expected) ? [] : ['result differs from expected.json'])];
    if (problems.length) { bad++; console.log(`NOT CONFORMING ${id}\n  - ${problems.join('\n  - ')}`); }
  }
  console.log(bad ? `${bad} cases do not conform` : 'all cases conform');
  process.exit(bad ? 1 : 0);
}
