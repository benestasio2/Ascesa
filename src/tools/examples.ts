/* Public examples (7.11): fictitious environments, no real data, in the three levels of the questionnaire and the two
   profiles. Usage: npm run examples [-- --out <folder>]  ->  <folder>/<name>.html, <name>.assessment.json and index.html
   (default folder: examples/report). The published copy is in docs/examples/ (GitHub Pages): in English, and one also in
   Italian. */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setLang } from '../engine/lang.ts';
import { loadSnapshot, root } from '../engine/load.ts';
import { aiDocument, buildReport } from '../report/build.ts';

export const EXAMPLES = [
  { name: 'personal-base', snapshot: 'personale.snapshot.json', answers: 'personale.base.answers.json', profile: 'personal', level: 'base' },
  { name: 'personal-targeted', snapshot: 'personale.snapshot.json', answers: 'personale.mirato.answers.json', profile: 'personal', level: 'targeted' },
  { name: 'organisation-targeted', snapshot: 'mockup.snapshot.json', answers: 'mockup.answers.json', profile: 'organisation', level: 'targeted', prev: 'mockup.prev.json', history: 'mockup.history.json' },
  { name: 'organisation-extended', snapshot: 'mockup.snapshot.json', answers: 'mockup.esteso.answers.json', profile: 'organisation', level: 'extended', prev: 'mockup.prev.json', history: 'mockup.history.json' },
  { name: 'organisation-targeted-it', snapshot: 'mockup.snapshot.json', answers: 'mockup.answers.json', profile: 'organisation', level: 'targeted', prev: 'mockup.prev.json', history: 'mockup.history.json', lang: 'it' },
] as const;

const ex = (f: string) => JSON.parse(readFileSync(join(root, 'examples', f), 'utf8'));
const ctxOf = (e: typeof EXAMPLES[number]) => ({ ...('prev' in e ? { prev: ex(e.prev) } : {}), ...('history' in e ? { history: ex(e.history) } : {}) });
// The published file stays the anonymous one; the page embeds both (the names are fictitious anyway).
export const aiExample = (e: typeof EXAMPLES[number]) => aiDocument(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), { salt: 'ascesa-example' }, ctxOf(e));
export const buildExample = (e: typeof EXAMPLES[number]) => buildReport(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), undefined, ctxOf(e),
  { ai: aiDocument(loadSnapshot(join(root, 'examples', e.snapshot)), ex(e.answers), null, ctxOf(e)), aiAnon: aiExample(e), env: createHash('sha256').update('ascesa-example:' + e.name).digest('hex').slice(0, 12) });

if (process.argv[1]?.endsWith('examples.ts')) {
  const o = process.argv.indexOf('--out');
  const out = o > 0 ? process.argv[o + 1] : join(root, 'examples', 'report');
  mkdirSync(out, { recursive: true });
  const rows: { e: typeof EXAMPLES[number]; level: string | null; risks: number; above: number; platforms: number; agents: number }[] = [];
  for (const e of EXAMPLES) {
    setLang('lang' in e ? e.lang : 'en');
    const { html, doc } = buildExample(e);
    writeFileSync(join(out, `${e.name}.html`), html);
    writeFileSync(join(out, `${e.name}.assessment.json`), JSON.stringify(doc, null, 2) + '\n');
    writeFileSync(join(out, `${e.name}.ai.md`), aiExample(e));
    const ag = doc.result.agents;
    rows.push({ e, level: doc.analysis.risk.level, risks: doc.analysis.risks.length, above: doc.analysis.risks.filter(r => r.above).length,
      platforms: ag.filter(a => !a.parent).length, agents: ag.filter(a => a.parent).length });
    console.log(`${e.name}.html  (${doc.analysis.risk.level ?? 'no risk'}, ${doc.analysis.risks.length} risks)`);
  }
  writeFileSync(join(out, 'index.html'), indexPage(rows));
}

