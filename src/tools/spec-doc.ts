/* Writes spec/rules.md from rules/rules.yaml (7.2): one section per rule with condition, evidence required, severity,
   reductions, exceptions, rationale and sources. The text lives only in the rules file; this page is generated, and a
   test checks that it is up to date. Usage: npm run spec-doc */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { root } from '../engine/load.ts';
import type { Rule, RuleSet } from '../engine/types.ts';

const SEV: Record<string, string> = { critical: 'critical', high: 'high', medium: 'medium', low: 'low', review: 'to review' };
const REDUCED: Record<string, string> = { 'per-action-approval': 'Approval of every action, proved by file and key' };
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

export function rulesDoc(rules: RuleSet = parse(readFileSync(join(root, 'rules', 'rules.yaml'), 'utf8')) as RuleSet): string {
  const one = (r: Rule) => [
    `## ${r.id} · ${r.title}`,
    '',
    `Check: \`${r.check}\`${r.status === 'experimental' ? ' · **Experimental**: its findings are listed but do not set the level of the report.' : ''}`,
    '',
    `- **Condition.** ${r.spec!.condition}`,
    `- **Evidence required.** ${r.spec!.evidence}`,
    `- **Severity.** ${cap(SEV[r.severity])}.`,
    `- **Reductions.** ${r.reduced_by ? `${REDUCED[r.reduced_by]}: becomes ${SEV[r.reduced_severity!]}.` : 'No reduction of its own.'} For all rules: a space declared "only I write here", with no exposed writer found in the configuration, lowers by one level the findings that go through it.`,
    `- **Exceptions.** ${r.spec!.exceptions}`,
    `- **Rationale.** ${r.spec!.rationale}`,
    `- **Sources.** ${(r.refs ?? []).join(', ') || '—'}`,
    `- **Remedy.** ${r.remediation}`,
    '',
  ].join('\n');
  return [
    `# Rules ${rules.version}`,
    '',
    'Normative text of the rules. Page generated from `rules/rules.yaml` with `npm run spec-doc`: do not edit it by hand. License CC BY-SA 4.0.',
    '',
    'A rule produces a finding when its condition holds on the configuration read. Every rule also produces one control row for each subject it applies to, with outcome passed, failed, not applicable or not evaluated: what cannot be seen from the computer is not evaluated, never passed. Findings with the same thing to fix form a cause.',
    '',
    'Status: a rule is stable unless marked experimental. An experimental rule interprets free text or names (sentences in instruction files, words in names): its findings and risks are listed, but they do not set the level of the report or the count above the threshold until the pilot study measures its precision. A new rule starts experimental.',
    '',
    'Sources: OWASP ASI = OWASP Top 10 for Agentic Applications; NIST = NIST Cybersecurity Framework 2.0. Only identifiers are cited.',
    '',
    ...rules.rules.map(one),
  ].join('\n');
}

if (process.argv[1]?.endsWith('spec-doc.ts')) {
  writeFileSync(join(root, 'spec', 'rules.md'), rulesDoc());
  console.log('spec/rules.md');
}
