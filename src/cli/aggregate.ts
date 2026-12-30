/* Usage: npm run aggregate -- <file.json | folder> [...] [--out <aggregato.html>]
   Anonymous contributions (contributo.json, from the report) are joined into contributi.md, next to the output page:
   what to add to the catalog, where the collector struggles, which questions give repeated discrepancies.
   Joins anonymous summaries of several assessments (Tappa 6, point 6.4) and writes one HTML page: for each measure,
   the first session of each environment against its latest one, with distribution and median. Reads only the files
   given; writes only the output page. */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { aggregateContributions } from '../engine/contribution.ts';
import type { Contribution } from '../engine/contribution.ts';
import type { Summary } from '../engine/summary.ts';

const args = process.argv.slice(2);
const out = args.includes('--out') ? args[args.indexOf('--out') + 1] : 'aggregato.html';
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--out');
if (!files.length) { console.error('usage: npm run aggregate -- <summary.json | contributo.json | folder> [...] [--out <aggregato.html>]'); process.exit(2); }
const paths = files.flatMap(f => (statSync(f).isDirectory() ? readdirSync(f).filter(n => n.endsWith('.json')).sort().map(n => join(f, n)) : [f]));
const docs = paths.map(f => JSON.parse(readFileSync(f, 'utf8')) as { $schema?: string; schema_version?: number });
// Contributions of version 1 and 2: the parts added by version 2 are joined only from the contributions that carry them.
// Up to 0.8.0 the name of the format was written as a web address.
const isContribution = (d: { $schema?: string }) => /^(urn:ascesa:schema:contribution:|https:\/\/ascesa\.dev\/schemas\/contribution\/)[12]$/.test(d.$schema ?? '');
const contributions = docs.filter(isContribution) as Contribution[];
if (contributions.length) { const md = join(dirname(out), 'contributi.md'); writeFileSync(md, aggregateContributions(contributions) + '\n'); console.log(md); }
const all = docs.filter(d => !isContribution(d) && d.schema_version === 1) as unknown as Summary[];
if (!all.length) process.exit(0);
const envs = [...new Set(all.map(s => s.env))].sort();
const sessions = envs.map(e => all.filter(s => s.env === e).sort((a, b) => (a.date < b.date ? -1 : 1)));
const repeated = sessions.filter(ss => ss.length > 1);
const RL: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };
const measures: [string, (s: Summary) => number | null, boolean][] = [
  ['Indice di conoscenza', s => s.knowledge, false],
  ['Rischi sopra soglia', s => (s.risk.assessable === false ? null : s.risk.above), true],
  ['Livello di rischio (1 basso … 4 critico)', s => (s.risk.level ? RL[s.risk.level] : s.risk.assessable === false ? null : 0), true],
  ['Controlli comuni con scostamento', s => s.controls.common_deviations, true],
];
const median = (xs: number[]) => { if (!xs.length) return null; const a = [...xs].sort((x, y) => x - y), m = Math.floor(a.length / 2); return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
// One chart per measure: first session on the left, latest on the right, one line per environment, the median in bold.
const chart = ([title, get, lower]: typeof measures[0]) => {
  const pairs = repeated.map(ss => [get(ss[0]), get(ss[ss.length - 1])] as [number | null, number | null]).filter((p): p is [number, number] => p[0] !== null && p[1] !== null);
  if (!pairs.length) return `<section><h2>${esc(title)}</h2><p>Nessun ambiente con due sessioni e questo valore.</p></section>`;
  const vals = pairs.flat(), max = Math.max(...vals, 1), min = Math.min(...vals, 0);
  const W = 320, H = 200, x0 = 80, x1 = 240, y = (v: number) => 20 + (H - 40) * (1 - (v - min) / (max - min || 1));
  const m0 = median(pairs.map(p => p[0]))!, m1 = median(pairs.map(p => p[1]))!;
  const better = pairs.filter(p => (lower ? p[1] < p[0] : p[1] > p[0])).length;
  return `<section><h2>${esc(title)}</h2><p>Mediana: da <b>${m0}</b> alla prima sessione a <b>${m1}</b> all’ultima. Migliorati ${better} ambienti su ${pairs.length}.</p>
<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}: prima sessione contro ultima, ${pairs.length} ambienti"><text x="${x0}" y="${H - 4}" text-anchor="middle">prima</text><text x="${x1}" y="${H - 4}" text-anchor="middle">ultima</text>
${pairs.map(p => `<line x1="${x0}" y1="${y(p[0])}" x2="${x1}" y2="${y(p[1])}" class="pair"/><circle cx="${x0}" cy="${y(p[0])}" r="4"/><circle cx="${x1}" cy="${y(p[1])}" r="4"/>`).join('')}
<line x1="${x0}" y1="${y(m0)}" x2="${x1}" y2="${y(m1)}" class="med"/><text x="${x1 + 8}" y="${y(m1) + 4}">mediana ${m1}</text><text x="${x0 - 8}" y="${y(m0) + 4}" text-anchor="end">${m0}</text></svg></section>`;
};
const page = `<!DOCTYPE html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>ASCESA: più assessment</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#1b1f24;background:#fff}svg{width:100%;max-width:420px;height:auto}
circle{fill:#1b1f24}.pair{stroke:#9aa3ad;stroke-width:1.5}.med{stroke:#b3261e;stroke-width:3}text{font-size:11px;fill:#4a525c}section{border-top:1px solid #e3e6ea;padding-top:8px;margin-top:16px}</style></head><body>
<h1>Più assessment a confronto</h1>
<p>${files.length} file di sintesi anonimi, ${envs.length} ambienti, ${repeated.length} con almeno due sessioni. Profili: ${['personal', 'organisation', 'unknown'].map(p => `${p === 'personal' ? 'personale' : p === 'organisation' ? 'organizzazione' : 'non dichiarato'} ${new Set(all.filter(s => s.profile === p).map(s => s.env)).size}`).join(', ')}.</p>
<p><b>Limiti:</b> un campione piccolo non permette conclusioni generali; i file contengono solo punteggi, conteggi, date e profilo. Gli ambienti non sono identificabili.</p>
${measures.map(chart).join('')}
</body></html>`;
writeFileSync(out, page);
console.log(out);
