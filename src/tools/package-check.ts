/* Checks the package as npm publishes it: builds and packs it, puts it in an empty folder beside its run-time
   dependencies only, and runs the program from there on a made-up home folder. What is missing from "files" in
   package.json shows here, not on the computer of who installs it.
   Usage: npm run package-check   (offline; writes in dist/ and in a temporary folder, removed at the end) */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { root } from '../engine/load.ts';
import { manifest } from '../report/signature.ts';

const cli = process.env.npm_execpath;
if (!cli) { console.error('usage: npm run package-check'); process.exit(2); }
const npm = (...args: string[]) => execFileSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 64e6 });
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { name: string; version: string; bin: Record<string, string> };
const dir = mkdtempSync(join(tmpdir(), 'ascesa-package-')), modules = join(dir, 'node_modules'), home = join(dir, 'home'), out = join(home, 'uscita');
const problems: string[] = [];
try {
  // The build is what "prepare" runs: apart, so the list of the files is the only thing npm pack prints.
  rmSync(join(root, 'dist'), { recursive: true, force: true });
  npm('run', 'build');
  const [packed] = JSON.parse(npm('pack', '--json', '--ignore-scripts', '--pack-destination', dir)) as { filename: string; unpackedSize: number; files: { path: string }[] }[];
  const own = packed.files.map(f => f.path).filter(p => /\.test\.|^(src|dist)\/(tools|conformance)\//.test(p));
  if (own.length) problems.push(`files for who develops ASCESA in the package: ${own.slice(0, 5).join(', ')}`);

  mkdirSync(modules);
  execFileSync('tar', ['-xzf', packed.filename], { cwd: dir });
  renameSync(join(dir, 'package'), join(modules, pkg.name));
  for (const p of npm('ls', '--omit=dev', '--all', '--parseable').split(/\r?\n/).filter(Boolean).slice(1)) cpSync(p, join(modules, relative(join(root, 'node_modules'), p)), { recursive: true });

  const settings = join(home, '.claude', 'settings.json');
  mkdirSync(dirname(settings), { recursive: true });
  writeFileSync(settings, JSON.stringify({ permissions: { defaultMode: 'bypassPermissions' } }));
  const env = { ...process.env, HOME: home, USERPROFILE: home, APPDATA: join(home, 'AppData', 'Roaming'), LOCALAPPDATA: join(home, 'AppData', 'Local'),
    ProgramData: join(home, 'ProgramData'), ProgramFiles: join(home, 'Program Files'), CLAUDE_CONFIG_DIR: '', CODEX_HOME: '' };
  const run = (what: string, args: string[], good: (stdout: string) => boolean) => {
    try {
      const said = execFileSync(process.execPath, [join(modules, pkg.name, pkg.bin.ascesa), ...args], { cwd: home, env, encoding: 'utf8', stdio: 'pipe' });
      if (!good(said)) problems.push(`${what}: not the expected result\n${said.slice(0, 600)}`);
    } catch (e) { problems.push(`${what}: ${String((e as { stderr?: string }).stderr || e).slice(0, 900)}`); }
  };
  const page = (f: string) => existsSync(f) && readFileSync(f, 'utf8').includes('window.ASCESA');
  run('version', ['--version'], s => s.trim() === pkg.version);
  run('scan', ['scan', '--out', out, '--no-open', '--summary'], () => page(join(out, 'report.html'))
    && (JSON.parse(readFileSync(join(out, 'assessment.json'), 'utf8')) as { analysis: { risk: { level: string } } }).analysis.risk.level === 'critical');
  run('report', ['report', join(out, 'snapshot.json'), join(home, 'ancora.html')], () => page(join(home, 'ancora.html')));
  run('aggregate', ['aggregate', join(out, 'summary.json'), '--out', join(home, 'aggregato.html')], () => existsSync(join(home, 'aggregato.html')));
  // Catalog, rules, archives, controls, questions and schemas: all of them, as in the repository.
  run('manifest', ['sign', 'manifest', '--out', join(home, 'MANIFEST.json')], () => readFileSync(join(home, 'MANIFEST.json'), 'utf8') === JSON.stringify(manifest(), null, 2) + '\n');
  if (!problems.length) console.log(`${packed.filename}: ${packed.files.length} files, ${(packed.unpackedSize / 1e6).toFixed(1)} MB. version, scan, report, aggregate and manifest run from the package`);
} finally { rmSync(dir, { recursive: true, force: true }); }
if (problems.length) { console.error('- ' + problems.join('\n- ')); process.exit(1); }
