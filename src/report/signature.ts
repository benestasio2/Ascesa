/* Ed25519 signatures and release manifest (7.10). Library used by the sign command and the tests. Node only. */
import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { root } from '../engine/load.ts';
import { schemaName } from '../engine/schema-name.ts';

export const SIGNATURE_SCHEMA = schemaName('signature', '1.0.0');
export const MANIFEST_SCHEMA = schemaName('manifest', '1.0.0');
/* What a release publishes besides the code: the data a report depends on. */
export const PUBLISHED = ['catalog', 'rules', 'advisories', 'controls', 'questions', 'schemas'];

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const keyId = (pubDer: Buffer) => sha(pubDer).slice(0, 16);
const walk = (dir: string): string[] => readdirSync(dir).sort().flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : [p]; });

export interface Signature { $schema: string; schema_version: '1.0.0'; algorithm: 'ed25519'; file: string; sha256: string; key_id: string; public_key: string; signature: string }

/* The signed message: the file name and its fingerprint, so that a signature cannot be moved to another file. */
const message = (file: string, digest: string) => Buffer.from(`ascesa-signature-v1\n${basename(file)}\n${digest}\n`, 'utf8');

export function signFile(file: string, privatePem: string): Signature {
  const key = createPrivateKey(privatePem);
  const pub = createPublicKey(key).export({ type: 'spki', format: 'der' }) as Buffer;
  const digest = sha(readFileSync(file));
  return { $schema: SIGNATURE_SCHEMA, schema_version: '1.0.0', algorithm: 'ed25519', file: basename(file), sha256: digest, key_id: keyId(pub),
    public_key: pub.toString('base64'), signature: sign(null, message(file, digest), key).toString('base64') };
}

/* ok: the signature matches the file; trusted: and it was made with the public key given (not only the one inside). */
export function verifyFile(file: string, sig: Signature, publicPem?: string): { ok: boolean; trusted: boolean; reason: string } {
  if (sig.algorithm !== 'ed25519') return { ok: false, trusted: false, reason: `algorithm ${sig.algorithm} not supported` };
  const digest = sha(readFileSync(file));
  if (digest !== sig.sha256) return { ok: false, trusted: false, reason: 'the file changed after it was signed (different SHA-256)' };
  const embedded = createPublicKey({ key: Buffer.from(sig.public_key, 'base64'), format: 'der', type: 'spki' });
  const given = publicPem ? createPublicKey(publicPem) : undefined;
  if (given && keyId(given.export({ type: 'spki', format: 'der' }) as Buffer) !== sig.key_id) return { ok: false, trusted: false, reason: 'signed with another key than the one given' };
  if (!verify(null, message(sig.file, digest), given ?? embedded, Buffer.from(sig.signature, 'base64'))) return { ok: false, trusted: false, reason: 'the signature does not match' };
  return { ok: true, trusted: !!given, reason: given ? `signed with key ${sig.key_id}` : `intact; signed with key ${sig.key_id}, not checked against a known key (--pub)` };
}

export function manifest(base = root) {
  const files = PUBLISHED.filter(d => existsSync(join(base, d))).flatMap(d => walk(join(base, d)))
    .map(f => ({ path: relative(base, f).replace(/\\/g, '/'), sha256: sha(readFileSync(f)) }));
  const pkg = JSON.parse(readFileSync(join(base, 'package.json'), 'utf8')) as { version: string };
  return { $schema: MANIFEST_SCHEMA, schema_version: '1.0.0', package: 'ascesa', version: pkg.version, algorithm: 'sha256', files };
}

/* A manifest is valid when every file it lists still has the same fingerprint. */
export function checkManifest(file: string): string[] {
  const m = JSON.parse(readFileSync(file, 'utf8')) as ReturnType<typeof manifest>;
  const base = dirname(resolve(file));
  return m.files.flatMap(f => (!existsSync(join(base, f.path)) ? [`${f.path}: missing`] : sha(readFileSync(join(base, f.path))) !== f.sha256 ? [`${f.path}: changed`] : []));
}

