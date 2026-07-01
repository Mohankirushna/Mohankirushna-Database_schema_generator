# ⌘ AI Database Architect

[![Node Version](https://img.shields.io/badge/node-%3E%3D22.5.0-blue.svg)](https://nodejs.org/)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Tests Status](https://img.shields.io/badge/tests-passing-brightgreen.svg)](tests/)

An intelligent, full-stack database schema designer, visualizer, and generator. Describe your application idea in plain English, and instantly get a beautifully arranged **Entity-Relationship (ER) Diagram**, **production-ready database schemas** (across 13 SQL, NoSQL, and ORM formats), incremental **database migrations** (UP/DOWN SQL + impact reports), and a real-time **schema linter**.

The system features a hybrid, resilient architecture: it classifies and constructs schemas instantly using an offline semantic classifier for known domains, while proxying to local LLMs (via Ollama) or cloud LLMs (Anthropic, OpenAI) for complex, custom prompts—ensuring the application never dead-ends.

---

## 🚀 Key Features

*   **Hybrid NLP Pipeline & Domain Classifier:**
    *   **Instant Domain Mapping:** An offline semantic classifier mapped against 14 domain definitions (Education, Healthcare, Library, Restaurant, Hotel, E-commerce, Blog, SaaS, Project Management, Banking, Fitness, Real Estate, Events, HR) generates detailed schemas instantly without waiting for an LLM.
    *   **LLM Enhancement:** Prompts describing novel domains are automatically dispatched to local models (e.g. `llama3.2:3b`) or cloud providers (Anthropic Claude, OpenAI GPT) to generate rich, customized schema topologies.
    *   **Fallback Resilience:** If connection to a live LLM fails or is rate-limited, the system seamlessly falls back to the semantic parser to deliver a robust schema.
*   **Direction-Aware Relationship Inference:**
    *   Intelligent rules automatically resolve foreign key relationships by analyzing naming conventions, singular/plural matches, and container-lookup dependencies (e.g., `school_id` in a `students` table maps to `schools.id`). Novel/custom AI-generated tables are linked to main entities automatically so no node is left floating.
*   **Visual ER Canvas:**
    *   Interactive database diagram visualization utilizing draggable tables and real-time SVG relation lines mapping foreign key constraints.
    *   An inspector panel for fine-grained manual overrides (table/column renames, data types, PK toggles, nullability, unique flags, and column additions/deletions).
*   **13 Production Export Generators:**
    *   Generates and exports synced database code across 13 tabs:
        *   **SQL Dialects:** PostgreSQL, MySQL, MariaDB, SQLite.
        *   **NoSQL Dialects:** MongoDB (validation using `$jsonSchema`).
        *   **ORMs:** Prisma (`schema.prisma`), Drizzle ORM (`schema.ts`), TypeORM (`entities.ts`).
        *   **API & Docs:** GraphQL schemas, OpenAPI specification (YAML), REST API Docs (markdown).
        *   **Data & Design:** Seed Data (ordered by dependency checks), Mermaid ER diagrams (`diagram.mmd`).
*   **SQL DDL Reverse-Engineering:**
    *   Drag and drop or upload a `.sql` DDL file (up to 2MB). The system parses `CREATE TABLE` commands and foreign keys to reconstruct the canonical IR and visual ER canvas.
*   **Real-time Schema Linter:**
    *   Proactively detects database anti-patterns and issues:
        *   **Errors:** Missing primary keys, reserved SQL keywords as table/column names, duplicate column definitions, nullable primary keys, and broken foreign key references.
        *   **Warnings:** Unindexed foreign keys, excessive table column width (> 30 columns), plaintext-like password storage (`password`), and un-auto-incremented/default-less UUID PKs.
        *   **Infos:** Missing audit columns (`created_at`) and recommendations for indexing frequently-filtered fields (`slug`, `username`, `email`).
*   **Migration Engine & Version Snapshots:**
    *   Snapshot schema states to compile a version timeline.
    *   The engine diffs the current state against previous snapshots to auto-generate incremental `UP` and `DOWN` migration SQL files alongside a structural impact report.
*   **Project Management Persistence:**
    *   A local workspace storage using Node's native SQLite driver (`node:sqlite`) to save, update, and manage multiple schema design projects directly on the server.
*   **Performance Simulator:**
    *   Interactive tool to model database read/write throughput, query speeds, and index performance under simulated workload conditions.

---

## 🛠️ Architecture

Everything revolves around a canonical **Schema IR (Intermediate Representation)** stored in `js/state.js`. The visual inspector, linter, reverse-engineering parser, and AI assistant edit this singular JSON IR. The output generators read the IR and emit code in real-time, guaranteeing that the visual diagram and all 13 export outputs remain perfectly synchronized.

```
├── css/
│   └── styles.css              # Custom styling UI (glassmorphism details, CSS variables)
├── data/
│   └── db-architect.sqlite     # SQLite persistence database (created automatically)
├── js/
│   ├── app.js                  # Frontend bootstrapping and event registration
│   ├── state.js                # Core IR state manager, history stack (Undo/Redo), & versioning
│   ├── samples.js              # Curated fallback/example domain prompts and templates
│   ├── generators/             # 13 dialect generators
│   │   ├── index.js            # Generator registry and exporter
│   │   ├── sql.js              # PostgreSQL, MySQL, MariaDB, SQLite outputs
│   │   ├── nosql.js            # MongoDB collections & $jsonSchema validations
│   │   ├── orm.js              # Prisma, Drizzle, TypeORM, Mermaid formats
│   │   ├── extra.js            # GraphQL, OpenAPI, Seed Data, REST Docs outputs
│   │   └── migrations.js       # UP/DOWN migration SQL script diff compiler
│   └── ui/                     # UI components & sidebars
│       ├── canvas.js           # SVG relationship connectors & draggable table cards
│       ├── chat.js             # AI Assistant prompt handler
│       ├── linter.js           # Real-time warning/error alert sidebar panel
│       ├── projects.js         # Saved project workspace loading/updating
│       ├── settings.js         # Provider credentials panel (Ollama, OpenAI, Anthropic)
│       ├── simulator.js        # Workload & index performance simulator UI
│       ├── tabs.js             # Export tab navigation & syntax highlighting
│       ├── upload.js           # SQL reverse-engineering file uploader
│       └── warnings.js         # Cascade warnings dialog when deleting tables/FKs
├── server/
│   ├── index.js                # Express app entrypoint & API rate limiters
│   ├── db.js                   # Node-native SQLite database configuration (DatabaseSync)
│   ├── domains.js              # Keywords, tables & relationship mappings for 14 domains
│   ├── prompts.js              # LLM system/edit instructions & response validators
│   ├── schema-builder.js       # Server-side schema assembler & relationship inferrer
│   ├── sqlParser.js            # DDL parser converting SQL back into Schema IR
│   └── routes/                 # JSON API routes
│       ├── ai.js               # Proxy for semantic generation & Ollama/Cloud prompts
│       ├── projects.js         # CRUD routes for workspace project persistence
│       ├── reverse.js          # Route parsing uploaded DDL schemas
│       └── validate.js         # Real-time database rules linter route
└── tests/                      # Automated test suite (normalizer, generators, parser, linter, migrations)
```

---

## ⚙️ Quick Start

### Prerequisites
*   **Node.js:** version `v22.5.0` or higher (utilizes native `node:sqlite` database binding).
*   **Ollama (Optional - for local LLM usage):** Run `ollama run llama3.2:3b` and ensure the service is running at `http://localhost:11434`.

### Installation & Launch

1.  **Clone the Repository:**
    ```bash
    git clone https://github.com/Mohankirushna/Mohankirushna-Database_schema_generator.git
    cd db-architect
    ```

2.  **Install Backend Dependencies:**
    ```bash
    cd server
    npm install
    cd ..
    ```

3.  **Start the Server:**
    ```bash
    npm start
    ```
    Alternatively, launch in development watch mode:
    ```bash
    npm run dev
    ```

4.  **Access the Application:**
    Open your browser and navigate to **[http://localhost:3000](http://localhost:3000)**.

---

## 🧪 Testing

The codebase maintains full test coverage for generators, parser logic, migrations, linter rules, and IR normalizer logic.

Run the test suite using Node's native test runner:
```bash
npm test
```

---

## 🛡️ AI Provider Setup

By default, the application runs on the **Offline Semantic Engine**, mapping prompts to built-in schemas. Click **⚙ Settings** to configure live providers:

1.  **Ollama (Local):**
    *   Ensure Ollama is running (`ollama serve`).
    *   Point to `http://localhost:11434` (Ollama permits localhost requests).
    *   Choose a lightweight model such as `llama3.2:3b` or `qwen2.5:3b`.
2.  **Anthropic (Claude) / OpenAI-compatible:**
    *   Input your API credentials and preferred model identifier.
    *   Keys are stored in your browser's `localStorage` for **local and personal use**.

---

## 🤝 Contributing

Contributions to support more SQL/NoSQL dialects, improve the visual canvas, or refine relationship heuristics are welcome!

1. Fork the Repository.
2. Create a feature branch (`git checkout -b feature/amazing-feature`).
3. Commit your changes (`git commit -m 'Add some amazing feature'`).
4. Push to the branch (`git push origin feature/amazing-feature`).
5. Open a Pull Request.

---

## 📄 License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
