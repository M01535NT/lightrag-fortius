# Guía de despliegue y actualización de Seshat

Esta guía explica en términos claros cómo funciona Seshat en producción, cómo actualizar un servidor privado que ya está corriendo y cómo preparar el paso de `personalizacion` a `main` en tu repositorio de GitHub (`M01535NT/lightrag-fortius`).

---

## 1. Cómo funciona Seshat en producción (un solo servidor)

En desarrollo local usamos dos procesos (`lightrag-server` + Vite `npm run dev`). **En producción no se usa `npm run dev`:**
1. La interfaz web (`lightrag_webui/`) se compila una sola vez con `npm run build` dentro de `lightrag/api/webui/`.
2. El servidor de Python (`lightrag-server`) sirve tanto la API como la pantalla web compilada en `/webui/`.

---

## 2. Qué se conserva y qué se actualiza en tu servidor privado

Cuando actualizas tu servidor privado desde tu repositorio:

### Se conserva intacto
- Tu archivo `.env` actual (modelos de IA, embeddings, claves, puerto y rutas).
- Tu carpeta de datos (`rag_storage/` o el `WORKING_DIR` que uses) y tus documentos (`inputs/`).
- El motor central de LightRAG (`operate.py`, `lightrag.py`, `pipeline.py`).

### Se actualiza desde el repositorio
1. **La interfaz compilada:** `lightrag_webui/` → `npm run build` (que genera `lightrag/api/webui/`).
2. **La capa de API de Seshat (`lightrag/api/`):** además de la UI, la rama `personalizacion` incluye 5 archivos de API necesarios para que funcionen **Espacios**, **Etiquetas**, **Buscar (`⌘K`)**, **Insights del grafo** y **Tipos de entidad dinámicos**:
   - `lightrag/api/seshat_store.py` (guarda metadatos en `seshat_metadata.json`, aparte de LightRAG)
   - `lightrag/api/seshat_workspaces.py` (aísla espacios vía encabezado `X-Seshat-Space`)
   - `lightrag/api/routers/seshat_routes.py` (rutas `/seshat/*`)
   - `lightrag/api/lightrag_server.py` (registra el middleware y rutas de Seshat)
   - `lightrag/api/ui_customization.py` (soporte de idioma español en textos de bienvenida/login)

> **Importante:** si en tu servidor solo copiaras la carpeta del frontend sin incluir esos archivos de `lightrag/api/`, las pestañas básicas funcionarían, pero Espacios, Etiquetas, Buscar `⌘K` e Insights devolverían error `404`. Actualizando el repositorio completo (sin tocar tu `.env`) todo funciona junto automáticamente.

---

## 3. Actualizar un servidor privado (Python + Node)

En la carpeta del proyecto dentro de tu servidor (con tu `.env` ya configurado):

```bash
# 1. Descargar cambios de tu repositorio privado (origin)
git fetch origin
git checkout personalizacion   # o main, una vez fusionado
git pull origin personalizacion

# 2. Compilar la interfaz web de Seshat
cd lightrag_webui
npm install
npm run build
cd ..

# 3. Reiniciar el servicio de LightRAG / Seshat como lo tengas configurado
# Por ejemplo, ejecutando con tu entorno virtual:
# lightrag-server --host 0.0.0.0 --port 9621
```

Al terminar `npm run build`, revisa que aparezca `[workspace-audit] first-load ... — OK`.

---

## 4. Despliegue con Docker (opcional)

El archivo [`docker-compose.yml`](../docker-compose.yml) original apunta a la imagen pública genérica de LightRAG (`ghcr.io/hkuds/lightrag:latest`), que **no** incluye Seshat. Si usas Docker en tu servidor, construye la imagen directamente desde tu repositorio:

```bash
docker compose build
docker compose up -d
```

Asegúrate de montar tus volúmenes persistentes (`rag_storage/`, `inputs/` y tu `.env`) exactamente igual que antes.

---

## 5. Checklist de seguridad antes de abrir a internet

Si el servidor solo corre en tu red local o VPN no hace falta cambiar nada. Si lo vas a exponer a internet para un equipo:

1. **Activa inicio de sesión:** define `AUTH_ACCOUNTS` y un `TOKEN_SECRET` largo y único en tu `.env` del servidor.
2. **Protege llamadas externas:** configura `LIGHTRAG_API_KEY` si vas a conectar integraciones externas.
3. **Usa HTTPS:** coloca un proxy inverso delante (Nginx, Caddy, Traefik o Cloudflare Tunnel) apuntando al puerto `9621`.
4. **Nunca subas `.env` a Git:** verifica siempre con `git status` antes de cualquier `commit` o `push`.

---

## 6. Respaldos recomendados

Para respaldar todo tu conocimiento y organización de Seshat basta con copiar:
- **`rag_storage/` completo:** contiene el grafo, los vectores, el estado de documentos y **`seshat_metadata.json`** (espacios, etiquetas y tipos de entidad).
- **`inputs/`:** tus archivos originales subidos.

---

## 7. Cómo pasar `personalizacion` → `main` de forma segura (cuando decidas hacerlo)

Tu remoto `origin` apunta a tu repositorio privado (`M01535NT/lightrag-fortius`). El remoto `upstream` (`HKUDS/LightRAG`) es solo de lectura y nunca recibe `push`.

Cuando hayas probado la interfaz y quieras convertir `personalizacion` en tu nueva rama `main`:

```powershell
# 1. Confirmar que todo está guardado y limpio
git status --short --branch

# 2. Crear una etiqueta de respaldo por seguridad
git tag v0.2.0-seshat

# 3. Cambiar a main y avanzar limpiamente (sin conflictos)
git checkout main
git merge --ff-only personalizacion

# 4. Subir SOLO a tu repositorio privado (origin)
git push origin main
git push origin v0.2.0-seshat

# 5. Volver a personalizacion si seguirás desarrollando ahí
git checkout personalizacion
```

Si `git merge --ff-only personalizacion` llegara a avisar que `main` tuvo algún cambio propio, no fuerces nada: se revisa antes de fusionar.
