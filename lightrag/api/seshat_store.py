"""Seshat organization metadata store.

Persists Seshat spaces, tags, document-tag assignments, tag auto-suggestion
preferences, and dynamic entity-type definitions in a dedicated
``seshat_metadata.json`` file under ``working_dir``.

Intentionally separate from LightRAG's ``config`` KV namespace to honor
``ConfigurationStorageContract``.
"""

from __future__ import annotations

import asyncio
import copy
import json
import os
import re
import unicodedata
import uuid
from pathlib import Path
from typing import Any

from lightrag.utils import logger

DEFAULT_SPACE_ID = "default"
DEFAULT_SPACE_NAME = "Espacio principal"
DEFAULT_SPACE_ACCESS = "Todos"

DEFAULT_ENTITY_TYPES: list[dict[str, Any]] = [
    {
        "id": "person",
        "name": "Persona",
        "description": "Partes, testigos, organizaciones",
        "category": "person",
        "color": "#3b6ce8",
    },
    {
        "id": "concept",
        "name": "Concepto",
        "description": "Obligaciones, figuras, temas clave",
        "category": "concept",
        "color": "#c94a22",
    },
    {
        "id": "clause",
        "name": "Cláusula",
        "description": "Cláusulas, anexos, secciones",
        "category": "clause",
        "color": "#7c3aed",
    },
    {
        "id": "norm",
        "name": "Norma",
        "description": "Leyes, códigos, artículos",
        "category": "norm",
        "color": "#15806c",
    },
]

_VALID_CATEGORIES = frozenset({"person", "concept", "clause", "norm"})


def _normalize_ascii_slug(value: str) -> str:
    decomposed = unicodedata.normalize("NFKD", value or "")
    ascii_only = decomposed.encode("ascii", "ignore").decode("ascii")
    lowered = ascii_only.lower()
    collapsed = re.sub(r"[^a-z0-9_-]+", "-", lowered).strip("-_")
    return collapsed[:48].strip("-_")


def slugify_space_id(name: str, existing_ids: set[str]) -> str:
    """Return a unique workspace-safe space slug not colliding with existing IDs."""
    base = _normalize_ascii_slug(name)
    if not base or base == DEFAULT_SPACE_ID:
        base = "space"
    taken = set(existing_ids) | {DEFAULT_SPACE_ID}
    if base not in taken:
        return base
    suffix = 2
    while True:
        candidate = f"{base[: max(1, 48 - len(str(suffix)) - 1)]}-{suffix}"
        if candidate not in taken:
            return candidate
        suffix += 1


def _slugify_id(prefix: str, name: str, existing_ids: set[str]) -> str:
    base = _normalize_ascii_slug(name) or prefix
    candidate = base
    suffix = 2
    while candidate in existing_ids:
        candidate = f"{base[: max(1, 48 - len(str(suffix)) - 1)]}-{suffix}"
        suffix += 1
    return candidate


def build_entity_types_guidance(entity_types: list[dict[str, Any]]) -> str:
    """Format Seshat entity types as a non-empty string for ``addon_params['entity_types_guidance']``.

    ``lightrag/prompt.py::resolve_entity_extraction_prompt_profile`` requires
    ``entity_types_guidance`` to be a non-empty ``str``.
    """
    effective = [
        et
        for et in (entity_types or [])
        if isinstance(et, dict) and str(et.get("name", "")).strip()
    ]
    if not effective:
        effective = DEFAULT_ENTITY_TYPES

    lines = [
        "Classify each entity using one of the following types. If no type fits, use `Other`.",
        "",
    ]
    for et in effective:
        name = str(et.get("name", "")).strip()
        desc = str(et.get("description", "")).strip()
        if desc:
            lines.append(f"- {name}: {desc}")
        else:
            lines.append(f"- {name}")
    return "\n".join(lines)


