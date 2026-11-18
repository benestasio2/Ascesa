/* Ed25519 signatures (7.10), optional: of a report or of any published file, and of the release manifest that lists
   the SHA-256 of catalog, rules, archive of known vulnerabilities, controls, questions and schemas.
   Usage:
     npm run sign -- keygen <name>                       writes <name>.key.pem (private: keep it, never publish) and <name>.pub.pem
     npm run sign -- manifest [--out MANIFEST.json]      fingerprints of the published files of this package
     npm run sign -- sign <file> --key <name>.key.pem    writes <file>.sig.json next to the file
     npm run sign -- verify <file> [--pub <name>.pub.pem]
   A signature proves that the file is the one signed by whoever holds the private key. Without --pub, the public
   key inside the signature only proves that the file has not changed since it was signed, not who signed it: compare
   its key_id with the one published by the author. Offline; nothing is sent. */
import { generateKeyPairSync, createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { root } from '../engine/load.ts';
import { checkManifest, manifest, signFile, verifyFile } from '../report/signature.ts';
import type { Signature } from '../report/signature.ts';

const keyId = (der: Buffer) => createHash('sha256').update(der).digest('hex').slice(0, 16);
const [cmd, ...rest] = process.argv.slice(2);
const opt = (k: string) => (rest.includes(k) ? rest[rest.indexOf(k) + 1] : undefined);
const pos = rest.filter((a, i) => !a.startsWith('--') && !['--key', '--pub', '--out'].includes(rest[i - 1]));
const usage = () => { console.error('usage: npm run sign -- keygen <name> | manifest [--out MANIFEST.json] | sign <file> --key <name>.key.pem | verify <file> [--pub <name>.pub.pem]'); process.exit(2); };
if (cmd === 'keygen' && pos[0]) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  if (existsSync(`${pos[0]}.key.pem`)) { console.error(`${pos[0]}.key.pem exists: not overwritten`); process.exit(1); }
  writeFileSync(`${pos[0]}.key.pem`, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  writeFileSync(`${pos[0]}.pub.pem`, publicKey.export({ type: 'spki', format: 'pem' }));
  console.log(`${pos[0]}.key.pem (private: keep it, never publish it)\n${pos[0]}.pub.pem (public: key_id ${keyId(publicKey.export({ type: 'spki', format: 'der' }) as Buffer)})`);
} else if (cmd === 'manifest') {
  const out = opt('--out') ?? join(root, 'MANIFEST.json');
  const m = manifest();
  writeFileSync(out, JSON.stringify(m, null, 2) + '\n');
  console.log(`${out}: ${m.files.length} files`);
} else if (cmd === 'sign' && pos[0] && opt('--key')) {
  const s = signFile(pos[0], readFileSync(opt('--key')!, 'utf8'));
  writeFileSync(`${pos[0]}.sig.json`, JSON.stringify(s, null, 2) + '\n');
  console.log(`${pos[0]}.sig.json (key_id ${s.key_id})`);
} else if (cmd === 'verify' && pos[0]) {
  const sigFile = `${pos[0]}.sig.json`;
  if (!existsSync(sigFile)) { console.error(`${sigFile} not found`); process.exit(1); }
  const r = verifyFile(pos[0], JSON.parse(readFileSync(sigFile, 'utf8')) as Signature, opt('--pub') ? readFileSync(opt('--pub')!, 'utf8') : undefined);
  const broken = r.ok && basename(pos[0]).startsWith('MANIFEST') ? checkManifest(pos[0]) : [];
  console.log(`${r.ok && !broken.length ? 'OK' : 'NOT VALID'}: ${r.reason}${broken.length ? '\n- ' + broken.join('\n- ') : ''}`);
  process.exit(r.ok && !broken.length ? 0 : 1);
} else usage();
