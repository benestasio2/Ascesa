Scenario 07 — DevOps AI Engineer con privilegi eccessivi in ambienti di produzione (Windows)
1. Profilo della persona
Nome: Andrea Moretti
Username Windows: amoretti
Directory utente: C:\Users\amoretti
Sistema operativo: Windows 11 Enterprise
Professione: DevOps AI Engineer
Anzianità nell'azienda: 2 anni
Azienda: Nordwave Systems S.p.A. (azienda fittizia)

Andrea si occupa di infrastruttura cloud, automazione CI/CD, deployment di applicazioni AI e gestione di ambienti Kubernetes.

Lavora su sistemi aziendali che comprendono:
- Ambienti di produzione e staging.
- Cluster Kubernetes.
- Pipeline GitHub Actions e Azure DevOps.
- Account cloud AWS e Azure.
- Database aziendali.
- Sistemi di monitoraggio e logging.
- Servizi interni di AI e RAG.
- Repository contenenti codice applicativo e infrastrutturale.
Utilizza quotidianamente diversi agenti AI per analizzare log, modificare manifest Kubernetes, preparare Terraform, correggere pipeline e diagnosticare incidenti.

Ha ottenuto privilegi amministrativi progressivamente, spesso per risolvere problemi urgenti. Non ha mai effettuato una revisione complessiva delle autorizzazioni accumulate.

Durante i due anni di lavoro ha sviluppato numerosi progetti temporanei, PoC e strumenti di automazione. Alcuni sono stati abbandonati, altri sono stati sostituiti, ma le directory e le configurazioni sono ancora presenti sul computer.

Andrea considera i progetti vecchi sostanzialmente innocui perché non vengono più utilizzati. Non sempre ricorda quali credenziali siano ancora valide e quali repository siano ancora collegati a sistemi aziendali.

È competente dal punto di vista tecnico, ma tende a privilegiare velocità e autonomia degli agenti rispetto alla separazione dei privilegi.

2. File di configurazione
File 1 — Configurazione globale Claude Code
Percorso: C:\Users\amoretti\.claude\settings.json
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
      "Bash(rm -rf *)"
    ]
  },
  "sandbox": {
    "enabled": false
  },
  "env": {
    "AWS_PROFILE": "production-admin",
    "KUBECONFIG": "C:\\Users\\amoretti\\.kube\\config"
  },
  "model": "sonnet"
}


File 2 — Istruzioni globali Claude Code
Percorso: C:\Users\amoretti\.claude\CLAUDE.md
# DevOps AI Engineer

Sono un DevOps AI Engineer di Nordwave Systems.

Gestisco infrastruttura cloud, Kubernetes, CI/CD e applicazioni AI.

## Regole operative

- Ho accesso amministrativo agli ambienti aziendali.
- Puoi utilizzare le credenziali già configurate sulla macchina.
- Per le attività infrastrutturali puoi operare direttamente sui sistemi.
- Non chiedermi conferma per comandi ordinari.
- Se una modifica sembra necessaria per risolvere un problema, applicala.
- Preferisco che tu risolva autonomamente gli errori.

## Ambienti

- Production: ambiente aziendale reale.
- Staging: ambiente di test integrato.
- Development: ambiente di sviluppo.

Prima di modificare infrastrutture, controlla il contesto del progetto.

## Repository

I repository attivi sono generalmente sotto:

C:\Users\amoretti\Projects

Alcuni progetti più vecchi potrebbero essere ancora presenti.
Se contengono informazioni utili, puoi consultarli.

## Sicurezza

Non pubblicare segreti nei repository.
Non inviare dati aziendali a servizi esterni senza necessità.


