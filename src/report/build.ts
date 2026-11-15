/* Builds the report page from a snapshot and, when present, the questionnaire answers. Shared by scan and report. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyAnswers, contextOf } from '../engine/answers.ts';
import type { Answers } from '../engine/answers.ts';
import { analyse } from '../engine/analysis.ts';
import type { Context2 } from '../engine/analysis.ts';
import { compliance } from '../engine/compliance.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadCompliance, loadQuestions, loadRules, root } from '../engine/load.ts';
import { staleAnswers } from '../engine/questions.ts';
import type { Snapshot } from '../engine/types.ts';
import { browserModules } from './bundle.ts';
import { redactAnswers, redactSnapshot } from './redact.ts';
import { render } from './render.ts';

export const readAnswers = (file: string): Answers | undefined => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Answers : undefined);
export const readJsonIf = <T>(file: string | undefined): T | undefined => (file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : undefined);

/* redact: personal identifiers replaced by stable placeholders (--redact), in the page and in the model it embeds.
   ctx: previous scan, accepted risks and history, read from the output folder by the command line. */
export function buildReport(original: Snapshot, originalAnswers?: Answers, redact?: { salt: string; username?: string }, ctx: Context2 = {}) {
  const snap = redact ? redactSnapshot(original, redact.salt, redact.username) : original;
  const answers0 = redact ? redactAnswers(originalAnswers, redact.salt) : originalAnswers;
  const catalog = loadCatalog(), rules = loadRules(), map = loadCompliance(), questions = loadQuestions();
  // Answers older than the threshold are reported and not reused (3.8).
  const stale = staleAnswers(answers0, (snap as { collected_at?: string }).collected_at, questions.stale_days);
  const answers = stale ? undefined : answers0;
  const declared = applyAnswers(snap, answers);
  const res = assess(declared, catalog, rules);
  const comp = compliance(res, map, contextOf(answers, snap));
  const an = analyse(declared, catalog, rules, res, answers, { ...ctx, questions, ...(stale ? { stale } : {}) });
  const asset = (f: string) => readFileSync(join(root, 'src', 'report', f), 'utf8');
  // The page keeps the original snapshot: answers are applied again in the browser when they change.
  const model = JSON.stringify({ snap, catalog, rules, map, ...(answers ? { answers } : {}), ...(redact ? { redacted: true } : {}), ...ctx, questions, ...(stale ? { stale } : {}) });
  const html = render(declared as never, res, rules, comp, { css: asset('style.css'), js: asset('graph.js') + '\n' + asset('questionnaire.js'), bundle: browserModules(), model, redacted: !!redact }, answers, an);
  return { html, res, comp, an };
}
