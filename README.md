# Forge CLI

A command line tool that watches a Godot 4 project and uses a language model to write GDScript, scenes, and resources for you. It reads your project layout first, then generates files that fit what is already there. Every write goes through a transaction layer so nothing gets silently clobbered.

## What it does

- Generate code from a plain English prompt. Forge writes GDScript, `.tscn`, and `.tres` files that match your existing structure.
- Index the project into a manifest. It hashes every GDScript and scene file so it only reprocesses what actually changed.
- Write safely. Files are written to a temp path and renamed into place, with backups, inside a transaction that can roll back.
- Restrict where it can write. A configurable allow and deny list keeps it away from engine internals and anything sensitive. Path traversal is blocked before any filesystem call.
- Pull in extra context (optional). It can index the official Godot docs and embed your own code so the model has more to work with.
- Use whatever model you want. Anthropic Claude is the default, but any OpenAI compatible endpoint works too (Ollama, Moonshot, LM Studio), and there is a mock provider for tests.
- Watch mode. `forge watch` keeps the manifest current as you add, edit, or delete files.
- Queue for API calls. Requests run through a rate limited queue so batch operations do not slam the API.

## Requirements

| Requirement | Version |
| --- | --- |
| Node.js | >= 18.0.0 |
| npm | >= 9.0.0 |
| Godot | 4.x (the project has to exist before `forge init`) |
| Anthropic API key, or an OpenAI compatible local model | either one |

## Install

```bash
git clone https://github.com/<your-username>/forge-cli.git
cd forge-cli

npm install
npm run build

# optional: link globally so `forge` works anywhere
npm link
```

## Quick start

Set your API key:

```bash
cp .env.example .env
# then fill in ANTHROPIC_API_KEY=sk-ant-api...
```

Point Forge at your Godot project:

```bash
forge init --project /path/to/your/godot/project
```

That writes a `forge.config.json` in the project root.

Scan it to build the manifest:

```bash
forge scan --project /path/to/your/godot/project
```

This creates `forge.manifest.json`, which tracks every GDScript and scene file.

Generate some code:

```bash
forge generate "Add a player character with 8-directional movement and a double-jump" \
  --project /path/to/your/godot/project
```

Forge builds a prompt from your manifest, calls the model, and writes the output files atomically.

Watch for changes if you want the manifest kept live:

```bash
forge watch --project /path/to/your/godot/project
```

## Config (`forge.config.json`)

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

To use a local or alternative provider:

```json
{
  "ai": {
    "provider": "openai-compatible",
    "baseUrl": "http://localhost:11434/v1",
    "model": "llama3"
  }
}
```

Valid `provider` values: `anthropic`, `openai-compatible`, `ollama`, `moonshot`.

## Environment variables

| Variable | Description |
| --- | --- |
| `ANTHROPIC_API_KEY` | Anthropic key, required when the provider is `anthropic` |
| `FORGE_API_KEY` | Alternative key name, used by the `--api-key` flag |
| `FORGE_PROVIDER` | Override the provider at runtime |
| `FORGE_BASE_URL` | Override the base URL at runtime |
| `FORGE_MODEL` | Override the model at runtime |
| `FORGE_MOCK_AI` | Set to `1` to skip real API calls, handy for tests |

## Project layout

```
src/
├── ai/
│   ├── client.ts           # AIClient, wraps the Anthropic and OpenAI compatible SDKs
│   ├── response-parser.ts  # parses structured JSON out of model responses
│   └── prompts/
│       ├── generator.ts    # system and user prompts for code generation
│       └── reviewer.ts     # prompts for code review
├── cli/
│   ├── index.ts            # Commander program entry point
│   └── commands/
│       └── init.ts         # the `forge init` command
├── core/
│   ├── atomic-fs.ts        # atomic writes (write to temp, then rename)
│   ├── config.ts           # Zod config schema and loader
│   ├── errors.ts           # typed error classes (AIError, FSError, and so on)
│   ├── file-hash.ts        # file fingerprinting with xxHash
│   ├── project-discovery.ts# walks up the tree to find forge.config.json
│   ├── queue.ts            # the shared p-queue for rate limited requests
│   ├── transaction.ts      # transactional writes with rollback
│   └── types.ts            # shared TypeScript interfaces and enums
├── godot/
│   ├── parser.ts           # light GDScript parser (functions, variables, signals)
│   ├── reconciler.ts       # diffs scanned files against the manifest
│   ├── scanner.ts          # globs the project and hashes every file
│   ├── scene-parser.ts     # parses .tscn scene files into structured data
│   ├── validator.ts        # validates generated code before it gets written
│   ├── watcher.ts          # file watcher (chokidar) that keeps the manifest live
│   └── writer.ts           # FileWriter, does path checked atomic writes
├── manifest/
│   ├── manager.ts          # ManifestManager: load, save, apply deltas
│   └── migrations.ts       # forward only manifest schema migrations
├── rag/
│   ├── godot-docs.ts       # fetches and chunks the Godot docs
│   ├── indexer.ts          # embeds chunks and stores them
│   └── retriever.ts        # semantic search over the index
└── security/
    └── path-validator.ts   # enforces allowedDirs and deniedDirs from config
```

## Development

```bash
npm test                # run tests (vitest)
npm run test:coverage   # tests with coverage
npm run build           # type check
npm run lint
npm run format

# run the CLI without building, via tsx
npm run dev -- generate "your prompt here" --project ./my-godot-project
```

## Security notes

- API keys are never logged or put into error output.
- Every write is checked against `allowedDirs` and `deniedDirs` before it runs.
- Path traversal is blocked by `PathValidator` before any filesystem operation.
- `.env` is gitignored. Only `.env.example`, with empty values, is committed.

## License

MIT. Third party licenses (the Godot docs used by the RAG system) are listed in [docs/LICENSES.md](docs/LICENSES.md).
