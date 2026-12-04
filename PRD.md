# Seshat — Documento de Requisitos de Producto (PRD)

**Versión del documento:** 1.0 (corresponde a Seshat `v0.2.0` / Fase 4)  
**Rama de desarrollo:** `personalizacion` (`M01535NT/lightrag-fortius`)  
**Idioma por defecto:** Español (`es`), con soporte completo para inglés (`en`) y los demás idiomas del sistema.

---

## 1. Identidad y propósito del producto

**Seshat** es un espacio de trabajo editorial de **grafo de conocimiento y búsqueda con evidencia trazable**, construido sobre el motor de **LightRAG**.

### Problema que resuelve
Los asistentes de documentos tradicionales suelen comportarse como cajas negras: entregan texto sin mostrar con claridad de qué párrafos salió ni cómo se relacionan las personas, cláusulas, normas o conceptos mencionados. Por otro lado, las interfaces técnicas de grafos suelen ser densas, difíciles de leer para usuarios no técnicos y pensadas solo para depuración.

### Propuesta de Seshat
Seshat combina la potencia de extracción y recuperación híbrida de LightRAG con una experiencia clara, editorial y confiable:
- **Cada respuesta muestra su respaldo:** pasos que siguió el motor, entidades y relaciones involucradas, y fragmentos exactos de los documentos originales.
- **Organización comprensible:** separación en **Espacios** independientes, **Etiquetas** temáticas por documento y **Tipos de entidad** editables en lenguaje natural.
- **Búsqueda instantánea sin costo de IA:** localización rápida de entidades, relaciones y párrafos (`Buscar ⌘K`) sin esperar ni gastar llamadas al modelo de lenguaje.

---

## 2. Usuarios objetivo y casos de uso

- **Equipos legales y de cumplimiento:** revisión de contratos, anexos, cláusulas, obligaciones y normativa aplicable.
- **Equipos de investigación, consultoría y operaciones:** exploración cruzada de expedientes, informes, políticas internas y manuales.
- **Administradores de conocimiento interno:** carga ordenada de documentos por área o proyecto, detección de entidades duplicadas y control de calidad del grafo.

---

## 3. Principios de experiencia y diseño

La fuente visual oficial es [`.interface-design/system.md`](.interface-design/system.md):
- **Estética editorial cálida:** fondo papel alabastro (`#F7F6F3`), tarjetas blancas con bordes sutiles (`#E7E5DF`), tinta oscura de alto contraste (`#151619`) y un único acento primario cobalto (`#3B49E8`), con modo oscuro opcional coherente.
- **Español por defecto con paridad estricta:** toda clave agregada en `lightrag_webui/src/locales/es.json` debe existir y tener traducción válida en `en.json` (`0` faltantes, `0` extras, `0` vacías).
- **Claridad antes que densidad técnica:** etiquetas humanas, métricas con números tabulares y estados explícitos (carga, vacío, error y foco).
- **Accesibilidad y movimiento responsable:** soporte para navegación por teclado, contraste adecuado y respeto a `prefers-reduced-motion`.

---

## 4. Capacidades funcionales (`v0.1.0` – `v0.2.0`)

### 4.1 `Preguntar` (`RetrievalView`)
- **Cinco lentes de consulta:** `Mixto` (grafo + texto, recomendado), `Local` (entidades puntuales), `Global` (relaciones y temas amplios), `Híbrido` (local + global) y `Solo texto` (búsqueda vectorial directa).
- **Traza transparente de 4 pasos (`QueryTraceCard`):** muestra palabras clave concretas/temáticas, entidades encontradas, relaciones conectadas y párrafos recuperados.
- **Panel de evidencia lateral:** `Grafo de evidencia` interactivo + `Fuentes de la respuesta` con citas navegables.
- **Comparación de lentes:** permite reintentar cualquier pregunta con otro lente directamente desde la tarjeta de respuesta.
- **Experiencia móvil (`390px`):** selector superior entre `Conversación` y `Evidencia` para aprovechar el alto completo en pantallas chicas, y barra inferior de lentes deslizable con el botón de enviar siempre anclado a la derecha.

### 4.2 `Grafo` (`GraphViewer`)
- **Mesa de trabajo de 3 columnas:**
  1. **Izquierda (Filtros):** tipos de entidad con conteo, etiquetas del espacio, filtro por documento fuente y casillas para nombres de relaciones y **posibles duplicados**.
  2. **Centro (Lienzo):** exploración enfocada de 1 o 2 niveles al seleccionar un nodo, buscador de nodos y vista completa.
  3. **Derecha (Inspector + Insights):** detalle de entidad o arista seleccionada, métricas de salud del grafo (nodos, componentes, nodos aislados), entidades más conectadas y candidatos duplicados con porcentaje de similitud.
- **Acciones rápidas:** saltar desde una entidad hacia `Preguntar sobre <entidad>`, editar o fusionar duplicados.

### 4.3 `Documentos` (`DocumentManager`)
- **Flujo visual de 4 pasos:** `01 · LEER` → `02 · FRAGMENTAR` → `03 · EXTRAER` → `04 · FUSIONAR`.
- **Carga y seguimiento:** zona de arrastre, filtros por estado y etiqueta, asignación manual de etiquetas y **sugerencia heurística de etiquetas** (`suggest-tags`).
- **Resumen de aprendizaje:** tarjeta *Lo que aprendió el grafo* y banner para reintentar documentos con error.

