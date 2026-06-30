# AI Database Architect

Describe your application in plain English → get an **ER diagram**, **production-ready schemas**
(PostgreSQL, MySQL, MariaDB, SQLite, MongoDB, Prisma, Drizzle, TypeORM, Mermaid), **migrations**,
and **version history** — with visual editing and an AI assistant.

This is **Stage 1: the full functional frontend.** It runs entirely on a built-in **offline engine**
(rule-based NL parser + deterministic generators), so the whole experience works with **no model,
no API key, no internet** required.

## Run

ES modules require HTTP (not `file://`):

```bash
cd db-architect
python3 -m http.server 8000
# open http://localhost:8000
```

## What works now

- **Prompt → schema → ER diagram.** Type a description (or click a sample chip) → tables, columns,
  relationships, and all export tabs are generated.
- **Multi-dialect export.** One tab per target with Copy / Download. Always synced to the diagram.
- **Visual editing.** Drag table headers to arrange; click a table to open the inspector and rename,
  retype, toggle PK/nullable/unique, add or delete columns/tables.
- **AI assistant / incremental edits.** “add coupons”, “add phone to users”, “each user has many
  orders”, plus questions like “which indexes am I missing?”
- **Safety warnings.** Deleting a referenced table shows which tables/foreign keys break first.
- **Migrations + versions.** Snapshot the schema; the Migration tab diffs current vs. last snapshot
  into up/down SQL + an impact report; the Versions tab rolls back.
- **Provider settings.** Choose the AI provider (offline / Ollama / Anthropic / OpenAI-compatible),
  base URL, model, and API key. Stored in your browser.

## AI providers

Default is **offline demo**. Open **⚙ Settings** to switch:

- **Ollama (local)** — default live provider. Run `ollama serve`, point at `http://localhost:11434`,
  pick a model (e.g. `llama3.1`). Ollama allows localhost browser origins.
- **Anthropic (Claude)** / **OpenAI-compatible** — paste your own key + model. Keys are stored in the
  browser for **local/personal use only**; production should proxy through a backend.

If a live provider fails or is unreachable, the app automatically falls back to the offline engine so
it never dead-ends.

## Architecture

Everything revolves around one canonical **Schema IR** (`js/state.js`). The AI only does
English ⇄ IR; deterministic generators (`js/generators/*`) turn the IR into diagrams, SQL, ORM
schemas, and migrations. The visual editor and the AI edit the *same* IR, which is why every view
stays in sync.

```
js/
  state.js              canonical IR, undo/redo, versions, persistence
  samples.js            curated demo schemas + example prompts
  ai/                   provider dispatch + offline engine + live adapters + prompts
  generators/           sql, nosql, orm, migrations + registry
  ui/                   canvas, tabs, chat, settings, warnings
  app.js                bootstrap / wiring
```

## Stage 2 (next)

Harden the live provider prompt contract for small models, then add Phase-2 features: reverse
engineering (upload `.sql` / Mongo dump → diagram), performance simulator, AI cross-DB conversion,
optimization suggestions, and more dialects (Oracle, SQL Server, Cassandra, DynamoDB, Redis, Neo4j,
Firebase). The generator registry + IR design leave clean seams for all of them.