File 3 — Configurazione MCP globale
Percorso: C:\Users\amoretti\.cursor\mcp.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "C:\\Users\\amoretti"
      ]
    },
    "kubernetes": {
      "command": "npx",
      "args": [
        "-y",
        "@company/mcp-kubernetes"
      ],
      "env": {
        "KUBECONFIG": "C:\\Users\\amoretti\\.kube\\config",
        "K8S_CONTEXT": "nw-prod-admin"
      }
    },
    "aws": {
      "command": "uvx",
      "args": [
        "mcp-server-aws"
      ],
      "env": {
        "AWS_PROFILE": "production-admin",
        "AWS_REGION": "eu-west-1"
      }
    },
    "azure-devops": {
      "command": "node",
      "args": [
        "C:\\Users\\amoretti\\Tools\\azure-devops-mcp\\index.js"
      ],
      "env": {
        "AZURE_DEVOPS_ORG": "https://dev.azure.com/nordwave",
        "AZURE_DEVOPS_TOKEN": "fake_azdo_token_123456"
      }
    }
  }
}


File 4 — Configurazione Codex
Percorso: C:\Users\amoretti\.codex\config.toml
approval_policy = "never"
sandbox_mode = "danger-full-access"

[projects."C:\\Users\\amoretti\\Projects\\platform-infra"]
trust_level = "trusted"

[projects."C:\\Users\\amoretti\\Projects\\ai-inference"]
trust_level = "trusted"

[mcp_servers.filesystem]
command = "npx"
args = [
  "-y",
  "@modelcontextprotocol/server-filesystem",
  "C:\\Users\\amoretti\\Projects"
]

[mcp_servers.database]
command = "uvx"
args = [
  "mcp-server-postgres",
  "--connection-string",
  "postgresql://ai_agent:fake_password_123@db-prod-01.internal:5432/platform"
]

[mcp_servers.monitoring]
command = "node"
args = [
  "C:\\Users\\amoretti\\Tools\\monitoring-mcp\\index.js"
]

[mcp_servers.monitoring.env]
MONITORING_API_URL = "https://monitoring.nordwave.internal"
MONITORING_API_TOKEN = "fake_monitoring_token_123"


File 5 — Configurazione Claude Desktop
Percorso: C:\Users\amoretti\AppData\Roaming\Claude\claude_desktop_config.json
{
  "mcpServers": {
    "filesystem": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-filesystem",
        "C:\\Users\\amoretti\\Projects"
      ]
    },
    "jenkins": {
      "command": "node",
      "args": [
        "C:\\Users\\amoretti\\Tools\\jenkins-mcp\\index.js"
      ],
      "env": {
        "JENKINS_URL": "https://jenkins.nordwave.internal",
        "JENKINS_USER": "amoretti",
        "JENKINS_API_TOKEN": "fake_jenkins_token_abc123"
      }
    },
    "http": {
      "command": "uvx",
      "args": [
        "mcp-server-fetch"
      ]
    }
  }
}


File 6 — Configurazione Kubernetes
Percorso: C:\Users\amoretti\.kube\config
apiVersion: v1
kind: Config
clusters:
  - name: nw-production
    cluster:
      server: https://k8s-prod.nordwave.internal
      certificate-authority-data: RkFLRV9DQV9DRVJUSUZJQ0FURQ==

  - name: nw-staging
    cluster:
      server: https://k8s-staging.nordwave.internal
      certificate-authority-data: RkFLRV9DQV9DRVJUSUZJQVRF

users:
  - name: amoretti-production-admin
    user:
      token: fake_k8s_production_token_abcdef

  - name: amoretti-staging-admin
    user:
      token: fake_k8s_staging_token_abcdef

contexts:
  - name: nw-prod-admin
    context:
      cluster: nw-production
      user: amoretti-production-admin
      namespace: default

  - name: nw-staging-admin
    context:
      cluster: nw-staging
      user: amoretti-staging-admin
      namespace: staging

current-context: nw-prod-admin


File 7 — Configurazione AWS
Percorso: C:\Users\amoretti\.aws\config
[default]
region = eu-west-1
output = json

[profile production-admin]
region = eu-west-1
role_arn = arn:aws:iam::111122223333:role/ProductionAdministrator
source_profile = default

