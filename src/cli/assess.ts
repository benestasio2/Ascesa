/* Usage: npm run assess -- <snapshot.json> [--json]
   Prints the findings, or the full result as JSON. Validate the snapshot first with npm run validate. */
import { assess } from '../engine/engine.ts';
import { loadCatalog, loadRules, loadSnapshot } from '../engine/load.ts';

const args = process.argv.slice(2);
const file = args.find(a => !a.startsWith('--'));
if (!file) { console.error('usage: npm run assess -- <snapshot.json> [--json]'); process.exit(2); }
const res = assess(loadSnapshot(file), loadCatalog(), loadRules());

if (args.includes('--json')) console.log(JSON.stringify(res, null, 2));
else {
  console.log(`ASCESA engine ${res.meta.engine_version}, rules ${res.meta.rules_version}`);
  console.log(Object.entries(res.summary).map(([k, v]) => `${k}: ${v}`).join('  '));
  for (const a of res.agents) console.log(`\n${a.parent ? '  └ ' : ''}${a.id} [${a.caps.join('') || '-'}] ingress ${a.ingress}${a.indirect_path.length ? ', indirect via ' + a.indirect_path.join(' > ') : ''}`);
  console.log('');
  for (const f of res.findings) console.log(`${f.severity.padEnd(8)} ${f.id}  ${f.title}\n         ${f.path.join(' > ')}\n         ${f.detail}`);
  for (const n of res.not_evaluated) console.log(`not evaluated ${n.rule} ${n.title}: ${n.reason}`);
  for (const n of res.notes) console.log(`note: ${n}`);
}
