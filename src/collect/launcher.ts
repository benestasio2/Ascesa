/* What a start command launches: the package of a runner (npx, uvx, docker…) and the version it fixes. Read by position:
   options with their values are skipped, and what follows the package belongs to the server, not to the runner. Only a
   text with the shape of a package is kept, so an address, a token or a password written in the arguments never ends up
   as the name of a package. */
import { opaque, safeHost, tokenShaped } from './safe.ts';

export interface Launched { name: string; version?: string; pinned: boolean }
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
    const m = /^((?:[a-z0-9][a-z0-9.-]*(?::\d+)?\/)?[a-z0-9][a-z0-9._-]*(?:\/[a-z0-9][a-z0-9._-]*)*)(?::(\w[\w.-]{0,127}))?(?:@(sha256:[0-9a-f]{16,64}))?$/.exec(s);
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

export function launched(cmd: string, args: string[]): Launched | undefined {
  const c = cmd.toLowerCase();
  if (c === 'npx' || c === 'bunx' || c === 'pnpx') return first(args, 'npm', NPX_VALUE, c === 'npx' ? ['--package', '-p'] : ['--package']);
  if ((c === 'pnpm' || c === 'yarn') && args[0] === 'dlx') return first(args.slice(1), 'npm', NPX_VALUE, ['--package', '-p']);
  if (c === 'uvx') return first(args, 'pypi', UV_VALUE, ['--from']);
  if (c === 'pipx' && args[0] === 'run') return first(args.slice(1), 'pypi', UV_VALUE, ['--spec']);
  if (c === 'docker' || c === 'podman') {
    const at = args.findIndex(a => !a.startsWith('-'));
    const run = at < 0 ? -1 : args[at] === 'run' ? at : args[at] === 'container' && args[at + 1] === 'run' ? at + 1 : -1;
    return run < 0 ? undefined : first(args.slice(run + 1), 'image', RUN_VALUE, []);
  }
  return undefined;
}
