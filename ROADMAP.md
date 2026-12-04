# Seshat — Hoja de Ruta (ROADMAP)

Este documento guía la evolución de **Seshat** por versiones, con objetivos claros y criterios de salida verificables.

---

## `v0.1.0-seshat` — Base editorial y multi-espacios *(Completada)*

- **Fase 1 (UI base y Preguntar):** sistema de diseño editorial en español y modo claro cálido por defecto (`.interface-design/system.md`), barra superior unificada, vista `Preguntar` con 5 lentes, traza de 4 pasos, grafo de evidencia y vista `Documentos` con progreso de 4 pasos.
- **Fase 2 (Grafo, Buscar y Ajustes):** mesa de trabajo de `Grafo` en 3 columnas (filtros, lienzo con foco 1–2 niveles, inspector e insights), búsqueda universal `Buscar ⌘K` y pantalla `Ajustes` para espacios, etiquetas y tipos de entidad.
- **Fase 3 (Backend Seshat):** persistencia atómica en `seshat_metadata.json`, aislamiento multi-espacios vía encabezado `X-Seshat-Space`, endpoints `/seshat/*`, insights con detección de duplicados, filtro real de etiquetas en el lienzo de grafo y corrección de `/health` multi-espacio.

---

## `v0.2.0` — Fase 4: Pulido, documentación y despliegue *(Actual)*

**Objetivo:** dejar la interfaz lista para uso diario en escritorio y móvil, documentar el producto y preparar una actualización limpia hacia servidores privados y hacia la rama `main`.

- [x] Pulido móvil (`390px`) en `Preguntar`: barra de lentes deslizable en una sola fila con botón de envío anclado y selector `Conversación / Evidencia`.
- [x] Ajuste de cabecera en `Grafo` para evitar recorte de pestañas en pantallas medianas (`1024px–1280px`).
- [x] Redacción de `PRD.md`, `ROADMAP.md` y guía de despliegue (`docs/DEPLOY_SESHAT.md`).
- [ ] Validación completa en servidor privado del usuario (`origin/personalizacion` → `main` cuando el usuario lo apruebe).

---

## `v0.3.0` — Fase 5: Productividad y precisión en consultas

**Objetivo:** profundizar el flujo de análisis diario sin perder simplicidad.

- **Filtro por etiqueta al preguntar:** selector opcional de etiqueta en el cuadro de `Preguntar`, filtrado en recuperación (`_perform_kg_search` y `naive_query`) y separación de caché por etiqueta (manteniendo a los **Espacios** como el mecanismo de aislamiento estricto).
- **Historial de conversación por espacio:** separar automáticamente las conversaciones guardadas en `Preguntar` según el espacio activo.
- **Exportación de respuestas con evidencia:** exportar una respuesta junto con sus citas y entidades clave en Markdown o PDF limpio.
- **Asistente de fusión de duplicados:** flujo guiado desde *Insights del grafo* para revisar y fusionar entidades duplicadas con vista previa de impacto.

---

## `v0.4.0` — Fase 6: Trabajo en equipo y automatización

**Objetivo:** facilitar el uso compartido por varias personas dentro de una organización.

- **Permisos por espacio:** asociar cuentas de `AUTH_ACCOUNTS` a roles o visibilidad por espacio.
- **Conectores e ingesta programada:** vigilancia de carpetas o sincronización periódica hacia espacios específicos.
- **Panel básico de actividad:** tiempos de respuesta, documentos indexados por espacio y consumo de tokens por modelo.

---

## `v1.0.0` — Producción empresarial

**Objetivo:** operación continua con alto volumen y respaldo automatizado.

- Soporte validado y documentado para bases de datos escalables (PostgreSQL + Neo4j / Qdrant como alternativa opcional al almacenamiento en archivos).
- Respaldos programados y verificación automática de integridad de `rag_storage/` + `seshat_metadata.json`.
- Empaquetado listo para contenedores, proxy inverso con HTTPS y monitoreo de salud.
