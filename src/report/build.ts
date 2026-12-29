/* Builds the report page from a snapshot and, when present, the questionnaire answers. Shared by scan and report. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { applyAnswers } from '../engine/answers.ts';
import type { Answers } from '../engine/answers.ts';
import { analyse } from '../engine/analysis.ts';
import type { Context2 } from '../engine/analysis.ts';
import { assess, narrowMalicious } from '../engine/engine.ts';
import type { Result } from '../engine/engine.ts';
import { loadCatalog, loadControls, loadQuestions, loadRules, root } from '../engine/load.ts';
import { staleAnswers } from '../engine/questions.ts';
import { contributionOf } from '../engine/contribution.ts';
import type { Snapshot } from '../engine/types.ts';
import { browserModules } from './bundle.ts';
import { redaction } from './redact.ts';
import { REPORT_VERSION, render } from './render.ts';
import { assessmentOf } from './export.ts';
import { aiBrief, quoteNames } from './ai-brief.ts';
import { reportAsMarkdown } from './html-md.ts';

const ASCESA_VERSION = (JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version;

export const readAnswers =(file: string): Answers | undefined => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as Answers : undefined);
export const readJsonIf = <T>(file: string | undefined): T | undefined => (file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as T : undefined);

/* The analysis of one scan. One run gives the page and the document for an assistant: scan and report never analyse the
   same snapshot twice. redact: personal identifiers replaced by stable placeholders (--redact, and the document to share),
   in what is shown and in the model the page embeds. ctx: previous scan and history, read from the output folder. */
export type Evaluated = ReturnType<typeof evaluate>;
export function evaluate(original: Snapshot, originalAnswers?: Answers, redact?: { salt: string; username?: string }, given: Context2 = {}, named?: Result) {
  // The page carries only the malicious-package entries of the packages in this snapshot, not the whole list.
  const catalog = loadCatalog(), rules = narrowMalicious(loadRules(), original), controls = loadControls(), questions = loadQuestions();
  const r = redact && redaction(original, redact.salt, redact.username, (rules.malicious?.entries ?? []).map(e => e.package));
  const snap = r ? r.snapshot : original, answers0 = r ? r.answers(originalAnswers, () => named ?? assess(applyAnswers(original, originalAnswers), catalog, rules)) : originalAnswers;
  const prev = r ? r.previous(given.prev) : given.prev, ctx: Context2 = { ...given, ...(prev ? { prev, ...(r ? { prints: r.prints } : {}) } : {}) };
  // Answers older than the threshold are reported and not reused (3.8).
  const stale = staleAnswers(answers0, (snap as { collected_at?: string }).collected_at, questions.stale_days);
  const answers = stale ? undefined : answers0;
  const declared = applyAnswers(snap, answers);
  const res = assess(declared, catalog, rules);
  const base = { snap, res: answers ? assess(snap, catalog, rules) : res };
  const an = analyse(declared, catalog, rules, res, answers, { ...ctx, questions, controls, base, ...(stale ? { stale } : {}) });
  return { original, originalAnswers, snap, declared, answers, stale, res, an, catalog, rules, controls, questions, redacted: !!redact, ctx };
}

/* The page and the complete export. ai: the document for an assistant that the page can save, with the real names only in a
   page that shows them. env: the anonymous id of this computer, from the scan: with it the page shows the contribution, and
   the answers it saves are recognised by the next scan. */
export function pageOf(e: Evaluated, extra: { ai?: string; env?: string } = {}) {
  const { snap, catalog, rules, controls, questions, answers, res, an } = e;
  const asset = (f: string) => readFileSync(join(root, 'src', 'report', f), 'utf8');
  // The page keeps the original snapshot: answers are applied again in the browser when they change.
  const model = JSON.stringify({ snap, catalog, rules, controls, ...(answers ? { answers } : {}), ...(e.redacted ? { redacted: true } : {}), ...e.ctx, questions, ...(e.stale ? { stale: e.stale } : {}), ...(extra.env ? { env: extra.env } : {}) });
  // Complete export and fingerprints (7.5, 7.10): of the snapshot as collected, before answers and redaction.
  const doc = assessmentOf(e.original, res, an, rules, controls, questions, e.originalAnswers, REPORT_VERSION, e.redacted);
  // Anonymous contribution (shown in the page, never written by the scan): only with an environment id from the scan.
  const contribution = extra.env ? contributionOf(e.declared, res, an, answers, extra.env, { ascesa: ASCESA_VERSION, report: REPORT_VERSION }, catalog) : undefined;
  const html = render(e.declared as never, res, rules, { css: asset('style.css'), js: asset('graph.js') + '\n' + asset('questionnaire.js'), bundle: browserModules(), model, redacted: e.redacted, integrity: doc.integrity, ...(answers?.treatment ? { prevTreatment: answers.treatment } : {}), ...(contribution ? { contribution } : {}), ...(extra.ai ? { ai: extra.ai } : {}) }, answers, an);
  return { html, res, an, doc };
}

/* The document for an AI assistant: anonymous when the analysis is (to share, with placeholders for names, folders, accounts
   and paths), otherwise with the real names, for the person's own assistant. Secret values are in neither: the snapshot
   never holds them. The whole page is in it too, tab by tab, so that the assistant sees what the person sees (2026-12-12). */
export function aiOf(e: Evaluated): string {
  const { html } = pageOf(e), page = html.slice(0, html.indexOf('<script type="application/json" id="data">'));
  return quoteNames(aiBrief(e.snap, e.res, e.an, loadRules(), { reportVersion: REPORT_VERSION, redacted: e.redacted, profile: e.originalAnswers?.context?.use, level: e.originalAnswers?.meta?.level, tabs: reportAsMarkdown(page) }), e.snap);
}

export const aiDocument = (original: Snapshot, answers: Answers | undefined, redact: { salt: string; username?: string } | null, ctx: Context2 = {}): string => aiOf(evaluate(original, answers, redact ?? undefined, ctx));
export const buildReport = (original: Snapshot, answers?: Answers, redact?: { salt: string; username?: string }, ctx: Context2 = {}, extra: { ai?: string; aiAnon?: string; env?: string } = {}) => {
  const ai = redact ? extra.aiAnon : extra.ai;
  return pageOf(evaluate(original, answers, redact, ctx), { ...(ai ? { ai } : {}), ...(extra.env ? { env: extra.env } : {}) });
};

/* What scan and report write: the page, with the documents for an assistant. Two analyses, one with the names and one
   without. With --redact the page and what goes with it come from the second; named is the first, for the files that stay
   in the folder and for the comparison of the next scan. */
export function reports(snap: Snapshot, answers: Answers | undefined, id: { salt: string; username?: string }, redact: boolean, ctx: Context2, env: string) {
  const named = evaluate(snap, answers, undefined, ctx), anonymous = evaluate(snap, answers, id, ctx, named.res);
  const aiAnon = aiOf(anonymous), ai = redact ? undefined : aiOf(named);
  return { ...pageOf(redact ? anonymous : named, { ai: ai ?? aiAnon, env }), ai, aiAnon, named };
}
