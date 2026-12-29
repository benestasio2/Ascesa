/* Writes spec/rules.md from rules/rules.yaml (7.2): one section per rule with condition, evidence required, severity,
   reductions, exceptions, rationale and sources. The text lives only in the rules file; this page is generated, and a
   test checks that it is up to date. The same for spec/levels.md, from spec/levels.yaml. Usage: npm run spec-doc */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';
import { references } from '../conformance/levels.ts';
import { root } from '../engine/load.ts';
import type { Rule, RuleSet } from '../engine/types.ts';

const SEV: Record<string, string> = { critical: 'critical', high: 'high', medium: 'medium', low: 'low', review: 'to review' };
const REDUCED: Record<string, string> = { 'per-action-approval': 'A confirmation before the harm of the rule (data that leaves or, for irreversible actions, the action itself), by a person or by a model that reviews the actions, proved by file and key or by the known default of the installed version, and no allow rule that skips it; for irreversible actions also a running sandbox that keeps the commands in the work folder without network' };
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
    'A rule produces a finding when its condition holds on the configuration read. Every rule also produces one control row for each subject it applies to, with outcome passed, failed, not applicable or not evaluated: what cannot be seen from the computer is not evaluated, never passed; nor is it failed when the only finding on it depends on what an unknown component could do. Findings with the same thing to fix form a cause.',
    '',
    'Status: a rule is stable unless marked experimental. An experimental rule interprets free text or names (sentences in instruction files, words in names): its findings and risks are listed, but they do not set the level of the report or the count above the threshold until the pilot study measures its precision. A new rule starts experimental.',
    '',
    'Sources: OWASP ASI = OWASP Top 10 for Agentic Applications; NIST = NIST Cybersecurity Framework 2.0. Only identifiers are cited.',
    '',
    ...rules.rules.map(one),
  ].join('\n');
}

const OS: Record<string, string> = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };
const GROUP: [string, string][] = [['cc-', 'Claude Code'], ['codex-', 'Codex CLI'], ['vscode-', 'VS Code'], ['desktop-', 'Servers in a client that only starts them'], ['blank-', 'When no level can be given']];
export function levelsDoc(): string {
  const all = references();
  return [
    '# Reference levels',
    '',
    'Known configurations, each with the level the report must give and why. Page generated from `spec/levels.yaml` with `npm run spec-doc`: do not edit it by hand. License CC BY-SA 4.0.',
    '',
    'Each configuration is a home folder that holds only the files written in `spec/levels.yaml`. A test writes them, scans them and compares the level: the whole way from the file to the level (`src/conformance/levels.test.ts`). Nothing is declared about the data, so the impact is 2, or 3 with irreversible actions: data of other people, or credentials, raise it.',
    '',
    'How to read them. A confirmation of each action, written or by default, gives **high**: it lowers the likelihood, but it holds only if whoever confirms reads what they approve. A rule that lets commands do anything, or data go to any address, or a mode that never asks, gives **critical**. Commands closed in the work folder without network give **medium** or less. With no risk found and part of the environment not seen the report says **not assessable**, not that there is no risk.',
    '',
    ...GROUP.flatMap(([prefix, title]) => [`## ${title}`, '', '| Configuration | Systems | Level | Why |', '|---|---|---|---|',
      ...all.filter(r => r.id.startsWith(prefix)).map(r => `| ${r.title.replace(/\|/g, '\\|')} | ${r.os.map(o => OS[o]).join(', ')} | **${r.level.replace('-', ' ')}** | ${r.why.replace(/\|/g, '\\|')} |`), '']),
  ].join('\n');
}

if (process.argv[1]?.endsWith('spec-doc.ts')) {
  writeFileSync(join(root, 'spec', 'rules.md'), rulesDoc());
  writeFileSync(join(root, 'spec', 'levels.md'), levelsDoc());
  console.log('spec/rules.md, spec/levels.md');
}
