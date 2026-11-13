/* Reads the catalog, the rules and a snapshot from disk. Node only; the engine itself does no I/O. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import type { CatalogEntry, RuleSet, Snapshot } from './types.ts';
import type { Mapping } from './compliance.ts';

export const root = fileURLToPath(new URL('../../', import.meta.url));
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

export const loadCatalog = (dir = join(root, 'catalog')): CatalogEntry[] =>
  walk(dir).filter(f => /\.ya?ml$/.test(f)).map(f => parse(readFileSync(f, 'utf8')) as CatalogEntry);
export const loadRules = (file = join(root, 'rules', 'rules.yaml')): RuleSet => parse(readFileSync(file, 'utf8')) as RuleSet;
export const loadSnapshot = (file: string): Snapshot => JSON.parse(readFileSync(file, 'utf8')) as Snapshot;
export const loadCompliance = (file = join(root, 'rules', 'compliance.yaml')): Mapping => parse(readFileSync(file, 'utf8')) as Mapping;
