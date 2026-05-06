# Context Engine MCP

A production-ready **Model Context Protocol (MCP)** server that gives AI assistants persistent memory by reading and writing context files stored in a GitHub repository, with [OpenRouter](https://openrouter.ai/) as a judgment layer to decide what's worth remembering.

## What It Does

| Tool | Purpose |
|---|---|
| `get_context` | Assembles and returns context markdown from GitHub, scoped to `me`, `agency`, `agency/{project}`, or `personal/{project}` |
| `save_context` | Sends a session summary to OpenRouter for evaluation. If the summary is worth saving, it appends a timestamped entry to the appropriate context file's **Decisions log** on GitHub |

### Context Graph Structure

The GitHub repo is expected to have this layout:

```
context/
  me.md               ← personal context (always included)
  agency.md            ← agency-level context
  projects/
    agency/
      cresults.md
      crochet-store.md
      dev-studio-site.md
    personal/
      chrome-extension.md
  archive/
    .gitkeep
```

Each markdown file uses frontmatter:

```yaml
---
scope: string
last_updated: YYYY-MM-DD
relevance: number (0.0–1.0)
tags: string[]
---
```

## Environment Variables

Create a `.env` file (see `.env.example`):

```env
GITHUB_TOKEN=ghp_...         # Fine-grained PAT with repo read/write
GITHUB_OWNER=your-username
GITHUB_REPO=your-context-repo
OPEN_ROUTER_API_KEY=sk-or-...        # OpenRouter API key
```

## Run Locally

```bash
# Install dependencies
npm install

# Run in dev mode (tsx, no build step)
npm run dev

# Or build and run
npm run build
npm start
```

## Connect to Claude Desktop

Add to your Claude Desktop config (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "context-engine": {
      "command": "node",
      "args": ["C:/absolute/path/to/context-engine-mcp/dist/index.js"],
      "env": {
        "GITHUB_TOKEN": "ghp_...",
        "GITHUB_OWNER": "your-username",
        "GITHUB_REPO": "your-context-repo",
        "OPEN_ROUTER_API_KEY": "sk-or-..."
      }
    }
  }
}
```

> **Tip:** Replace the path with the absolute path to your built `dist/index.js`. Run `npm run build` first.

## Connect to Claude Code

```bash
claude mcp add context-engine -- node /absolute/path/to/context-engine-mcp/dist/index.js
```

Or add to your `.claude/settings.json`:

```json
{
  "mcpServers": {
    "context-engine": {
      "command": "node",
      "args": ["/absolute/path/to/context-engine-mcp/dist/index.js"],
      "env": {
        "GITHUB_TOKEN": "ghp_...",
        "GITHUB_OWNER": "your-username",
        "GITHUB_REPO": "your-context-repo",
        "OPEN_ROUTER_API_KEY": "sk-or-..."
      }
    }
  }
}
```

## Deploy to Railway

1. Push this repo to GitHub
2. Create a new project on [Railway](https://railway.app)
3. Connect the GitHub repo
4. Add environment variables in Railway dashboard:
   - `GITHUB_TOKEN`
   - `GITHUB_OWNER`
   - `GITHUB_REPO`
   - `OPEN_ROUTER_API_KEY`
5. Railway will auto-detect `railway.toml` and deploy

The `railway.toml` is pre-configured:

```toml
[build]
builder = "nixpacks"

[deploy]
startCommand = "npm start"
restartPolicyType = "on_failure"
```

## Architecture

```
┌─────────────────────┐
│   Claude / AI       │
│   Assistant         │
└────────┬────────────┘
         │ MCP (stdio)
┌────────▼────────────┐
│  context-engine-mcp │
│  ┌───────────────┐  │
│  │  get_context   │──┼──► GitHub API (read .md files)
│  │  save_context  │──┼──► OpenRouter (judge) ──► GitHub API (write)
│  └───────────────┘  │
└─────────────────────┘
```

## License

MIT
