# Client census (12/11/2026, checked again on 29/12/2026)

Where each agent client keeps what ASCESA reads. **Read by ASCESA** = what the current collector reads (see Scope in the README). **Verified** = checked on a real Windows machine during the census; the other paths come from documentation and experience and must be checked before the collector relies on them.
Nothing here is read from the network; nothing is executed; values of env, headers and tokens are never kept. A folder of another computer (`\\server\share`) named in a file is recorded and never opened.

## What to read, for every client
| Item | Why (capability, rule) |
|---|---|
| MCP servers: name, transport (command/url), command basename, number of args, env and header **names**; since collector 0.12.0 the flag `read-only` when the server is started read-only (`--read-only`/`--readonly`, env `*_READ_ONLY` = 1/true/yes, header `X-MCP-Readonly: true`, URL ending in `/readonly` or `read_only=true`) — the value itself is only compared, never kept | tools of the agent; secrets reachable (R7) |
| How a server starts, since collector 0.14.0 | the package and its version, for R11, R16, R25. Read from npx, bunx, pnpm dlx, yarn dlx, npm exec, uvx, `uv tool run`, `uv run --with`, pipx, `python -m`, deno, a copy in `node_modules` or `site-packages` (with the version of its `package.json`), docker and podman images; also behind `cmd /c`, a shell with `-c`, `env` and programs that add variables (op, doppler, infisical, dotenv, aws-vault, direnv, mise). Any other start is marked `start_unread`: not evaluated, never taken as fine |
| Folders given to a server | the ones among its own arguments, alone or as `--option=/path`; of a container, the folders of the computer it mounts. The script that starts the server is not a folder it works on |
| Permissions: default mode, allow/deny/ask rules | human approval as compensating control; broad allows |
| Sandbox: enabled, filesystem and network rules | whether Bash is P/E; **a sandbox configured but disabled protects nothing** |
| Instruction files: user and project CLAUDE.md, AGENTS.md, rules | instruction stores (R6) |
| Skills, plugins, sub-agents, commands | supply chain; instruction stores |
| Traces of account connectors | egress and U invisible in local config (see below) |
| Remote access and folder grants | cloud agents reaching local folders |
| Browser tools, web search, scheduled tasks | U and E; autonomy |
| Git repositories in allowed folders and their remotes | stores shared with cloud agents |