### 4.4 `Buscar (⌘K)` (`SearchView`)
- Búsqueda instantánea sin llamadas al modelo de lenguaje sobre entidades, relaciones y fragmentos.
- Alcance configurable: espacio activo o todos los espacios a la vez, con filtro por etiqueta y pestañas por tipo de resultado.
- Degradación ordenada si algún almacenamiento de fragmentos no soporta iteración (`chunks_supported = false`).

### 4.5 `Ajustes` (`SettingsView`)
- **Espacios:** crear, renombrar o eliminar espacios secundarios (el espacio principal nunca se elimina). Cada espacio mantiene su propio grafo, vectores, documentos y etiquetas aisladas.
- **Etiquetas y preferencias:** administración por espacio + preferencia de sugerencia automática al subir archivos.
- **Tipos de entidad dinámicos:** edición de tipos con nombre, descripción y color; Seshat sugiere tipos detectados en el grafo que aún no están en la lista y aplica las instrucciones al extractor de LightRAG (`entity_types_guidance`).
- **Reindexación controlada:** disparador de reindexación desde la interfaz para que documentos anteriores adopten nuevos tipos de entidad.

---

## 5. Frontera técnica con LightRAG

Seshat respeta el motor central de LightRAG sin alterar su lógica de extracción ni su flujo de consulta:
- **Motor central intacto:** `lightrag/operate.py`, `lightrag/lightrag.py`, `lightrag/pipeline.py` y los almacenes (`kg/`, `llm/`, `parser/`, `chunker/`) se mantienen compatibles con LightRAG y con configuraciones `.env` existentes.
- **Capa aditiva de Seshat en API (`lightrag/api/`):**
  - `seshat_store.py`: persistencia atómica en `<working_dir>/seshat_metadata.json` (separada del espacio de configuración interno de LightRAG).
  - `seshat_workspaces.py`: aislamiento multi-espacios mediante el encabezado `X-Seshat-Space` y `ContextVarProxy` (respaldo seguro a `"default"` con `X-Seshat-Space-Fallback: default`).
  - `routers/seshat_routes.py`: endpoints `/seshat/*` (`bootstrap`, CRUD de espacios/etiquetas/tipos, `suggest-tags`, `/seshat/search`, `/seshat/graph/insights`, `/seshat/reindex`).
- **Interfaz web (`lightrag_webui/`):** aplicación React + TypeScript compilada hacia `lightrag/api/webui/` y servida en producción bajo `/webui/` por el mismo servidor FastAPI.

---

## 6. Requisitos no funcionales

1. **Integridad sin transacciones distribuidas:** ante fallos parciales entre grafo, vectores y metadatos, el sistema falla de forma visible y nunca reporta como guardado un cambio no persistido.
2. **Seguridad:** cuando el servidor se exponga fuera de `localhost`, debe operar con autenticación habilitada (`AUTH_ACCOUNTS` + `TOKEN_SECRET` robusto y/o `LIGHTRAG_API_KEY`) y HTTPS detrás de proxy inverso. Ningún secreto o `.env` se versiona en Git.
3. **Presupuesto de rendimiento inicial:** el paquete de entrada `workspace` de la WebUI debe mantenerse dentro del límite de auditoría (`<= 1,781,198` bytes en `[workspace-audit] first-load`).
4. **Compatibilidad de compilación:** `npx tsc --noEmit` debe terminar con `0` errores en código de producción y `npm run build` debe pasar sin errores.

---

## 7. Alcance diferido explícitamente

### Filtro por etiqueta al preguntar (diferido a Fase 5 / `v0.3.0`)
Durante Fase 4 se evaluó agregar un filtro por etiqueta directamente en `Preguntar`. Se decidió **documentarlo y diferirlo a Fase 5** por dos razones concretas:
1. **Impacto en el motor central:** filtrar fragmentos, entidades y relaciones durante la recuperación requiere extender `QueryParam` (`lightrag/base.py`), `query_routes.py`, `operate.py` (incluyendo margen adicional de `top_k` antes de filtrar) y aislar la clave de caché de respuestas (`args_hash`) por etiqueta.
2. **Semántica de grafo compartido:** dentro de un mismo espacio, si dos documentos con etiquetas distintas comparten una misma entidad, su resumen en el grafo es combinado. Por ello:
   - Para **aislamiento estricto del 100%** entre proyectos o áreas, la herramienta correcta son los **Espacios**.
   - Para **filtrado temático flexible dentro de un espacio**, el filtro por etiqueta en `Preguntar` se implementará en Fase 5 junto con pruebas dedicadas de caché y recuperación.

---

## 8. Criterios de aceptación de `v0.2.0`

- `Preguntar` usable sin desbordamiento horizontal ni barra de lentes rota a `390px` de ancho.
- Barra superior en `Grafo` sin recorte de pestañas en escritorio mediano (`1024px–1280px`).
- `es.json` y `en.json` con 100% de paridad de claves.
- `npx tsc --noEmit` sin errores de producción y `npm run build` dentro del presupuesto de carga inicial.
- Documentación de producto (`PRD.md`), hoja de ruta (`ROADMAP.md`) y guía de despliegue (`docs/DEPLOY_SESHAT.md`) completas y alineadas al repositorio.
