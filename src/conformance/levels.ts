/* Reference levels (T9): spec/levels.yaml holds known configurations as files of a home folder, each with the level the
   report must give. Here they are written in a temporary home, scanned with the collector and assessed: the whole way
   from the file to the level, as a person goes through it. */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parse } from 'yaml';
import { readCloud } from '../collect/cloud.ts';
import { collect } from '../collect/collect.ts';
import type { Env } from '../collect/util.ts';
import { analyse } from '../engine/analysis.ts';
import { assess } from '../engine/engine.ts';
import { root } from '../engine/load.ts';
import type { CatalogEntry, RuleSet, Snapshot } from '../engine/types.ts';

export type Os = 'windows' | 'macos' | 'linux';
export interface Reference { id: string; title: string; os: Os[]; files: Record<string, unknown>; level: 'not-assessable' | 'none' | 'low' | 'medium' | 'high' | 'critical'; why: string }
export const references = (): Reference[] => (parse(readFileSync(join(root, 'spec', 'levels.yaml'), 'utf8')) as { levels: Reference[] }).levels;

export const USER: Record<Os, string> = { windows: 'AppData/Roaming', macos: 'Library/Application Support', linux: '.config' };
export function homeEnv(home: string, os: Os): Env {
  return { home, os, appData: join(home, 'AppData', 'Roaming'), localAppData: join(home, 'AppData', 'Local'), programData: join(home, 'ProgramData'), programFiles: join(home, 'Program Files') };
}
/* The scan of one configuration on one system. */
/* A computer made of these files, scanned. {user} in a path is the folder of the settings of the apps, {home} in a file the
   home itself; cloud: the state of the account (cloud.json). */
export function scanFiles(files: Record<string, unknown>, os: Os, cloud?: unknown): Snapshot {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-level-'));
  try {
    for (const [rel, content] of Object.entries(files)) {
      const p = join(home, rel.replace('{user}', USER[os]));
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, (typeof content === 'string' ? content : JSON.stringify(content, null, 2)).replaceAll('{home}', home.replace(/\\/g, '/')));
    }
    const now = new Date('2026-12-29T10:00:00Z'), state = join(home, 'cloud.json');
    if (cloud) writeFileSync(state, JSON.stringify(cloud));
    return collect(homeEnv(home, os), 'levels', now, cloud ? readCloud(state, now) : undefined) as unknown as Snapshot;
  } finally { rmSync(home, { recursive: true, force: true }); }
}
export function levelOf(snap: Snapshot, catalog: CatalogEntry[], rules: RuleSet) {
  const res = assess(snap, catalog, rules), an = analyse(snap, catalog, rules, res, undefined);
  return { level: an.risk.level ?? (an.assessed.complete ? 'none' : 'not-assessable'), res, an };
}
