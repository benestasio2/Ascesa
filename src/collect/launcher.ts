/* What a start command launches: the package of a runner (npx, uvx, docker…) and the version it fixes. Read by position:
   options with their values are skipped, and what follows the package belongs to the server, not to the runner. Only a
   text with the shape of a package is kept, so an address, a token or a password written in the arguments never ends up
   as the name of a package. */
import { opaque, safeHost, tokenShaped } from './safe.ts';

/* pinned is absent for a copy already installed (node_modules, python -m): it does not change by itself at every start.
   dir: the folder of that copy, where its version is written, when the command gives its full path. */
export interface Launched { name: string; version?: string; pinned?: boolean; dir?: string }
type Eco = 'npm' | 'pypi' | 'image';

/* Options that take a value in the next argument. The ones that name the package are listed apart. */
const set = (s: string) => new Set(s.split(/\s+/));
const NPX_VALUE = set('--registry --cache --userconfig --globalconfig --prefix -c --call -w --workspace --script-shell --loglevel --node-options --before --tag --otp --auth-type --proxy --https-proxy --cafile --shell -C --dir --filter --cwd');
const UV_VALUE = set('--with --with-editable --with-requirements -p --python --index --default-index -i --index-url --extra-index-url -f --find-links --index-strategy --keyring-provider --resolution --prerelease --exclude-newer --link-mode -C --config-setting --cache-dir --python-preference --color --allow-insecure-host --directory --project --config-file -P --upgrade-package --refresh-package --reinstall-package --no-binary-package --no-build-package --env-file --suffix --pip-args --fetch-python');
const RUN_VALUE = set('-e --env --env-file -v --volume --mount -p --publish --name --network --net --network-alias -w --workdir -u --user --entrypoint --platform -l --label --label-file -h --hostname --add-host -m --memory --memory-swap --memory-reservation --cpus -c --cpu-shares --cpuset-cpus --restart --pull --gpus --cap-add --cap-drop --security-opt --tmpfs --ulimit --device --dns --dns-search --ip --ip6 --log-driver --log-opt --shm-size --volumes-from --volume-driver --cidfile --link --expose -a --attach --isolation --runtime --pid --ipc --uts --userns --cgroupns --cgroup-parent --group-add --health-cmd --stop-signal --stop-timeout --storage-opt --sysctl --annotation --mac-address --oom-score-adj --blkio-weight --detach-keys --kernel-memory --domainname');

