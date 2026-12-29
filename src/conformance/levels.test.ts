/* Every configuration of spec/levels.yaml gets the level written there, on every system it names. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkSnapshot } from '../collect/collect.ts';
import { loadCatalog, loadRules } from '../engine/load.ts';
import { levelOf, references, scanFiles } from './levels.ts';

const catalog = loadCatalog(), rules = loadRules();
for (const r of references()) test(`level ${r.id}: ${r.level}`, () => {
  for (const os of r.os) {
    const snap = scanFiles(r.files, os), { level, res, an } = levelOf(snap, catalog, rules);
    assert.deepEqual(checkSnapshot(snap as never), []);
    assert.equal(level, r.level, `${r.id} on ${os}: ${JSON.stringify(res.agents.map(a => [a.id, a.caps.join(''), a.approval.out, a.approval.act, a.confined ?? false]))} ${an.risks.map(k => `${k.id} ${k.likelihood.value}x${k.consequence.value} (${k.likelihood.factors.map(f => `${f.code} ${f.points}`).join(', ')})`).join(' | ')}`);
  }
});
