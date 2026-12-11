/* Complete export (7.5) and fingerprints (7.10). assessment.json holds everything the report shows: the result of the
   engine and the whole analysis (risks, controls and norms, knowledge, plan, comparison, history, questionnaire), with
   the versions and the SHA-256 fingerprints of what produced it. Same inputs, same file. Pure. */
import type { Analysis } from '../engine/analysis.ts';
import type { Answers } from '../engine/answers.ts';
import type { ControlSet } from '../engine/controls.ts';
import { canonical } from '../engine/engine.ts';
import type { Result } from '../engine/engine.ts';
import type { QuestionTable } from '../engine/questions.ts';
import { sha256 } from '../engine/sha256.ts';
import type { RuleSet, Snapshot } from '../engine/types.ts';

export const SCHEMA_BASE = 'https://ascesa.dev/schemas';
export const ASSESSMENT_SCHEMA_VERSION = '1.1.0';
/* Version of the files written next to the report (7.1): result, previous scan, history. */
export const FILE_SCHEMA_VERSION = '1.1.0';

export interface Integrity {
  algorithm: 'sha256';
  /* Canonical JSON (keys sorted) of the snapshot as collected, before answers and redaction. */
  snapshot: string; catalog: string; rules: string; advisories: string | null; controls: string; questions: string;
  answers: string | null;
  /* Files read by the collector with their own fingerprint, listed in the snapshot (coverage.searched). */
  files_read: number;
}

export function integrityOf(snap: Snapshot, res: Result, rules: RuleSet, controls: ControlSet, questions: QuestionTable, answers: Answers | undefined): Integrity {
  const searched = ((snap.coverage as { searched?: { sha256?: string }[] }).searched ?? []);
  return {
    algorithm: 'sha256', snapshot: sha256(canonical(snap)), catalog: res.meta.catalog_hash, rules: res.meta.rules_hash,
    advisories: rules.advisories ? sha256(canonical(rules.advisories)) : null, controls: sha256(canonical(controls)), questions: sha256(canonical(questions)),
    answers: answers ? sha256(canonical(answers)) : null, files_read: searched.filter(s => s.sha256).length,
  };
}

export interface Assessment {
  $schema: string; schema_version: string;
  versions: { engine: string; rules: string; controls: string | null; questions: string; report: string; collector: string | null };
  integrity: Integrity; redacted: boolean;
  result: Result; analysis: Analysis;
}

export function assessmentOf(snap: Snapshot, res: Result, an: Analysis, rules: RuleSet, controls: ControlSet, questions: QuestionTable,
  answers: Answers | undefined, reportVersion: string, redacted = false): Assessment {
  return {
    $schema: `${SCHEMA_BASE}/assessment/${ASSESSMENT_SCHEMA_VERSION}`, schema_version: ASSESSMENT_SCHEMA_VERSION,
    versions: { engine: res.meta.engine_version, rules: res.meta.rules_version, controls: an.compliance?.version ?? null, questions: questions.version, report: reportVersion,
      collector: (snap as { collector?: { version?: string } }).collector?.version ?? null },
    integrity: integrityOf(snap, res, rules, controls, questions, answers), redacted, result: res, analysis: an,
  };
}

/* The other files written next to the report carry their schema too (7.1). */
export const withSchema = <T extends object>(name: string, data: T) => ({ $schema: `${SCHEMA_BASE}/${name}/${FILE_SCHEMA_VERSION}`, schema_version: FILE_SCHEMA_VERSION, ...data });
/* history.json: an object with its schema since 1.0.0; plain lists of earlier versions are still read. */
export const historyFile = <T>(entries: T[]) => withSchema('history', { entries });
export const historyEntries = <T>(x: unknown): T[] | undefined => (Array.isArray(x) ? x as T[] : x && typeof x === 'object' && Array.isArray((x as { entries?: unknown }).entries) ? (x as { entries: T[] }).entries : undefined);
