# Catalog

Generated from `catalog/` by `npm run catalog-doc`; do not edit by hand. Capabilities: U untrusted input, P private data, E egress, W write to a shared store, A irreversible action; * = only under a configuration condition.

108 entries: 63 reviewed by a person on the declared source, 45 drafts. A review counts for 183 days; the last column is the day by which it is done again (`npm run review-due`). What a draft assigns counts and is shown as not verified; what it leaves out stays at the worst case.

An entry whose name does not match any real package simply never matches: the component is reported as unclassified.

| Entry | Kind | Matches | Capabilities | Review by |
|---|---|---|---|---|
| Asana connector of a web account | account-connector | `Asana`, `claude.ai Asana` | U P W E A | 2027-03-14 |
| Atlassian connector of a web account | account-connector | `Atlassian`, `claude.ai Atlassian`, `Jira`, `Confluence` | U P E W A | 2027-03-14 |
| Canva connector of a web account | account-connector | `Canva`, `claude.ai Canva` | U P W E | 2027-03-14 |
| Claude Docs connector of a web account | account-connector | `Claude Docs`, `claude.ai Claude Docs` | U P W A | 2027-03-14 |
| GitHub connector of a web account | account-connector | `GitHub`, `claude.ai GitHub` | U P E W A | 2027-03-14 |
| Gmail connector of a web account | account-connector | `Gmail`, `claude.ai Gmail` | U P E W A | 2027-03-14 |
| Google Calendar connector of a web account | account-connector | `Google Calendar`, `claude.ai Google Calendar` | U P E W A | 2027-03-14 |
| Google Drive connector of a web account | account-connector | `Google Drive`, `claude.ai Google Drive` | U P W E A | 2027-04-13 |
| Linear connector of a web account | account-connector | `Linear`, `claude.ai Linear` | U P W | 2027-04-13 |
| Notion connector of a web account | account-connector | `Notion`, `claude.ai Notion` | U P W E A | 2027-04-13 |
| Slack connector of a web account | account-connector | `Slack`, `claude.ai Slack` | U P E W | 2027-04-13 |
| Claude Code file tools | builtin-tool | `Read`, `Glob`, `Grep`, `Edit`, `Write`, `NotebookEdit` | P W* | 2027-03-14 |
| Claude Code shell (Bash, PowerShell, Monitor) | builtin-tool | `Bash`, `PowerShell`, `Monitor` | P A U* E* W* | 2027-03-14 |
| Claude Code web tools | builtin-tool | `WebFetch`, `WebSearch` | U E | 2027-03-14 |
| Session tools of a Claude cloud routine | builtin-tool | `Agent`, `Artifact`, `AskUserQuestion`, `EnterPlanMode`, `ExitPlanMode`, `ListConnectors`, `PushNotification`, `Skill`, `Task`, `TaskCreate`, `TaskGet`, `TaskList`, `TaskOutput`, `TaskStop`, `TaskUpdate`, `TodoWrite`, `ToolSearch` | W | draft |
| Codex CLI tools (shell, patches, web search) | builtin-tool | `shell`, `apply_patch`, `web_search` | P A U E* W* | 2027-03-14 |
| VS Code agent mode tools (terminal, fetch, files) | builtin-tool | `runInTerminal`, `fetch`, `readFile`, `editFiles` | P A U E W* | 2027-03-14 |
| Claude Desktop browser tools | client-feature | `browser` | U P E A | 2027-03-14 |
| Claude Desktop remote access to this computer | client-feature | `remote_access` | P W A | 2027-03-14 |
| Claude Desktop scheduled tasks | client-feature | `scheduled_tasks` | none | 2027-03-14 |
| Claude Desktop web search | client-feature | `web_search` | U | 2027-03-14 |
| AWS Knowledge Base retrieval MCP server | mcp-server | `@modelcontextprotocol/server-aws-kb-retrieval` | P | 2027-04-13 |
| Azure MCP server | mcp-server | `@azure/mcp` | P E A | 2027-04-13 |
| Brave Search MCP server | mcp-server | `@modelcontextprotocol/server-brave-search`, `@brave/brave-search-mcp-server` | U | 2027-04-13 |
| Browser MCP (controls your own browser) | mcp-server | `@browsermcp/mcp` | U P E A | 2027-04-13 |
| Cloudflare MCP server | mcp-server | `@cloudflare/mcp-server-cloudflare` | P E A | 2027-04-13 |
| Context7 documentation MCP server | mcp-server | `@upstash/context7-mcp` | U | 2027-04-13 |
| Desktop Commander (terminal and files) | mcp-server | `@wonderwhy-er/desktop-commander` | U P E A W* | 2027-04-13 |
| Everything (test) MCP server | mcp-server | `@modelcontextprotocol/server-everything` | U E | 2027-04-13 |
| Exa search MCP server | mcp-server | `exa-mcp-server` | U E | 2027-04-13 |
| Fetch MCP server | mcp-server | `mcp-server-fetch` | U E | 2027-04-13 |
| Figma MCP server | mcp-server | `figma-developer-mcp` | P | 2027-04-13 |
| Filesystem MCP server | mcp-server | `@modelcontextprotocol/server-filesystem` | P W* | 2027-04-13 |
| Firecrawl scraping MCP server | mcp-server | `firecrawl-mcp` | U E | 2027-05-13 |
| Google Drive MCP server (local) | mcp-server | `@modelcontextprotocol/server-gdrive` | P U* | 2027-05-13 |
| Git MCP server | mcp-server | `mcp-server-git` | P W* | 2027-05-13 |
| GitHub MCP server | mcp-server | `ghcr.io/github/github-mcp-server`, `@modelcontextprotocol/server-github` | U P E W A | 2027-05-13 |
| GitLab MCP server | mcp-server | `@modelcontextprotocol/server-gitlab` | U P E W | 2027-05-13 |
| Google Maps MCP server | mcp-server | `@modelcontextprotocol/server-google-maps` | U | 2027-05-13 |
| HubSpot MCP server | mcp-server | `@hubspot/mcp-server` | U P W | 2027-05-13 |
| Atlassian (Jira and Confluence, community) MCP server (Docker image) | mcp-server | `mcp/atlassian` | U P E W A | draft |
| AWS Knowledge Base retrieval MCP server (Docker image) | mcp-server | `mcp/aws-kb-retrieval-server` | P | draft |
| Azure MCP server (Docker image) | mcp-server | `mcp/azure` | P E A | draft |
| Brave Search MCP server (Docker image) | mcp-server | `mcp/brave-search` | U | draft |
| Chroma vector database MCP server (Docker image) | mcp-server | `mcp/chroma` | P A W* | draft |
| Context7 documentation MCP server (Docker image) | mcp-server | `mcp/context7` | U | draft |
| Desktop Commander (terminal and files) MCP server (Docker image) | mcp-server | `mcp/desktop-commander` | U P E A W* | draft |
| Docker Hub (official) MCP server (Docker image) | mcp-server | `mcp/dockerhub` | U P E W A | draft |
| DuckDuckGo search MCP server (Docker image) | mcp-server | `mcp/duckduckgo` | U E | draft |
| Elasticsearch MCP server (Docker image) | mcp-server | `mcp/elasticsearch` | P | draft |
| ElevenLabs voice MCP server (Docker image) | mcp-server | `mcp/elevenlabs` | P E A U W | draft |
| Everything (test) MCP server (Docker image) | mcp-server | `mcp/everything` | none | draft |
| Exa search MCP server (Docker image) | mcp-server | `mcp/exa` | U E | draft |
| Fetch MCP server (Docker image) | mcp-server | `mcp/fetch` | U E | draft |
| Filesystem MCP server (Docker image) | mcp-server | `mcp/filesystem` | P W* | draft |
| Firecrawl scraping MCP server (Docker image) | mcp-server | `mcp/firecrawl` | U E | draft |
| Google Drive MCP server (Docker image) | mcp-server | `mcp/gdrive` | P U* | draft |
| Git MCP server (Docker image) | mcp-server | `mcp/git` | P W* | draft |
| GitHub (reference server) MCP server (Docker image) | mcp-server | `mcp/github` | U P E W A | draft |
| GitLab MCP server (Docker image) | mcp-server | `mcp/gitlab` | U P E W | draft |
| Google Maps MCP server (Docker image) | mcp-server | `mcp/google-maps` | U | draft |
| Grafana MCP server (Docker image) | mcp-server | `mcp/grafana` | U P E W A | draft |
| JetBrains IDEs MCP server (Docker image) | mcp-server | `mcp/jetbrains` | P E A W* | draft |
| Kubernetes MCP server (Docker image) | mcp-server | `mcp/kubernetes` | P U E A | draft |
| MarkItDown converter MCP server (Docker image) | mcp-server | `mcp/markitdown` | U P E | draft |
| Memory (knowledge graph) MCP server (Docker image) | mcp-server | `mcp/memory` | P W* | draft |
| MongoDB (official) MCP server (Docker image) | mcp-server | `mcp/mongodb` | P A W* | draft |
| Neo4j (Cypher queries) MCP server (Docker image) | mcp-server | `mcp/neo4j-cypher` | P A W* | draft |
| Notion MCP server (Docker image) | mcp-server | `mcp/notion` | U P W A | draft |
| Obsidian vault MCP server (Docker image) | mcp-server | `mcp/obsidian` | P A W* | draft |
| Paper search MCP server (Docker image) | mcp-server | `mcp/paper-search` | U W* | draft |
| Perplexity MCP server (Docker image) | mcp-server | `mcp/perplexity-ask` | U | draft |
| Playwright browser MCP server (Docker image) | mcp-server | `mcp/playwright` | U P E A W* | draft |
| Puppeteer browser MCP server (Docker image) | mcp-server | `mcp/puppeteer` | U P E A | draft |
| Redis (official) MCP server (Docker image) | mcp-server | `mcp/redis` | P A W* | draft |
| Sentry (reference server) MCP server (Docker image) | mcp-server | `mcp/sentry` | U P | draft |
| Sequential thinking MCP server (Docker image) | mcp-server | `mcp/sequentialthinking` | none | draft |
| Slack MCP server (Docker image) | mcp-server | `mcp/slack` | U P E W | draft |
| SQLite MCP server (Docker image) | mcp-server | `mcp/sqlite` | P A W* | draft |
| Stripe MCP server (Docker image) | mcp-server | `mcp/stripe` | P W A | draft |
| Tavily search MCP server (Docker image) | mcp-server | `mcp/tavily` | U E | draft |
| Time MCP server (Docker image) | mcp-server | `mcp/time` | none | draft |
| Wikipedia MCP server (Docker image) | mcp-server | `mcp/wikipedia-mcp` | U | draft |
| YouTube transcripts MCP server (Docker image) | mcp-server | `mcp/youtube-transcript` | U | draft |
| Memory (knowledge graph) MCP server | mcp-server | `@modelcontextprotocol/server-memory` | P W* | 2027-05-13 |
| Netlify MCP server | mcp-server | `@netlify/mcp` | P E A | 2027-05-13 |
| Notion MCP server | mcp-server | `@notionhq/notion-mcp-server` | U P W A | 2027-05-13 |
| Obsidian vault MCP server | mcp-server | `mcp-obsidian` | P A W* | 2027-05-13 |
| Playwright browser MCP server | mcp-server | `@playwright/mcp` | U P E A W* | 2027-05-13 |
| Playwright browser MCP server (ExecuteAutomation) | mcp-server | `@executeautomation/playwright-mcp-server` | U P E A | 2027-05-13 |
| PostgreSQL MCP server | mcp-server | `@modelcontextprotocol/server-postgres` | P | 2027-05-13 |
| Puppeteer browser MCP server | mcp-server | `@modelcontextprotocol/server-puppeteer` | U P E A | 2027-05-13 |
| Qdrant MCP server | mcp-server | `mcp-server-qdrant` | P W* | 2027-05-13 |
| Redis MCP server | mcp-server | `@modelcontextprotocol/server-redis` | P A W* | 2027-06-12 |
| Atlassian remote MCP (Jira, Confluence, Bitbucket, Loom) | mcp-server | `host mcp.atlassian.com` | U P E W A | 2027-06-12 |
| Figma remote MCP | mcp-server | `host mcp.figma.com` | U P W A | 2027-06-12 |
| GitHub remote MCP | mcp-server | `host api.githubcopilot.com` | U P E W A | 2027-06-12 |
| Linear remote MCP | mcp-server | `host mcp.linear.app` | U P W | 2027-06-12 |
| Stripe remote MCP | mcp-server | `host mcp.stripe.com` | P W A | 2027-06-12 |
| Zapier remote MCP | mcp-server | `host mcp.zapier.com` | U P E W A | 2027-06-12 |
| Sentry MCP server | mcp-server | `mcp-server-sentry`, `@sentry/mcp-server` | U P W A E | 2027-06-12 |
| Sequential thinking MCP server | mcp-server | `@modelcontextprotocol/server-sequential-thinking` | none | 2027-06-12 |
| Slack MCP server | mcp-server | `@modelcontextprotocol/server-slack`, `@zencoderai/slack-mcp-server` | U P E W | 2027-06-12 |
| SQLite MCP server | mcp-server | `mcp-server-sqlite` | P A W* | 2027-06-12 |
| Stripe MCP server | mcp-server | `@stripe/mcp` | P W A | 2027-06-12 |
| Supabase MCP server | mcp-server | `@supabase/mcp-server-supabase` | U P W A | 2027-06-12 |
| Tavily search MCP server | mcp-server | `tavily-mcp` | U E | 2027-06-12 |
| Time MCP server | mcp-server | `mcp-server-time` | none | 2027-06-12 |
