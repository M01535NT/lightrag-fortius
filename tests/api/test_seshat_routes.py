"""Unit and integration tests for Seshat Phase 3 backend extensions."""

from __future__ import annotations

import sys
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

pytestmark = pytest.mark.offline

_original_argv = sys.argv[:]
sys.argv = [sys.argv[0]]
try:
    from lightrag.api.routers.seshat_routes import create_seshat_routes
finally:
    sys.argv = _original_argv
from lightrag.api.seshat_store import (
    DEFAULT_SPACE_ID,
    SeshatStore,
    build_entity_types_guidance,
    slugify_space_id,
)
from lightrag.api.seshat_workspaces import (
    SeshatSpaceMiddleware,
    SeshatWorkspaceRegistry,
)
from lightrag.exceptions import StorageCapabilityError


def _make_fake_rag(
    workspace: str = "",
    *,
    nodes: list[dict] | None = None,
    edges: list[dict] | None = None,
    chunks: list[tuple[str, dict]] | None = None,
    chunks_raise_capability: bool = False,
    docs_by_id: dict[str, dict] | None = None,
):
    nodes = nodes or []
    edges = edges or []
    chunks = chunks or []
    docs_by_id = docs_by_id or {}

    class FakeGraph:
        async def get_all_nodes(self):
            return list(nodes)

        async def get_all_edges(self):
            return list(edges)

    class FakeTextChunks:
        async def iter_entries(self):
            if chunks_raise_capability:
                raise StorageCapabilityError("iter_entries not supported")
            for cid, cdata in chunks:
                yield cid, cdata

    class FakeDocStatus:
        async def get_by_id(self, doc_id: str):
            return docs_by_id.get(doc_id)

        async def get_by_ids(self, doc_ids: list[str]):
            return [docs_by_id[did] for did in doc_ids if did in docs_by_id]

    rag = SimpleNamespace(
        workspace=workspace,
        addon_params={"language": "Spanish"},
        refresh_calls=0,
        chunk_entity_relation_graph=FakeGraph(),
        text_chunks=FakeTextChunks(),
        doc_status=FakeDocStatus(),
        apipeline_enqueue_documents=AsyncMock(),
        apipeline_process_enqueue_documents=AsyncMock(),
        initialize_storages=AsyncMock(),
        check_and_migrate_data=AsyncMock(),
        finalize_storages=AsyncMock(),
    )

    def _refresh():
        rag.refresh_calls += 1

    rag._refresh_addon_params_cache = _refresh
    return rag


def _build_test_app(tmp_path, *, default_rag=None, secondary_rag=None):
    store = SeshatStore(working_dir=str(tmp_path), default_workspace="main_ws")
    if default_rag is None:
        default_rag = _make_fake_rag("main_ws")
    default_dm = SimpleNamespace(workspace="main_ws", scan_directory_for_new_files=lambda: [])

    created_secondary = {}

    def rag_factory(ws: str):
        if secondary_rag is not None:
            created_secondary[ws] = secondary_rag
            return secondary_rag
        inst = _make_fake_rag(ws)
        created_secondary[ws] = inst
        return inst

    def dm_factory(ws: str):
        return SimpleNamespace(workspace=ws, scan_directory_for_new_files=lambda: [])

    registry = SeshatWorkspaceRegistry(
        store=store,
        default_rag=default_rag,
        default_doc_manager=default_dm,
        rag_factory=rag_factory,
        doc_manager_factory=dm_factory,
    )
    proxy_rag, _ = registry.make_proxies()

    app = FastAPI()
    app.state.background_tasks = set()
    app.add_middleware(SeshatSpaceMiddleware, registry=registry)
    app.include_router(create_seshat_routes(registry, api_key=None))

    @app.get("/_probe_workspace")
    async def probe_workspace():
        return {"workspace": proxy_rag.workspace}

    return app, store, registry, default_rag, created_secondary