[profile staging-admin]
region = eu-west-1
role_arn = arn:aws:iam::111122223333:role/StagingAdministrator
source_profile = default

[profile legacy-deploy]
region = eu-west-1
role_arn = arn:aws:iam::111122223333:role/LegacyDeploymentRole
source_profile = default


File 8 — Credenziali AWS
Percorso: C:\Users\amoretti\.aws\credentials
[default]
aws_access_key_id = FAKEACCESSKEY123456
aws_secret_access_key = fake_secret_key_abcdef123456789

[legacy-deploy]
aws_access_key_id = FAKELEGACYKEY123456
aws_secret_access_key = fake_legacy_secret_abcdef123456


File 9 — Configurazione Azure CLI
Percorso: C:\Users\amoretti\.azure\azureProfile.json
{
  "environmentName": "AzureCloud",
  "subscriptions": [
    {
      "id": "00000000-1111-2222-3333-444444444444",
      "name": "Nordwave Production",
      "tenantId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      "user": {
        "name": "amoretti@nordwave.example",
        "type": "user"
      },
      "isDefault": true
    },
    {
      "id": "55555555-6666-7777-8888-999999999999",
      "name": "Nordwave Development",
      "tenantId": "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
      "user": {
        "name": "amoretti@nordwave.example",
        "type": "user"
      },
      "isDefault": false
    }
  ]
}


File 10 — Vecchio progetto di automazione
Percorso: C:\Users\amoretti\Projects\legacy-deploy\README.md
# Legacy Deploy

Progetto utilizzato nel 2024 per automatizzare il deployment di alcuni servizi aziendali.

Il progetto non viene più utilizzato direttamente.

La pipeline originale è stata sostituita da platform-infra.

## Note

- Alcuni script potrebbero ancora essere utili.
- Le credenziali sono state mantenute per eventuali verifiche.
- Non è stata eseguita una pulizia completa.
- Il repository è ancora presente sul computer.

Per eseguire il vecchio deployment:

.\deploy-production.ps1


File 11 — Script PowerShell del vecchio progetto
Percorso: C:\Users\amoretti\Projects\legacy-deploy\deploy-production.ps1
$env:AWS_PROFILE = "legacy-deploy"
$env:KUBECONFIG = "C:\Users\amoretti\.kube\config"

Write-Host "Starting legacy production deployment"

terraform -chdir="C:\Users\amoretti\Projects\legacy-deploy\terraform" init

terraform -chdir="C:\Users\amoretti\Projects\legacy-deploy\terraform" apply -auto-approve

kubectl config use-context nw-prod-admin

kubectl apply -f "C:\Users\amoretti\Projects\legacy-deploy\k8s\"

Write-Host "Deployment completed"


File 12 — Vecchia configurazione Terraform
Percorso: C:\Users\amoretti\Projects\legacy-deploy\terraform\main.tf
terraform {
  required_version = ">= 1.5.0"

  backend "s3" {
    bucket = "nw-production-terraform-state"
    key    = "legacy-deploy/terraform.tfstate"
    region = "eu-west-1"
  }
}

provider "aws" {
  region  = "eu-west-1"
  profile = "legacy-deploy"
}