/* The index of the published examples (docs/examples on GitHub Pages): one table, in English like the landing page. */
function indexPage(rows: { e: typeof EXAMPLES[number]; level: string | null; risks: number; above: number; platforms: number; agents: number }[]): string {
  const LV: Record<string, string> = { base: 'Base', targeted: 'Targeted', extended: 'Extended' };
  const RISK: Record<string, string> = { critical: 'Critical', high: 'High', medium: 'Medium', low: 'Low' };
  const ENV: Record<string, string> = { personal: 'One person’s computer', organisation: 'A small team’s workstation' };
  const n = (x: number, one: string, many: string) => `${x} ${x === 1 ? one : many}`;
  const tr = rows.map(({ e, level, risks, above, platforms, agents }) => `<tr>
<td><a class="name" href="${e.name}.html">${ENV[e.profile]}</a><span class="sub">${n(platforms, 'platform', 'platforms')}${agents ? `, ${n(agents, 'agent', 'agents')}` : ''}</span></td>
<td>${e.profile === 'personal' ? 'Personal use' : 'Organisation'}${'lang' in e ? '<span class="sub">in Italian</span>' : ''}</td><td>${LV[e.level]}</td>
<td><span class="lv ${level ?? 'none'}">${level ? RISK[level] : 'None'}</span><span class="sub">${above} of ${risks} above threshold</span></td>
<td class="files"><a href="${e.name}.html">Report</a> · <a href="${e.name}.assessment.json">JSON</a></td></tr>`).join('\n');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ASCESA: example reports</title>
<style>
:root{--paper:#F3F5F7;--surface:#FFFFFF;--ink:#17212E;--ink-2:#4B5563;--rule:#D6DBE1;--accent:#0E6E6E;--crit:#A4231C;--crit-bg:#FBE9E7;--high:#A9520A;--high-bg:#FCEFE2;--med:#7A6A0C;--med-bg:#F6F1D6;--low:#3F5F7F;--low-bg:#E6EEF6;
  --serif:Georgia,"Times New Roman",serif;--sans:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
@media (prefers-color-scheme:dark){:root{--paper:#11161D;--surface:#18202A;--ink:#E7ECF2;--ink-2:#A7B1BE;--rule:#2C3744;--accent:#5CC2BE;--crit:#F2A49C;--crit-bg:#3A1A18;--high:#F3B47A;--high-bg:#3A2614;--med:#E3D27A;--med-bg:#332E12;--low:#9FC0E0;--low-bg:#1A2A3A;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 var(--sans)}
main{max-width:1000px;margin:0 auto;padding:48px 24px 64px}a{color:var(--accent)}
.back{font-size:.92rem;text-decoration:none}h1{font-family:var(--serif);font-weight:600;font-size:clamp(2rem,6vw,2.8rem);line-height:1.15;margin:.6rem 0 0}
.lead{color:var(--ink-2);max-width:44rem;margin:.8rem 0 1.8rem}
.wrap{overflow-x:auto;background:var(--surface);border:1px solid var(--rule);border-radius:12px}
table{border-collapse:collapse;width:100%;min-width:720px}th,td{text-align:left;vertical-align:top;padding:14px 16px;border-bottom:1px solid var(--rule)}
th{font-size:.8rem;text-transform:uppercase;letter-spacing:.04em;color:var(--ink-2);font-weight:600}tr:last-child td{border-bottom:0}
.name{font-weight:600;text-decoration:none}.name:hover{text-decoration:underline}.sub{display:block;color:var(--ink-2);font-size:.86rem;margin-top:2px}
.lv{display:inline-block;font-weight:600;font-size:.86rem;border-radius:6px;padding:1px 8px}
.lv.critical{color:var(--crit);background:var(--crit-bg)}.lv.high{color:var(--high);background:var(--high-bg)}.lv.medium{color:var(--med);background:var(--med-bg)}.lv.low,.lv.none{color:var(--low);background:var(--low-bg)}
.files{white-space:nowrap}dl{margin:2rem 0 0;display:grid;grid-template-columns:max-content 1fr;gap:6px 18px;font-size:.94rem}dt{font-weight:600}dd{margin:0;color:var(--ink-2)}
footer{border-top:1px solid var(--rule);margin-top:2.6rem;padding-top:1rem;color:var(--ink-2);font-size:.9rem}footer a{margin-right:1.2rem}
</style></head><body><main>
<a class="back" href="../">← ASCESA</a>
<h1>Example reports</h1>
<p class="lead">Fictitious environments, no real data. Each report is a single HTML file: it opens in the browser and loads nothing from the network.</p>
<div class="wrap"><table>
<thead><tr><th>Example</th><th>Profile</th><th>Questionnaire</th><th>Overall risk</th><th>Files</th></tr></thead>
<tbody>
${tr}
</tbody></table></div>
<dl>
<dt>Report</dt><dd>The full interactive report, as ASCESA writes it.</dd>
<dt>JSON</dt><dd>assessment.json: everything the report shows, with versions and fingerprints of every input.</dd>
<dt>Questionnaire</dt><dd>Optional. Base, targeted and extended add what the scan cannot see: context, who else writes in shared spaces, cloud agents.</dd>
</dl>
<footer><a href="https://github.com/benestasio2/Ascesa">Repository</a><a href="https://github.com/benestasio2/Ascesa/releases">Releases</a><a href="https://github.com/benestasio2/Ascesa/tree/main/spec">Specification</a><a href="https://github.com/benestasio2/Ascesa/tree/main/conformance">Conformance suite</a></footer>
</main></body></html>
`;
}
