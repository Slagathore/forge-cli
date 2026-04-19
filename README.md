# Forge CLI

> AI-powered development assistant for Godot 4 projects.

Forge is a command-line tool that watches your Godot project, understands its structure, and uses a large language model to generate GDScript, scenes, and resources on demand — all while safely managing writes via atomic transactions and a manifest-based reconciliation system.

---

## Features

- **AI code generation** — Describe what you want in plain English; Forge generates GDScript, `.tscn`, and `.tres` files that fit your existing project structure.
- **Project scanning & manifest** — Forge indexes every GDScript and scene file, tracking hashes so it only re-processes changed content.
- **Safe file writes** — Every write goes through a transaction layer with atomic file operations and automatic backups, so nothing is ever silently overwritten.
- **Path security** — A configurable allow/deny list restricts where Forge is permitted to write, preventing it from touching engine internals or sensitive paths.
- **RAG context** — Forge can optionally index the official Godot documentation and embed your project's own code to give the LLM richer, more accurate context.
- **Multi-provider AI** — Works with Anthropic Claude (default), any OpenAI-compatible endpoint (Ollama, Moonshot, LM Studio, etc.), and can be mocked for testing.
- **File watcher** — `forge watch` keeps the manifest live, automatically syncing as you add, edit, or delete files in your Godot project.
- **Queue & concurrency control** — All AI requests flow through a rate-limited p-queue so you never slam the API during large batch operations.

---

## Requirements

| Requirement                                               | Version                                      |
| --------------------------------------------------------- | -------------------------------------------- |
| Node.js                                                   | ≥ 18.0.0                                     |
| npm                                                       | ≥ 9.0.0                                      |
| Godot                                                     | 4.x (project must exist before `forge init`) |
| Anthropic API key **or** an OpenAI-compatible local model | —                                            |

---

## Installation

```bash
# Clone the repo
git clone https://github.com/<your-username>/forge-cli.git
cd forge-cli

# Install dependencies
npm install

# Build
npm run build

# (Optional) Link globally so `forge` is available anywhere
npm link
```

---

## Quick Start

### 1. Set your API key

```bash
# Copy the example env file
cp .env.example .env

# Fill in your key
# ANTHROPIC_API_KEY=sk-ant-api...
```

### 2. Initialise Forge in your Godot project

```bash
forge init --project /path/to/your/godot/project
```

This creates a `forge.config.json` in your Godot project root.

### 3. Scan the project

```bash
forge scan --project /path/to/your/godot/project
```

Builds the initial `forge.manifest.json` that tracks every GDScript and scene file.

### 4. Generate code

```bash
forge generate "Add a player character with 8-directional movement and a double-jump" \
  --project /path/to/your/godot/project
```

Forge constructs a context-aware prompt from your manifest, calls the LLM, and writes the output files atomically.

### 5. Watch for changes (optional)

```bash
forge watch --project /path/to/your/godot/project
```

---

## Configuration (`forge.config.json`)

```json
{
  "version": "1.0",
  "godot": {
    "version": "4.2",
    "projectPath": "."
  },
  "writePermissions": {
    "allowedDirs": ["scripts", "scenes", "resources", "addons", "ui", "levels"],
    "deniedDirs": [".git", ".godot", "node_modules", ".import"]
  },
  "ai": {
    "provider": "anthropic",
    "model": "claude-sonnet-4-20250514",
    "maxTokens": 8000
  }
}
```

### Using a local/alternative AI provider

```json
{
  "ai": {
    "provider": "openai-compatible",
    "baseUrl": "http://localhost:11434/v1",
    "model": "llama3"
  }
}
```

Supported `provider` values: `anthropic`, `openai-compatible`, `ollama`, `moonshot`.

---

## Environment Variables

| Variable            | Description                                               |
| ------------------- | --------------------------------------------------------- |
| `ANTHROPIC_API_KEY` | Anthropic API key (required when provider is `anthropic`) |
| `FORGE_API_KEY`     | Alternative key name used by the CLI flag `--api-key`     |
| `FORGE_PROVIDER`    | Override the provider at runtime                          |
| `FORGE_BASE_URL`    | Override the base URL at runtime                          |
| `FORGE_MODEL`       | Override the model at runtime                             |
| `FORGE_MOCK_AI`     | Set to `1` to skip real API calls (useful for tests)      |

---

## Project Structure

```
src/
├── ai/
│   ├── client.ts           # AIClient — wraps Anthropic + OpenAI-compatible SDKs
│   ├── response-parser.ts  # Parses structured JSON from LLM responses
│   └── prompts/
│       ├── generator.ts    # System + user prompt builders for code generation
│       └── reviewer.ts     # Prompt builders for AI-assisted code review
├── cli/
│   ├── index.ts            # Commander program entry point
│   └── commands/
│       └── init.ts         # `forge init` command
├── core/
│   ├── atomic-fs.ts        # Atomic file write helpers (write-then-rename)
│   ├── config.ts           # Zod config schema + loader
│   ├── errors.ts           # Typed error classes (AIError, FSError, etc.)
│   ├── file-hash.ts        # xxHash-based file fingerprinting
│   ├── project-discovery.ts# Walks up the directory tree to find forge.config.json
│   ├── queue.ts            # Global p-queue instance for rate-limited AI requests
│   ├── transaction.ts      # Transactional write orchestration with rollback
│   └── types.ts            # Shared TypeScript interfaces and enums
├── godot/
│   ├── parser.ts           # GDScript AST-lite parser (functions, variables, signals)
│   ├── reconciler.ts       # Diffs scanned files against the manifest
│   ├── scanner.ts          # Globs the Godot project and hashes every file
│   ├── scene-parser.ts     # Parses .tscn (Godot scene) files into structured data
│   ├── validator.ts        # Validates generated code before writing
│   ├── watcher.ts          # Chokidar-based file watcher that keeps the manifest live
│   └── writer.ts           # FileWriter — path-validated atomic writes
├── manifest/
│   ├── manager.ts          # ManifestManager — load, save, apply deltas
│   └── migrations.ts       # Forward-only manifest schema migrations
├── rag/
│   ├── godot-docs.ts       # Fetches + chunks the Godot documentation
│   ├── indexer.ts          # Embeds chunks and stores them for retrieval
│   └── retriever.ts        # Semantic search over the embedded index
└── security/
    └── path-validator.ts   # Enforces allowedDirs / deniedDirs from config
```

---

## Development

```bash
# Run tests (vitest)
npm test

# Run tests with coverage
npm run test:coverage

# Type-check
npm run build

# Lint
npm run lint

# Format
npm run format

# Run the CLI in dev mode (tsx, no build needed)
npm run dev -- generate "your prompt here" --project ./my-godot-project
```

---

## Security

- API keys are **never** logged or included in error output.
- All file writes are validated against the configured `allowedDirs` / `deniedDirs` list before executing.
- Path traversal attacks are blocked by `PathValidator` before any filesystem operation.
- The `.env` file is gitignored; only `.env.example` (with empty values) is committed.

---

## License

MIT — see [LICENSE](LICENSE) for details.
Third-party licenses (Godot documentation used in the RAG system) are listed in [docs/LICENSES.md](docs/LICENSES.md).