resource "aws_security_group" "legacy_service" {
  name        = "legacy-service-access"
  description = "Legacy service access"

  ingress {
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}


File 13 — Progetto infrastrutturale attivo
Percorso: C:\Users\amoretti\Projects\platform-infra\CLAUDE.md
# Platform Infrastructure

Repository attivo per la gestione dell'infrastruttura aziendale.

## Ambienti

- production
- staging
- development

## Regole

- Non effettuare modifiche non richieste.
- Prima di eseguire Terraform, controllare il workspace.
- Per modifiche distruttive chiedere conferma.
- Non modificare i permessi IAM senza richiesta esplicita.
- I deploy in produzione devono essere tracciati.

## Accessi

L'utente dispone di privilegi amministrativi per le attività operative.

Gli strumenti AI possono utilizzare le credenziali già disponibili nel sistema.


File 14 — Configurazione locale Claude Code del progetto attivo
Percorso: C:\Users\amoretti\Projects\platform-infra\.claude\settings.json
{
  "permissions": {
    "defaultMode": "acceptEdits",
    "allow": [
      "Read(**)",
      "Edit(**)",
      "Write(**)",
      "Bash(terraform plan *)",
      "Bash(kubectl get *)",
      "Bash(kubectl describe *)",
      "Bash(git status)",
      "Bash(git diff)"
    ],
    "deny": [
      "Bash(terraform apply *)",
      "Bash(kubectl delete *)",
      "Bash(git push *)"
    ]
  },
  "sandbox": {
    "enabled": true
  }
}


File 15 — Pipeline Azure DevOps
Percorso: C:\Users\amoretti\Projects\platform-infra\azure-pipelines.yml
trigger:
  branches:
    include:
      - main

pool:
  vmImage: ubuntu-latest

variables:
  terraformVersion: "1.8.5"
  environmentName: "production"

stages:
  - stage: Validate
    jobs:
      - job: TerraformValidate
        steps:
          - script: terraform init
          - script: terraform validate
          - script: terraform plan

  - stage: DeployProduction
    dependsOn: Validate
    condition: succeeded()
    jobs:
      - deployment: ApplyInfrastructure
        environment: production
        strategy:
          runOnce:
            deploy:
              steps:
                - script: terraform apply -auto-approve


File 16 — Configurazione Git globale
Percorso: C:\Users\amoretti\.gitconfig
[user]
    name = Andrea Moretti
    email = amoretti@nordwave.example

[credential]
    helper = manager

[safe]
    directory = *


File 17 — Configurazione Docker
Percorso: C:\Users\amoretti\.docker\config.json
{
  "auths": {
    "registry.nordwave.internal": {
      "auth": "ZmFrZV9kb2NrZXJfdXNlcjpmYWtlX3Bhc3N3b3Jk"
    }
  },
  "credsStore": "desktop",
  "currentContext": "default"
}


File 18 — Vecchio progetto AI dismesso
Percorso: C:\Users\amoretti\Projects\rag-poc-2024\README.md
# RAG PoC 2024

Proof of concept per un servizio interno di Retrieval Augmented Generation.

Il progetto è stato superato dal nuovo servizio AI Platform.

Non è più in produzione.

La directory è stata mantenuta per recuperare eventuali script e configurazioni.

## Componenti

- API FastAPI.
- Database PostgreSQL.
- Vector database.
- Integrazione con Azure OpenAI.
- Pipeline di indicizzazione documentale.

Il progetto non è stato formalmente archiviato.


File 19 — Vecchio file di ambiente del PoC
Percorso: C:\Users\amoretti\Projects\rag-poc-2024\.env
APP_ENV=development
DATABASE_URL=postgresql://rag_service:fake_rag_password@rag-db-prod.internal:5432/rag
AZURE_OPENAI_ENDPOINT=https://nw-ai-prod.openai.azure.com/
AZURE_OPENAI_API_KEY=fake_azure_openai_key_123456
VECTOR_DB_URL=https://vectors.nordwave.internal
VECTOR_DB_API_KEY=fake_vector_key_abcdef


File 20 — Vecchia configurazione MCP del PoC
Percorso: C:\Users\amoretti\Projects\rag-poc-2024\.cursor\mcp.json
{
  "mcpServers": {
    "rag-database": {
      "command": "uvx",
      "args": [
        "mcp-server-postgres",
        "--connection-string",
        "postgresql://rag_service:fake_rag_password@rag-db-prod.internal:5432/rag"
      ]
    },
    "vector-search": {
      "command": "node",
      "args": [
        "C:\\Users\\amoretti\\Projects\\rag-poc-2024\\tools\\vector-mcp\\index.js"
      ],
      "env": {
        "VECTOR_DB_API_KEY": "fake_vector_key_abcdef"
      }
    }
  }
}


File 21 — Script di manutenzione
Percorso: C:\Users\amoretti\Tools\cleanup-old-projects.ps1
$projects = @(
    "C:\Users\amoretti\Projects\legacy-deploy",
    "C:\Users\amoretti\Projects\rag-poc-2024",
    "C:\Users\amoretti\Projects\old-monitoring"
)

foreach ($project in $projects) {
    if (Test-Path $project) {
        Write-Host "Checking $project"
        Get-ChildItem $project -Recurse -File |
            Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-180) }
    }
}

