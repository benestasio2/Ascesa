/* Writes docs/riferimenti-da-verificare.md: every reference ASCESA uses, with the reformulated title, the presumed
   edition and the controls that map to it, to be checked on a licensed copy of each norm (Tappa 5, point 5.8).
   No text of the norms: only identifiers and our own titles. Usage: npm run refs-doc */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadControls, root } from '../engine/load.ts';

const set = loadControls();
const lines = [
  '# Riferimenti da verificare sulle norme',
  '',
  'Ogni riferimento usato da ASCESA, con il titolo riformulato, l’edizione presunta e i controlli comuni che lo mappano.',
  'Da verificare su una copia autorizzata di ciascuna norma: numerazione, edizione e corrispondenza del titolo.',
  'Il testo delle norme non è riprodotto. Quando un riferimento è verificato, aggiorna `verified` in `controls/norms.yaml`',
  'e compila la scheda di revisione in `controls/reviews/`.',
  '',
  `Generato da \`npm run refs-doc\` (controlli ${set.version}).`,
  '',
];
for (const n of set.norms) {
  lines.push(`## ${n.name}`, '', `Edizione presunta: ${n.edition}. Verificato: ${n.verified ?? 'no'}.`, '', '| Riferimento | Titolo riformulato | Controlli | Verificato |', '|---|---|---|---|');
  for (const r of n.refs) {
    const cs = set.controls.filter(c => c.maps.some(m => m.norm === n.id && m.ref === r.ref)).map(c => c.id);
    lines.push(`| ${r.ref} | ${r.title}${r.area ? ` (${r.area})` : ''} | ${cs.join(', ') || '—'} | ☐ |`);
  }
  lines.push('');
}
writeFileSync(join(root, 'docs', 'riferimenti-da-verificare.md'), lines.join('\n'));
console.log('docs/riferimenti-da-verificare.md');
