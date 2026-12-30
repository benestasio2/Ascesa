/* What a permission rule lets a platform do without asking (2026-12-29). A rule that pre-approves a command is harmless
   only when the command is known: to read, or to change files in a way that can be undone. Everything else counts, so a
   wider rule never weighs less than a narrower one. Two questions, because they feed two different risks:
     out: can data leave for an address chosen by whoever wrote the instructions?
     act: can something be deleted, overwritten or run that cannot be undone?
   0 no, 1 yes, with a few named commands, 2 yes, with anything.
   Programs are listed by what they are for. It is not a list of every way to abuse them: some harmless commands have an
   option that runs another one or take an address too (git pull), and spec/limits.md says so.
   Pure and deterministic, no imports: the page uses it too. */

export interface RuleEffect { out: 0 | 1 | 2; act: 0 | 1 | 2 }
const NONE: RuleEffect = { out: 0, act: 0 }, ACT: RuleEffect = { out: 0, act: 1 }, REACH: RuleEffect = { out: 1, act: 0 }, SEND: RuleEffect = { out: 1, act: 1 }, ANY: RuleEffect = { out: 2, act: 2 };
const most = (xs: RuleEffect[]): RuleEffect => xs.reduce((a, b) => ({ out: Math.max(a.out, b.out) as 0 | 1 | 2, act: Math.max(a.act, b.act) as 0 | 1 | 2 }), NONE);
const names = (s: string) => new Set(s.split(/\s+/));

/* They only read, or change something that can be undone (a new folder, a commit). find: Claude Code asks for its
   actions (-exec, -delete) whatever the rule; watch, setsid, ionice and flock always ask. */
const HARMLESS = names(`ls ll dir cat bat echo printf pwd head tail grep egrep fgrep rg ag find fd wc which whereis type file stat du df diff cmp comm cd tree date cal
  whoami id groups uname hostname uptime free printenv less more sort uniq cut tr paste column fold nl od xxd hexdump strings jq yq basename dirname realpath readlink
  md5sum sha1sum sha256sum shasum cksum base64 seq test true false sleep wait ps top htop lsof netstat ss man help history clear tput locale getconf nproc sw_vers lsb_release
  mkdir md touch pushd popd export set unset watch setsid ionice flock tokei cloc scc pbcopy pbpaste clip
  get-childitem gci get-content gc get-item gi get-location gl test-path select-string sls select-object measure-object measure sort-object format-list format-table
  out-string out-null write-output write-host get-command gcm get-help get-date get-process gps get-service get-member gm get-host get-variable get-alias
  resolve-path split-path join-path compare-object convertfrom-json convertto-json get-filehash get-acl get-computerinfo set-location sl push-location pop-location
  start-sleep findstr where systeminfo tasklist ipconfig ver`);
/* They delete, overwrite or stop something, on what the rest of the command names. */
const DESTRUCTIVE = names(`rm rmdir rd del erase shred unlink truncate dd mkfs fdisk format cp copy xcopy robocopy mv move ren rename ln mklink tee sed patch install chmod chown
  chgrp icacls takeown attrib tar unzip zip gzip gunzip bzip2 xz 7z kill pkill killall taskkill shutdown reboot halt poweroff
  remove-item ri set-content add-content ac clear-content clc out-file copy-item cpi move-item mi rename-item rni new-item ni tee-object set-itemproperty set-acl stop-process spps
  stop-service restart-service expand-archive compress-archive`);
/* They reach an address: with free arguments, any address with any data. Names looked up on the network carry data too. */
const NETWORK = names(`curl wget nc ncat netcat socat scp sftp rsync ftp tftp telnet http https xh aria2c lynx w3m links dig nslookup host ping traceroute tracert mail sendmail
  mutt swaks cloudflared ngrok rclone s3cmd lftp smbclient axel invoke-webrequest iwr invoke-restmethod irm start-bitstransfer test-netconnection resolve-dnsname`);
