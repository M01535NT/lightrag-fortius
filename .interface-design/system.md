# Seshat Design System

## 1. Product Direction
- **Identity:** Editorial knowledge-graph workspace — warm paper clarity, crisp structure, high-trust evidence.
- **Default Locale & Theme:** Neutral Mexican Spanish (`es`) and warm alabaster light mode (`light`), with cohesive charcoal dark mode (`dark`) optional.
- **Density:** Comfortable editorial workspace (`14px` base, `16px–20px` card padding, `20px` column gaps).

## 2. Color World & Semantic Tokens (`lightrag_webui/src/index.css`)
- **Canvas & Surfaces (Light):**
  - `--background`: `#F7F6F2` (`hsl(48 20% 96%)`) — warm alabaster paper
  - `--card`: `#FFFFFF` — crisp primary cards
  - `--surface-well`: `#F5F4EF` — recessed wells (trace steps, source snippets, subtle pills)
  - `--border`: `#E7E5DE` (`hsl(45 14% 89%)`) — hairline warm border
- **Ink & Primary Accent:**
  - `--foreground`: `#141518` (`hsl(225 9% 9%)`) — primary ink
  - `--ink-pill`: `#141518` / `--ink-pill-foreground`: `#FFFFFF` — active nav pill & user question bubble
  - `--primary` / `--brand-cobalt`: `#3B4BE8` (`hsl(235 79% 57%)`) — single primary accent (CTAs, active focus rings, links)
  - `--brand-cobalt-soft`: `#EEF0FF` / `--brand-cobalt-border`: `#C7CEFA`
- **Entity Category Palette (4 controlled hues):**
  - `Persona` (`--entity-person`): `#3B6CE8` (soft `#EEF3FF`)
  - `Concepto` (`--entity-concept`): `#C94A22` (soft `#FDEEE8`)
  - `Cláusula` (`--entity-clause`): `#7C3AED` (soft `#F3EDFF`)
  - `Norma` (`--entity-norm`): `#15806C` (soft `#E9F7F3`)
- **Status & Highlights:**
  - Success (`--status-ok`): `#15803D` (soft `#ECFDF3`)
  - Warning (`--status-warn`): `#9A5518` (soft `#FDF6EC`, border `#F0D9B5`)
  - Error (`--status-err`): `#C53030` (soft `#FEF2F2`)
  - Search Highlight (`--highlight-mark`): `#FDE68A`

## 3. Typography
- **Sans:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif` (`-webkit-font-smoothing: antialiased`)
- **Mono:** `'JetBrains Mono', ui-monospace, monospace` — used for step tags (`01 · LEER`), keyboard shortcuts (`⌘K`), citations (`[1]`), and numeric metrics (`tabular-nums`).

## 4. Depth & Motion
- **Depth strategy:** Hairline warm borders (`1px solid var(--border)`) + whisper-quiet elevation shadows (`0 1px 2px rgba(20, 21, 24, 0.04)`).
- **Radii:** `12px` (`--radius`) for cards/inputs, `16px` (`rounded-2xl`) for floating composer & main panels, `9999px` for semantic pills.
- **Motion:** `150ms–220ms cubic-bezier(0.23, 1, 0.32, 1)` on `transform` and `opacity`; respects `prefers-reduced-motion`.