## Clients
| Client | Read by ASCESA | Windows | macOS | Linux | Verified | Notes |
|---|---|---|---|---|---|---|
| Claude Code, user settings | yes | `~\.claude\settings.json`, `settings.local.json` | `~/.claude/settings.json` | same | yes (Windows) | `permissions` (defaultMode, allow, deny, ask), `sandbox` (enabled, filesystem, network), `env`, `hooks`, and since collector 0.11.0 the commands of `statusLine`, `apiKeyHelper`, `awsAuthRefresh`, `awsCredentialExport`, `otelHeadersHelper` (executable name, script and signals `download-run`, `network`; never the text) |
| Claude Code, state | yes (only the keys in Notes) | `~\.claude.json` | `~/.claude.json` | same | yes | contains account identifiers and caches: read **only** `projects[*].mcpServers` and `claudeAiMcpEverConnected`; never copy the file |
| Claude Code, instructions and extensions | yes | `~\.claude\CLAUDE.md`, `skills\`, `agents\`, `commands\`, `plugins\` | `~/.claude/...` | same | yes (skills, plugins found) | plus project `CLAUDE.md`, `.claude/settings.json`, `.mcp.json` in each project folder listed in `projects` |
| Claude Code, sessions | counts only (collector 0.13.0) | `~\.claude\projects\<project>\<session>.jsonl`, `history.jsonl`, `file-history\`, `paste-cache\` | `~/.claude/...` | same | yes | transcripts in plain text, deleted after `cleanupPeriodDays` (30 by default; `history.jsonl` is kept until deleted); writing them is off with `CLAUDE_CODE_SKIP_PROMPT_HISTORY`. Only the number of files, their total size, the retention with its file and key, and whether the folder is synced or in a repository: never opened |
| Claude Code, managed policy | yes | `C:\Program Files\ClaudeCode\managed-settings.json`, `managed-mcp.json` (the old `C:\ProgramData\ClaudeCode` path is no longer read by Claude Code) | `/Library/Application Support/ClaudeCode/` | `/etc/claude-code/` | absent here | overrides user settings: read first |
| Claude Desktop | yes | `%APPDATA%\Claude\claude_desktop_config.json`; Store build: `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\` (when present, the only one the app reads) | `~/Library/Application Support/Claude/claude_desktop_config.json` | not official | yes | `mcpServers`; `preferences` holds remote access (`remoteToolsDeviceName`), folder grants to sessions and routines (`remoteSessionFolderGrants`, `routineFolderGrants`), browser tools, web search, scheduled tasks |
| Claude Desktop extensions | yes | `%APPDATA%\Claude\Claude Extensions\` | `~/Library/Application Support/Claude/Claude Extensions/` | — | absent here | each extension has a manifest with its tools |
| VS Code | yes | `%APPDATA%\Code\User\settings.json` (`mcp`), `mcp.json` | `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | yes (settings; no mcp.json) | workspace `.vscode/mcp.json`; extensions in `~/.vscode/extensions` identify agent clients (Claude Code, Copilot, Cline, Continue…); approval: `chat.tools.global.autoApprove` (and the older `chat.tools.autoApprove`) = none, `chat.defaultConfiguration` `approvals = "assisted"` = a model decides what to ask (since collector 0.10.5), other levels logged; the agent sandbox settings are not read yet |
| Cline (VS Code) | recognised as a VS Code extension, not read | `%APPDATA%\Code\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json` | same under `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | absent here | |
| Cursor | MCP servers, instruction files | `~\.cursor\mcp.json` | `~/.cursor/mcp.json` | same | absent here | project `.cursor/mcp.json`; instructions of a project since collector 0.14.0: `.cursor/rules/`, `.cursorrules`, with `AGENTS.md` when one of these is there |
| Windsurf | MCP servers, instruction files | `~\.codeium\windsurf\mcp_config.json` | same | same | absent here | instructions since collector 0.14.0: `~/.codeium/windsurf/memories/global_rules.md`, `~/.devin/global_rules.md`, `~/.devin/rules/`; in a project `.windsurfrules`, `.windsurf/rules/`, `.devin/rules/` |
| Continue | recognised, not read | `~\.continue\config.yaml` (`config.json` older) | same | same | absent here | |
| Gemini CLI | MCP servers, instruction files | `~\.gemini\settings.json` | same | same | absent here | instructions since collector 0.14.0: `~/.gemini/GEMINI.md`, project `GEMINI.md` |
| Codex CLI | yes | `~\.codex\config.toml` | same | same | absent here | TOML, read since collector 0.6.0: `approval_policy` (`on-request`, `on-failure` and the `granular` table = no approval of each action, `never` = none; `untrusted`, retired in Codex 0.149, is logged and not assessed since collector 0.10.5), `sandbox_mode`, `[sandbox_workspace_write]` (`network_access`, `writable_roots`), `[projects."<path>"]`, `[mcp_servers.<name>]`, `web_search` (on by default since collector 0.10.4; off only when `"disabled"` or an older flag is false); profiles logged, not applied |
| Zed | no | `%APPDATA%\Zed\settings.json` | `~/.config/zed/settings.json` | same | absent here | `context_servers` |
| Goose | no | `%APPDATA%\Block\goose\config\config.yaml` | `~/.config/goose/config.yaml` | same | absent here | |
| LM Studio | MCP servers only | `~\.lmstudio\mcp.json` | same | same | absent here | |

## Facts checked on the official documentation (29/12/2026)
The rules of the engine and of the collector rest on these. When a page does not say something, the line says so and the collector takes the more open reading.

### Claude Code
Pages of `code.claude.com/docs/en`: permissions, permission-modes, auto-mode-config, sandboxing, sandbox-setup, settings, memory, sub-agents, skills, mcp, managed-mcp, tools-reference, env-vars.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| Mode when `permissions.defaultMode` is missing | `auto` from version 2.1.283, in the terminal and in the VS Code extension. Before, `auto` on some plans and `default` otherwise; `default` below 2.1.228 (2.1.233 on Windows). `default` when any settings file has `disableAutoMode: "disable"`. Desktop app: not stated | takes the mode of the installed version; when the version is not known, `auto` |
| `auto` | a separate model reviews the actions and blocks those it judges risky; no person is asked, except after repeated blocks or for an `ask` rule. Broad allow rules such as `Bash(*)` are dropped, narrow ones skip the review. It is not a guarantee | `filtered`: weaker than a person who confirms, stronger than nothing |
| `dontAsk` | refuses every action that would ask: only what is allowed beforehand runs | `listed` |
| `acceptEdits` | edits and mkdir, touch, rm, rmdir, mv, cp, sed inside the working folder run without asking | `accept-edits` |
| `auto` and `bypassPermissions` in a project file | they have no effect | ignored there, logged in the coverage |
| Which file wins | managed, command line, project local, project shared, user. Lists of rules are merged; `deny` before `ask` before `allow` | same order; the most open mode among the projects is the one of the platform |
| Shell rules | `Bash(ls:*)` = `Bash(ls *)`. The wrappers timeout, time, nice, nohup, stdbuf, command, builtin are removed before the comparison; npx, docker exec, devbox run are not. Exec wrappers (watch, setsid, ionice, flock) and `find` with `-exec` or `-delete` ask even when allowed. Rules that try to fix the arguments are called fragile | `src/engine/permissions.ts` |
| Monitor | same permission rules as Bash | a `deny` on Bash removes it too |
| WebFetch | asks for each site, except a built-in set of documentation sites; a bare `WebFetch` in `allow` fetches any address without asking | an `allow` for one site is not an `allow` for all |
| Sandbox | macOS, Linux, WSL2 only. It covers Bash, PowerShell and Monitor, not WebFetch, hooks or local MCP servers. Off by default. A command can leave it unless `allowUnsandboxedCommands` is false. A site that is not allowed asks a person, unless `network.strictAllowlist` is true or the mode is `bypassPermissions`, which connects. Commands in `excludedCommands` run outside | the network counts as limited only with `allowUnsandboxedCommands: false`, no excluded command that can send data, no site open to anyone, and `strictAllowlist` when nothing asks. `allowedDomains: ["*"]`: not stated, counted as open |
| Instructions | managed `CLAUDE.md`; `~/.claude/CLAUDE.md`, `~/.claude/rules/**/*.md`; in a project `CLAUDE.md`, `.claude/CLAUDE.md`, `CLAUDE.local.md`, `.claude/rules/**/*.md`; `AGENTS.md` when none of the project files exists, or imported with `@AGENTS.md` | read since collector 0.14.0 |
| Automatic memory | on by default: `~/.claude/projects/<project>/memory/MEMORY.md`, written by Claude and read at every session. Off with `autoMemoryEnabled: false` or `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` | an instruction store the agent writes itself |
| Sub-agents | no `tools` = all the tools; a name in `disallowedTools` removes the tool, with its brackets too; `permissionMode` counts unless the session is in bypass, acceptEdits or auto. `tools: ["*"]` and `Bash(git *)` in `tools`: not stated | the first as "all", the second as Bash |
| MCP and connectors | `mcp__server` and `mcp__server__*` name the whole server; every sign of the name that is not a letter, a digit, `-` or `_` is written `_`, so the name can hold `__` too. Connectors of the account are available unless `disableClaudeAiConnectors` is true, `ENABLE_CLAUDEAI_MCP_SERVERS` is false, or `disabledMcpServers` or `deniedMcpServers` names them | denied and disabled ones do not count |
| Folder | `CLAUDE_CONFIG_DIR` replaces `~/.claude`. Whether `~/.claude.json` moves: not stated | followed when the variable is set |

### Codex CLI
Pages of `learn.chatgpt.com/docs` (the old `developers.openai.com/codex` redirects there): agent-approvals-security, config-reference, rules, agents-md.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| No `approval_policy`, no `sandbox_mode` | in a folder under version control the `Auto` preset (workspace-write, on-request); elsewhere, or until the folder is trusted, read-only. No network by default | counts the more open of the two: workspace-write without network |
| `on-request` | in the sandbox it reads, edits and runs commands without asking; it asks to write elsewhere or to use the network | no approval of each action |
| Asking before every command | no setting does it; an untrusted project does | - |
| Native Windows | a sandbox exists (`mxc`, `elevated`, `unelevated`); what happens without `[windows] sandbox`: not stated | counted as running only when the key is there |
| Rules | `~/.codex/rules/*.rules`: a `prefix_rule` with decision `allow` runs the command outside the sandbox without asking; approvals given for good are written to `default.rules` | read since collector 0.14.0 |
| Instructions | `~/.codex/AGENTS.override.md`, otherwise `AGENTS.md`, then the same names in the folders of the project | read since collector 0.14.0 |
| Folder | `CODEX_HOME`, `~/.codex` by default | followed when the variable is set |

### Visual Studio Code
Page `code.visualstudio.com/docs/agents/approvals`.

| Topic | What the documentation says | What ASCESA does |
|---|---|---|
| Level when nothing is written | Manual: it asks for what no rule or saved approval covers; reading commands can run | `ask` |
| Assisted | a model decides which actions need a person: "The reviewer can make mistakes" | `filtered`, as `auto` of Claude Code |
| Allow all, `chat.tools.global.autoApprove` | skips the confirmations | `bypass` |
| `chat.tools.terminal.autoApprove`, `chat.tools.urls.autoApprove` | commands and addresses that run without asking | read as `allow` rules since collector 0.14.0 |

### Clients that changed name
Gemini CLI: its page says it is replaced by Antigravity CLI since 18/06/2026. The documentation of Windsurf now covers Devin Desktop (`~/.config/devin/`, `.devin/`), that of Cursor redirects to Grok Build. ASCESA still reads the old places; the census has to be redone.

## Findings that change the model
1. **Configured is not enabled.** A sandbox block with filesystem rules can sit in the settings with `enabled: false`: the rules then protect nothing and the network stays open. The collector must read the switch, and the report must say "configured but disabled" (an overclaim candidate).
2. **Deny rules on Bash by pattern are weak.** Rules such as `Bash(*Documents*)` stop the obvious command but not an equivalent one (wildcards, variables, another shell). They count as partial, never as a boundary; file deny rules on Read/Edit are stronger.
3. **Account connectors leave a local trace.** `~/.claude.json` lists the claude.ai connectors ever connected from that machine. It is not the current state, but it turns "invisible" into "seen, to confirm" for the questionnaire.
4. **Cloud agents can be granted local folders.** Claude Desktop keeps folder grants for remote sessions and for scheduled routines, keyed by session or routine id. A routine can be disabled in the cloud while its grant to a local folder is still there. The collector must list grants and, with the cloud plugin, join them to the routine.
5. **Browser and scheduled tasks live in the desktop app.** Browser tools (U and E at once), web search and scheduled tasks are switched on in preferences, not in an MCP list.

## Open
- Verify the macOS and Linux paths on real machines.
- Claude Desktop extensions: manifest format and where tools are declared.
- Project-level files: walk only the folders listed by the clients, never the whole disk.
