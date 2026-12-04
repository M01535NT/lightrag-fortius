"""Seshat organization, universal search, graph insights, and reindex routes."""

from __future__ import annotations

import difflib
import os
import re
import traceback
import unicodedata
from collections import Counter, defaultdict, deque
from typing import Any, Literal, Optional
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field

from lightrag.api.routers.document_routes import get_managed_background_tasks
from lightrag.api.seshat_store import DEFAULT_SPACE_ID
from lightrag.api.seshat_workspaces import SeshatWorkspaceRegistry
from lightrag.api.utils_api import get_combined_auth_dependency, internal_server_error
from lightrag.exceptions import PipelineNotInitializedError, StorageCapabilityError
from lightrag.utils import logger


class SpaceCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    access: str = Field(default="Equipo", max_length=60)


class SpaceUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=100)
    access: Optional[str] = Field(default=None, max_length=60)


class TagCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    color: str = Field(default="#3b6ce8", max_length=32)
    space_id: Optional[str] = Field(default=None, max_length=64)


class TagUpdateRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=80)
    color: Optional[str] = Field(default=None, max_length=32)


class PreferencesUpdateRequest(BaseModel):
    auto_suggest_tags: bool


class DocumentTagsUpdateRequest(BaseModel):
    tag_ids: list[str] = Field(default_factory=list)
    space_id: Optional[str] = Field(default=None, max_length=64)


class SuggestTagsRequest(BaseModel):
    space_id: Optional[str] = Field(default=None, max_length=64)
    file_path: Optional[str] = Field(default=None, max_length=512)
    content_summary: Optional[str] = Field(default=None, max_length=2000)


class EntityTypeItem(BaseModel):
    id: str = Field(default="", max_length=64)
    name: str = Field(..., min_length=1, max_length=80)
    description: str = Field(default="", max_length=300)
    category: Literal["person", "concept", "clause", "norm"] = "concept"
    color: str = Field(default="#3b6ce8", max_length=32)


class EntityTypesUpdateRequest(BaseModel):
    entity_types: list[EntityTypeItem] = Field(..., min_length=1)


class ReindexRequest(BaseModel):
    force_all: bool = False


_HEURISTIC_TAG_RULES: list[tuple[tuple[str, ...], str]] = [
    (("contrato", "contract", "acuerdo", "convenio", "clausula"), "Contratos"),
    (("ley", "norma", "codigo", "decreto", "reglamento", "statute"), "Normativa"),
    (("informe", "reporte", "report", "analisis", "summary"), "Informes"),
    (("factura", "presupuesto", "invoice", "budget", "fiscal"), "Finanzas"),
    (("manual", "guia", "guide", "politica", "policy"), "Políticas"),
]


def _normalize_match_text(text: str) -> str:
    decomposed = unicodedata.normalize("NFKD", text or "")
    ascii_text = decomposed.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", " ", ascii_text.lower()).strip()


def _normalize_dup_key(name: str) -> str:
    decomposed = unicodedata.normalize("NFKD", name or "")
    ascii_text = decomposed.encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "", ascii_text.lower())


def _extract_node_id(node: dict[str, Any]) -> str:
    return str(node.get("id") or node.get("entity_id") or "").strip()


def _extract_edge_endpoints(edge: dict[str, Any]) -> tuple[str, str]:
    src = str(edge.get("source") or edge.get("src_id") or "").strip()
    tgt = str(edge.get("target") or edge.get("tgt_id") or "").strip()
    return src, tgt


def _split_sep_values(raw: Any) -> list[str]:
    if not raw:
        return []
    return [
        part.strip()
        for part in str(raw).split("<SEP>")
        if part.strip() and part.strip() != "unknown_source"
    ]


