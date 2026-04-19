# Forge CLI — System Requirements

This document lists all system-level requirements needed to install, build, and run Forge CLI.

---

## Runtime Requirements

| Dependency       | Minimum Version    | Notes                                                                 |
| ---------------- | ------------------ | --------------------------------------------------------------------- |
| **Node.js**      | `18.0.0`           | ES Modules (`"type": "module"`) and native `fs/promises` are required |
| **npm**          | `9.0.0`            | Bundled with Node 18+; used for dependency management                 |
| **Git**          | Any recent version | Required for version-control of your Godot project                    |
| **Godot Engine** | `4.x`              | The target project must be a valid Godot 4 project                    |

---

## AI Provider Requirements (choose one)

| Option                         | Requirement                                                                                  |
| ------------------------------ | -------------------------------------------------------------------------------------------- |
| **Anthropic Claude** (default) | Valid `ANTHROPIC_API_KEY` from [console.anthropic.com](https://console.anthropic.com)        |
| **OpenAI-compatible endpoint** | Any server exposing the OpenAI Chat Completions API (e.g. Ollama, LM Studio, vLLM, Moonshot) |
| **Mock mode**                  | None — set `FORGE_MOCK_AI=1` for local testing without any API calls                         |

---

## Node.js Dependencies

All runtime and development dependencies are managed via `package.json` and installed with `npm install`.

### Runtime (`dependencies`)

| Package             | Version    | Purpose                                               |
| ------------------- | ---------- | ----------------------------------------------------- |
| `@anthropic-ai/sdk` | `^0.27.3`  | Anthropic Claude API client                           |
| `chalk`             | `^5.3.0`   | Terminal colour output                                |
| `chokidar`          | `^3.5.3`   | Cross-platform file-system watcher                    |
| `commander`         | `^11.1.0`  | CLI argument parsing                                  |
| `dotenv`            | `^16.3.1`  | `.env` file loading                                   |
| `glob`              | `^10.3.10` | File glob matching for project scanning               |
| `p-queue`           | `^8.0.1`   | Promise-based concurrency queue for rate limiting     |
| `uuid`              | `^9.0.1`   | Transaction and manifest ID generation                |
| `xxhash-wasm`       | `^1.0.2`   | Fast file hashing for change detection                |
| `zod`               | `^3.22.4`  | Runtime schema validation for config and AI responses |

### Development (`devDependencies`)

| Package                            | Version    | Purpose                                           |
| ---------------------------------- | ---------- | ------------------------------------------------- |
| `typescript`                       | `^5.3.3`   | TypeScript compiler                               |
| `tsx`                              | `^4.7.0`   | TypeScript execution for dev mode (no build step) |
| `vitest`                           | `^4.0.18`  | Unit test runner                                  |
| `@vitest/coverage-v8`              | `^4.0.18`  | Code coverage via V8                              |
| `eslint`                           | `^8.56.0`  | Linting                                           |
| `@typescript-eslint/parser`        | `^6.15.0`  | TypeScript ESLint parser                          |
| `@typescript-eslint/eslint-plugin` | `^6.15.0`  | TypeScript-specific ESLint rules                  |
| `prettier`                         | `^3.1.1`   | Code formatting                                   |
| `@types/node`                      | `^20.10.5` | Node.js type definitions                          |
| `@types/uuid`                      | `^9.0.7`   | UUID type definitions                             |

---

## Optional: Godot Documentation RAG Index

If you want Forge to reference the official Godot 4 documentation during generation:

- Internet access to `https://docs.godotengine.org/` (for initial fetch)
- Sufficient disk space for the embedded index (estimated ~100–500 MB depending on scope)
- An embedding-capable model endpoint (configuration details in `src/rag/indexer.ts`)

---

## Environment Setup Summary

```bash
# 1. Verify Node version
node --version   # must be >= 18.0.0

# 2. Install dependencies
npm install

# 3. Build TypeScript
npm run build

# 4. Copy and fill in environment variables
cp .env.example .env
# Edit .env and set ANTHROPIC_API_KEY (or configure a local provider)

# 5. Verify everything works
npm test
```