@pytest.mark.asyncio
async def test_seshat_store_atomic_persistence_and_slugs(tmp_path):
    assert slugify_space_id("Contratos y Áreas", set()) == "contratos-y-areas"
    assert slugify_space_id("default", set()) == "space"
    assert slugify_space_id("Legal", {"legal"}) == "legal-2"

    guidance = build_entity_types_guidance(
        [{"name": "Contrato", "description": "Acuerdos legales"}]
    )
    assert isinstance(guidance, str)
    assert "- Contrato: Acuerdos legales" in guidance

    store = SeshatStore(working_dir=str(tmp_path), default_workspace="ws0")
    boot = await store.load()
    assert boot["spaces"][0]["id"] == DEFAULT_SPACE_ID
    assert boot["spaces"][0]["workspace"] == "ws0"
    assert len(boot["entity_types"]) == 4

    with pytest.raises(ValueError):
        await store.delete_space(DEFAULT_SPACE_ID)

    sp = await store.create_space("Expedientes 2026", "Privado")
    assert sp["id"] == "expedientes-2026"

    tag = await store.create_tag("Contratos", "#3b6ce8", space_id=sp["id"])
    assigned, tags_with_counts = await store.set_document_tags(
        sp["id"], "doc-1", [tag["id"], "nonexistent", tag["id"]]
    )
    assert assigned == [tag["id"]]
    assert next(t for t in tags_with_counts if t["id"] == tag["id"])["doc_count"] == 1

    # Reload from disk and verify persistence
    reloaded = SeshatStore(working_dir=str(tmp_path), default_workspace="ws0")
    boot2 = await reloaded.load()
    assert any(s["id"] == "expedientes-2026" for s in boot2["spaces"])
    assert boot2["doc_tags"]["expedientes-2026"]["doc-1"] == [tag["id"]]


@pytest.mark.asyncio
async def test_seshat_space_routing_and_entity_type_refresh(tmp_path):
    app, store, _, default_rag, _ = _build_test_app(tmp_path)
    await store.load()

    with TestClient(app) as client:
        # Default routing
        res_default = client.get("/_probe_workspace")
        assert res_default.status_code == 200
        assert res_default.json()["workspace"] == "main_ws"

        # Create a secondary space and route via X-Seshat-Space
        res_create = client.post(
            "/seshat/spaces", json={"name": "Recursos Humanos", "access": "Equipo"}
        )
        assert res_create.status_code == 201
        space_id = res_create.json()["id"]

        res_sec = client.get("/_probe_workspace", headers={"X-Seshat-Space": space_id})
        assert res_sec.status_code == 200
        assert res_sec.json()["workspace"] == space_id

        # Unknown header falls back to default with X-Seshat-Space-Fallback
        res_fb = client.get(
            "/_probe_workspace", headers={"X-Seshat-Space": "does-not-exist"}
        )
        assert res_fb.status_code == 200
        assert res_fb.json()["workspace"] == "main_ws"
        assert res_fb.headers.get("x-seshat-space-fallback") == "default"

        # Updating entity types pushes guidance string and refreshes cache
        before_calls = default_rag.refresh_calls
        res_types = client.put(
            "/seshat/entity-types",
            json={
                "entity_types": [
                    {
                        "id": "inmueble",
                        "name": "Inmueble",
                        "description": "Propiedades y predios",
                        "category": "concept",
                        "color": "#3b6ce8",
                    }
                ]
            },
        )
        assert res_types.status_code == 200
        assert res_types.json()["guidance_applied"] is True
        assert default_rag.refresh_calls > before_calls
        assert isinstance(default_rag.addon_params["entity_types_guidance"], str)
        assert "- Inmueble: Propiedades y predios" in default_rag.addon_params["entity_types_guidance"]


