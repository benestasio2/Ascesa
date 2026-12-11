/* Updates the list of known malicious packages (advisories/malicious.txt.gz) from OSV (osv.dev), MAL- entries of npm
   and PyPI (OpenSSF Malicious Packages). Like advisories:update, the only network use is this command, run on purpose:
     npm run malicious:update                      downloads the two archives from OSV
     npm run malicious:update -- --from <folder>   reads npm.zip and pypi.zip already downloaded
   A scan never calls it: it reads the list shipped with the tool and declares its date.
   Kept for each entry: ecosystem, package name, OSV id and the affected versions ("*" for every version), nothing else.
   The archives are read with a small ZIP reader (central directory + raw deflate): no dependency. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { root } from '../engine/load.ts';

interface Osv { id: string; withdrawn?: string;
  affected?: { package?: { name: string; ecosystem: string }; versions?: string[]; ranges?: { type: string; events: { introduced?: string; fixed?: string; last_affected?: string }[] }[] }[] }

/* Entries of a ZIP file whose name passes the filter, as text. Only "stored" and "deflate" are used by OSV. */
function* zipEntries(buf: Buffer, want: (name: string) => boolean): Generator<[string, string]> {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error('not a ZIP file');
  let count = buf.readUInt16LE(eocd + 10), p = buf.readUInt32LE(eocd + 16);
  // More than 65535 entries (npm has hundreds of thousands): the counts are in the ZIP64 record.
  if ((count === 0xffff || p === 0xffffffff) && eocd >= 20 && buf.readUInt32LE(eocd - 20) === 0x07064b50) {
    const z = Number(buf.readBigUInt64LE(eocd - 12));
    if (buf.readUInt32LE(z) !== 0x06064b50) throw new Error('bad ZIP64 record');
    count = Number(buf.readBigUInt64LE(z + 32)); p = Number(buf.readBigUInt64LE(z + 48));
  }
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('bad central directory');
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28);
    const xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nlen);
    p += 46 + nlen + xlen + clen;
    if (!want(name)) continue;
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const raw = buf.subarray(start, start + size);
    yield [name, (method === 0 ? raw : inflateRawSync(raw)).toString('utf8')];
  }
}

const ECOS: [string, string][] = [['npm', 'npm'], ['PyPI', 'pypi']];
const from = process.argv.includes('--from') ? process.argv[process.argv.indexOf('--from') + 1] : null;
const lines: string[] = [];
const counts: Record<string, number> = {};
for (const [eco, file] of ECOS) {
  let buf: Buffer;
  if (from) buf = readFileSync(join(from, `${file}.zip`));
  else {
    const res = await fetch(`https://osv-vulnerabilities.storage.googleapis.com/${eco}/all.zip`);
    if (!res.ok) { console.error(`${eco}: HTTP ${res.status}`); process.exit(1); }
    buf = Buffer.from(await res.arrayBuffer());
  }
  counts[eco] = 0;
  for (const [, text] of zipEntries(buf, n => n.startsWith('MAL-'))) {
    const v = JSON.parse(text) as Osv;
    if (v.withdrawn) continue;
    for (const a of v.affected ?? []) {
      if (a.package?.ecosystem !== eco || !a.package.name) continue;
      // Every version when a range starts at 0 with no fix, or when nothing narrower is given; otherwise the versions listed.
      const open = (a.ranges ?? []).some(r => r.events.some(e => e.introduced === '0') && !r.events.some(e => e.fixed || e.last_affected));
      const versions = open || !a.versions?.length ? '*' : [...new Set(a.versions)].sort().join(',');
      // Names cannot hold tabs or new lines; a strange entry is skipped rather than kept broken.
      if (/[\t\n\r]/.test(a.package.name + versions)) continue;
      lines.push(`${eco}\t${a.package.name}\t${v.id}\t${versions}`);
      counts[eco]++;
    }
  }
}
const body = [...new Set(lines)].sort().join('\n');
const head = `# Known malicious packages from OSV (osv.dev), MAL- entries of npm and PyPI (OpenSSF Malicious Packages, Apache 2.0).\n# updated ${new Date().toISOString().slice(0, 10)}\n# ecosystem<TAB>package<TAB>id<TAB>versions (* = every version)\n`;
writeFileSync(join(root, 'advisories', 'malicious.txt.gz'), gzipSync(head + body + '\n', { level: 9 }));
console.log(Object.entries(counts).map(([e, n]) => `${e}: ${n}`).join(', '));
