/* The ascesa-cloud skill (skills/ascesa-cloud) against what reads its file: the format it shows is the one of the schema, it
   only lists, it gives itself no permission, and a computer that has it gets no finding because of it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { parse } from 'yaml';
import { scanFiles } from '../conformance/levels.ts';
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, root } from '../engine/load.ts';
import { readCloud } from './cloud.ts';

const FILE = join(root, 'skills', 'ascesa-cloud', 'SKILL.md'), text = readFileSync(FILE, 'utf8').replace(/\r\n/g, '\n');
const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text)!, meta = parse(head) as Record<string, unknown>;

test('only the person starts it, and it gives itself no permission', () => {
  assert.equal(meta.name, basename(dirname(FILE)));
  assert.equal(meta['disable-model-invocation'], true);
  assert.equal(meta['allowed-tools'], undefined, 'it would be a skill that authorises itself (R31)');
  assert.ok(String(meta.description).length < 1000);
  // Of the tool that can also create and run routines, one action.
  assert.match(body, /use the action `list` and no other one/);
  assert.deepEqual([...body.matchAll(/`(create|update|delete|run)`/g)].map(m => m[0]), []);
});

test('the file it shows is accepted as it is, and every field of the schema is explained', () => {
  const shown = JSON.parse(/```json\n([\s\S]*?)```/.exec(body)![1]) as { collected_at: string; routines: { items: Record<string, unknown>[] }; connectors: { items: Record<string, unknown>[] } };
  const dir = mkdtempSync(join(tmpdir(), 'ascesa-skill-'));
  try {
    const file = join(dir, 'cloud.json');
    writeFileSync(file, JSON.stringify(shown));
    const given = readCloud(file, new Date(Date.parse(shown.collected_at) + 3_600_000));
    assert.equal(given.problem, undefined);
    assert.equal(given.state!.routines!.items.length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const schema = JSON.parse(readFileSync(join(root, 'schemas', 'cloud.schema.json'), 'utf8')) as { properties: Record<string, { properties?: { items: { items: { properties: Record<string, unknown> } } } }> };
  for (const part of ['routines', 'connectors'] as const) {
    const fields = Object.keys(schema.properties[part].properties!.items.items.properties);
    assert.deepEqual(Object.keys(shown[part].items[0]).sort(), fields.sort(), part);
  }
  for (const word of [...Object.keys(shown.routines.items[0]), 'complete', 'connected', 'needs-sign-in']) assert.match(body, new RegExp(`\`"?${word}"?\``), word);
});

test('a computer with the skill gets no finding because of it', () => {
  const snap = scanFiles({ '.claude/settings.json': { permissions: { defaultMode: 'default' } }, '.claude/skills/ascesa-cloud/SKILL.md': text }, 'linux'), skill = snap.skills!.find(s => s.name === 'ascesa-cloud')!;
  assert.ok(skill);
  assert.deepEqual(assess(snap, loadCatalog(), loadRules()).findings.filter(f => [f.agent, ...f.path, ...f.evidence].includes(skill.id)).map(f => f.rule), []);
});

test('the marketplace of the repository offers that folder', () => {
  const market = JSON.parse(readFileSync(join(root, '.claude-plugin', 'marketplace.json'), 'utf8')) as { name: string; plugins: { name: string; source: string }[] };
  assert.deepEqual([market.name, market.plugins.map(p => p.name)], ['ascesa', ['ascesa']]);
  assert.ok(existsSync(join(root, market.plugins[0].source, 'SKILL.md')));
});
