/* 7.6: the conformance suite on disk is the one defined in cases.ts, every snapshot and answers file matches its
   schema, every rule has a positive, a negative and a boundary case, and the reference implementation conforms. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { loadRules, root } from '../engine/load.ts';
import { CASES } from './cases.ts';
import { intentProblems } from './run.ts';
import { DIR, caseFiles, runDir } from '../tools/conformance.ts';

const crlf = (s: string) => s.replace(/\r\n/g, '\n');

test('7.6: at least 30 cases, every rule with a positive, a negative and a boundary case', () => {
  assert.ok(CASES.length >= 30);
  for (const r of loadRules().rules)
    for (const k of ['positive', 'negative', 'boundary']) assert.ok(CASES.some(c => c.rule === r.id && c.kind === k), `${r.id} has no ${k} case`);
  assert.equal(new Set(CASES.map(c => c.id)).size, CASES.length, 'unique ids');
});

test('7.6: the files on disk are the ones of the definitions (npm run conformance -- --write)', () => {
  assert.deepEqual(readdirSync(DIR).sort(), CASES.map(c => c.id).sort());
  for (const c of CASES) for (const [f, text] of Object.entries(caseFiles(c)))
    assert.equal(crlf(readFileSync(join(DIR, c.id, f), 'utf8')), text, `${c.id}/${f}`);
});

test('7.6: snapshots and answers of the cases match their schemas, so another implementation can read them', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  ajv.addFormat('date-time', /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/);
  ajv.addFormat('date', /^\d{4}-\d{2}-\d{2}$/);
  const schema = (n: string) => ajv.compile(JSON.parse(readFileSync(join(root, 'schemas', n), 'utf8')));
  const snapOk = schema('snapshot.schema.json'), ansOk = schema('answers.schema.json'), advOk = schema('advisories.schema.json'), malOk = schema('malicious.schema.json');
  const caseOk = schema('conformance-case.schema.json'), expOk = schema('conformance-expected.schema.json');
  for (const c of CASES) {
    for (const [f, ok] of [['case.json', caseOk], ['expected.json', expOk]] as const) {
      const data = JSON.parse(readFileSync(join(DIR, c.id, f), 'utf8'));
      assert.ok(ok(data), `${c.id}/${f}: ${JSON.stringify(ok.errors?.slice(0, 2))}`);
    }
    assert.ok(snapOk(c.snapshot), `${c.id}: ${JSON.stringify(snapOk.errors?.slice(0, 2))}`);
    if (c.answers) assert.ok(ansOk(c.answers), `${c.id}: ${JSON.stringify(ansOk.errors?.slice(0, 2))}`);
    if (c.advisories) assert.ok(advOk(c.advisories), `${c.id}: ${JSON.stringify(advOk.errors?.slice(0, 2))}`);
    if (c.malicious) assert.ok(malOk(c.malicious), `${c.id}: ${JSON.stringify(malOk.errors?.slice(0, 2))}`);
  }
});

test('7.6: the reference implementation conforms: intent kept and expected results reproduced', () => {
  for (const c of CASES) {
    const got = runDir(join(DIR, c.id));
    assert.deepEqual(intentProblems(c.expect, got), [], c.id);
    assert.deepEqual(got, JSON.parse(readFileSync(join(DIR, c.id, 'expected.json'), 'utf8')), `${c.id}: expected.json`);
  }
});

test('7.6: the intent check notices a wrong implementation', () => {
  const got = runDir(join(DIR, 'r01-positivo'));
  const wrong = { ...got, findings: got.findings.map(f => ({ ...f, severity: 'high' })) };
  assert.ok(intentProblems(CASES.find(c => c.id === 'r01-positivo')!.expect, wrong).length > 0);
});
