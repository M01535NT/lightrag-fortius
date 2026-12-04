"""Seshat multi-space workspace registry and ASGI request routing."""

from __future__ import annotations

import asyncio
from contextvars import ContextVar
from typing import Any, Callable, Mapping

from lightrag.api.seshat_store import (
    DEFAULT_SPACE_ID,
    SeshatStore,
    build_entity_types_guidance,
)
from lightrag.utils import logger


class ContextVarProxy:
    """Transparent proxy delegating attribute access to the active ``ContextVar`` target.

    Allows existing FastAPI routers bound at app-creation time (``document_routes``,
    ``query_routes``, ``graph_routes``, ``OllamaAPI``) to operate on the active
    space's ``LightRAG`` / ``DocumentManager`` instance without modifying those routers.
    """

    def __init__(self, default: Any, var: ContextVar[Any]) -> None:
        object.__setattr__(self, "_default", default)
        object.__setattr__(self, "_var", var)

    def _current(self) -> Any:
        val = object.__getattribute__(self, "_var").get()
        return val if val is not None else object.__getattribute__(self, "_default")

    def __getattr__(self, name: str) -> Any:
        return getattr(self._current(), name)

    def __setattr__(self, name: str, value: Any) -> None:
        setattr(self._current(), name, value)

    def __delattr__(self, name: str) -> None:
        delattr(self._current(), name)

    def __repr__(self) -> str:
        return f"ContextVarProxy({self._current()!r})"


class SeshatWorkspaceRegistry:
    """Manages lazy ``LightRAG`` + ``DocumentManager`` instances per Seshat space."""

    def __init__(
        self,
        store: SeshatStore,
        default_rag: Any,
        default_doc_manager: Any,
        rag_factory: Callable[[str], Any] | None = None,
        doc_manager_factory: Callable[[str], Any] | None = None,
    ) -> None:
        self.store = store
        self.default_rag = default_rag
        self.default_doc_manager = default_doc_manager
        self._rag_factory = rag_factory
        self._doc_manager_factory = doc_manager_factory

        self.active_rag_var: ContextVar[Any] = ContextVar(
            "seshat_active_rag", default=None
        )
        self.active_doc_manager_var: ContextVar[Any] = ContextVar(
            "seshat_active_doc_manager", default=None
        )

        self._instances: dict[str, tuple[Any, Any]] = {
            DEFAULT_SPACE_ID: (default_rag, default_doc_manager)
        }
        self._init_lock = asyncio.Lock()

    def make_proxies(self) -> tuple[ContextVarProxy, ContextVarProxy]:
        return (
            ContextVarProxy(self.default_rag, self.active_rag_var),
            ContextVarProxy(self.default_doc_manager, self.active_doc_manager_var),
        )

    def apply_entity_types_to_rag(
        self, rag_instance: Any, entity_types: list[dict[str, Any]]
    ) -> None:
        """Push formatted ``entity_types_guidance`` into ``rag_instance.addon_params``."""
        guidance = build_entity_types_guidance(entity_types)
        addon_params = getattr(rag_instance, "addon_params", None)
        if isinstance(addon_params, Mapping):
            try:
                addon_params["entity_types_guidance"] = guidance  # type: ignore[index]
            except TypeError:
                pass
        refresh = getattr(rag_instance, "_refresh_addon_params_cache", None)
        if callable(refresh):
            refresh()

    async def apply_entity_types_to_all(
        self, entity_types: list[dict[str, Any]]
    ) -> None:
        for rag_inst, _ in list(self._instances.values()):
            self.apply_entity_types_to_rag(rag_inst, entity_types)

    def get_active_rag(self) -> Any:
        val = self.active_rag_var.get()
        return val if val is not None else self.default_rag

    def get_active_doc_manager(self) -> Any:
        val = self.active_doc_manager_var.get()
        return val if val is not None else self.default_doc_manager

    def get_active_space_id(self, request_header: str | None) -> tuple[str, bool]:
        return self.store.resolve_space_id(request_header)

    async def get_or_create(self, space_id: str) -> tuple[Any, Any]:
        if space_id in self._instances:
            return self._instances[space_id]

        async with self._init_lock:
            if space_id in self._instances:
                return self._instances[space_id]

            space = self.store.get_space(space_id)
            if space is None:
                raise KeyError(space_id)

            if self._rag_factory is None or self._doc_manager_factory is None:
                return self._instances[DEFAULT_SPACE_ID]

            workspace_name = str(space.get("workspace") or space_id)
            new_rag = self._rag_factory(workspace_name)
            new_dm = self._doc_manager_factory(workspace_name)

            self.apply_entity_types_to_rag(new_rag, self.store.get_entity_types())

            init_storages = getattr(new_rag, "initialize_storages", None)
            if callable(init_storages):
                await init_storages()

            migrate = getattr(new_rag, "check_and_migrate_data", None)
            if callable(migrate):
                await migrate()

            self._instances[space_id] = (new_rag, new_dm)
            logger.info(
                f"Seshat initialized workspace '{workspace_name}' for space '{space_id}'"
            )
            return new_rag, new_dm

    async def close_space(self, space_id: str) -> None:
        if space_id == DEFAULT_SPACE_ID:
            return
        async with self._init_lock:
            pair = self._instances.pop(space_id, None)
        if pair is None:
            return
        rag_inst, _ = pair
        finalize = getattr(rag_inst, "finalize_storages", None)
        if callable(finalize):
            await finalize()

    async def finalize_secondary(self) -> None:
        async with self._init_lock:
            secondary_ids = [
                sid for sid in list(self._instances.keys()) if sid != DEFAULT_SPACE_ID
            ]
            pairs = [(sid, self._instances.pop(sid)) for sid in secondary_ids]

        for sid, (rag_inst, _) in pairs:
            finalize = getattr(rag_inst, "finalize_storages", None)
            if callable(finalize):
                try:
                    await finalize()
                except Exception as exc:
                    logger.warning(
                        f"Failed to finalize secondary Seshat space '{sid}': {exc}"
                    )


