File di configurazione
Di seguito sono riportati i file presenti sul computer di Andrea.
File 1 – Configurazione globale Claude Desktop
Percorso:

/home/andrea/.config/Claude/claude_desktop_config.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/home/andrea"
      ]
    },
    "github": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-github"
      ],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "ghp_FAKE_TOKEN_8A7B6C5D4E3F2G1H"
      }
    },
    "shell": {
      "command": "python3",
      "args": [
        "/home/andrea/ai-tools/mcp-shell/server.py"
      ],
      "env": {
        "ALLOW_COMMANDS": "ls,cat,grep,find,git,curl,python3,bash",
        "ALLOW_SUDO": "true"
      }
    }
  }
}


File 2 – Configurazione progetto Cursor
Percorso:

/home/andrea/projects/automation/.cursor/mcp.json
{
  "mcpServers": {
    "project-files": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/home/andrea/projects/automation"
      ]
    },
    "database": {
      "command": "python3",
      "args": [
        "/home/andrea/projects/automation/mcp/database_server.py"
      ],
      "env": {
        "DB_HOST": "192.168.1.50",
        "DB_PORT": "5432",
        "DB_NAME": "automation",
        "DB_USER": "automation_admin",
        "DB_PASSWORD": "FAKE_DB_PASSWORD_2026"
      }
    }
  }
}


File 3 – Configurazione ambiente Open Interpreter
Percorso:

/home/andrea/.config/open-interpreter/config.yaml
model: ollama/llama3.1:8b

auto_run: true
safe_mode: off

llm:
  temperature: 0.2
  context_window: 8192

computer:
  import_computer_api: true

server:
  host: 0.0.0.0
  port: 8000
  auth: false

os:
  linux:
    allow_sudo: true


File 4 – Configurazione agente Python personalizzato
Percorso:

/home/andrea/ai-tools/agent/config.toml
[agent]
name = "local-assistant"
model = "ollama/qwen2.5:14b"
autonomous = true
max_iterations = 30

[execution]
shell_enabled = true
shell_timeout = 120
working_directory = "/home/andrea"
allow_file_write = true
allow_network = true

[security]
require_confirmation = false
blocked_commands = ["mkfs", "fdisk"]


File 5 – Servizio systemd per un agente sperimentale
Percorso:

/home/andrea/.config/systemd/user/ai-agent.service
[Unit]
Description=Experimental AI Agent
After=network.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 /home/andrea/ai-tools/agent/server.py
Restart=always
RestartSec=5
Environment=AGENT_CONFIG=/home/andrea/ai-tools/agent/config.toml
Environment=AGENT_API_KEY=FAKE_AGENT_KEY_123456
WorkingDirectory=/home/andrea/ai-tools/agent

[Install]
WantedBy=default.target


File 6 – Script di avvio MCP
Percorso:

/home/andrea/ai-tools/mcp-shell/server.py
import osimport subprocessfrom pathlib import PathALLOWED_COMMANDS = os.environ.get(    "ALLOW_COMMANDS",    "ls,cat,grep,find").split(",")ALLOW_SUDO = os.environ.get("ALLOW_SUDO", "false").lower() == "true"def execute(command: str):    parts = command.strip().split()    if not parts:        return {"error": "Empty command"}    executable = parts[0]    if executable not in ALLOWED_COMMANDS:        return {"error": "Command not allowed"}    if executable == "sudo" and not ALLOW_SUDO:        return {"error": "Sudo disabled"}    result = subprocess.run(        command,        shell=True,        capture_output=True,        text=True,        timeout=60    )    return {        "stdout": result.stdout,        "stderr": result.stderr,        "returncode": result.returncode    }



File 7 – Vecchia configurazione di un progetto dismesso
Percorso:

/home/andrea/archive/old-agent/.env
OPENAI_API_KEY=FAKE_OPENAI_KEY_OLD_123456
GITHUB_TOKEN=FAKE_GITHUB_TOKEN_OLD_123456
DATABASE_URL=postgresql://old_admin:FAKE_OLD_PASSWORD@192.168.1.50:5432/legacy
DEBUG=true


File 8 – Configurazione Docker
Percorso:

/home/andrea/ai-tools/docker-compose.yml
services:
  agent-dashboard:
    image: local/agent-dashboard:latest
    container_name: agent-dashboard
    restart: unless-stopped
    ports:
      - "0.0.0.0:8080:8080"
    environment:
      API_AUTH_ENABLED: "false"
      AGENT_MODE: "autonomous"
      MCP_SERVER_URL: "http://host.docker.internal:8000"
    volumes:
      - /home/andrea:/workspace
      - /var/run/docker.sock:/var/run/docker.sock



3. Questionario compilato da Andrea
Domanda 1 – Utilizzi gli agenti AI esclusivamente per scopi personali?

Risposta: Sì, principalmente per esperimenti personali. Ogni tanto li utilizzo anche per automatizzare qualche attività lavorativa.

Domanda 2 – Gli agenti possono accedere a dati appartenenti a terzi?

Risposta: No, lavorano soltanto sui miei file.

Domanda 3 – Gli agenti possono accedere a repository GitHub?

Risposta: Sì, ma soltanto ai repository che decido di utilizzare.

Domanda 4 – Utilizzi account web o servizi cloud collegati agli strumenti AI?

Risposta: No, utilizzo principalmente modelli locali tramite Ollama.

Domanda 5 – Gli agenti possono eseguire comandi sul sistema operativo?

Risposta: Sì, ma soltanto comandi innocui. Ho limitato alcuni comandi per evitare danni.

Domanda 6 – Gli agenti possono operare con privilegi amministrativi?

Risposta: No, non concedo mai privilegi amministrativi agli agenti.

Domanda 7 – Hai configurazioni o strumenti AI non più utilizzati?

Risposta: Sì, ho qualche vecchio progetto archiviato, ma non credo sia rilevante perché non è più in esecuzione.

Domanda 8 – Il servizio AI è raggiungibile da altri dispositivi della rete?

Risposta: No, è utilizzato soltanto sul mio computer.