/* The text of a package with its version removed, or undefined when it does not have the shape of one. */
function parse(spec: string, eco: Eco): Launched | undefined {
  const s = spec.trim();
  if (!s || tokenShaped(s) || s.length > 200) return undefined;
  if (eco === 'image') {
    // docker.io is where a name without a registry is looked for: written or not, the image is the same.
    const m = /^(?:(?:index\.)?docker\.io\/(?:library\/)?)?((?:[a-z0-9][a-z0-9.-]*(?::\d+)?\/)?[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*)(?::(\w[\w.-]{0,127}))?(?:@(sha256:[0-9a-f]{16,64}))?$/.exec(s);
    if (!m) return undefined;
    const v = /^v?(\d+\.\d+(?:\.\d+)?[\w.+-]*)$/.exec(m[2] ?? '');
    return { name: m[1], ...(v ? { version: v[1] } : {}), pinned: !!v || !!m[3] };
  }
  // Source in a repository: host and path, no credentials (git+https://user:token@host/owner/repo@ref).
  const git = /^(?:git\+)?(https?|ssh|git):\/\/(?:[^/]*@)?([^/]+)\/([^@#?\s]+?)(?:\.git)?(?:[@#]([\w./-]+))?(?:[?#].*)?$/i.exec(s);
  if (git) return git[3].split('/').some(p => tokenShaped(p) || (p.length >= 20 && opaque(p))) ? undefined
    : { name: `git+${git[1]}://${safeHost(git[2])}/${git[3]}`, pinned: /^[0-9a-f]{40}$|^v?\d+\.\d+/.test(git[4] ?? '') };
  const short = /^((?:(?:github|gitlab|bitbucket|gist):)?[\w.-]+\/[\w.-]+)(?:#([\w./-]+))?$/.exec(s);
  if (eco === 'npm' && short && !s.startsWith('@') && !s.startsWith('.')) return opaque(short[1]) ? undefined : { name: short[1], pinned: /^[0-9a-f]{40}$|^v?\d+\.\d+/.test(short[2] ?? '') };
  const m = eco === 'npm' ? /^((?:@[a-z0-9~-][\w.~-]*\/)?[a-z0-9~-][\w.~-]*)(?:@(.+))?$/i.exec(s)
    : /^([a-z0-9](?:[\w.-]*[a-z0-9])?)(?:\[[\w ,.-]*\])?(?:\s*(?:@|===?|[~<>!]=?)\s*(.+))?$/i.exec(s);
  if (!m || (m[1].length >= 20 && /[A-Z]/.test(m[1]) && opaque(m[1]))) return undefined;
  const exact = eco === 'npm' || /^[^=]*={2,3}|@/.test(s) ? /^v?(\d+\.\d+(?:\.\d+)?[\w.+-]*)$/.exec((m[2] ?? '').trim()) : null;
  return { name: m[1], ...(exact ? { version: exact[1] } : {}), pinned: !!exact };
}

/* The first argument that is not an option (or the value of one) and has the shape of a package; naming: the options
   that give the package themselves (npx --package x, uvx --from x), which win over the command that follows. */
function first(args: string[], eco: Eco, valued: Set<string>, naming: string[]): Launched | undefined {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--') continue;
    const [opt, eq] = a.startsWith('-') ? [a.split('=')[0], a.includes('=') ? a.slice(a.indexOf('=') + 1) : undefined] : [undefined, undefined];
    if (opt && naming.includes(opt)) return parse(eq ?? args[i + 1] ?? '', eco);
    if (opt) { if (eq === undefined && valued.has(opt)) i++; continue; }
    // A name to look for when the options come after the command (uvx tool --from package).
    const late = args.slice(i + 1).findIndex(x => naming.includes(x.split('=')[0]));
    if (late >= 0 && eco === 'pypi' && args[i + 1 + late].startsWith('--from')) continue;
    const p = parse(a, eco);
    if (p || eco === 'image') return p;
    // Not the shape of a package: the value of an option this list does not know. The next one is looked at.
    if (i && args[i - 1].startsWith('-') && !args[i - 1].includes('=')) continue;
    return undefined;
  }
  return undefined;
}

/* The name of a package kept in an older snapshot, when it has the shape of one. */
export const safePackage = (name: string): string | undefined => (parse(name, 'npm') ?? parse(name, 'image') ?? parse(name, 'pypi'))?.name;

/* Commands that only start another one: a shell with a single command (cmd /c, sh -c), env, the managers of secrets and
   environments that take the command after --. What they start is read in their place; a shell text with operators,
   variables or more than one command is not readable by position. */
const SHELL = /^(?:sh|bash|zsh|dash|powershell|pwsh)$/, KEEPER = set('op doppler infisical dotenv dotenvx aws-vault chamber direnv mise');
const program = (p: string) => p.replace(/\\/g, '/').split('/').pop()!.replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase();
const split = (line: string) => (/[;&|<>(){}$`\n]/.test(line) ? [] : [...line.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]));
function unwrap(cmd: string, args: string[], depth = 4): { cmd: string; args: string[] } | undefined {
  const c = program(cmd), next = (xs: string[]) => (xs.length && depth ? unwrap(xs[0], xs.slice(1), depth - 1) : undefined);
  const said = (i: number) => (i < 0 ? undefined : next(args.length - i === 2 ? split(args[i + 1]) : args.slice(i + 1)));
  if (c === 'cmd') return said(args.findIndex(a => /^\/[ck]$/i.test(a)));
  if (SHELL.test(c)) return said(args.findIndex(a => /^-(?:[li]*c|command)$/i.test(a)));
  if (KEEPER.has(c)) { const i = args.indexOf('--'); return i < 0 ? undefined : next(args.slice(i + 1)); }
  if (c === 'env') { let i = 0; while (i < args.length && (/^\w+=/.test(args[i]) || args[i].startsWith('-'))) i += /^-[uC]$|^--(?:unset|chdir)$/.test(args[i]) ? 2 : 1; return next(args.slice(i)); }
  return { cmd: c, args };
}

/* A package installed on the computer, by the folder it is in or by the Python module it is started with. A module gives the
   name of its package only by custom: it is kept when it says that it is an MCP server, as the public ones do. */
const inFolder = (args: string[]): Launched | undefined => {
  for (const a of args) {
    const m = /^((?:.*[\\/])?node_modules[\\/]((?:@[\w.~-]+[\\/])?[\w.~-]+))[\\/]/.exec(a), run = m && parse(m[2].replace(/\\/g, '/'), 'npm');
    if (run) return { name: run.name, ...(/^(?:[A-Za-z]:)?[\\/]|^~[\\/]/.test(a) ? { dir: m![1] } : {}) };
    const py = /[\\/]site-packages[\\/](\w+)[\\/]/.exec(a), mod = py && byModule(py[1]);
    if (mod) return mod;
  }
  return undefined;
};
const byModule = (mod: string): Launched | undefined => { const top = mod.split('.')[0]; return /mcp/i.test(top) && !tokenShaped(top) && /^\w{3,60}$/.test(top) ? { name: top.replace(/_+/g, '-').toLowerCase() } : undefined; };
const same = (a: string, b: string) => a.toLowerCase().replace(/[-_.]+/g, '-') === b.toLowerCase().replace(/[-_.]+/g, '-');
const PY = /^(?:python(?:\d[\d.]*)?|py)$/;
const pyModule = (args: string[]) => { const i = args.findIndex(a => !a.startsWith('-') || a === '-m'); return i >= 0 && args[i] === '-m' ? args[i + 1] : undefined; };

/* uv run: the project of a folder, unless the command comes from a package added with --with. */
function uvRun(args: string[]): Launched | undefined {
  const withs: string[] = [];
  let i = 0;
  for (; i < args.length && args[i].startsWith('-'); i++) {
    const [opt, eq] = [args[i].split('=')[0], args[i].includes('=') ? args[i].slice(args[i].indexOf('=') + 1) : undefined];
    if (opt === '--') { i++; break; }
    if (opt === '--with') withs.push(eq ?? args[i + 1] ?? '');
    if (eq === undefined && UV_VALUE.has(opt)) i++;
  }
  const cmd = args[i] ?? '', mod = PY.test(program(cmd)) ? pyModule(args.slice(i + 1)) : undefined;
  const added = withs.map(w => parse(w, 'pypi')).filter((x): x is Launched => !!x);
  return added.find(x => same(x.name, mod?.split('.')[0] ?? cmd)) ?? (mod ? byModule(mod) : undefined);
}

function read(cmd: string, args: string[]): { run?: Launched; unread?: true } {
  const u = unwrap(cmd, args);
  if (!u) return { unread: true };
  // Never dropped in silence: a runner whose package cannot be read is said to be so.
  const c = u.cmd, a = u.args, or = (run: Launched | undefined): { run?: Launched; unread?: true } => (run ? { run } : { unread: true });
  const at = a.findIndex(x => !x.startsWith('-')), sub = a[at];
  if (c === 'npx' || c === 'bunx' || c === 'pnpx') return or(first(a, 'npm', NPX_VALUE, c === 'npx' ? ['--package', '-p'] : ['--package']));
  if ((c === 'pnpm' || c === 'yarn') && sub === 'dlx') return or(first(a.slice(at + 1), 'npm', NPX_VALUE, ['--package', '-p']));
  if (c === 'npm' && (sub === 'exec' || sub === 'x')) return or(first([...a.slice(0, at), ...a.slice(at + 1)], 'npm', NPX_VALUE, ['--package']));
  if (c === 'bun' && sub === 'x') return or(first(a.slice(at + 1), 'npm', NPX_VALUE, ['--package']));
  if (c === 'deno') { const p = a.find(x => /^npm:/.test(x)), m = p && /^npm:\/?((?:@[^/@]+\/)?[^/]+)/.exec(p); return m ? or(parse(m[1], 'npm')) : a.some(x => /^(?:jsr:|https?:)/.test(x)) ? { unread: true } : {}; }
  if (c === 'uvx') return or(first(a, 'pypi', UV_VALUE, ['--from']));
  if (c === 'uv') {
    let i = 0; while (i < a.length && a[i].startsWith('-')) i += !a[i].includes('=') && UV_VALUE.has(a[i]) ? 2 : 1;
    if (a[i] === 'tool' && a[i + 1] === 'run') return or(first(a.slice(i + 2), 'pypi', UV_VALUE, ['--from']));
    const run = a[i] === 'run' ? uvRun(a.slice(i + 1)) : undefined;
    return run ? { run } : {};
  }
  if (c === 'pipx' && a[0] === 'run') return or(first(a.slice(1), 'pypi', UV_VALUE, ['--spec']));
  if (c === 'docker' || c === 'podman') {
    const run = at < 0 ? -1 : sub === 'run' ? at : sub === 'container' && a[at + 1] === 'run' ? at + 1 : -1;
    return or(run < 0 ? undefined : first(a.slice(run + 1), 'image', RUN_VALUE, []));
  }
  const mod = PY.test(c) ? pyModule(a) : undefined, local = (mod ? byModule(mod) : undefined) ?? inFolder([cmd, ...a]);
  return local ? { run: local } : {};
}

/* The arguments meant for the server: after the package of a runner or the script of an interpreter, whose own folders
   are not something the server was given. Of a container, the folders of this computer it mounts: what follows the image
   are paths inside it. */
const SCRIPTED = set('node nodejs deno bun tsx ts-node ruby perl php java dotnet sh bash zsh dash powershell pwsh'), SCRIPT_VALUE = set('-r --require --import --loader --experimental-loader --env-file -I -W -X -C --conditions --config --tsconfig --project -cp -classpath --class-path -jar -File');
const NAMING = set('--package --from --spec');
const after = (args: string[], valued: Set<string>) => {
  let i = 0;
  while (i < args.length && args[i].startsWith('-') && args[i] !== '-m' && args[i] !== '-jar' && args[i] !== '-File') i += !args[i].includes('=') && (valued.has(args[i]) || NAMING.has(args[i])) ? 2 : 1;
  return args.slice(i + (args[i] === '-m' || args[i] === '-jar' || args[i] === '-File' ? 2 : 1));
};
export function serverArguments(cmd: string, args: string[]): string[] {
  const u = unwrap(cmd, args);
  if (!u) return args;
  const c = u.cmd, a = u.args, at = a.findIndex(x => !x.startsWith('-')), sub = a[at];
  if (c === 'docker' || c === 'podman') {
    const run = at < 0 ? -1 : sub === 'run' ? at : sub === 'container' && a[at + 1] === 'run' ? at + 1 : -1, out: string[] = [];
    if (run < 0) return [];
    for (let i = run + 1; i < a.length && a[i].startsWith('-'); i++) {
      const [opt, eq] = [a[i].split('=')[0], a[i].includes('=') ? a[i].slice(a[i].indexOf('=') + 1) : undefined], v = eq ?? a[i + 1] ?? '';
      const host = opt === '-v' || opt === '--volume' ? /^((?:[A-Za-z]:[\\/])?[^:]*):/.exec(v)?.[1] : opt === '--mount' && /(?:^|,)type=bind(?:,|$)/.test(v) ? /(?:^|,)(?:src|source)=([^,]+)/.exec(v)?.[1] : undefined;
      if (host) out.push(host);
      if (eq === undefined && RUN_VALUE.has(opt)) i++;
    }
    return out;
  }
  if (c === 'npx' || c === 'bunx' || c === 'pnpx') return after(a, NPX_VALUE);
  if (c === 'uvx') return after(a, UV_VALUE);
  if (((c === 'pnpm' || c === 'yarn') && sub === 'dlx') || (c === 'npm' && (sub === 'exec' || sub === 'x')) || (c === 'bun' && sub === 'x')) return after(a.slice(at + 1), NPX_VALUE);
  if (c === 'pipx' && a[0] === 'run') return after(a.slice(1), UV_VALUE);
  if (c === 'uv') {
    const x = after(a, UV_VALUE), i = a.length - x.length - 1, y = a[i] === 'tool' ? after(x.slice(1), UV_VALUE) : after(x, UV_VALUE);
    return a[i] === 'run' && PY.test(program(x[x.length - y.length - 1] ?? '')) ? after(y, UV_VALUE) : y;
  }
  if (PY.test(c)) return after(a, SCRIPT_VALUE);
  if (SCRIPTED.has(c)) return after((c === 'deno' || c === 'bun') && sub === 'run' ? [...a.slice(0, at), ...a.slice(at + 1)] : a, SCRIPT_VALUE);
  return a;
}

export const launched = (cmd: string, args: string[]): Launched | undefined => read(cmd, args).run;
/* The command starts something through a runner or a shell, and which package it is cannot be read. */
export const startUnread = (cmd: string, args: string[]): boolean => !!read(cmd, args).unread;
