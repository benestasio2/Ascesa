/* Writes spec/regole.md from rules/rules.yaml (7.2): one section per rule with condition, evidence required, severity,
   reductions, exceptions, rationale and sources. The text lives only in the rules file; this page is generated, and a
   test checks that it is up to date. Usage: npm run spec-doc */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { root } from '../engine/load.ts';
import type { Rule, RuleSet } from '../engine/types.ts';

const SEV: Record<string, string> = { critical: 'critica', high: 'alta', medium: 'media', low: 'bassa', review: 'da rivedere' };
const REDUCED: Record<string, string> = { 'per-action-approval': 'Approvazione di ogni azione, provata da file e chiave' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function rulesDoc(rules: RuleSet = parse(readFileSync(join(root, 'rules', 'rules.yaml'), 'utf8')) as RuleSet): string {
  const one = (r: Rule) => [
    `## ${r.id} · ${r.it?.title ?? r.title}`,
    '',
    `Controllo: \`${r.check}\` · titolo in inglese: ${r.title}`,
    '',
    `- **Condizione.** ${r.spec!.condition}`,
    `- **Evidenze richieste.** ${r.spec!.evidence}`,
    `- **Gravità.** ${cap(SEV[r.severity])}.`,
    `- **Riduzioni.** ${r.reduced_by ? `${REDUCED[r.reduced_by]}: diventa ${SEV[r.reduced_severity!]}.` : 'Nessuna riduzione propria.'} Vale per tutte le regole: uno spazio dichiarato «scrivo solo io», senza scrittori esposti trovati nella configurazione, abbassa di un livello i rilievi che lo attraversano.`,
    `- **Eccezioni.** ${r.spec!.exceptions}`,
    `- **Motivazione.** ${r.spec!.rationale}`,
    `- **Fonti.** ${(r.refs ?? []).join(', ') || '—'}`,
    `- **Rimedio.** ${r.it?.remediation ?? r.remediation}`,
    '',
  ].join('\n');
  return [
    `# Regole ${rules.version}`,
    '',
    'Testo normativo delle regole. Pagina generata da `rules/rules.yaml` con `npm run spec-doc`: non modificarla a mano. Licenza CC BY-SA 4.0.',
    '',
    'Una regola produce un rilievo quando la condizione vale sulla configurazione letta. Ogni regola produce anche una riga di controllo per ogni soggetto a cui si applica, con esito superato, fallito, non applicabile o non valutato: ciò che non si vede dal computer è non valutato, mai superato. I rilievi con la stessa cosa da correggere formano una causa.',
    '',
    'Fonti: OWASP ASI = OWASP Top 10 for Agentic Applications; NIST = NIST Cybersecurity Framework 2.0. Si citano solo gli identificativi.',
    '',
    ...rules.rules.map(one),
  ].join('\n');
}

if (process.argv[1]?.endsWith('spec-doc.ts')) {
  writeFileSync(join(root, 'spec', 'regole.md'), rulesDoc());
  console.log('spec/regole.md');
}