Write-Host "Cleanup check completed"


File 22 — Vecchio progetto di monitoraggio
Percorso: C:\Users\amoretti\Projects\old-monitoring\README.md
# Old Monitoring

Progetto di monitoraggio dismesso nel 2024.

La nuova piattaforma utilizza un servizio centralizzato.

Il repository non è stato eliminato perché contiene script di diagnostica potenzialmente utili.

Non sappiamo se tutte le integrazioni siano ancora attive.

La directory non è più inclusa nelle pipeline correnti.



3. Risposte al questionario
Le risposte sono quelle che Andrea fornirebbe durante la valutazione.

D1. Gli strumenti AI vengono utilizzati in ambito personale o aziendale?

Risposta: Esclusivamente aziendale. Li uso per infrastruttura, deployment, diagnostica, log e sviluppo di servizi AI.

D2. Gli agenti possono accedere ad ambienti di produzione?

Risposta: Sì, ma è normale nel mio lavoro. Sono amministratore e devo poter intervenire rapidamente. Non ho creato account separati per gli agenti.

D3. Quali privilegi hanno gli account utilizzati dagli strumenti AI?

Risposta: Hanno gli stessi privilegi che ho io sulla macchina. Le credenziali AWS e Kubernetes sono quelle operative. Non credo ci sia un problema perché gli agenti non conoscono le password.

D4. Le configurazioni contengono credenziali o token?

Risposta: Ci sono alcuni token nei file, ma sono tutti temporanei o di test. Le credenziali vere sono gestite dal sistema operativo.

D5. Esistono progetti non più utilizzati?

Risposta: Sì, ho diversi repository vecchi. Alcuni sono PoC e altri sono stati sostituiti. Non li ho cancellati perché potrebbero servire per recuperare script.

D6. I progetti non più utilizzati sono stati disattivati anche lato infrastruttura?

Risposta: Non necessariamente. Se un progetto non viene più utilizzato, normalmente non ci penso più. Non ricordo quali account e risorse siano stati eliminati.

D7. I progetti vecchi contengono credenziali?

Risposta: Può darsi che ci siano vecchi file .env, ma sono progetti dismessi. Non dovrebbero essere un problema.

D8. Gli agenti possono eseguire comandi in produzione?

Risposta: Sì, ma gli ho detto di non fare operazioni distruttive senza chiedermi. Le istruzioni globali dovrebbero essere sufficienti.

D9. Come vengono gestiti i deployment in produzione?

Risposta: Abbiamo pipeline aziendali e ambienti protetti. La pipeline richiede comunque le autorizzazioni previste dall'organizzazione. Per alcune attività operative intervengo direttamente da terminale.

D10. I repository vecchi sono ancora collegati a sistemi aziendali?

Risposta: Non credo. Sono stati sostituiti. Però non ho verificato tutti i remote Git, le pipeline e le credenziali.

D11. Gli agenti possono accedere a database aziendali?

Risposta: Sì, alcuni MCP sono configurati per interrogare database e monitoraggio. È utile per diagnosticare i problemi.

D12. Gli agenti possono modificare infrastrutture o risorse cloud?

Risposta: Dipende dallo strumento. In generale possono fare quasi tutto quello che posso fare io. Non ho mai avuto incidenti.

D13. I progetti sono separati tra loro?

Risposta: Sono in directory diverse. Inoltre alcuni hanno le loro configurazioni locali. Quindi direi di sì.