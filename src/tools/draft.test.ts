import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadCatalog } from '../engine/load.ts';
import { importAnswer, parseAnswer, promptFor } from './draft.ts';

// A fictitious server: names and documentation are invented.
const DOC = `# acme-notes MCP server
The server reads notes from your private Acme Notes workspace.
Tools: list_notes and read_note return the notes; share_note creates a public link anyone can open.
delete_note removes a note permanently.
Notes can be edited by every member of the workspace.`;
const inp = { kind: 'mcp-server' as const, match: { packages: ['@example/acme-notes-mcp'] }, doc: DOC, docName: 'README', tools: ['list_notes', 'read_note', 'share_note', 'delete_note'] };
const opts = { date: '2026-12-12', source: { kind: 'documentation' as const, name: 'README of @example/acme-notes-mcp', version: '1.0.0' }, catalog: loadCatalog() };
const good = {
  id: 'mcp-acme-notes', title: 'Acme Notes MCP server', capabilities: ['U', 'P'],
  tools: [{ names: ['share_note'], capabilities: ['P', 'E'], channels: ['share'] }, { names: ['delete_note'], capabilities: ['A'] }],
  evidence: [
    { cap: 'U', quote: 'Notes can be edited by every member of the workspace.', why: 'Others write the notes.' },
    { cap: 'P', quote: 'reads notes from your private Acme Notes workspace', why: 'Private notes.' },
    { cap: 'E', tools: ['share_note'], quote: 'share_note creates a public link anyone can open.', why: 'Public link.' },
    { cap: 'A', tools: ['delete_note'], quote: 'delete_note removes a note permanently.', why: 'Permanent deletion.' },
  ],
  uncertain: ['Whether shared links expire.'],
} as Parameters<typeof importAnswer>[1];

test('the prompt carries the closed list of predicates, reviewed examples and the documentation', () => {
  const p = promptFor(inp);
  for (const s of ['read-only-flag', 'writes-shared-store', 'id: mcp-filesystem', '<documentation>', 'acme-notes MCP server', 'share_note, delete_note']) assert.ok(p.includes(s), s);
});

test('an answer with verified quotes becomes a draft entry, never reviewed', () => {
  const r = importAnswer(inp, good, opts);
  assert.deepEqual(r.problems, []);
  assert.equal(r.entry?.status, 'draft');
  assert.equal(r.entry?.reviewer, undefined);
  assert.equal(r.file?.replace(/\\/g, '/'), 'catalog/mcp/mcp-acme-notes.yaml');
  assert.match(r.yaml!, /status: draft/);
  assert.match(r.sheet, /Left out[\s\S]*- W /);
  assert.match(r.sheet, /Whether shared links expire/);
});

test('a quote not in the documentation rejects the draft', () => {
  const bad = { ...good, evidence: good.evidence!.map(e => e.cap === 'E' ? { ...e, quote: 'share_note sends the note by email.' } : e) };
  const r = importAnswer(inp, bad, opts);
  assert.equal(r.yaml, undefined);
  assert.ok(r.problems.some(p => p.startsWith('quote not found')));
  assert.ok(r.problems.some(p => p.startsWith('no verified quote for E')));
});

test('a capability without evidence, an unknown tool, a predicate outside the list and a duplicate match are rejected', () => {
  const bad = { ...good, id: 'mcp-filesystem', capabilities: ['U', 'P', 'W'], tools: [...good.tools!, { names: ['export_all'], capabilities: ['E'] }],
    conditions: [{ when: 'always', add: ['E'] }] } as unknown as Parameters<typeof importAnswer>[1];
  const r = importAnswer({ ...inp, match: { packages: ['@modelcontextprotocol/server-filesystem'] } }, bad, opts);
  const has = (s: string) => r.problems.some(p => p.includes(s));
  assert.ok(has('no verified quote for W'));
  assert.ok(has('tool not in the tool list: export_all'));
  assert.ok(has('schema: /conditions/0/when'));
  assert.ok(has('id already in the catalog: mcp-filesystem'));
  assert.ok(has('already matched by mcp-filesystem'));
});

test('every E says how data leaves, on the group of tools or on the entry', () => {
  const quiet = { ...good, tools: [{ names: ['share_note'], capabilities: ['P', 'E'] }] } as Parameters<typeof importAnswer>[1];
  assert.deepEqual(importAnswer(inp, quiet, opts).problems, ['E without channels (tools share_note)']);
  const whole = { ...good, capabilities: ['U', 'P', 'E'], evidence: good.evidence!.map(e => (e.cap === 'E' ? { ...e, tools: undefined } : e)) } as Parameters<typeof importAnswer>[1];
  assert.deepEqual(importAnswer(inp, whole, opts).problems, ['E without channels (entry)']);
  assert.match(importAnswer(inp, { ...whole, channels: ['share'] } as Parameters<typeof importAnswer>[1], opts).yaml!, /^channels: \[share\]$/m);
  assert.match(promptFor(inp), /Every E says how data leaves/);
});

test('the answer may come inside a code fence; quotes match across spacing and typographic quotes', () => {
  const a = parseAnswer('Here it is:\n```json\n' + JSON.stringify(good) + '\n```');
  assert.equal(a.id, 'mcp-acme-notes');
  const typo = { ...good, evidence: good.evidence!.map(e => e.cap === 'U' ? { ...e, quote: 'Notes  can be edited\nby every member of the workspace.' } : e) };
  assert.deepEqual(importAnswer(inp, typo, opts).problems, []);
});
