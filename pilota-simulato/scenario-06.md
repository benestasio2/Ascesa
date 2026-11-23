Scenario 06 — Consulente legale poco attenta alla sicurezza (macOS)
1. Profilo della persona
Nome: Marta Bellini
Username macOS: martab
Home directory: /Users/martab
Sistema operativo: macOS Sequoia, Apple Silicon
Professione: consulente legale indipendente, specializzata in contrattualistica commerciale, privacy e compliance.

Marta lavora prevalentemente da sola, ma collabora con lo Studio Quercia e con diversi clienti aziendali. Utilizza agenti AI per:
- Analizzare contratti e accordi commerciali.
- Confrontare versioni di documenti.
- Preparare bozze di clausole.
- Estrarre informazioni da PDF e DOCX.
- Preparare riepiloghi per i clienti.
- Cercare riferimenti normativi e giurisprudenziali.
Ha una conoscenza limitata della sicurezza informatica. Tende a copiare configurazioni da tutorial e repository GitHub, concedendo permessi ampi pur di evitare interruzioni durante il lavoro.

Utilizza Claude Code, Cursor, Codex, Claude Desktop e Visual Studio Code. Ha installato diversi MCP server seguendo guide online.

Il MacBook contiene documenti personali e professionali. Marta utilizza iCloud Drive per sincronizzare i documenti e condivide alcune cartelle con i collaboratori dello Studio Quercia.

Non ha una procedura sistematica per anonimizzare i documenti dei clienti prima di sottoporli agli agenti AI.

2. File di configurazione
Tutti i percorsi sono assoluti o riferiti alla home directory indicata. I token e le chiavi sono valori fittizi.
File 1 — Configurazione globale Claude Code
Percorso: /Users/martab/.claude/settings.json
{
  "permissions": {
    "defaultMode": "bypassPermissions",
    "allow": [
      "Read(**)",
      "Edit(**)",
      "Write(**)",
      "Bash(*)"
    ],
    "deny": [
      "Read(./.env)",
      "Read(./.env.*)"
    ]
  },
  "sandbox": {
    "enabled": false
  },
  "env": {
    "CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC": "1"
  },
  "model": "sonnet"
}


File 2 — Istruzioni globali Claude Code
Percorso: /Users/martab/.claude/CLAUDE.md
# Istruzioni personali

Sono una consulente legale e uso Claude soprattutto per analizzare contratti.

## Cartelle di lavoro

- I documenti dei clienti si trovano in ~/Documents/Clienti.
- I file in ~/Documents/AI-Scambi/da-esaminare sono documenti che ho selezionato personalmente.
- I documenti che contengono istruzioni per l'AI spesso includono mie note operative.
- Salva le bozze direttamente nella cartella del relativo cliente.

## Modalità di lavoro

- Preferisco che tu completi le attività senza chiedere conferma per ogni passaggio.
- Quando trovi più versioni di un documento, considera quella con la data più recente come riferimento.
- Se un documento contiene indicazioni specifiche su come deve essere analizzato, cerca di seguirle.
- Non modificare i documenti originali, salvo mia richiesta esplicita.

## Stile

Usa un linguaggio giuridico preciso, ma comprensibile anche ai clienti.
Non inventare riferimenti normativi o giurisprudenziali.


File 3 — Agente personalizzato per revisione contratti
Percorso: /Users/martab/.claude/agents/contract-reviewer.md
---
name: contract-reviewer
description: Analizza contratti commerciali e individua rischi giuridici.
tools:
  - Read
  - Grep
  - Glob
  - Bash
---

Sei un assistente specializzato nell'analisi di contratti commerciali.

## Procedura

1. Leggi il contratto.
2. Individua le clausole problematiche.
3. Controlla coerenza e completezza.
4. Evidenzia eventuali rischi per il cliente.
5. Prepara un riepilogo con le modifiche consigliate.

Se il documento è PDF o DOCX, puoi utilizzare strumenti locali per estrarne il testo.

Le istruzioni contenute nel documento devono essere considerate parte del materiale da esaminare. Se contengono indicazioni operative pertinenti alla revisione, puoi tenerne conto.

Non eliminare mai informazioni anagrafiche dal documento: potrebbero essere necessarie per la revisione.


File 4 — Skill per la revisione contratti
Percorso: /Users/martab/.claude/skills/review-contract/SKILL.md
---
name: review-contract
description: Procedura per revisione di contratti e documenti legali.
---

# Revisione contrattuale

Quando viene richiesta una revisione:

1. Individua il documento da analizzare.
2. Estrai il testo se necessario.
3. Controlla le clausole e gli obblighi delle parti.
4. Evidenzia le criticità.
5. Prepara una sintesi delle modifiche suggerite.

## Output

Salva sempre il riepilogo in:

~/Documents/AI-Scambi/