class SeshatStore:
    """Thread/async-safe JSON store for Seshat organization metadata."""

    def __init__(self, working_dir: str, default_workspace: str = "") -> None:
        self._working_dir = Path(working_dir)
        self._path = self._working_dir / "seshat_metadata.json"
        self._default_workspace = default_workspace or ""
        self._lock = asyncio.Lock()
        self._data: dict[str, Any] = self._default_state()

    def _default_state(self) -> dict[str, Any]:
        return {
            "version": 1,
            "spaces": [
                {
                    "id": DEFAULT_SPACE_ID,
                    "name": DEFAULT_SPACE_NAME,
                    "access": DEFAULT_SPACE_ACCESS,
                    "workspace": self._default_workspace,
                    "is_backend_default": True,
                }
            ],
            "tags": [],
            "doc_tags": {},
            "auto_suggest_tags": True,
            "entity_types": copy.deepcopy(DEFAULT_ENTITY_TYPES),
        }

    def _ensure_invariants_locked(self) -> None:
        if not isinstance(self._data, dict):
            self._data = self._default_state()
        self._data.setdefault("version", 1)

        raw_spaces = self._data.get("spaces")
        if not isinstance(raw_spaces, list):
            raw_spaces = []

        spaces: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        default_entry: dict[str, Any] | None = None

        for sp in raw_spaces:
            if not isinstance(sp, dict):
                continue
            sid = str(sp.get("id", "")).strip()
            if not sid or sid in seen_ids:
                continue
            seen_ids.add(sid)
            entry = {
                "id": sid,
                "name": str(sp.get("name") or (DEFAULT_SPACE_NAME if sid == DEFAULT_SPACE_ID else sid)),
                "access": str(sp.get("access") or (DEFAULT_SPACE_ACCESS if sid == DEFAULT_SPACE_ID else "Equipo")),
                "workspace": (
                    self._default_workspace
                    if sid == DEFAULT_SPACE_ID
                    else str(sp.get("workspace") or sid)
                ),
                "is_backend_default": sid == DEFAULT_SPACE_ID,
            }
            if sid == DEFAULT_SPACE_ID:
                default_entry = entry
            else:
                spaces.append(entry)

        if default_entry is None:
            default_entry = {
                "id": DEFAULT_SPACE_ID,
                "name": DEFAULT_SPACE_NAME,
                "access": DEFAULT_SPACE_ACCESS,
                "workspace": self._default_workspace,
                "is_backend_default": True,
            }

        self._data["spaces"] = [default_entry, *spaces]

        raw_tags = self._data.get("tags")
        self._data["tags"] = [t for t in raw_tags if isinstance(t, dict) and t.get("id")] if isinstance(raw_tags, list) else []

        raw_doc_tags = self._data.get("doc_tags")
        self._data["doc_tags"] = raw_doc_tags if isinstance(raw_doc_tags, dict) else {}

        self._data["auto_suggest_tags"] = bool(self._data.get("auto_suggest_tags", True))

        raw_types = self._data.get("entity_types")
        if not isinstance(raw_types, list) or len(raw_types) == 0:
            self._data["entity_types"] = copy.deepcopy(DEFAULT_ENTITY_TYPES)

    def _atomic_save_locked(self) -> None:
        self._working_dir.mkdir(parents=True, exist_ok=True)
        tmp_name = f".seshat_metadata.json.tmp.{os.getpid()}.{uuid.uuid4().hex}"
        tmp_path = self._working_dir / tmp_name
        payload = json.dumps(self._data, ensure_ascii=False, indent=2)
        with open(tmp_path, "w", encoding="utf-8") as fh:
            fh.write(payload)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_path, self._path)

    async def load(self) -> dict[str, Any]:
        """Load metadata from disk or seed defaults."""
        async with self._lock:
            if self._path.exists():
                try:
                    raw = self._path.read_text(encoding="utf-8")
                    loaded = json.loads(raw)
                    if isinstance(loaded, dict):
                        self._data = loaded
                    else:
                        raise ValueError("seshat_metadata.json root must be a JSON object")
                except Exception as exc:
                    backup_path = self._path.with_suffix(
                        f".corrupt.{uuid.uuid4().hex[:8]}.json"
                    )
                    logger.warning(
                        f"Corrupt seshat_metadata.json ({exc}); backing up to {backup_path} and resetting defaults."
                    )
                    try:
                        os.replace(self._path, backup_path)
                    except OSError:
                        pass
                    self._data = self._default_state()
            else:
                self._data = self._default_state()

            self._ensure_invariants_locked()
            self._atomic_save_locked()
            return self._build_bootstrap_locked()

    def _compute_tags_with_counts_locked(self) -> list[dict[str, Any]]:
        doc_tags: dict[str, dict[str, list[str]]] = self._data.get("doc_tags", {})
        counts: dict[str, int] = {}
        for space_docs in doc_tags.values():
            if not isinstance(space_docs, dict):
                continue
            for tag_ids in space_docs.values():
                if not isinstance(tag_ids, list):
                    continue
                for tid in set(tag_ids):
                    counts[tid] = counts.get(tid, 0) + 1

        result: list[dict[str, Any]] = []
        for tag in self._data.get("tags", []):
            tid = str(tag.get("id", ""))
            result.append(
                {
                    "id": tid,
                    "name": str(tag.get("name", "")),
                    "color": str(tag.get("color", "#3b6ce8")),
                    "space_id": str(tag.get("space_id", DEFAULT_SPACE_ID)),
                    "doc_count": counts.get(tid, 0),
                }
            )
        return result

    def _build_bootstrap_locked(self) -> dict[str, Any]:
        return {
            "spaces": copy.deepcopy(self._data["spaces"]),
            "tags": self._compute_tags_with_counts_locked(),
            "doc_tags": copy.deepcopy(self._data["doc_tags"]),
            "auto_suggest_tags": bool(self._data["auto_suggest_tags"]),
            "entity_types": copy.deepcopy(self._data["entity_types"]),
        }

    async def get_bootstrap(self) -> dict[str, Any]:
        async with self._lock:
            self._ensure_invariants_locked()
            return self._build_bootstrap_locked()

    def list_spaces(self) -> list[dict[str, Any]]:
        return copy.deepcopy(self._data["spaces"])

    def get_space(self, space_id: str) -> dict[str, Any] | None:
        for sp in self._data["spaces"]:
            if sp["id"] == space_id:
                return copy.deepcopy(sp)
        return None

    def get_entity_types(self) -> list[dict[str, Any]]:
        return copy.deepcopy(self._data["entity_types"])

    def resolve_space_id(self, raw_header: str | None) -> tuple[str, bool]:
        """Resolve ``X-Seshat-Space`` header to ``(space_id, used_fallback)``."""
        if raw_header is None:
            return DEFAULT_SPACE_ID, False
        candidate = raw_header.strip()
        if not candidate or candidate == DEFAULT_SPACE_ID:
            return DEFAULT_SPACE_ID, False
        for sp in self._data["spaces"]:
            if sp["id"] == candidate or (sp.get("workspace") and sp["workspace"] == candidate):
                return sp["id"], False
        return DEFAULT_SPACE_ID, True

    async def create_space(self, name: str, access: str = "Equipo") -> dict[str, Any]:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Space name cannot be empty")
        async with self._lock:
            existing_ids = {sp["id"] for sp in self._data["spaces"]}
            sid = slugify_space_id(clean_name, existing_ids)
            space = {
                "id": sid,
                "name": clean_name,
                "access": access.strip() or "Equipo",
                "workspace": sid,
                "is_backend_default": False,
            }
            self._data["spaces"].append(space)
            self._atomic_save_locked()
            return copy.deepcopy(space)

    async def update_space(
        self, space_id: str, name: str | None = None, access: str | None = None
    ) -> dict[str, Any] | None:
        async with self._lock:
            for sp in self._data["spaces"]:
                if sp["id"] == space_id:
                    if name is not None and name.strip():
                        sp["name"] = name.strip()
                    if access is not None and access.strip():
                        sp["access"] = access.strip()
                    self._atomic_save_locked()
                    return copy.deepcopy(sp)
            return None

    async def delete_space(self, space_id: str) -> bool:
        if space_id == DEFAULT_SPACE_ID:
            raise ValueError("Cannot delete default space")
        async with self._lock:
            before = len(self._data["spaces"])
            self._data["spaces"] = [
                sp for sp in self._data["spaces"] if sp["id"] != space_id
            ]
            if len(self._data["spaces"]) == before:
                return False
            self._data["tags"] = [
                t for t in self._data["tags"] if t.get("space_id") != space_id
            ]
            self._data["doc_tags"].pop(space_id, None)
            self._atomic_save_locked()
            return True

    async def create_tag(
        self, name: str, color: str = "#3b6ce8", space_id: str = DEFAULT_SPACE_ID
    ) -> dict[str, Any]:
        clean_name = name.strip()
        if not clean_name:
            raise ValueError("Tag name cannot be empty")
        async with self._lock:
            resolved_space, _ = self.resolve_space_id(space_id)
            existing_ids = {str(t.get("id", "")) for t in self._data["tags"]}
            tid = _slugify_id("tag", clean_name, existing_ids)
            tag = {
                "id": tid,
                "name": clean_name,
                "color": color.strip() or "#3b6ce8",
                "space_id": resolved_space,
            }
            self._data["tags"].append(tag)
            self._atomic_save_locked()
            return {**tag, "doc_count": 0}

    async def update_tag(
        self, tag_id: str, name: str | None = None, color: str | None = None
    ) -> dict[str, Any] | None:
        async with self._lock:
            for tag in self._data["tags"]:
                if tag.get("id") == tag_id:
                    if name is not None and name.strip():
                        tag["name"] = name.strip()
                    if color is not None and color.strip():
                        tag["color"] = color.strip()
                    self._atomic_save_locked()
                    for computed in self._compute_tags_with_counts_locked():
                        if computed["id"] == tag_id:
                            return computed
            return None

    async def delete_tag(self, tag_id: str) -> bool:
        async with self._lock:
            before = len(self._data["tags"])
            self._data["tags"] = [
                t for t in self._data["tags"] if t.get("id") != tag_id
            ]
            if len(self._data["tags"]) == before:
                return False
            doc_tags: dict[str, dict[str, list[str]]] = self._data.get("doc_tags", {})
            for space_id in list(doc_tags.keys()):
                space_map = doc_tags.get(space_id, {})
                for doc_id in list(space_map.keys()):
                    remaining = [tid for tid in space_map[doc_id] if tid != tag_id]
                    if remaining:
                        space_map[doc_id] = remaining
                    else:
                        del space_map[doc_id]
                if not space_map:
                    del doc_tags[space_id]
            self._atomic_save_locked()
            return True

    async def set_document_tags(
        self, space_id: str, doc_id: str, tag_ids: list[str]
    ) -> tuple[list[str], list[dict[str, Any]]]:
        async with self._lock:
            valid_ids = {str(t.get("id", "")) for t in self._data["tags"]}
            deduped: list[str] = []
            seen: set[str] = set()
            for tid in tag_ids:
                if tid in valid_ids and tid not in seen:
                    seen.add(tid)
                    deduped.append(tid)

            doc_tags = self._data.setdefault("doc_tags", {})
            space_map = doc_tags.setdefault(space_id, {})
            if deduped:
                space_map[doc_id] = deduped
            else:
                space_map.pop(doc_id, None)
                if not space_map:
                    doc_tags.pop(space_id, None)

            self._atomic_save_locked()
            return deduped, self._compute_tags_with_counts_locked()

    def get_doc_ids_for_tag(self, space_id: str, tag_id: str) -> set[str]:
        space_map = self._data.get("doc_tags", {}).get(space_id, {})
        if not isinstance(space_map, dict):
            return set()
        return {
            doc_id
            for doc_id, tids in space_map.items()
            if isinstance(tids, list) and tag_id in tids
        }

    def get_tags_for_doc(self, space_id: str, doc_id: str) -> list[str]:
        space_map = self._data.get("doc_tags", {}).get(space_id, {})
        if not isinstance(space_map, dict):
            return []
        tids = space_map.get(doc_id, [])
        return list(tids) if isinstance(tids, list) else []

    def get_space_doc_tags(self, space_id: str) -> dict[str, list[str]]:
        space_map = self._data.get("doc_tags", {}).get(space_id, {})
        if not isinstance(space_map, dict):
            return {}
        return copy.deepcopy(space_map)

    async def set_auto_suggest_tags(self, enabled: bool) -> bool:
        async with self._lock:
            self._data["auto_suggest_tags"] = bool(enabled)
            self._atomic_save_locked()
            return self._data["auto_suggest_tags"]

    async def set_entity_types(
        self, entity_types: list[dict[str, Any]]
    ) -> list[dict[str, Any]]:
        cleaned: list[dict[str, Any]] = []
        seen_ids: set[str] = set()
        for item in entity_types:
            name = str(item.get("name", "")).strip()
            if not name:
                continue
            raw_id = str(item.get("id", "")).strip()
            tid = raw_id if raw_id and raw_id not in seen_ids else _slugify_id("type", name, seen_ids)
            seen_ids.add(tid)
            cat = str(item.get("category", "concept")).strip().lower()
            if cat not in _VALID_CATEGORIES:
                cat = "concept"
            cleaned.append(
                {
                    "id": tid,
                    "name": name,
                    "description": str(item.get("description", "")).strip(),
                    "category": cat,
                    "color": str(item.get("color", "#3b6ce8")).strip() or "#3b6ce8",
                }
            )
        if not cleaned:
            raise ValueError("At least one entity type is required")

        async with self._lock:
            self._data["entity_types"] = cleaned
            self._atomic_save_locked()
            return copy.deepcopy(cleaned)
