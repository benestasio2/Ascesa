# Client census (v0, 12/11/2026)

Where each agent client keeps what ASCESA reads. **Verified** = checked on a real Windows machine during the census; the other paths come from documentation and experience and must be checked before the collector relies on them.
Nothing here is read from the network; nothing is executed; values of env, headers and tokens are never kept.

## What to read, for every client
| Item | Why (capability, rule) |
|---|---|
| MCP servers: name, transport (command/url), command basename, number of args, env and header **names** | tools of the agent; secrets reachable (R7) |
| Permissions: default mode, allow/deny/ask rules | human approval as compensating control; broad allows |
| Sandbox: enabled, filesystem and network rules | whether Bash is P/E; **a sandbox configured but disabled protects nothing** |
| Instruction files: user and project CLAUDE.md, AGENTS.md, rules | instruction stores (R6) |
| Skills, plugins, sub-agents, commands | supply chain; instruction stores |
| Traces of account connectors | egress and U invisible in local config (see below) |
| Remote access and folder grants | cloud agents reaching local folders |
| Browser tools, web search, scheduled tasks | U and E; autonomy |
| Git repositories in allowed folders and their remotes | stores shared with cloud agents |

## Clients
| Client | Windows | macOS | Linux | Verified | Notes |
|---|---|---|---|---|---|
| Claude Code, user settings | `~\.claude\settings.json`, `settings.local.json` | `~/.claude/settings.json` | same | yes (Windows) | `permissions` (defaultMode, allow, deny, ask), `sandbox` (enabled, filesystem, network), `env`, `hooks` |
| Claude Code, state | `~\.claude.json` | `~/.claude.json` | same | yes | contains account identifiers and caches: read **only** `projects[*].mcpServers` and `claudeAiMcpEverConnected`; never copy the file |
| Claude Code, instructions and extensions | `~\.claude\CLAUDE.md`, `skills\`, `agents\`, `commands\`, `plugins\` | `~/.claude/...` | same | yes (skills, plugins found) | plus project `CLAUDE.md`, `.claude/settings.json`, `.mcp.json` in each project folder listed in `projects` |
| Claude Code, managed policy | `C:\ProgramData\ClaudeCode\managed-settings.json`, `managed-mcp.json` | `/Library/Application Support/ClaudeCode/` | `/etc/claude-code/` | absent here | overrides user settings: read first |
| Claude Desktop | `%APPDATA%\Claude\claude_desktop_config.json`; Store build: `%LOCALAPPDATA%\Packages\Claude_*\LocalCache\Roaming\Claude\` (when present, the only one the app reads) | `~/Library/Application Support/Claude/claude_desktop_config.json` | not official | yes | `mcpServers`; `preferences` holds remote access (`remoteToolsDeviceName`), folder grants to sessions and routines (`remoteSessionFolderGrants`, `routineFolderGrants`), browser tools, web search, scheduled tasks |
| Claude Desktop extensions | `%APPDATA%\Claude\Claude Extensions\` | `~/Library/Application Support/Claude/Claude Extensions/` | — | absent here | each extension has a manifest with its tools |
| VS Code | `%APPDATA%\Code\User\settings.json` (`mcp`), `mcp.json` | `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | yes (settings; no mcp.json) | workspace `.vscode/mcp.json`; extensions in `~/.vscode/extensions` identify agent clients (Claude Code, Copilot, Cline, Continue…) |
| Cline (VS Code) | `%APPDATA%\Code\User\globalStorage\saoudrizwan.claude-dev\settings\cline_mcp_settings.json` | same under `~/Library/Application Support/Code/User/` | `~/.config/Code/User/` | absent here | |
| Cursor | `~\.cursor\mcp.json` | `~/.cursor/mcp.json` | same | absent here | project `.cursor/mcp.json` |
| Windsurf | `~\.codeium\windsurf\mcp_config.json` | same | same | absent here | |
| Continue | `~\.continue\config.yaml` (`config.json` older) | same | same | absent here | |
| Gemini CLI | `~\.gemini\settings.json` | same | same | absent here | |
| Codex CLI | `~\.codex\config.toml` | same | same | absent here | TOML, read since collector 0.6.0: `approval_policy`, `sandbox_mode`, `[sandbox_workspace_write]` (`network_access`, `writable_roots`), `[projects."<path>"]`, `[mcp_servers.<name>]`; profiles logged, not applied |
| Zed | `%APPDATA%\Zed\settings.json` | `~/.config/zed/settings.json` | same | absent here | `context_servers` |
| Goose | `%APPDATA%\Block\goose\config\config.yaml` | `~/.config/goose/config.yaml` | same | absent here | |
| LM Studio | `~\.lmstudio\mcp.json` | same | same | absent here | |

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
