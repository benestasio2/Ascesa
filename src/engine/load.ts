/* Reads the catalog, the rules and a snapshot from disk. Node only; the engine itself does no I/O. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { Advisories, CatalogEntry, RuleSet, Snapshot } from './types.ts';
import type { ControlSet, Review } from './controls.ts';
import type { QuestionTable } from './questions.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

export const loadCatalog = (dir = join(root, 'catalog')): CatalogEntry[] =>
  walk(dir).filter(f => /\.ya?ml$/.test(f)).map(f => parse(readFileSync(f, 'utf8')) as CatalogEntry);
/* The rules travel with the archive of known vulnerabilities, so every run of the engine (page included) has it. */
export const loadRules = (file = join(root, 'rules', 'rules.yaml'), adv = join(root, 'advisories', 'advisories.yaml')): RuleSet =>
  ({ ...(parse(readFileSync(file, 'utf8')) as RuleSet), ...(existsSync(adv) ? { advisories: parse(readFileSync(adv, 'utf8')) as Advisories } : {}) });
export const loadSnapshot = (file: string): Snapshot => JSON.parse(readFileSync(file, 'utf8')) as Snapshot;
export const loadQuestions = (file = join(root, 'questions', 'triggers.yaml')): QuestionTable => parse(readFileSync(file, 'utf8')) as QuestionTable;
/* Common controls, norms and review sheets (Tappa 5). */
export const loadControls = (dir = join(root, 'controls')): ControlSet => {
  const c = parse(readFileSync(join(dir, 'controls.yaml'), 'utf8')) as { version: string; controls: ControlSet['controls'] };
  const n = parse(readFileSync(join(dir, 'norms.yaml'), 'utf8')) as { norms: ControlSet['norms'] };
  const reviews = readdirSync(join(dir, 'reviews')).filter(f => f.endsWith('.yaml')).sort().map(f => parse(readFileSync(join(dir, 'reviews', f), 'utf8')) as Review);
  return { version: c.version, controls: c.controls, norms: n.norms, reviews };
};
