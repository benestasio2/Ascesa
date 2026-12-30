/* Reads the catalog, the rules and a snapshot from disk. Node only; the engine itself does no I/O. */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { Advisories, CatalogEntry, Malicious, RuleSet, Snapshot } from './types.ts';
import type { ControlSet, Review } from './controls.ts';
import type { QuestionTable } from './questions.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/* The files of the package are parsed once: a scan builds several documents from the same catalog and rules. What is
   shared is frozen, so nobody can change what the others read. Files outside the package are read every time. */
const loaded = new Map<string, unknown>();
const freeze = <T>(v: T): T => { if (v && typeof v === 'object' && !Object.isFrozen(v)) { Object.freeze(v); Object.values(v).forEach(freeze); } return v; };
const once = <T>(paths: string[], make: () => T): T => {
  if (!paths.every(p => p.startsWith(root))) return make();
  const k = paths.join('|');
  if (!loaded.has(k)) loaded.set(k, freeze(make()));
  return loaded.get(k) as T;
};
const yaml = <T>(file: string): T => parse(readFileSync(file, 'utf8')) as T;

export const loadCatalog = (dir = join(root, 'catalog')): CatalogEntry[] => once([dir], () => walk(dir).filter(f => /\.ya?ml$/.test(f)).map(f => yaml<CatalogEntry>(f)));
/* The rules travel with the archive of known vulnerabilities, so every run of the engine (page included) has it. */
export const loadRules = (file = join(root, 'rules', 'rules.yaml'), adv = join(root, 'advisories', 'advisories.yaml'), mal = join(root, 'advisories', 'malicious.txt.gz')): RuleSet =>
  once([file, adv, mal], () => ({ ...yaml<RuleSet>(file), ...(existsSync(adv) ? { advisories: yaml<Advisories>(adv) } : {}), ...(existsSync(mal) ? { malicious: loadMalicious(mal) } : {}) }));
/* The list of known malicious packages (advisories/malicious.txt.gz, written by npm run malicious:update). */
/* Read once per file: the list is large (hundreds of thousands of names) and the engine treats it as read-only. */
const malCache = new Map<string, Malicious>();
export const loadMalicious = (file: string): Malicious => {
  const hit = malCache.get(file);
  if (hit) return hit;
  const text = gunzipSync(readFileSync(file)).toString('utf8');
  const updated = /^# updated (\S+)/m.exec(text)?.[1] ?? '';
  const entries = text.split('\n').filter(l => l && !l.startsWith('#')).map(l => { const [ecosystem, pkg, id, v] = l.split('\t');
    return { ecosystem, package: pkg, id, versions: v === '*' ? '*' as const : v.split(',') }; });
  // The digest names the list in the repeatability hash, so a page that carries only some entries gives the same hash.
  const mal = { updated, source: 'OSV (osv.dev), MAL- entries of npm and PyPI', digest: createHash('sha256').update(text).digest('hex'), entries };
  malCache.set(file, mal);
  return mal;
};
export const loadSnapshot = (file: string): Snapshot => JSON.parse(readFileSync(file, 'utf8')) as Snapshot;
export const loadQuestions = (file = join(root, 'questions', 'triggers.yaml')): QuestionTable => once([file], () => yaml<QuestionTable>(file));
/* Common controls, norms and review sheets (Tappa 5). */
export const loadControls = (dir = join(root, 'controls')): ControlSet => once([dir], () => {
  const c = yaml<{ version: string; controls: ControlSet['controls'] }>(join(dir, 'controls.yaml'));
  const n = yaml<{ areas_en: Record<string, string>; norms: ControlSet['norms'] }>(join(dir, 'norms.yaml'));
  const reviews = readdirSync(join(dir, 'reviews')).filter(f => f.endsWith('.yaml')).sort().map(f => yaml<Review>(join(dir, 'reviews', f)));
  return { version: c.version, controls: c.controls, norms: n.norms, areas_en: n.areas_en, reviews };
});