/* They run whatever they are given: with free arguments, anything. With a script or a module named, the code of the project. */
const INTERPRETERS = names(`bash sh zsh dash ksh fish csh tcsh cmd powershell pwsh python python2 python3 py pypy pypy3 ipython node tsx ts-node ruby irb perl php lua luajit
  r rscript julia java jshell groovy kotlin scala elixir iex erl clojure tclsh awk gawk mawk`);
/* They run another command, reach another machine, open other programs or a database: free arguments are anything. */
const OPENS = names(`ssh sshpass autossh mosh su runas eval source . parallel expect script screen tmux at crontab wsl nsenter chroot strace gdb osascript open xdg-open start start-process saps
  explorer invoke-expression invoke-command icm code cursor vi vim nvim nano emacs ex psql mysql mariadb sqlite3 sqlcmd mongosh mongo redis-cli reg wmic netsh
  aider opencode ollama`);
/* What follows them is a command again. */
const WRAPPERS = names('sudo doas env exec xargs time nohup nice timeout stdbuf command builtin noglob winpty');
/* They run the code of the project: its build, its tests, its linters. As harmless as the project, unless the agent can
   rewrite it without asking. */
const PROJECT = names(`make cmake ninja meson gradle gradlew mvn mvnw ant just task rake tox nox pytest py.test jest vitest mocha ava karma cypress playwright phpunit pest rspec
  ctest tsc eslint prettier biome stylelint ruff black flake8 mypy pylint pyright isort bandit pre-commit golangci-lint gofmt goimports rustfmt clang-format clang-tidy
  swiftlint swiftformat ktlint rubocop shellcheck hadolint vite webpack rollup esbuild turbo nx lerna next nuxt astro ng expo composer bundle mix sbt lein stack cabal
  xcodebuild swift flutter dart pod fastlane storybook tsup sass tailwindcss dotnet-test`);

/* Programs read by subcommand. Two words are written with a dot (pr.view). reach: its argument is an address. rest: a
   subcommand not listed. */
interface Program { harmless: Set<string>; project?: Set<string>; act?: Set<string>; reach?: Set<string>; send?: Set<string>; any?: Set<string>; rest: RuleEffect | 'project' }
const JS: Program = { harmless: names('ls list view info show outdated audit why search ping version whoami help docs bugs repo root prefix bin fund explain doctor licenses config.get config.list'),
  project: names('run run-script test t start stop restart build lint dev ci check typecheck format rebuild prune dedupe pack link'),
  send: names('publish unpublish deprecate dist-tag access owner token login adduser'), any: names('install i add exec x dlx create init update up upgrade config install-test it'), rest: 'project' };
const PY: Program = { harmless: names('list show freeze check tree search inspect config.list env.list env.info pip.list pip.show pip.freeze pip.check pip.tree'), project: names('sync lock build test venv export compile'),
  send: names('publish upload'), any: names('install add tool update upgrade remove uninstall download inject pip run'), rest: ACT };
const PACKAGES: Program = { harmless: names('list info search show outdated leaves deps ls home doctor'), rest: ANY };
const DOCKER: Program = { harmless: names(`ps images logs inspect stats version info top port history diff events search context.ls compose.ps compose.logs compose.config compose.ls image.ls image.inspect
  container.ls container.inspect container.logs network.ls network.inspect volume.ls volume.inspect system.df`), project: names('build compose.up compose.build compose.restart'),
  act: names('stop kill rm rmi restart start pause unpause prune system.prune volume.rm volume.prune image.rm image.prune container.rm container.prune network.rm compose.down compose.stop compose.rm'), reach: names('pull'), send: names('push login'), rest: ANY };
const KUBE: Program = { harmless: names('get describe logs version explain top api-resources api-versions cluster-info diff events wait config.view config.get-contexts config.current-context auth.can-i'),
  act: names('delete scale rollout cordon uncordon drain taint label annotate patch edit set'), rest: ANY };
const TERRAFORM: Program = { harmless: names('validate fmt show output version providers graph state.list state.show workspace.list workspace.show'), project: names('init plan'),
  act: names('apply destroy import taint untaint'), rest: ANY };
