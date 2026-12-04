# Seshat — Repository Guidelines

## Product Identity

**Seshat** is a knowledge-graph and retrieval product built on top of LightRAG.

- **Brand & Defaults**: Spanish (`es`) UI and warm editorial light mode (`light`) by default; optional dark mode and all 13 locales remain supported (`lightrag_webui/public/seshat-logo.png`, `favicon.svg`).
- **Design System**: `.interface-design/system.md` is the visual source of truth.
- **Locale Parity**: Every key added to `lightrag_webui/src/locales/es.json` MUST exist in `en.json` (0 missing, extra, or empty). Keep `WEBUI_CHROME_LOCALES` in `lightrag/api/ui_customization.py` aligned with `SUPPORTED_UI_LANGUAGES` in `lightrag_webui/src/lib/browserLanguage.ts`.

## Architecture Map

### Seshat Layer
- `lightrag/api/seshat_store.py`: Atomic JSON persistence (`<working_dir>/seshat_metadata.json`) for spaces, tags, doc-tag assignments, preferences, and dynamic entity types. Kept strictly separate from LightRAG's `config` KV namespace.
- `lightrag/api/seshat_workspaces.py`: Option A multi-space isolation via `SeshatWorkspaceRegistry`, `ContextVarProxy`, and pure ASGI `SeshatSpaceMiddleware` routing on `X-Seshat-Space` (unknown headers fall back to `"default"` with `X-Seshat-Space-Fallback: default`). `GET /health` in `lightrag/api/lightrag_server.py` also honors `rag.workspace` so pipeline status reflects the active space.
- `lightrag/api/routers/seshat_routes.py`: `/seshat/*` REST endpoints (`bootstrap`, spaces/tags/preferences/entity-types CRUD, `PUT /seshat/documents/{doc_id}/tags`, heuristic `suggest-tags`, `/seshat/search` without LLM degrading gracefully on `StorageCapabilityError`, `/seshat/graph/insights` with duplicate detection and `tag_file_paths`, `/seshat/reindex`).
- `lightrag_webui/src/api/seshat.ts` & `src/stores/seshatWorkspace.ts`: Server-synced Zustand store + `X-Seshat-Space` header injection in `src/api/lightrag.ts` (Axios & streaming `fetch`).
- `lightrag_webui/vite.config.ts`: Dev proxy MUST match `'/seshat/'` (with trailing slash) so `/seshat-logo.png` is served statically.

### LightRAG Core (`lightrag/`)
- `lightrag.py`: `@final` `LightRAG` orchestrator (`LightRAG -> _RoleLLMMixin -> _StorageMigrationMixin -> _PipelineMixin`). Always call `await rag.initialize_storages()` after instantiation.
- `addon_params.py` / `prompt.py`: `addon_params["entity_types_guidance"]` MUST be a non-empty `str` (never a dict) and triggers `_refresh_addon_params_cache()`.
- `pipeline.py` & `utils_pipeline.py`: Ingestion pipeline, parser dispatch (`native`, `mineru`, `docling`), and doc-status tracking.
- `operate.py`, `base.py`, `kg/`, `llm/`, `parser/`, `chunker/`, `api/`: Extraction/query logic (`local`, `global`, `hybrid`, `naive`, `mix`), storage backends, LLM bindings, and FastAPI server (`lightrag_server.py`).

## Core Contracts (Read Before Modifying)

### Consistency without transactions
LightRAG writes across independent stores (graph, KV, vector, doc-status) with no cross-store transaction:
1. Never lose data; an intermediate residue is acceptable only if it heals on retry/rebuild or is harmless in direction.
2. Never swallow errors or report an unpersisted write as durable — fail loud.
3. Document every accepted residue and its recovery path next to the code or contract.

### Authoritative Reference Docs
Read the matching contract before changing any of these subsystems:

| Subsystem / Files | Contract / Guide |
|---|---|
| `lightrag/kg/networkx_impl.py` | [docs/design/NetworkXSingleWriterContract.md](docs/design/NetworkXSingleWriterContract.md) |
| `nano_vector_db_impl.py`, `faiss_impl.py`, `json_kv_impl.py`, `json_doc_status_impl.py` | [docs/design/FileBackedSnapshotContract.md](docs/design/FileBackedSnapshotContract.md) |
| Shared `WORKING_DIR` / `INPUT_DIR` / startup locks | [docs/design/ServerInstanceContract.md](docs/design/ServerInstanceContract.md) |
| `pipeline.py`, `pipeline_ingress.py`, `pipeline_status`, `/documents/*` | [docs/design/PipelineConcurrencyContract.md](docs/design/PipelineConcurrencyContract.md) |
| `_purge_kg_contributions`, `adelete_by_doc_id`, `kg_write_state` / `kg_purge` | [docs/design/PurgeRecoveryContract.md](docs/design/PurgeRecoveryContract.md) |
| `config_store.py`, `config_anchor.py`, `config_shards.py`, `config` KV | [docs/design/ConfigurationStorageContract.md](docs/design/ConfigurationStorageContract.md) |
| Relation weights (`create_relation`, `edit_relation`, custom embeddings) | [docs/ProgramingWithCore.md](docs/ProgramingWithCore.md) |
| Writing backend tests (`tests/`) | [docs/design/BackendTestingGuide.md](docs/design/BackendTestingGuide.md) |
| Writing WebUI component tests (`lightrag_webui/src/`) | [docs/design/WebUITestingGuide.md](docs/design/WebUITestingGuide.md) |

## Development & Verification Commands (Windows)

- **Shell**: Windows PowerShell 5.1 (use `;` and check `$LASTEXITCODE`, never `&&` or `||`). Neither `uv` nor `bun` is installed.
- **Backend tests**: `.venv\Scripts\python.exe -m pytest <mirror-subset>` (run only directories/files mirroring changed modules; use mocks, never live services; every offline test file needs `pytestmark = pytest.mark.offline`; capture `lightrag` logs via `lightrag_caplog`, never `propagate = True`).
- **Backend preview server**: Set `$env:EMBEDDING_MODEL` / `$env:EMBEDDING_DIM` and run `.venv\Scripts\lightrag-server.exe --host 127.0.0.1 --port 9621 --working-dir temp/preview_rag_storage`.
- **Frontend (run from `lightrag_webui/`)**:
  - `npm run dev` — Vite dev server (`http://localhost:5173/` or next free port).
  - `npx tsc --noEmit` — Verify `0` production TypeScript errors (pre-existing `*.test.tsx` files require Bun test types).
  - `npm run build` — Production bundle into `lightrag/api/webui/` (must pass `[workspace-audit] first-load` <= `1781198` bytes).

## Code Style & Git Workflow

- **Python**: PEP 8, type hints, `async/await`, `lightrag.utils.logger` instead of `print`. Keep docstrings `<= 80` lines (`100` for classes) and never cite GitHub issue numbers `#NNNN` in `lightrag/` (`tests/test_docstring_budget.py`).
- **TypeScript / React**: Functional components + hooks, 2-space indent, single quotes, Tailwind utility classes.
- **Git**: Active branch `personalizacion` -> `origin` (`M01535NT/lightrag-fortius`). `upstream` (`HKUDS/LightRAG`) is read-only reference. Never commit `.env`, `temp/`, `rag_storage/`, or credentials.
