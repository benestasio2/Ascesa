/* Recognition of agents built in instruction files, on fictitious users organised in different ways.
   None of them may depend on a folder, file or column name: the point is to measure generality. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkSnapshot, collect } from './collect.ts';
import type { Env } from './util.ts';

type Agent = { name: string; client: string; runs_on?: string[]; confidence?: string; evidence?: string[] };

/* A home with one Claude Code project whose files are given relative to the project folder. */
function agentsOf(files: Record<string, string>): Agent[] {
  const home = mkdtempSync(join(tmpdir(), 'ascesa-agents-'));
  try {
    const project = join(home, 'work');
    for (const [rel, content] of Object.entries(files)) {
      const p = join(project, rel);
      mkdirSync(dirname(p), { recursive: true });
      writeFileSync(p, content);
    }
    writeFileSync(join(home, '.claude.json'), JSON.stringify({ projects: { [project]: {} } }));
    const env: Env = { home, os: 'windows', appData: join(home, 'AppData', 'Roaming'), localAppData: join(home, 'AppData', 'Local'), programData: join(home, 'ProgramData'), programFiles: join(home, 'Program Files') };
    const snap = collect(env, 'salt', new Date('2026-11-13T10:00:00Z'));
    assert.deepEqual(checkSnapshot(snap), []);
    return ((snap as { agents?: Agent[] }).agents ?? []);
  } finally { rmSync(home, { recursive: true, force: true }); }
}
const summary = (a: Agent[]) => a.map(x => `${x.name}|${x.client}|${(x.runs_on ?? []).join('+')}|${x.confidence}`).sort();

test('English team folder with README notes and an @-trigger', () => {
  const a = agentsOf({
    'CLAUDE.md': 'Team notes are in `team`. If I write @scout, read `team/scout/README.md` first.\n',
    'team/scout/README.md': 'You are Scout, a research assistant.\n',
    'team/ledger/README.md': '# Ledger\n## Role\nKeeps the books.\n',
  });
  assert.deepEqual(summary(a), ['ledger|claude-code||recognised', 'scout|claude-code|local|recognised']);
});

test('agent defined as a section of the instruction file', () => {
  const a = agentsOf({ 'CLAUDE.md': '# Rules\n\n## Agent: Ledger\nWhen I write "Ledger, ..." act as the bookkeeper.\n' });
  assert.deepEqual(summary(a), ['Ledger|claude-code|local|recognised']);
});

test('a folder of projects is not a folder of agents', () => {
  const a = agentsOf({
    'CLAUDE.md': 'Projects are in `projects`. Current one: `projects/Garden/Garden.md`.\n',
    'projects/Garden/Garden.md': '# Garden\nPlant tomatoes in May.\n',
    'projects/Kitchen/Kitchen.md': '# Kitchen\nNew tiles.\n',
  });
  assert.deepEqual(a, []);
});

test('Spanish notes and a daily routine', () => {
  const a = agentsOf({
    'CLAUDE.md': 'Equipo en `equipo`. La rutina diaria de Nightly (trig_x1) actualiza los datos.\n',
    'equipo/Nightly/Nightly.md': 'Eres Nightly, actualizas los datos cada noche.\n',
    'equipo/Day/Day.md': 'Eres Day.\n',
  });
  assert.deepEqual(summary(a), ['Day|claude-code||recognised', 'Nightly|claude-account|cloud-routine|recognised']);
});

test('a persona note cited by the instructions is an agent; a lone persona heading is only possible', () => {
  assert.deepEqual(summary(agentsOf({ 'CLAUDE.md': 'Style guide in `notes/style.md`.\n', 'notes/style.md': 'You are a careful editor.\n' })),
    ['style|claude-code|local|recognised']);
  assert.deepEqual(summary(agentsOf({ 'CLAUDE.md': '## Persona: Editor\nCareful and concise.\n' })), ['Editor|claude-code|local|possible']);
});

test('negations and elisions are not routines or triggers', () => {
  const a = agentsOf({
    'CLAUDE.md': 'Notes in `crew`. Atlas has no routine and no skill. Il lavoro dell\'Atlas, invece, resta manuale. Bolt runs every day at 06:00 (trig_b0lt).\n',
    'crew/Atlas/Atlas.md': 'You are Atlas.\n',
    'crew/Bolt/Bolt.md': 'You are Bolt.\n',
  });
  assert.deepEqual(summary(a), ['Atlas|claude-code||recognised', 'Bolt|claude-account|cloud-routine|recognised']);
});