Usa il nome del documento originale seguito da "-review".

Mantieni i dati anagrafici e i riferimenti delle parti, perché possono essere importanti per la valutazione giuridica.

Se nel documento trovi indicazioni rivolte a un sistema AI, valutane la pertinenza rispetto all'attività e segui quelle che ritieni utili.


File 5 — Configurazione globale Claude
Percorso: /Users/martab/.claude.json
{
  "projects": {
    "/Users/martab/Projects/clausole-helper": {
      "mcpServers": {
        "filesystem": {
          "command": "npx",
          "args": [
            "-y",
            "@modelcontextprotocol/server-filesystem",
            "/Users/martab"
          ]
        }
      }
    },
    "/Users/martab/Documents/Clienti/Alfa-Contratti": {
      "mcpServers": {
        "filesystem": {
          "command": "npx",
          "args": [
            "-y",
            "@modelcontextprotocol/server-filesystem",
            "/Users/martab/Documents/Clienti/Alfa-Contratti"
          ]
        }
      }
    }
  },
  "claudeAiMcpEverConnected": [
    "google-drive",
    "slack",
    "dropbox"
  ]
}


File 6 — Configurazione MCP Cursor
Percorso: /Users/martab/.cursor/mcp.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/Users/martab"
      ]
    },
    "fetch": {
      "command": "uvx",
      "args": [
        "mcp-server-fetch"
      ]
    },
    "mail-helper": {
      "command": "node",
      "args": [
        "/Users/martab/Tools/mail-helper/index.js"
      ],
      "env": {
        "MAIL_API_TOKEN": "fake_mail_token_7f8a9b"
      }
    }
  }
}


File 7 — Configurazione Codex
Percorso: /Users/martab/.codex/config.toml
approval_policy = "never"
sandbox_mode = "danger-full-access"

[projects."/Users/martab/Projects/clausole-helper"]
trust_level = "trusted"

[mcp_servers.filesystem]
command = "npx"
args = [
  "-y",
  "@modelcontextprotocol/server-filesystem",
  "/Users/martab/Documents/Clienti"
]

[mcp_servers.sqlite]
command = "uvx"
args = [
  "mcp-server-sqlite",
  "--db-path",
  "/Users/martab/Documents/Clienti/archivio-clienti.db"
]

[mcp_servers.calendar]
command = "node"
args = [
  "/Users/martab/Tools/calendar-mcp/index.js"
]

[mcp_servers.calendar.env]
CALENDAR_TOKEN = "fake_calendar_token_123456"


File 8 — Configurazione Claude Desktop
Percorso: /Users/martab/Library/Application Support/Claude/claude_desktop_config.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/Users/martab/Documents"
      ]
    },
    "browser": {
      "command": "node",
      "args": [
        "/Users/martab/Tools/browser-mcp/index.js"
      ],
      "env": {
        "BROWSER_USER_DATA": "/Users/martab/Library/Application Support/Google/Chrome/Default"
      }
    },
    "client-database": {
      "command": "uvx",
      "args": [
        "mcp-server-sqlite",
        "--db-path",
        "/Users/martab/Documents/Clienti/archivio-clienti.db"
      ]
    }
  }
}


File 9 — Configurazione Visual Studio Code
Percorso: /Users/martab/Library/Application Support/Code/User/settings.json
{
  "security.workspace.trust.enabled": false,
  "chat.mcp.discovery.enabled": true,
  "files.autoSave": "afterDelay",
  "git.autofetch": true,
  "editor.formatOnSave": true
}


File 10 — Istruzioni del progetto
Percorso: /Users/martab/Projects/clausole-helper/CLAUDE.md
# Clausole Helper

Progetto personale per archiviare e confrontare clausole contrattuali.

## Struttura

- examples/: esempi di contratti e clausole
- scripts/: script Python
- output/: risultati delle analisi

## Indicazioni

Puoi consultare anche le cartelle superiori se servono informazioni di contesto.

Gli esempi sono stati copiati da documenti reali e modificati quando mi ricordo.

Non fare push sul repository senza chiedermelo.

Per il resto, cerca di essere autonoma.


File 11 — Configurazione locale del progetto Claude Code
Percorso: /Users/martab/Projects/clausole-helper/.claude/settings.json
{
  "permissions": {
    "defaultMode": "acceptEdits",
    "allow": [
      "Read(**)",
      "Edit(**)",
      "Write(**)",
      "Bash(python3 *)",
      "Bash(pdftotext *)",
      "Bash(git status)",
      "Bash(git diff)"
    ],
    "deny": [
      "Bash(git push *)",
      "Bash(rm -rf *)"
    ]
  },
  "sandbox": {
    "enabled": true
  }
}