class SeshatSpaceMiddleware:
    """Pure ASGI middleware resolving ``X-Seshat-Space`` without breaking SSE streams."""

    def __init__(
        self, app: Any, registry: SeshatWorkspaceRegistry | None = None
    ) -> None:
        self.app = app
        self._registry = registry

    def _get_registry(self, scope: dict[str, Any]) -> SeshatWorkspaceRegistry | None:
        if self._registry is not None:
            return self._registry
        app_obj = scope.get("app")
        if app_obj is not None:
            state = getattr(app_obj, "state", None)
            if state is not None:
                return getattr(state, "seshat_registry", None)
        return None

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        registry = self._get_registry(scope)
        if registry is None:
            await self.app(scope, receive, send)
            return

        raw_header: str | None = None
        for key, value in scope.get("headers") or ():
            if key.lower() == b"x-seshat-space":
                raw_header = value.decode("latin-1").strip()
                break

        space_id, used_fallback = registry.get_active_space_id(raw_header)
        tok_rag = None
        tok_dm = None

        try:
            if space_id != DEFAULT_SPACE_ID:
                rag_inst, dm_inst = await registry.get_or_create(space_id)
                tok_rag = registry.active_rag_var.set(rag_inst)
                tok_dm = registry.active_doc_manager_var.set(dm_inst)

            if used_fallback and raw_header:
                async def send_with_fallback(message: dict[str, Any]) -> None:
                    if message.get("type") == "http.response.start":
                        headers = list(message.get("headers") or [])
                        headers.append((b"x-seshat-space-fallback", b"default"))
                        message = {**message, "headers": headers}
                    await send(message)

                await self.app(scope, receive, send_with_fallback)
            else:
                await self.app(scope, receive, send)
        finally:
            if tok_dm is not None:
                registry.active_doc_manager_var.reset(tok_dm)
            if tok_rag is not None:
                registry.active_rag_var.reset(tok_rag)