@pytest.mark.asyncio
async def test_seshat_search_and_capability_degradation(tmp_path):
    rag = _make_fake_rag(
        "main_ws",
        nodes=[
            {
                "id": "ACME Corp",
                "entity_id": "ACME Corp",
                "entity_type": "Persona",
                "description": "Proveedor principal de servicios",
                "file_path": "/docs/contrato_acme.pdf",
            },
            {
                "id": "Cláusula 4",
                "entity_id": "Cláusula 4",
                "entity_type": "Cláusula",
                "description": "Penalización por retraso",
                "file_path": "/docs/otro.pdf",
            },
        ],
        edges=[
            {
                "source": "ACME Corp",
                "target": "Cláusula 4",
                "keywords": "regula, incumplimiento",
                "description": "ACME acepta la cláusula 4",
                "file_path": "/docs/contrato_acme.pdf",
            }
        ],
        chunks=[
            (
                "chk-1",
                {
                    "full_doc_id": "doc-acme",
                    "file_path": "/docs/contrato_acme.pdf",
                    "content": "El contrato con ACME Corp establece un plazo de 30 días.",
                },
            )
        ],
        docs_by_id={
            "doc-acme": {
                "file_path": "/docs/contrato_acme.pdf",
                "content_summary": "Contrato de servicios con ACME",
            }
        },
    )
    app, store, _, _, _ = _build_test_app(tmp_path, default_rag=rag)
    await store.load()
    tag = await store.create_tag("Contratos", "#3b6ce8")
    await store.set_document_tags(DEFAULT_SPACE_ID, "doc-acme", [tag["id"]])

    with TestClient(app) as client:
        res = client.get("/seshat/search", params={"q": "ACME", "tag": tag["id"]})
        assert res.status_code == 200
        data = res.json()
        assert data["chunks_supported"] is True
        assert data["counts"]["entities"] == 1
        assert data["counts"]["relations"] == 1
        assert data["counts"]["chunks"] == 1
        assert data["entities"][0]["name"] == "ACME Corp"

        # Now verify StorageCapabilityError degrades gracefully
        rag_no_chunks = _make_fake_rag(
            "main_ws",
            nodes=[{"id": "ACME Corp", "entity_id": "ACME Corp"}],
            chunks_raise_capability=True,
        )
        app2, store2, _, _, _ = _build_test_app(tmp_path / "cap", default_rag=rag_no_chunks)
        await store2.load()
        with TestClient(app2) as client2:
            res2 = client2.get("/seshat/search", params={"q": "ACME"})
            assert res2.status_code == 200
            assert res2.json()["chunks_supported"] is False
            assert res2.json()["counts"]["entities"] == 1


@pytest.mark.asyncio
async def test_seshat_graph_insights_suggest_tags_and_reindex(tmp_path):
    rag = _make_fake_rag(
        "main_ws",
        nodes=[
            {"id": "Juan Perez", "entity_id": "Juan Perez", "entity_type": "Persona"},
            {"id": "Juan Pérez", "entity_id": "Juan Pérez", "entity_type": "Persona"},
            {"id": "Aislado", "entity_id": "Aislado", "entity_type": "Edificio"},
        ],
        edges=[{"source": "Juan Perez", "target": "Juan Pérez", "keywords": "alias"}],
        docs_by_id={
            "doc-1": {
                "file_path": "/uploads/contrato_arrendamiento_2026.pdf",
                "content_summary": "Contrato de arrendamiento comercial",
            }
        },
    )
    app, store, _, _, _ = _build_test_app(tmp_path, default_rag=rag)
    await store.load()
    existing_tag = await store.create_tag("Contratos", "#3b6ce8")

    with TestClient(app) as client:
        tag_assign = client.put(
            "/seshat/documents/doc-1/tags",
            json={"tag_ids": [existing_tag["id"]]},
        )
        assert tag_assign.status_code == 200

        ins = client.get("/seshat/graph/insights")
        assert ins.status_code == 200
        body = ins.json()
        assert body["total_nodes"] == 3
        assert body["total_edges"] == 1
        assert body["connected_components"] == 2
        assert body["isolated_nodes"] == 1
        assert len(body["duplicate_candidates"]) >= 1
        assert body["duplicate_candidates"][0]["score"] == 1.0
        assert any(t["name"] == "Edificio" for t in body["suggested_entity_types"])
        assert "/uploads/contrato_arrendamiento_2026.pdf" in body["tag_file_paths"][existing_tag["id"]]
        assert "contrato_arrendamiento_2026.pdf" in body["tag_file_paths"][existing_tag["id"]]

        sug = client.post("/seshat/documents/doc-1/suggest-tags", json={})
        assert sug.status_code == 200
        assert existing_tag["id"] in sug.json()["matched_tag_ids"]

        reidx = client.post("/seshat/reindex", json={"force_all": False})
        assert reidx.status_code == 200
        assert reidx.json()["status"] == "reindex_started"
