/* Builds the report page from a snapshot and, when present, the questionnaire answers. Shared by scan and report. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyAnswers } from '../engine/answers.ts';
import type { Answers } from '../engine/answers.ts';
import { analyse } from '../engine/analysis.ts';
import type { Context2 } from '../engine/analysis.ts';
import { assess, narrowMalicious } from '../engine/engine.ts';
import { loadCatalog, loadControls, loadQuestions, loadRules, root } from '../engine/load.ts';
import { staleAnswers } from '../engine/questions.ts';
import { contributionOf } from '../engine/contribution.ts';
import type { Snapshot } from '../engine/types.ts';
import { browserModules } from './bundle.ts';
import { redactAnswers, redactSnapshot } from './redact.ts';
import { REPORT_VERSION, render } from './render.ts';
import { assessmentOf } from './export.ts';
import { aiBrief } from './ai-brief.ts';
import { reportAsMarkdown } from './html-md.ts';

/* The document for an AI assistant. With redact: the anonymous version, to share (placeholders for folders, accounts and
   paths). With null: the version with the real names, for the person's own assistant. Secret values are in neither:
   the snapshot never holds them. */
export function aiDocument(original: Snapshot, answers: Answers | undefined, redact: { salt: string; username?: string } | null, ctx: Context2 = {}): string {
  const { res, an, html } = buildReport(original, answers, redact ?? undefined, ctx);
  const snap = redact ? redactSnapshot(original, redact.salt, redact.username) : original;
  // The whole page too, tab by tab, so that the assistant sees what the person sees (2026-12-12).
  const page = html.slice(0, html.indexOf('<script type="application/json" id="data">'));
  return aiBrief(snap, res, an, loadRules(), { reportVersion: REPORT_VERSION, redacted: !!redact, profile: answers?.context?.use, level: answers?.meta?.level, tabs: reportAsMarkdown(page) });
}

const ASCESA_VERSION = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version;

export const readAnswers =(file: string): Answers | undefined => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Answers : undefined);
export const readJsonIf = <T>(file: string | undefined): T | undefined => (file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : undefined);

/* redact: personal identifiers replaced by stable placeholders (--redact), in the page and in the model it embeds.
   ctx: previous scan and history, read from the output folder by the command line.
   ai, aiAnon: the documents for an AI assistant with the real names and anonymous, embedded so that the page can save
   them. A page built with redact never embeds the version with the names. */
export function buildReport(original: Snapshot, originalAnswers?: Answers, redact?: { salt: string; username?: string }, ctx: Context2 = {}, extra: { ai?: string; aiAnon?: string; env?: string } = {}) {
  const snap = redact ? redactSnapshot(original, redact.salt, redact.username) : original;
  const answers0 = redact ? redactAnswers(originalAnswers, redact.salt) : originalAnswers;
  // The page carries only the malicious-package entries of the packages in this snapshot, not the whole list.
  const catalog = loadCatalog(), rules = narrowMalicious(loadRules(), original), controls = loadControls(), questions = loadQuestions();
  // Answers older than the threshold are reported and not reused (3.8).
  const stale = staleAnswers(answers0, (snap as { collected_at?: string }).collected_at, questions.stale_days);
  const answers = stale ? undefined : answers0;
  const declared = applyAnswers(snap, answers);
  const res = assess(declared, catalog, rules);
  const base = { snap, res: answers ? assess(snap, catalog, rules) : res };
  const an = analyse(declared, catalog, rules, res, answers, { ...ctx, questions, controls, base, ...(stale ? { stale } : {}) });
  const asset = (f: string) => readFileSync(join(root, 'src', 'report', f), 'utf8');
  // The page keeps the original snapshot: answers are applied again in the browser when they change.
  const model = JSON.stringify({ snap, catalog, rules, controls, ...(answers ? { answers } : {}), ...(redact ? { redacted: true } : {}), ...ctx, questions, ...(stale ? { stale } : {}) });
  // Complete export and fingerprints (7.5, 7.10): of the snapshot as collected, before answers and redaction.
  const doc = assessmentOf(original, res, an, rules, controls, questions, originalAnswers, REPORT_VERSION, !!redact);
  // Anonymous contribution (shown in the page, never written by the scan): only with an environment id from the scan.
  const contribution = extra.env ? contributionOf(declared, res, an, answers, extra.env, { ascesa: ASCESA_VERSION, report: REPORT_VERSION }) : undefined;
  const html = render(declared as never, res, rules, { css: asset('style.css'), js: asset('graph.js') + '\n' + asset('questionnaire.js'), bundle: browserModules(), model, redacted: !!redact, integrity: doc.integrity, ...(answers?.treatment ? { prevTreatment: answers.treatment } : {}), ...(contribution ? { contribution } : {}), ...((redact ? extra.aiAnon : extra.ai) ? { ai: redact ? extra.aiAnon : extra.ai } : {}) }, answers, an);
  return { html, res, an, doc };
}