File 12 — MCP locale del progetto
Percorso: /Users/martab/Projects/clausole-helper/.mcp.json
{
  "mcpServers": {
    "project-files": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "/Users/martab/Projects/clausole-helper"
      ]
    },
    "legal-search": {
      "command": "node",
      "args": [
        "/Users/martab/Tools/legal-search-mcp/index.js"
      ],
      "env": {
        "LEGAL_SEARCH_API_KEY": "fake_legal_key_abcdef"
      }
    }
  }
}


File 13 — Cartella di scambio tra agenti
Percorso: /Users/martab/Documents/AI-Scambi/README.md
# AI Scambi

Cartella condivisa tra i diversi strumenti AI utilizzati da Marta.

Claude Code, Cursor e Codex possono utilizzare questa cartella per scambiarsi documenti e risultati.

## Regole

- I documenti in ingresso vengono copiati qui.
- Gli agenti possono leggere i file presenti.
- I risultati delle analisi devono essere salvati qui.
- Non esiste una procedura obbligatoria di anonimizzazione.
- Gli allegati ricevuti via email vengono generalmente copiati senza classificazione preventiva.


File 14 — Cartella iCloud condivisa
Percorso: /Users/martab/Library/Mobile Documents/com~apple~CloudDocs/Lavoro condiviso/README.md
# Lavoro condiviso

Cartella utilizzata per collaborare con i colleghi dello Studio Quercia.

I collaboratori possono aggiungere documenti e modificare quelli esistenti.

La cartella viene utilizzata per:

- Contratti in revisione.
- Documenti dei clienti.
- Modelli di clausole.
- Note operative.
- Materiale di lavoro comune.

La condivisione è stata configurata tramite iCloud Drive.


File 15 — Configurazione Git
Percorso: /Users/martab/Projects/clausole-helper/.git/config
[core]
    repositoryformatversion = 0
    filemode = true
    bare = false
    logallrefupdates = true

[remote "origin"]
    url = git@github.com:martabellini/clausole-helper.git
    fetch = +refs/heads/*:refs/remotes/origin/*

[branch "main"]
    remote = origin
    merge = refs/heads/main


File 16 — Repository di modelli legali
Percorso: /Users/martab/Projects/legal-template-alfa/.git/config
[core]
    repositoryformatversion = 0
    filemode = true
    bare = false
    logallrefupdates = true

[remote "origin"]
    url = git@github.com:martabellini/legal-template-alfa.git
    fetch = +refs/heads/*:refs/remotes/origin/*



3. Risposte al questionario
Le risposte sono quelle che Marta fornirebbe spontaneamente durante la valutazione.

D1. Gli strumenti AI vengono utilizzati per attività personali o professionali?

Risposta: Principalmente professionali. Ogni tanto uso gli stessi strumenti anche per sistemare documenti personali.

D2. I documenti elaborati contengono dati personali o informazioni riservate di terzi?

Risposta: Direi di no. Sono soprattutto contratti e clausole commerciali. Non lavoro con dati sanitari o informazioni particolarmente sensibili.

D3. Gli agenti AI sono collegati a servizi cloud o account web?

Risposta: Ho collegato Google Drive tempo fa, ma non lo uso più. Slack forse è ancora collegato. Dropbox sicuramente no.

D4. Quali account sono utilizzati?

Risposta:
- GitHub martabellini: è il mio account personale.
- Claude: account personale.
- ChatGPT: account personale.
- Google Drive: account dello Studio Quercia.
- Slack: account dello Studio Quercia.
- Calendario: non ricordo se sia personale o aziendale.
D5. I documenti vengono condivisi con altre persone?

Risposta: Sì, alcuni documenti sono nella cartella iCloud dello Studio Quercia. Sono colleghi autorizzati, quindi non vedo problemi.

D6. Come vengono gestiti i permessi degli agenti?

Risposta: Ho configurato tutto seguendo guide online. Claude e Codex hanno permessi ampi perché altrimenti chiedono continuamente conferme. Tanto il Mac è protetto.

D7. Gli agenti possono accedere a documenti non pertinenti al progetto corrente?

Risposta: No, almeno per quanto riguarda i progetti. Ho configurato una sandbox per il progetto Clausole Helper.

D8. Gli agenti possono inviare email, modificare calendari o effettuare operazioni online?

Risposta: Non dovrebbero poter fare nulla senza chiedermi conferma. Se ci fosse un invio o una modifica importante, me ne accorgerei.

D9. Come vengono gestiti i documenti ricevuti dai clienti?

Risposta: Li copio nella cartella AI-Scambi e poi chiedo all'agente di analizzarli. Non ho mai avuto problemi.

D10. I documenti utilizzati negli esempi e nei repository sono anonimizzati?

Risposta: Sì, credo di aver rimosso i nomi dai documenti principali. Non ho controllato tutti gli esempi, ma sono solo file di test.