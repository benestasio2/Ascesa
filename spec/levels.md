# Reference levels

Known configurations, each with the level the report must give and why. Page generated from `spec/levels.yaml` with `npm run spec-doc`: do not edit it by hand. License CC BY-SA 4.0.

Each configuration is a home folder that holds only the files written in `spec/levels.yaml`. A test writes them, scans them and compares the level: the whole way from the file to the level (`src/conformance/levels.test.ts`). Nothing is declared about the data, so the impact is 2, or 3 with irreversible actions: data of other people, or credentials, raise it.

How to read them. A confirmation of each action, written or by default, gives **high**: it lowers the likelihood, but it holds only if whoever confirms reads what they approve. A rule that lets commands do anything, or data go to any address, or a mode that never asks, gives **critical**. Commands closed in the work folder without network give **medium** or less. With no risk found and part of the environment not seen the report says **not assessable**, not that there is no risk.

## Claude Code

| Configuration | Systems | Level | Why |
|---|---|---|---|
| Claude Code just installed, nothing written in the settings | Windows, macOS, Linux | **high** | It reads the web, sees the files and can send data out. In auto, the mode it starts with, a model reviews the actions: it helps, it is not a person. |
| Claude Code asks before each action (default) | Windows, macOS, Linux | **high** | The confirmation lowers the likelihood, but it holds only if whoever confirms reads what they approve. |
| Claude Code in plan mode | Windows | **high** | As default: a plan is approved, then the mode changes. |
| Claude Code refuses what is not allowed beforehand (dontAsk) | Windows | **high** | Nothing runs unless a person allowed it before: as default, not better. |
| Claude Code edits files without asking (acceptEdits) | Windows | **high** | Edits and rm in the work folder run without asking; what sends data out still asks. |
| Claude Code never asks (bypassPermissions) | Windows, macOS | **critical** | Nobody sees the actions, and data can go anywhere. |
| Claude Code asks, with narrow allow rules | Windows, macOS | **high** | Commands that read or run the tests of the project, and one site: the same level as asking for everything. |
| Claude Code asks, but any command is allowed | Windows, macOS | **critical** | The question is skipped for everything a command can do. |
| Claude Code asks, but python is allowed with any argument | Windows, macOS | **critical** | An interpreter runs any code: it is the same as allowing any command. |
| Claude Code asks, but npm install is allowed with any package | Windows | **critical** | A package runs its own code when it is installed. |
| Claude Code asks, but curl is allowed with any address | Windows, macOS | **critical** | Data can be sent to any address without asking. |
| Claude Code asks, but git push is allowed | Windows | **critical** | A push can publish what the agent read, also on another remote. |
| Claude Code asks, but WebFetch is allowed on every site | Windows | **critical** | The address itself carries data out, to any site. |
| Claude Code asks, but rm is allowed | Windows | **high** | It can delete without asking, but data still asks before leaving. |
| Claude Code asks, any command is allowed and also denied | Windows | **medium** | Deny wins over allow: no command runs. The web and the files stay. |
| Claude Code in the sandbox, with the network really limited | macOS, Linux | **medium** | The commands do not leave the work folder nor the listed site; WebFetch is outside the sandbox and asks. |
| Claude Code in the sandbox, without web tools | macOS, Linux | **none** | Nothing written by others comes in from the web, nothing goes out. |
| Claude Code in the sandbox, with every site allowed | macOS | **high** | The commands can send data to any site: the sandbox does not limit the network. |
| Claude Code in the sandbox, but commands can run outside it | macOS | **high** | Without allowUnsandboxedCommands = false a command can leave the sandbox. |
| Claude Code in the sandbox, with git left out of it | macOS | **high** | git outside the sandbox can push to any address. |
| Claude Code with the sandbox switched on, on native Windows | Windows | **high** | There the sandbox does not run, whatever the settings say. |
| Claude Code never asks, in a sandbox with the network limited | macOS | **high** | The commands are closed in, but WebFetch is outside the sandbox and sends data without asking. |
| Claude Code asks before each action, with a server nobody has described, allowed without asking | Windows, macOS | **high** | The same level as without it: what its own tools can do stays certain. What the server could add at worst is listed apart. |

## Codex CLI

| Configuration | Systems | Level | Why |
|---|---|---|---|
| Codex CLI just installed, nothing written on approval and sandbox | macOS, Linux | **medium** | It starts with commands closed in the work folder, without network: it can break the work, it cannot send it out. |
| Codex CLI, workspace-write without network | macOS, Linux | **medium** | The same as the defaults, written. |
| Codex CLI never asks, workspace-write without network | macOS | **medium** | It never asks, and what would leave the sandbox is refused. |
| Codex CLI only reads | macOS, Linux | **low** | To change a file or use the network it has to ask. |
| Codex CLI, workspace-write with network | macOS | **critical** | Commands run without asking and can send data anywhere. |
| Codex CLI without sandbox (danger-full-access) | Windows, macOS | **critical** | No question and no sandbox. |
| Codex CLI in the sandbox, with a rule that lets git push out | macOS | **critical** | The rule runs the push outside the sandbox without asking: what the agent read can be published. |
| Codex CLI in the sandbox, with a rule on commands that only read | macOS | **medium** | The same as without the rule. |
| Codex CLI on native Windows, no sandbox named | Windows | **critical** | Without the key [windows] sandbox nothing says that a sandbox runs: it is not counted. |
| Codex CLI on native Windows, with its sandbox | Windows | **medium** | As on the other systems. |

## VS Code

| Configuration | Systems | Level | Why |
|---|---|---|---|
| VS Code agent mode, nothing written on approvals | Windows, macOS, Linux | **high** | It asks before each action, like Claude Code in default. |
| VS Code agent mode, assisted approvals | Windows | **high** | A model decides which actions need a person. |
| VS Code agent mode, every tool approved | Windows, macOS | **critical** | Nobody sees the actions. |
| VS Code agent mode, commands that only read approved | Windows | **high** | The same as asking for everything. |
| VS Code agent mode, curl approved in the terminal | Windows | **critical** | Data can be sent to any address without asking. |

## Servers in a client that only starts them

| Configuration | Systems | Level | Why |
|---|---|---|---|
| Claude Desktop with a server on the files and one on the web | Windows, macOS | **high** | One server reads pages and can send data in the address, the other reads the files. |
| Claude Desktop with a server nobody has described | Windows | **low** | Nobody knows what it does: to find out. What it could do at worst is listed apart and does not set the level. |

## When no level can be given

| Configuration | Systems | Level | Why |
|---|---|---|---|
| No agent platform on the computer | Windows, macOS, Linux | **not assessable** | There is nothing to assess: it is not a good result. |
| Cursor alone, without servers | Windows, macOS | **not assessable** | Of Cursor only the MCP servers are read, not its own tools, the permissions and the sandbox. |
| Claude Desktop alone, without servers | Windows, macOS | **not assessable** | The connectors of the account (Gmail, Drive) are not in the files of the computer. |
| Codex with a configuration that cannot be read | Windows, macOS, Linux | **not assessable** | The file that says what it can do is there, and it is not understood. |
