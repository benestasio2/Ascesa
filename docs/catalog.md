# Catalog

Generated from `catalog/` by `npm run catalog-doc`; do not edit by hand. Capabilities: U untrusted input, P private data, E egress, W write to a shared store, A irreversible action; * = only under a configuration condition.

Package names come from documentation and experience: an entry whose name does not match any real package simply never matches (fail-closed, reported as unclassified).

| Entry | Kind | Matches | Capabilities |
|---|---|---|---|
| Asana connector of a web account | account-connector | `Asana`, `claude.ai Asana` | U P W |
| Atlassian connector of a web account | account-connector | `Atlassian`, `claude.ai Atlassian`, `Jira`, `Confluence` | U P W |
| Canva connector of a web account | account-connector | `Canva`, `claude.ai Canva` | P W |
| Claude Docs connector of a web account | account-connector | `Claude Docs`, `claude.ai Claude Docs` | P W |
| GitHub connector of a web account | account-connector | `GitHub`, `claude.ai GitHub` | U P |
| Gmail connector of a web account | account-connector | `Gmail`, `claude.ai Gmail` | U P E W A |
| Google Calendar connector of a web account | account-connector | `Google Calendar`, `claude.ai Google Calendar` | U P |
| Google Drive connector of a web account | account-connector | `Google Drive`, `claude.ai Google Drive` | P W E A U* |
| Linear connector of a web account | account-connector | `Linear`, `claude.ai Linear` | U P W |
| Notion connector of a web account | account-connector | `Notion`, `claude.ai Notion` | U P W |
| Slack connector of a web account | account-connector | `Slack`, `claude.ai Slack` | U P E |
| Claude Code file tools | builtin-tool | `Read`, `Glob`, `Grep`, `Edit`, `Write`, `NotebookEdit` | P W* |
| Claude Code shell (Bash, PowerShell) | builtin-tool | `Bash`, `PowerShell` | P A U* E* W* |
| Claude Code web tools | builtin-tool | `WebFetch`, `WebSearch` | U E |
| Codex CLI tools (shell, patches, web search) | builtin-tool | `shell`, `apply_patch`, `web_search` | P A U U* E* W* |
| VS Code agent mode tools (terminal, fetch, files) | builtin-tool | `runInTerminal`, `fetch`, `readFile`, `editFiles` | P A U E W* |
| Claude Desktop browser tools | client-feature | `browser` | U P E A |
| Claude Desktop remote access to this computer | client-feature | `remote_access` | P W |
| Claude Desktop scheduled tasks | client-feature | `scheduled_tasks` | none |
| Claude Desktop web search | client-feature | `web_search` | U |
| AWS Knowledge Base retrieval MCP server | mcp-server | `@modelcontextprotocol/server-aws-kb-retrieval` | P |
| Azure MCP server | mcp-server | `@azure/mcp` | P A |
| Brave Search MCP server | mcp-server | `@modelcontextprotocol/server-brave-search`, `@brave/brave-search-mcp-server` | U |
| Browser MCP (controls your own browser) | mcp-server | `@browsermcp/mcp` | U P E A |
| Cloudflare MCP server | mcp-server | `@cloudflare/mcp-server-cloudflare` | P E A |
| Context7 documentation MCP server | mcp-server | `@upstash/context7-mcp` | U |
| Desktop Commander (terminal and files) | mcp-server | `@wonderwhy-er/desktop-commander` | U P E A W* |
| Everything (test) MCP server | mcp-server | `@modelcontextprotocol/server-everything` | none |
| Exa search MCP server | mcp-server | `exa-mcp-server` | U |
| Fetch MCP server | mcp-server | `mcp-server-fetch` | U E |
| Figma MCP server | mcp-server | `figma-developer-mcp` | P |
| Filesystem MCP server | mcp-server | `@modelcontextprotocol/server-filesystem` | P W* |
| Firecrawl scraping MCP server | mcp-server | `firecrawl-mcp` | U E |
| Google Drive MCP server (local) | mcp-server | `@modelcontextprotocol/server-gdrive` | P U* |
| Git MCP server | mcp-server | `mcp-server-git` | P A W* |
| GitHub MCP server | mcp-server | `ghcr.io/github/github-mcp-server`, `@modelcontextprotocol/server-github` | U P E W A |
| GitLab MCP server | mcp-server | `@modelcontextprotocol/server-gitlab` | U P E W |
| Google Maps MCP server | mcp-server | `@modelcontextprotocol/server-google-maps` | U |
| HubSpot MCP server | mcp-server | `@hubspot/mcp-server` | U P W |
| Memory (knowledge graph) MCP server | mcp-server | `@modelcontextprotocol/server-memory` | P W* |
| Netlify MCP server | mcp-server | `@netlify/mcp` | P E A |
| Notion MCP server | mcp-server | `@notionhq/notion-mcp-server` | U P W A |
| Obsidian vault MCP server | mcp-server | `mcp-obsidian` | P W* |
| Playwright browser MCP server | mcp-server | `@playwright/mcp`, `@executeautomation/playwright-mcp-server` | U P E A |
| PostgreSQL MCP server | mcp-server | `@modelcontextprotocol/server-postgres` | P |
| Puppeteer browser MCP server | mcp-server | `@modelcontextprotocol/server-puppeteer` | U P E A |
| Qdrant MCP server | mcp-server | `mcp-server-qdrant` | P W* |
| Redis MCP server | mcp-server | `@modelcontextprotocol/server-redis` | P A W* |
| Atlassian remote MCP (Jira, Confluence) | mcp-server | `host mcp.atlassian.com` | U P W |
| Figma remote MCP | mcp-server | `host mcp.figma.com` | P |
| GitHub remote MCP | mcp-server | `host api.githubcopilot.com` | U P E W A |
| Linear remote MCP | mcp-server | `host mcp.linear.app` | U P W |
| Zapier remote MCP | mcp-server | `host mcp.zapier.com` | U P E W A |
| Sentry MCP server | mcp-server | `mcp-server-sentry`, `@sentry/mcp-server` | U P |
| Sequential thinking MCP server | mcp-server | `@modelcontextprotocol/server-sequential-thinking` | none |
| Slack MCP server | mcp-server | `@modelcontextprotocol/server-slack`, `@zencoderai/slack-mcp-server` | U P E W |
| SQLite MCP server | mcp-server | `mcp-server-sqlite` | P A W* |
| Stripe MCP server | mcp-server | `@stripe/mcp` | P W A |
| Supabase MCP server | mcp-server | `@supabase/mcp-server-supabase` | P W A |
| Tavily search MCP server | mcp-server | `tavily-mcp` | U |
| Time MCP server | mcp-server | `mcp-server-time` | none |
