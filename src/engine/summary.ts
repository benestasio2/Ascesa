/* Anonymous summary of one assessment (Tappa 6, point 6.4): only scores, counts, dates and profile. No name, path,
   identifier of an element, label or text written by the user. Exported only on purpose (--summary); ASCESA sends
   nothing. env: an anonymous id of the environment (derived from the local salt), so that the sessions of the same
   environment can be followed over time without telling which environment it is. Pure. */
import type { Analysis } from './analysis.ts';
import type { Answers } from './answers.ts';
import type { Result } from './engine.ts';
import { schemaName } from './schema-name.ts';
import type { Snapshot } from './types.ts';

export interface Summary {
  $schema?: string; schema_version: 1; env: string; date: string; profile: 'personal' | 'organisation' | 'unknown'; questionnaire: 'none' | 'base' | 'targeted' | 'extended';
  counts: { platforms: number; agents: number; spaces: number };
  risk: { level: string | null; above: number; by_level: Record<string, number>; assessable?: false };
  findings: Record<string, number>;
  controls: { technical_evaluated: number; technical_applicable: number; common_deviations: number };
  knowledge: number | null;
  versions: { engine: string; rules: string; report: string };
}

export function summaryOf(snap: Snapshot, res: Result, an: Analysis, answers: Answers | undefined, env: string, reportVersion: string): Summary {
  const at = (snap as { collected_at?: string }).collected_at ?? '';
  const ctl = res.controls;
  const answered = !!answers && Object.keys(answers).some(k => k !== 'version' && k !== 'meta');
  return {
    $schema: schemaName('summary', 1), schema_version: 1, env, date: at.slice(0, 10), profile: answers?.context?.use ?? 'unknown',
    questionnaire: !answered ? 'none' : answers?.meta?.level ?? 'targeted',
    counts: { platforms: res.agents.filter(a => !a.parent).length, agents: res.agents.filter(a => a.parent).length, spaces: (snap.stores ?? []).length },
    risk: { level: an.risk.level, above: an.risks.filter(r => r.above).length,
      by_level: Object.fromEntries(['critical', 'high', 'medium', 'low'].map(l => [l, an.risks.filter(r => r.level === l).length])), ...(!an.risk.level && !an.assessed.complete ? { assessable: false as const } : {}) },
    findings: { ...res.summary },
    controls: { technical_evaluated: ctl.filter(c => c.outcome === 'passed' || c.outcome === 'failed').length, technical_applicable: ctl.filter(c => c.outcome !== 'not-applicable').length,
      common_deviations: an.compliance ? an.compliance.controls.filter(c => c.deviation).length : 0 },
    knowledge: an.knowledge.score,
    versions: { engine: res.meta.engine_version, rules: res.meta.rules_version, report: reportVersion },
  };
}
