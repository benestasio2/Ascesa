/* Public examples (7.11): fictitious environments, no real data, in the three levels of the questionnaire and the two
   profiles. Usage: npm run examples [-- --out <folder>]  ->  <folder>/<name>.html, <name>.assessment.json and index.html
   (default folder: examples/report). The published copy is in docs/esempi/ (GitHub Pages). */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSnapshot, root } from '../engine/load.ts';
import { aiDocument, buildReport } from '../report/build.ts';

export const EXAMPLES = [
  { name: 'personale-base', snapshot: 'personale.snapshot.json', answers: 'personale.base.answers.json', profile: 'personal', level: 'base' },
  { name: 'personale-mirato', snapshot: 'personale.snapshot.json', answers: 'personale.mirato.answers.json', profile: 'personal', level: 'targeted' },
  { name: 'organizzazione-mirato', snapshot: 'mockup.snapshot.json', answers: 'mockup.answers.json', profile: 'organisation', level: 'targeted', prev: 'mockup.prev.json', history: 'mockup.history.json' },
  { name: 'organizzazione-esteso', snapshot: 'mockup.snapshot.json', answers: 'mockup.esteso.answers.json', profile: 'organisation', level: 'extended', prev: 'mockup.prev.json', history: 'mockup.history.json' },
] as const;

const ex = (f: string) => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8'));
const ctxOf = (e: typeof EXAMPLES[number]) => ({ ...('prev' in e ? { prev: ex(e.prev) } : {}), ...('history' in e ? { history: ex(e.history) } : {}) });
// The published file stays the anonymous one; the page embeds both (the names are fictitious anyway).
export const aiExample = (e: typeof EXAMPLES[number]) => aiDocument(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), { salt: 'ascesa-example' }, ctxOf(e));
export const buildExample = (e: typeof EXAMPLES[number]) => buildReport(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), undefined, ctxOf(e),
  { ai: aiDocument(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), null, ctxOf(e)), aiAnon: aiExample(e) });

if (process.argv[1]?.endsWith('examples.ts')) {
  const o = process.argv.indexOf('--out');
  const out = o > 0 ? process.argv[o + 1] : join(root, 'examples', 'report');
  mkdirSync(out, { recursive: true });
  for (const e of EXAMPLES) {
    const { html, doc } = buildExample(e);
    writeFileSync(join(out, `${e.name}.html`), html);
    writeFileSync(join(out, `${e.name}.assessment.json`), JSON.stringify(doc, null, 2) + '\n');
    writeFileSync(join(out, `${e.name}.ai.md`), aiExample(e));
    console.log(`${e.name}.html  (${doc.analysis.risk.level ?? 'nessun rischio'}, ${doc.analysis.risks.length} rischi)`);
  }
  const LV: Record<string, string> = { base: 'base', targeted: 'mirato', extended: 'esteso' };
  writeFileSync(join(out, 'index.html'), `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ASCESA: esempi</title>
<style>body{font-family:system-ui,sans-serif;max-width:720px;margin:32px auto;padding:0 16px;color:#1b1f24;background:#fff}li{margin:8px 0}</style></head><body>
<h1>ASCESA: report di esempio</h1><p>Ambienti fittizi, nessun dato reale. Ogni report è un file autonomo: si apre nel browser e non carica nulla dalla rete.</p><ul>
${EXAMPLES.map(e => `<li><a href="${e.name}.html">${e.profile === 'personal' ? 'Uso personale' : 'Organizzazione'}, questionario ${LV[e.level]}</a> · <a href="${e.name}.assessment.json">assessment.json</a> · <a href="${e.name}.ai.md">per un assistente AI</a></li>`).join('\n')}
</ul><p><a href="https://github.com/benestasio2/ascesa">Codice, specifica e suite di conformità</a></p></body></html>
`);
}