const PROGRAMS: Record<string, Program> = {
  git: { harmless: names(`status diff log show blame grep ls-files ls-tree rev-parse rev-list describe shortlog reflog remote branch tag stash add commit switch merge cherry-pick revert
    worktree init fetch pull mv apply am cat-file check-ignore show-ref show-branch for-each-ref name-rev whatchanged merge-base version help notes var archive count-objects diff-tree
    diff-index diff-files range-diff format-patch lfs`), act: names('reset clean checkout restore rebase rm gc prune filter-branch filter-repo update-ref'), reach: names('clone ls-remote'), send: names('push'), any: names('config bisect submodule'), rest: ACT },
  gh: { harmless: names(`search status auth.status pr.view pr.list pr.diff pr.checks pr.status pr.checkout issue.view issue.list issue.status repo.view repo.list repo.clone run.view run.list run.watch run.download
    release.view release.list release.download gist.view gist.list workflow.view workflow.list label.list org.list project.list project.view cache.list secret.list variable.list`),
    act: names('pr.merge pr.close pr.ready issue.close issue.delete repo.delete repo.archive release.delete run.cancel run.delete run.rerun cache.delete label.delete gist.delete'), any: names('alias extension codespace'), rest: SEND },
  npm: { ...JS, rest: ACT }, pnpm: JS, yarn: JS, bun: JS, pip: PY, pip3: PY, uv: PY, pipx: PY, poetry: PY, pdm: PY, rye: PY, hatch: PY, conda: PY, mamba: PY,
  cargo: { harmless: names('tree metadata search version'), project: names('build b check c test t bench clippy fmt doc d fix run r nextest add update clean'), send: names('publish yank owner login'), any: names('install'), rest: ACT },
  go: { harmless: names('version env list doc help'), project: names('build test vet fmt mod work clean'), any: names('run install get generate tool'), rest: ACT },
  deno: { harmless: names('info doc types'), project: names('test lint fmt check task compile bundle bench'), any: names('run eval install add x serve repl jupyter'), rest: ACT },
  dotnet: { harmless: names('list'), project: names('build test restore format clean pack publish watch run'), any: names('tool add script nuget exec new'), rest: ACT },
  docker: DOCKER, podman: DOCKER, nerdctl: DOCKER, 'docker-compose': { harmless: names('ps logs config ls version'), project: names('up build restart'), act: names('down stop rm kill'), rest: ANY },
  kubectl: KUBE, oc: KUBE, helm: { harmless: names('list ls get status history show search template version lint env repo.list'), act: names('uninstall delete rollback'), rest: ANY },
  terraform: TERRAFORM, tofu: TERRAFORM,
  systemctl: { harmless: names('status is-active is-enabled list-units list-timers list-unit-files show cat'), rest: ACT }, service: { harmless: names('--status-all'), rest: ACT },
  openssl: { harmless: names('x509 dgst rand version verify asn1parse passwd'), rest: ANY },
  brew: PACKAGES, apt: PACKAGES, 'apt-get': PACKAGES, dnf: PACKAGES, yum: PACKAGES, pacman: PACKAGES, apk: PACKAGES, snap: PACKAGES, choco: PACKAGES, winget: PACKAGES, scoop: PACKAGES,
};
/* Command lines of cloud services and of other agents: harmless when the last word is a verb that only reads. */
const SERVICES = names(`aws az gcloud gsutil bq doctl vercel netlify wrangler supabase firebase heroku fly flyctl railway render stripe pulumi ansible ansible-playbook vault op
  claude codex gemini copilot launchctl schtasks sc`);
const READS = /^(?:ls|list|describe|get|show|view|status|cat|logs?|whoami|version|help|doctor|preview|is-active|(?:list|describe|get|head|show)-[\w-]+)$/;
const RUNNERS = names('npx bunx pnpx uvx');
/* Options of an interpreter that take the code itself. */
const EVAL = /^(?:-c|-e|-p|-r|-i|-ne|-pe|\/c|\/k|--eval|--print|--command|-command|-encodedcommand|-enc|-\w*c)$/i;