def _build_snippet(content: str, query: str, max_len: int = 260) -> str:
    clean = " ".join((content or "").split())
    if len(clean) <= max_len:
        return clean
    q = query.strip().lower()
    if not q:
        return clean[:max_len].rstrip() + "..."
    idx = clean.lower().find(q)
    if idx < 0:
        return clean[:max_len].rstrip() + "..."
    half = max(40, (max_len - len(q)) // 2)
    start = max(0, idx - half)
    end = min(len(clean), start + max_len)
    if end == len(clean):
        start = max(0, end - max_len)
    prefix = "..." if start > 0 else ""
    suffix = "..." if end < len(clean) else ""
    return f"{prefix}{clean[start:end].strip()}{suffix}"


def _find_duplicate_candidates(
    nodes: list[dict[str, Any]], max_candidates: int = 30
) -> list[dict[str, Any]]:
    records: list[tuple[str, str, str, str]] = []
    for node in nodes:
        nid = _extract_node_id(node)
        if not nid:
            continue
        display = str(node.get("entity_id") or nid)
        etype = str(node.get("entity_type") or "")
        norm = _normalize_dup_key(display)
        if len(norm) >= 2:
            records.append((nid, display, etype, norm))

    if len(records) < 2:
        return []

    # Bucket by 3-char prefix when graph is large to avoid quadratic scans
    pairs_to_check: list[tuple[int, int]] = []
    if len(records) <= 400:
        for i in range(len(records)):
            for j in range(i + 1, len(records)):
                pairs_to_check.append((i, j))
    else:
        buckets: dict[str, list[int]] = defaultdict(list)
        for idx, (_, _, _, norm) in enumerate(records):
            buckets[norm[:3]].append(idx)
        seen_pairs: set[tuple[int, int]] = set()
        for indices in buckets.values():
            for a in range(len(indices)):
                for b in range(a + 1, len(indices)):
                    pair = (min(indices[a], indices[b]), max(indices[a], indices[b]))
                    if pair not in seen_pairs:
                        seen_pairs.add(pair)
                        pairs_to_check.append(pair)

    candidates: list[dict[str, Any]] = []
    for i, j in pairs_to_check:
        id_a, name_a, type_a, norm_a = records[i]
        id_b, name_b, type_b, norm_b = records[j]
        score = 0.0
        reason = ""
        if norm_a == norm_b:
            score = 1.0
            reason = "exact_normalized"
        elif min(len(norm_a), len(norm_b)) >= 4 and (
            norm_a in norm_b or norm_b in norm_a
        ):
            score = 0.9
            reason = "substring"
        else:
            ratio = difflib.SequenceMatcher(None, norm_a, norm_b).ratio()
            if ratio >= 0.84:
                score = round(ratio, 3)
                reason = "fuzzy"

        if score > 0.0:
            candidates.append(
                {
                    "source": name_a,
                    "target": name_b,
                    "source_id": id_a,
                    "target_id": id_b,
                    "source_type": type_a,
                    "target_type": type_b,
                    "score": score,
                    "reason": reason,
                }
            )

    candidates.sort(key=lambda item: (-item["score"], item["source"].lower()))
    return candidates[:max_candidates]


def create_seshat_routes(
    registry: SeshatWorkspaceRegistry, api_key: Optional[str] = None
) -> APIRouter:
    """Create the ``/seshat`` FastAPI router bound to *registry*."""
    router = APIRouter(prefix="/seshat", tags=["seshat"])
    combined_auth = get_combined_auth_dependency(api_key)

    @router.get("/bootstrap", dependencies=[Depends(combined_auth)])
    async def seshat_bootstrap():
        return await registry.store.get_bootstrap()

    @router.post("/spaces", status_code=201, dependencies=[Depends(combined_auth)])
    async def create_space(payload: SpaceCreateRequest):
        try:
            return await registry.store.create_space(payload.name, payload.access)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @router.patch("/spaces/{space_id}", dependencies=[Depends(combined_auth)])
    async def update_space(space_id: str, payload: SpaceUpdateRequest):
        updated = await registry.store.update_space(
            space_id, name=payload.name, access=payload.access
        )
        if updated is None:
            raise HTTPException(status_code=404, detail="Space not found")
        return updated

    @router.delete("/spaces/{space_id}", dependencies=[Depends(combined_auth)])
    async def delete_space(space_id: str):
        if space_id == DEFAULT_SPACE_ID:
            raise HTTPException(status_code=400, detail="Cannot delete default space")
        if registry.store.get_space(space_id) is None:
            raise HTTPException(status_code=404, detail="Space not found")
        await registry.close_space(space_id)
        await registry.store.delete_space(space_id)
        return {"status": "deleted", "space_id": space_id}

    @router.post("/tags", status_code=201, dependencies=[Depends(combined_auth)])
    async def create_tag(
        payload: TagCreateRequest,
        x_seshat_space: Optional[str] = Header(default=None),
    ):
        target_space, _ = registry.get_active_space_id(
            payload.space_id or x_seshat_space
        )
        try:
            return await registry.store.create_tag(
                payload.name, payload.color, space_id=target_space
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

    @router.patch("/tags/{tag_id}", dependencies=[Depends(combined_auth)])
    async def update_tag(tag_id: str, payload: TagUpdateRequest):
        updated = await registry.store.update_tag(
            tag_id, name=payload.name, color=payload.color
        )
        if updated is None:
            raise HTTPException(status_code=404, detail="Tag not found")
        return updated

    @router.delete("/tags/{tag_id}", dependencies=[Depends(combined_auth)])
    async def delete_tag(tag_id: str):
        deleted = await registry.store.delete_tag(tag_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Tag not found")
        return {"status": "deleted", "tag_id": tag_id}

    @router.put("/preferences", dependencies=[Depends(combined_auth)])
    async def update_preferences(payload: PreferencesUpdateRequest):
        val = await registry.store.set_auto_suggest_tags(payload.auto_suggest_tags)
        return {"auto_suggest_tags": val}

    @router.put("/documents/{doc_id}/tags", dependencies=[Depends(combined_auth)])
    async def set_document_tags(
        doc_id: str,
        payload: DocumentTagsUpdateRequest,
        x_seshat_space: Optional[str] = Header(default=None),
    ):
        space_id, _ = registry.get_active_space_id(
            payload.space_id or x_seshat_space
        )
        assigned, tags = await registry.store.set_document_tags(
            space_id, doc_id, payload.tag_ids
        )
        return {
            "doc_id": doc_id,
            "space_id": space_id,
            "tag_ids": assigned,
            "tags": tags,
        }

    @router.post(
        "/documents/{doc_id}/suggest-tags", dependencies=[Depends(combined_auth)]
    )
    async def suggest_document_tags(
        doc_id: str,
        payload: Optional[SuggestTagsRequest] = None,
        x_seshat_space: Optional[str] = Header(default=None),
    ):
        space_id, _ = registry.get_active_space_id(
            (payload.space_id if payload else None) or x_seshat_space
        )
        rag_inst, _ = await registry.get_or_create(space_id)

        file_path = payload.file_path if payload and payload.file_path else ""
        summary = payload.content_summary if payload and payload.content_summary else ""

        if not file_path or not summary:
            doc_status_store = getattr(rag_inst, "doc_status", None)
            if doc_status_store is not None:
                try:
                    record = await doc_status_store.get_by_id(doc_id)
                    if isinstance(record, dict):
                        file_path = file_path or str(record.get("file_path") or "")
                        summary = summary or str(record.get("content_summary") or "")
                except Exception:
                    pass

        filename = os.path.basename(file_path) if file_path else doc_id
        corpus = _normalize_match_text(f"{filename} {summary}")
        corpus_tokens = set(corpus.split())

        bootstrap = await registry.store.get_bootstrap()
        matched_tag_ids: list[str] = []
        existing_tag_names_lower: set[str] = set()
        for tag in bootstrap["tags"]:
            tname = str(tag.get("name", ""))
            existing_tag_names_lower.add(tname.lower())
            tnorm = _normalize_match_text(tname)
            if not tnorm:
                continue
            tag_tokens = [tok for tok in tnorm.split() if len(tok) >= 3]
            matched = tnorm in corpus or any(
                tok in corpus_tokens
                or (
                    len(tok) >= 4
                    and any(
                        ctok.startswith(tok.rstrip("s")) or tok.startswith(ctok.rstrip("s"))
                        for ctok in corpus_tokens
                        if len(ctok) >= 4
                    )
                )
                for tok in tag_tokens
            )
            if matched:
                matched_tag_ids.append(tag["id"])

        suggested_new: list[str] = []
        for keywords, label in _HEURISTIC_TAG_RULES:
            if label.lower() in existing_tag_names_lower or label in suggested_new:
                continue
            if any(kw in corpus for kw in keywords):
                suggested_new.append(label)

        stem = os.path.splitext(filename)[0]
        for token in re.split(r"[_\-\s.]+", stem):
            clean = token.strip()
            if len(clean) >= 4 and not clean.isdigit():
                titled = clean.capitalize()
                if (
                    titled.lower() not in existing_tag_names_lower
                    and titled not in suggested_new
                    and len(suggested_new) < 3
                ):
                    suggested_new.append(titled)

        return {
            "doc_id": doc_id,
            "space_id": space_id,
            "matched_tag_ids": matched_tag_ids,
            "suggested_new_tags": suggested_new[:3],
        }

    @router.put("/entity-types", dependencies=[Depends(combined_auth)])
    async def update_entity_types(payload: EntityTypesUpdateRequest):
        try:
            saved = await registry.store.set_entity_types(
                [item.model_dump() for item in payload.entity_types]
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))

        await registry.apply_entity_types_to_all(saved)
        return {"entity_types": saved, "guidance_applied": True}

    @router.get("/search", dependencies=[Depends(combined_auth)])
    async def universal_search(
        q: str = Query(default="", max_length=500),
        space: str = Query(default="current", max_length=64),
        tag: Optional[str] = Query(default=None, max_length=64),
        kind: Literal["all", "entities", "relations", "chunks"] = Query(default="all"),
        limit: int = Query(default=20, ge=1, le=100),
        x_seshat_space: Optional[str] = Header(default=None),
    ):
        query_norm = q.strip().lower()
        all_spaces = registry.store.list_spaces()
        space_lookup = {sp["id"]: sp for sp in all_spaces}

        if space == "all":
            target_spaces = all_spaces
        elif space == "current":
            sid, _ = registry.get_active_space_id(x_seshat_space)
            target_spaces = [space_lookup[sid]]
        else:
            sid, _ = registry.get_active_space_id(space)
            target_spaces = [space_lookup[sid]]

        entities_out: list[dict[str, Any]] = []
        relations_out: list[dict[str, Any]] = []
        chunks_out: list[dict[str, Any]] = []
        chunks_supported = True

        for sp in target_spaces:
            sid = sp["id"]
            sname = sp["name"]
            rag_inst, _ = await registry.get_or_create(sid)

            allowed_doc_ids: set[str] | None = None
            allowed_file_paths: set[str] = set()
            if tag:
                allowed_doc_ids = registry.store.get_doc_ids_for_tag(sid, tag)
                if not allowed_doc_ids:
                    continue
                doc_status_store = getattr(rag_inst, "doc_status", None)
                if doc_status_store is not None:
                    try:
                        docs = await doc_status_store.get_by_ids(list(allowed_doc_ids))
                        for doc in docs:
                            if isinstance(doc, dict) and doc.get("file_path"):
                                fp = str(doc["file_path"]).strip()
                                if fp:
                                    allowed_file_paths.add(fp)
                                    allowed_file_paths.add(os.path.basename(fp))
                    except Exception:
                        pass

            graph_storage = getattr(rag_inst, "chunk_entity_relation_graph", None)
            nodes: list[dict[str, Any]] = []
            edges: list[dict[str, Any]] = []
            if graph_storage is not None and kind in ("all", "entities", "relations"):
                nodes = await graph_storage.get_all_nodes()
                edges = await graph_storage.get_all_edges()

            if kind in ("all", "entities") and nodes:
                degree: Counter[str] = Counter()
                for edge in edges:
                    src, tgt = _extract_edge_endpoints(edge)
                    if src:
                        degree[src] += 1
                    if tgt:
                        degree[tgt] += 1

                for node in nodes:
                    nid = _extract_node_id(node)
                    name = str(node.get("entity_id") or nid)
                    etype = str(node.get("entity_type") or "")
                    desc = str(node.get("description") or "")
                    file_paths = _split_sep_values(node.get("file_path"))

                    if allowed_doc_ids is not None:
                        basenames = {os.path.basename(p) for p in file_paths}
                        if not (set(file_paths) & allowed_file_paths or basenames & allowed_file_paths):
                            continue

                    if query_norm:
                        haystack = f"{name} {etype} {desc} {' '.join(file_paths)}".lower()
                        if query_norm not in haystack:
                            continue

                    entities_out.append(
                        {
                            "name": name,
                            "entity_type": etype,
                            "description": desc[:240],
                            "relation_count": degree.get(nid, degree.get(name, 0)),
                            "space_id": sid,
                            "space_name": sname,
                            "file_paths": file_paths[:3],
                        }
                    )

            if kind in ("all", "relations") and edges:
                for edge in edges:
                    src, tgt = _extract_edge_endpoints(edge)
                    kw = str(edge.get("keywords") or "")
                    desc = str(edge.get("description") or "")
                    file_paths = _split_sep_values(edge.get("file_path"))

                    if allowed_doc_ids is not None:
                        basenames = {os.path.basename(p) for p in file_paths}
                        if not (set(file_paths) & allowed_file_paths or basenames & allowed_file_paths):
                            continue

                    if query_norm:
                        haystack = f"{src} {tgt} {kw} {desc} {' '.join(file_paths)}".lower()
                        if query_norm not in haystack:
                            continue

                    relations_out.append(
                        {
                            "source": src,
                            "target": tgt,
                            "keywords": kw.split(",")[0].strip() if kw else "",
                            "description": desc[:220],
                            "space_id": sid,
                            "space_name": sname,
                        }
                    )

            if kind in ("all", "chunks"):
                text_chunks_kv = getattr(rag_inst, "text_chunks", None)
                if text_chunks_kv is not None:
                    try:
                        async for chunk_id, chunk_data in text_chunks_kv.iter_entries():
                            if not isinstance(chunk_data, dict):
                                continue
                            full_doc_id = str(chunk_data.get("full_doc_id") or "")
                            if allowed_doc_ids is not None and full_doc_id not in allowed_doc_ids:
                                continue
                            content = str(chunk_data.get("content") or "")
                            file_path = str(chunk_data.get("file_path") or "")
                            if query_norm:
                                if (
                                    query_norm not in content.lower()
                                    and query_norm not in file_path.lower()
                                ):
                                    continue
                            chunks_out.append(
                                {
                                    "chunk_id": str(chunk_id),
                                    "full_doc_id": full_doc_id,
                                    "file_name": os.path.basename(file_path) if file_path else "Documento",
                                    "file_path": file_path,
                                    "snippet": _build_snippet(content, q),
                                    "space_id": sid,
                                    "space_name": sname,
                                }
                            )
                            if len(chunks_out) >= limit * 2:
                                break
                    except (StorageCapabilityError, NotImplementedError, AttributeError):
                        chunks_supported = False

        entities_out.sort(key=lambda item: (-item["relation_count"], item["name"].lower()))
        entities_trimmed = entities_out[:limit]
        relations_trimmed = relations_out[:limit]
        chunks_trimmed = chunks_out[:limit]

        return {
            "query": q,
            "scope": space,
            "entities": entities_trimmed,
            "relations": relations_trimmed,
            "chunks": chunks_trimmed,
            "counts": {
                "entities": len(entities_out),
                "relations": len(relations_out),
                "chunks": len(chunks_out),
            },
            "chunks_supported": chunks_supported,
        }

    @router.get("/graph/insights", dependencies=[Depends(combined_auth)])
    async def graph_insights(
        x_seshat_space: Optional[str] = Header(default=None),
    ):
        space_id, _ = registry.get_active_space_id(x_seshat_space)
        rag_inst, _ = await registry.get_or_create(space_id)
        graph_storage = getattr(rag_inst, "chunk_entity_relation_graph", None)

        tag_file_paths: dict[str, list[str]] = {}
        space_doc_tags = registry.store.get_space_doc_tags(space_id)
        if space_doc_tags:
            doc_id_list = list(space_doc_tags.keys())
            doc_path_map: dict[str, str] = {}
            doc_status_store = getattr(rag_inst, "doc_status", None)
            if doc_status_store is not None:
                try:
                    docs = await doc_status_store.get_by_ids(doc_id_list)
                    if isinstance(docs, list):
                        if all(isinstance(d, dict) and d.get("id") for d in docs):
                            for d in docs:
                                if d.get("file_path"):
                                    doc_path_map[str(d["id"])] = str(d["file_path"]).strip()
                        elif len(docs) == len(doc_id_list):
                            for did, d in zip(doc_id_list, docs):
                                if isinstance(d, dict) and d.get("file_path"):
                                    doc_path_map[did] = str(d["file_path"]).strip()
                except Exception:
                    pass
                missing_ids = [did for did in doc_id_list if did not in doc_path_map]
                if missing_ids:
                    for did in missing_ids:
                        try:
                            rec = await doc_status_store.get_by_id(did)
                            if isinstance(rec, dict) and rec.get("file_path"):
                                doc_path_map[did] = str(rec["file_path"]).strip()
                        except Exception:
                            pass

            tag_sets: dict[str, set[str]] = defaultdict(set)
            for did, tids in space_doc_tags.items():
                fp = doc_path_map.get(did, "")
                if not fp:
                    continue
                for tid in tids:
                    tag_sets[tid].add(fp)
                    base = os.path.basename(fp)
                    if base:
                        tag_sets[tid].add(base)
            tag_file_paths = {tid: sorted(paths) for tid, paths in tag_sets.items()}

        if graph_storage is None:
            return {
                "space_id": space_id,
                "total_nodes": 0,
                "total_edges": 0,
                "connected_components": 0,
                "isolated_nodes": 0,
                "avg_degree": 0.0,
                "type_distribution": [],
                "top_entities": [],
                "duplicate_candidates": [],
                "suggested_entity_types": [],
                "tag_file_paths": tag_file_paths,
            }

        nodes = await graph_storage.get_all_nodes()
        edges = await graph_storage.get_all_edges()

        adj: dict[str, set[str]] = {}
        node_display: dict[str, str] = {}
        node_type: dict[str, str] = {}
        type_counts: Counter[str] = Counter()

        for node in nodes:
            nid = _extract_node_id(node)
            if not nid:
                continue
            adj.setdefault(nid, set())
            node_display[nid] = str(node.get("entity_id") or nid)
            raw_type = str(node.get("entity_type") or "").strip()
            node_type[nid] = raw_type
            if raw_type:
                type_counts[raw_type] += 1

        for edge in edges:
            src, tgt = _extract_edge_endpoints(edge)
            if not src or not tgt:
                continue
            adj.setdefault(src, set()).add(tgt)
            adj.setdefault(tgt, set()).add(src)
            node_display.setdefault(src, src)
            node_display.setdefault(tgt, tgt)

        total_nodes = len(adj)
        total_edges = len(edges)
        isolated_nodes = sum(1 for neighbors in adj.values() if len(neighbors) == 0)

        visited: set[str] = set()
        components = 0
        for nid in adj:
            if nid in visited:
                continue
            components += 1
            queue = deque([nid])
            visited.add(nid)
            while queue:
                curr = queue.popleft()
                for nxt in adj[curr]:
                    if nxt not in visited:
                        visited.add(nxt)
                        queue.append(nxt)

        avg_degree = round((2 * total_edges) / total_nodes, 2) if total_nodes > 0 else 0.0

        top_entities = sorted(
            (
                {
                    "id": nid,
                    "name": node_display.get(nid, nid),
                    "entity_type": node_type.get(nid, ""),
                    "degree": len(neighbors),
                }
                for nid, neighbors in adj.items()
            ),
            key=lambda item: (-item["degree"], item["name"].lower()),
        )[:8]

        configured_names = {
            str(et.get("name", "")).strip().lower()
            for et in registry.store.get_entity_types()
        }
        configured_names.add("unknown")

        suggested_entity_types = [
            {"name": name, "count": count}
            for name, count in type_counts.most_common()
            if name.lower() not in configured_names
        ][:5]

        type_distribution = [
            {"type": name, "count": count}
            for name, count in type_counts.most_common(12)
        ]

        duplicate_candidates = _find_duplicate_candidates(nodes)

        return {
            "space_id": space_id,
            "total_nodes": total_nodes,
            "total_edges": total_edges,
            "connected_components": components,
            "isolated_nodes": isolated_nodes,
            "avg_degree": avg_degree,
            "type_distribution": type_distribution,
            "top_entities": top_entities,
            "duplicate_candidates": duplicate_candidates,
            "suggested_entity_types": suggested_entity_types,
            "tag_file_paths": tag_file_paths,
        }

    @router.post("/reindex", dependencies=[Depends(combined_auth)])
    async def trigger_reindex(
        payload: Optional[ReindexRequest] = None,
        x_seshat_space: Optional[str] = Header(default=None),
        managed_tasks: set = Depends(get_managed_background_tasks),
    ):
        from lightrag.kg.shared_storage import (
            ManualIntentRefused,
            commit_manual_retry_request,
            get_namespace_data,
            get_namespace_lock,
            get_pipeline_ingress,
            start_committed_background_task,
            start_reserved_background_task,
        )

        force_all = bool(payload.force_all) if payload else False
        space_id, _ = registry.get_active_space_id(x_seshat_space)
        rag_inst, doc_manager = await registry.get_or_create(space_id)
        request_id = uuid4().hex

        try:
            pipeline_status = await get_namespace_data(
                "pipeline_status", workspace=rag_inst.workspace
            )
        except (PipelineNotInitializedError, ValueError):
            pipeline_status = None

        async def _run_reindex_work() -> None:
            if force_all and doc_manager is not None:
                scan_fn = getattr(doc_manager, "scan_directory_for_new_files", None)
                if callable(scan_fn):
                    try:
                        new_files = scan_fn()
                        if new_files:
                            await rag_inst.apipeline_enqueue_documents(
                                input=[str(p) for p in new_files]
                            )
                    except Exception as scan_exc:
                        logger.warning(f"Seshat force_all scan warning: {scan_exc}")
            await rag_inst.apipeline_process_enqueue_documents()

        if pipeline_status is None:
            async def _legacy_work(started):
                started.set()
                await _run_reindex_work()

            async def _noop_backstop():
                return None

            try:
                await start_reserved_background_task(
                    managed_tasks, work=_legacy_work, backstop_release=_noop_backstop
                )
                return {
                    "status": "reindex_started",
                    "mode": "force_all" if force_all else "failed_and_pending",
                    "space_id": space_id,
                    "message": "Reindexación iniciada en segundo plano.",
                }
            except Exception as exc:
                logger.error(f"Error initiating Seshat reindex: {exc}")
                logger.error(traceback.format_exc())
                raise internal_server_error(exc)

        if force_all and (
            pipeline_status.get("busy", False)
            or pipeline_status.get("scanning", False)
        ):
            raise HTTPException(
                status_code=409,
                detail="Pipeline is currently busy; wait until idle before force_all reindex.",
            )

        pipeline_status_lock = get_namespace_lock(
            "pipeline_status", workspace=rag_inst.workspace
        )
        ingress = await get_pipeline_ingress(rag_inst.workspace)

        async def _commit(state):
            return await commit_manual_retry_request(
                pipeline_status,
                pipeline_status_lock,
                ingress,
                request_id,
                state,
            )

        async def _noop_backstop():
            return None

        try:
            await start_committed_background_task(
                managed_tasks,
                commit=_commit,
                work=_run_reindex_work,
                backstop_release=_noop_backstop,
            )
            return {
                "status": "reindex_started",
                "mode": "force_all" if force_all else "failed_and_pending",
                "space_id": space_id,
                "message": "Reindexación iniciada en segundo plano respetando la cola de procesamiento.",
            }
        except ManualIntentRefused as refusal:
            raise HTTPException(
                status_code=429 if refusal.capacity_exceeded else 503,
                detail=str(refusal),
            )
        except Exception as exc:
            logger.error(f"Error initiating Seshat reindex: {exc}")
            logger.error(traceback.format_exc())
            raise internal_server_error(exc)

    return router
