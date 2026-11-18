/* Public examples (7.11): fictitious environments, no real data, in the three levels of the questionnaire and the two
   profiles. Usage: npm run examples  ->  examples/report/<name>.html and <name>.assessment.json */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSnapshot, root } from '../engine/load.ts';
import { buildReport } from '../report/build.ts';

export const EXAMPLES = [
  { name: 'personale-base', snapshot: 'personale.snapshot.json', answers: 'personale.base.answers.json', profile: 'personal', level: 'base' },
  { name: 'personale-mirato', snapshot: 'personale.snapshot.json', answers: 'personale.mirato.answers.json', profile: 'personal', level: 'targeted' },
  { name: 'organizzazione-mirato', snapshot: 'mockup.snapshot.json', answers: 'mockup.answers.json', profile: 'organisation', level: 'targeted', prev: 'mockup.prev.json', history: 'mockup.history.json' },
  { name: 'organizzazione-esteso', snapshot: 'mockup.snapshot.json', answers: 'mockup.esteso.answers.json', profile: 'organisation', level: 'extended', prev: 'mockup.prev.json', history: 'mockup.history.json' },
] as const;

const ex = (f: string) => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8'));
export const buildExample = (e: typeof EXAMPLES[number]) => buildReport(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), undefined,
  { ...('prev' in e ? { prev: ex(e.prev) } : {}), ...('history' in e ? { history: ex(e.history) } : {}) });

if (process.argv[1]?.endsWith('examples.ts')) {
  const out = join(root, 'examples', 'report');
  mkdirSync(out, { recursive: true });
  for (const e of EXAMPLES) {
    const { html, doc } = buildExample(e);
    writeFileSync(join(out, `${e.name}.html`), html);
    writeFileSync(join(out, `${e.name}.assessment.json`), JSON.stringify(doc, null, 2) + '\n');
    console.log(`examples/report/${e.name}.html  (${doc.analysis.risk.level ?? 'nessun rischio'}, ${doc.analysis.risks.length} rischi)`);
  }
}