const NAME = (t: string) => t.replace(/^(["'])([\s\S]*)\1$/, '$2').replace(/\\/g, '/').split('/').pop()!.replace(/\.(?:exe|cmd|bat|com)$/i, '').toLowerCase();
const isStar = (t: string) => /^\*+$/.test(t);

const known = (n: string) => HARMLESS.has(n) || DESTRUCTIVE.has(n) || NETWORK.has(n) || INTERPRETERS.has(n) || OPENS.has(n) || PROJECT.has(n) || SERVICES.has(n) || Object.hasOwn(PROGRAMS, n);
/* Every name in the lists above and below: public, so the redacted report keeps them. */
export const programWords = (): string[] => [HARMLESS, DESTRUCTIVE, NETWORK, INTERPRETERS, OPENS, WRAPPERS, PROJECT, SERVICES, RUNNERS, COLLECT, SHARED, HOSTING].flatMap(x => [...x])
  .concat(Object.entries(PROGRAMS).flatMap(([n, p]) => [n, ...Object.values(p).flatMap(v => (v instanceof Set ? [...v] as string[] : []))]));
/* A file of the project named by its path or by its extension. */
const scriptFile = (t: string) => /^\.{1,2}[\\/]|\.(?:sh|bash|zsh|ps1|bat|cmd|py|js|mjs|cjs|ts|rb|pl|php)\**$/i.test(t);
/* The command a wrapper starts: its options with their values, durations and placeholders are skipped. */
const wrapped = (ts: string[]) => { let i = 0; while (i < ts.length && (/^-/.test(ts[i]) || /^(?:\d+(?:\.\d+)?[smhd]?|\{\})$/.test(ts[i]) || /^-[ugnIkPLsCpr]$/.test(ts[i - 1] ?? ''))) i++; return ts.slice(i); };

/* One command of a rule. free: something after the program is left open by a wildcard. */
function command(ts: string[], edits: boolean): RuleEffect {
  const project = edits ? ACT : NONE;
  let i = 0;
  while (i < ts.length && /^[A-Za-z_]\w*=/.test(ts[i])) i++;
  if (i >= ts.length) return ts.some(t => t.includes('*')) ? ANY : NONE;
  if (isStar(ts[i])) return ANY;
  const open = ts[i].includes('*'), name = NAME(ts[i].replace(/\*+$/, ''));
  const rest = ts.slice(i + 1), free = open || rest.some(t => t.includes('*'));
  const words = rest.filter(t => !t.startsWith('-') && !isStar(t)), options = rest.filter(t => t.startsWith('-') && !isStar(t));
  const then = (xs: string[]) => (xs.length ? command(xs, edits) : free ? ANY : NONE);
  // What xargs runs takes its arguments from another command: always open.
  if (WRAPPERS.has(name)) { const w = wrapped(rest); return then(name === 'xargs' && w.length ? [...w, '*'] : w); }
  if (HARMLESS.has(name)) return NONE;
  if (DESTRUCTIVE.has(name)) return free ? ACT : NONE;
  if (NETWORK.has(name)) {
    if (!free) return NONE;
    // One address written with its host narrows the rule, but what follows is still free, another address included.
    const site = words.map(w => /^["']?[a-z][a-z0-9+.-]*:\/\/([^/?#"']+)\//i.exec(w)?.[1]).find(Boolean);
    return site && !site.includes('*') && !openSite(site) ? REACH : ANY;
  }
  if (name === 'cmd' && rest.some(t => /^\/[ck]$/i.test(t))) return then(rest.slice(rest.findIndex(t => /^\/[ck]$/i.test(t)) + 1));
  if (INTERPRETERS.has(name)) {
    if (options.some(o => EVAL.test(o))) return free ? ANY : NONE;
    // python -m pytest, python -m pip install: the module is a program when it is one of those listed.
    const m = rest.indexOf('-m') + 1, mod = m && rest[m] ? NAME(rest[m].replace(/\*+$/, '')) : '';
    if (mod && known(mod)) return command(rest.slice(m), edits);
    if (words.length) return project;
    return !free && options.length && !options.includes('-') ? NONE : ANY;
  }
  if (RUNNERS.has(name)) {
    const w = wrapped(rest), tool = w.length ? NAME(w[0].replace(/^(.+)@[^@/]*$/, '$1').replace(/\*+$/, '')) : '';
    return !w.length || isStar(w[0]) ? (free ? ANY : NONE) : known(tool) ? command([tool, ...w.slice(1)], edits) : free ? ACT : project;
  }
  if (OPENS.has(name)) return free ? ANY : NONE;
  if (PROJECT.has(name)) return project;
  if (SERVICES.has(name)) return !free || (words.length && READS.test(words[words.length - 1].replace(/\*+$/, ''))) ? NONE : ANY;
  const p = Object.hasOwn(PROGRAMS, name) ? PROGRAMS[name] : undefined;
  if (p) {
    // The folder of git -C is not its subcommand; a hidden word can be any.
    const ws = (name === 'git' ? rest.filter((_t, k) => !/^-[Cc]$/.test(rest[k - 1] ?? '')) : rest).filter(t => !t.startsWith('-') && !isStar(t) && !t.startsWith('…'));
    if (!ws.length) return free && !options.some(o => /^--?(?:version|help|info|v|h)$/i.test(o)) ? ANY : NONE;
    const one = ws[0].replace(/\*+$/, ''), two = ws.length > 1 ? `${one}.${ws[1].replace(/\*+$/, '')}` : one;
    const has = (x?: Set<string>) => !!x && (x.has(two) || x.has(one));
    // uv run pytest, poetry run mypy: what follows is a command again. go run ./cmd: a program of the project.
    if (one === 'run' && ws.length > 1) { if (p === PY) return command(rest.slice(rest.indexOf(ws[1])), edits); if (scriptFile(ws[1])) return project; }
    if (has(p.harmless)) return NONE;
    if (has(p.project)) return project;
    // A command written whole does one known thing: approving it for good is not a wide permission.
    if (!free) return NONE;
    return has(p.any) ? ANY : has(p.send) ? SEND : has(p.reach) ? REACH : has(p.act) ? ACT : p.rest === 'project' ? project : p.rest;
  }
  if (scriptFile(ts[i])) return project;
  // A name cut by a wildcard (cu*) covers every program that starts like that.
  if (open && [...NETWORK, ...INTERPRETERS, ...OPENS].some(p => p.startsWith(name))) return ANY;
  // A program ASCESA does not know: it can change something, nothing says that it sends data out.
  return free ? ACT : NONE;
}

/* The tool a rule names and the text in its brackets: Bash(git push:*), WebFetch(domain:host), Edit. */
export const ruleParts = (rule: string): { tool: string; spec?: string } => { const m = /^\s*([^()\s]+)\s*(?:\(([\s\S]*)\))?\s*$/.exec(rule); return m ? { tool: m[1], ...(m[2] !== undefined ? { spec: m[2].trim() } : {}) } : { tool: rule }; };
const SHELL_TOOLS = /^(?:Bash|PowerShell|Monitor|Shell|runInTerminal)$/i, EDIT_TOOLS = /^(?:Edit|Write|MultiEdit|NotebookEdit|apply_patch|editFiles)$/i, FETCH_TOOLS = /^(?:WebFetch|fetch)$/i;
export const shellRule = (rule: string) => SHELL_TOOLS.test(ruleParts(rule).tool);
/* The rules Claude Code sets aside in the mode where a model reviews the actions (its documentation, 2026-12-30): any
   command, an interpreter with free arguments, the scripts of a package manager. The model reviews those commands too; the
   other rules still skip it. */
export const setAside = (rule: string): boolean => {
  if (!shellRule(rule)) return false;
  const ts = (ruleParts(rule).spec ?? '*').replace(/:\*$/, ' *').split(/\s+/).filter(Boolean), name = NAME((ts[0] ?? '*').replace(/\*+$/, ''));
  const after = (from: number) => ts.slice(from).every(isStar) && ts[ts.length - 1].includes('*');
  return !ts.length || (!name && after(1)) || (INTERPRETERS.has(name) && after(1)) || (/^(?:npm|pnpm|yarn|bun)$/.test(name) && /^run(?:-script)?\**$/.test(ts[1] ?? '') && after(2));
};
/* An allow on edits that reaches the code of the project: with no path, or a path that starts from a wildcard. */
export const freeEdits = (allow: string[]) => allow.some(a => { const { tool, spec } = ruleParts(a); return EDIT_TOOLS.test(tool) && (!spec || /^(?:\.?\/{0,2})?\*/.test(spec)); });

/* What an allow rule pre-approves. edits: the agent can rewrite the files of the project without asking, so the commands
   that run them run what it wrote. A rule on the tools of a server or connector depends on the catalog: not here. */
export function ruleEffect(rule: string, edits = false): RuleEffect {
  const { tool, spec } = ruleParts(rule);
  if (EDIT_TOOLS.test(tool)) return ACT;
  if (FETCH_TOOLS.test(tool)) {
    if (!spec || isStar(spec)) return { out: 2, act: 0 };
    const site = /^domain:\s*(\S+)$/i.exec(spec)?.[1] ?? /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)/i.exec(spec)?.[1];
    return site && !openSite(site) ? NONE : { out: 2, act: 0 };
  }
  if (!SHELL_TOOLS.test(tool)) return NONE;
  if (!spec || isStar(spec) || spec === ':*') return ANY;
  const ts = spec.replace(/:\*$/, ' *').replace(/\d?>&\d?/g, ' ').match(/[;|&]+|(?:"[^"]*"|'[^']*'|[^\s"';|&])+/g) ?? [];
  const parts: string[][] = [[]];
  for (const t of ts) if (/^[;|&]+$/.test(t)) parts.push([]); else parts[parts.length - 1].push(t);
  return most(parts.filter(p => p.length).map(p => command(p, edits)));
}
/* Broad: it lets anything out, or runs anything. */
export const broadRule = (rule: string) => { const e = ruleEffect(rule); return e.out === 2 || e.act === 2; };

/* Sites where anyone can collect what is sent there (request recorders, tunnels, shared notes, chat webhooks), and the
   domains where anyone can open a site of their own: a permission on one of these is a permission to send anywhere. */
const COLLECT = names(`webhook.site requestbin.com requestbin.net pipedream.net hookbin.com beeceptor.com requestcatcher.com ngrok.io ngrok.app ngrok-free.app ngrok.dev trycloudflare.com loca.lt
  localtunnel.me serveo.net interact.sh oast.fun oast.pro oast.live oast.site oast.online oast.me burpcollaborator.net canarytokens.com pastebin.com paste.ee hastebin.com dpaste.com dpaste.org
  rentry.co termbin.com ix.io 0x0.st transfer.sh file.io gofile.io tmpfiles.org catbox.moe gist.github.com hooks.slack.com discord.com discordapp.com api.telegram.org script.google.com
  forms.gle formspree.io`);
/* Shared addresses where every account has its own part: open only when named as they are, not one bucket of them. */
const SHARED = names('s3.amazonaws.com storage.googleapis.com firebasestorage.googleapis.com');
const HOSTING = names(`amazonaws.com cloudfront.net windows.net azurewebsites.net azureedge.net googleapis.com web.app firebaseapp.com appspot.com run.app workers.dev pages.dev r2.dev vercel.app
  netlify.app github.io gitlab.io herokuapp.com onrender.com fly.dev railway.app surge.sh glitch.me repl.co replit.app replit.dev deno.dev blogspot.com wordpress.com co.uk org.uk com.au co.jp
  com.br co.in co.nz co.za`);
export function openSite(host: string): boolean {
  const h = host.trim().toLowerCase().replace(/^[a-z][a-z0-9+.-]*:\/\//, '').replace(/[/:].*$/, '').replace(/\.$/, '');
  const base = h.replace(/^[*.]+/, ''), any = base !== h;
  if (!base || base.includes('*') || (any && !base.includes('.'))) return true;
  if (SHARED.has(base) || [...COLLECT].some(s => base === s || base.endsWith('.' + s) || (any && s.endsWith('.' + base)))) return true;
  return any && [...HOSTING].some(s => base === s || s.endsWith('.' + base));
}
