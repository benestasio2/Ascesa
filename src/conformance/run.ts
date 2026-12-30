/* Runs one conformance case with the reference implementation and returns what conformance/cases/<id>/expected.json
   holds: the findings without their ids (an implementation detail), the causes per rule, the outcome of every
   technical check, the risks and the level. The rules are used without the archive of known vulnerabilities of the
   package: a case that needs one brings its own (advisories.json), so the expected results do not move when the
   archive is updated. The same for the list of known malicious packages (malicious.json). Pure apart from reading
   catalog and rules. */
import { analyse } from '../engine/analysis.ts';
import { applyAnswers } from '../engine/answers.ts';
import type { Answers } from '../engine/answers.ts';
import { assess } from '../engine/engine.ts';
import { schemaName } from '../engine/schema-name.ts';
import type { Expect } from './cases.ts';
import type { Advisories, CatalogEntry, Malicious, RuleSet, Snapshot } from '../engine/types.ts';

export const EXPECTED_SCHEMA = schemaName('conformance-expected', '1.1.0');

export interface Expected {
  $schema: string; rules_version: string; catalog_hash: string;
  findings: { rule: string; agent: string | null; severity: string; basis: string; confidence: string }[];
  causes: Record<string, number>;
  controls: { rule: string; subject: string; outcome: string }[];
  risks: { id: string; kind: string; likelihood: number; consequence: number; score: number; level: string; above: boolean; worst_case?: true; worst_case_level?: string }[];
  level: string | null; assessable?: false; worst_case_level?: string;
}

export function runCase(snapshot: Snapshot, catalog: CatalogEntry[], rules: RuleSet, answers?: Answers, advisories?: Advisories, malicious?: Malicious): Expected {
  const { advisories: _drop, malicious: _dropM, ...base } = rules;
  const set: RuleSet = { ...base, ...(advisories ? { advisories } : {}), ...(malicious ? { malicious } : {}) };
  const declared = applyAnswers(snapshot, answers);
  const res = assess(declared, catalog, set);
  const an = analyse(declared, catalog, set, res, answers);
  const causes: Record<string, number> = {};
  for (const c of res.causes) causes[c.rule] = (causes[c.rule] ?? 0) + 1;
  return {
    $schema: EXPECTED_SCHEMA, rules_version: res.meta.rules_version, catalog_hash: res.meta.catalog_hash,
    findings: res.findings.map(f => ({ rule: f.rule, agent: f.agent, severity: f.severity, basis: f.basis, confidence: f.confidence })),
    causes,
    controls: res.controls.map(c => ({ rule: c.rule, subject: c.subject, outcome: c.outcome })),
    risks: an.risks.map(r => ({ id: r.id, kind: r.kind, likelihood: r.likelihood.value, consequence: r.consequence.value, score: r.score, level: r.level, above: r.above,
      ...(r.worst_case ? { worst_case: true as const } : {}), ...(r.worst_case_level ? { worst_case_level: r.worst_case_level } : {}) })),
    level: an.risk.level, ...(!an.risk.level && !an.assessed.complete ? { assessable: false as const } : {}), ...(an.risk.worst_case_level ? { worst_case_level: an.risk.worst_case_level } : {}),
  };
}

/* Differences between what a case requires (written by hand) and what an implementation produced. Empty: conforms. */
export function intentProblems(expect: Expect, got: Expected): string[] {
  const out: string[] = [];
  for (const p of expect.present ?? []) {
    const hit = got.findings.some(f => f.rule === p.rule && (p.agent === undefined || f.agent === p.agent) && (!p.severity || f.severity === p.severity) && (!p.basis || f.basis === p.basis));
    if (!hit) out.push(`missing ${p.rule}${p.agent !== undefined ? ' on ' + p.agent : ''}${p.severity ? ' ' + p.severity : ''}${p.basis ? ' ' + p.basis : ''}`);
  }
  for (const r of expect.absent ?? []) if (got.findings.some(f => f.rule === r)) out.push(`unexpected ${r}`);
  for (const c of expect.controls ?? []) {
    const g = got.controls.find(x => x.rule === c.rule && x.subject === c.subject);
    if (g?.outcome !== c.outcome) out.push(`control ${c.rule} on ${c.subject}: ${g?.outcome ?? 'missing'} instead of ${c.outcome}`);
  }
  for (const [r, n] of Object.entries(expect.causes ?? {})) if ((got.causes[r] ?? 0) !== n) out.push(`causes of ${r}: ${got.causes[r] ?? 0} instead of ${n}`);
  if (expect.assessable !== undefined && expect.assessable !== (got.assessable !== false)) out.push(expect.assessable ? 'not assessable, a level was expected' : 'a level, or no risk, where nothing can be said');
  for (const k of expect.risks ?? []) {
    const g = got.risks.find(x => x.id === k.id);
    if (!g) out.push(`missing risk ${k.id}`);
    else if (g.likelihood !== k.likelihood || g.consequence !== k.consequence || g.level !== k.level) out.push(`risk ${k.id}: ${g.likelihood}x${g.consequence} ${g.level} instead of ${k.likelihood}x${k.consequence} ${k.level}`);
    else if (k.worst_case !== undefined && k.worst_case !== !!g.worst_case) out.push(`risk ${k.id}: ${k.worst_case ? 'counted, though only an unknown component gives it' : 'left out for an unknown component, though it exists without it'}`);
  }
  if (expect.level !== undefined && got.level !== expect.level) out.push(`level ${got.level} instead of ${expect.level}`);
  if (expect.worst_case_level !== undefined && (got.worst_case_level ?? null) !== expect.worst_case_level) out.push(`level at worst ${got.worst_case_level ?? 'the same'} instead of ${expect.worst_case_level ?? 'the same'}`);
  return out;
}
