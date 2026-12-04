# Seshat Design System

## 1. Product Direction
- **Identity:** Editorial knowledge-graph workspace — warm paper clarity, crisp structure, high-trust evidence.
- **Default Locale & Theme:** Neutral Mexican Spanish (`es`) and warm alabaster light mode (`light`) by default (`lightrag_webui/src/stores/settings.ts`, `lightrag_webui/src/lib/browserLanguage.ts`), with cohesive charcoal dark mode (`dark`) optional.
- **Entry Surfaces:** `lightrag_webui/index.html`, `lightrag_webui/workspace.html`, and `lightrag_webui/src/components/customization/` (`Seshat` brand fallback).
- **Density:** Comfortable editorial workspace (`14px` base on `body`, `16px–20px` card padding, `20px` column gaps).

## 2. Color World & Semantic Tokens (`lightrag_webui/src/index.css`)
- **Canvas & Surfaces (Light `:root`):**
  - `--background`: `hsl(48 20% 96%)` (`#F7F6F3`) — warm alabaster paper
  - `--card`: `#FFFFFF` — crisp primary cards
  - `--surface-well`: `#F5F4EF` — recessed wells (trace steps, source snippets, subtle pills)
  - `--surface-canvas-dot`: `rgba(20, 21, 24, 0.11)` — subtle canvas dot pattern (`.seshat-dot-grid`)
  - `--border`: `hsl(45 14% 89%)` (`#E7E5DF`) — hairline warm border
- **Ink & Primary Accent:**
  - `--foreground`: `hsl(225 9% 9%)` (`#151619`) — primary ink
  - `--ink-pill`: `#141518` / `--ink-pill-foreground`: `#FFFFFF` — active nav pill & user question bubble
  - `--primary` / `--brand-cobalt`: `hsl(235 79% 57%)` (`#3B49E8`) — single primary accent (CTAs, active focus rings, links)
  - `--brand-cobalt-soft`: `#EEF0FF` / `--brand-cobalt-border`: `#C7CEFA`
- **Dark Theme (`.dark`):**
  - `--background`: `hsl(225 12% 8%)`, `--card`: `hsl(225 11% 11%)`, `--surface-well`: `#1B1D23`, `--foreground`: `hsl(45 14% 95%)`, `--primary` / `--brand-cobalt`: `#6374FF`, `--ink-pill`: `#F5F4F0` / `--ink-pill-foreground`: `#141518`.
- **Entity Category Palette (`lightrag_webui/src/lib/entitySemantics.ts`):**
  - `Persona` (`--entity-person`): `#3B6CE8` (soft `#EEF3FF`)
  - `Concepto` (`--entity-concept`): `#C94A22` (soft `#FDEEE8`)
  - `Cláusula` (`--entity-clause`): `#7C3AED` (soft `#F3EDFF`)
  - `Norma` (`--entity-norm`): `#15806C` (soft `#E9F7F3`)
  - Tag palette (`lightrag_webui/src/features/SettingsView.tsx`): `#3B6CE8`, `#C94A22`, `#15806C`, `#7C3AED`, `#D97706`.
- **Status & Highlights:**
  - Success (`--status-ok`): `#15803D` (soft `#ECFDF3`)
  - Warning (`--status-warn`): `#9A5518` (soft `#FDF6EC`, border `#F0D9B5`)
  - Error (`--status-err`): `#C53030` (soft `#FEF2F2`)
  - Search Highlight (`--highlight-mark`): `#FDE68A`

## 3. Typography
- **Sans:** `'Plus Jakarta Sans', system-ui, -apple-system, sans-serif` (`-webkit-font-smoothing: antialiased`)
- **Mono:** `'JetBrains Mono', ui-monospace, monospace` — used for step tags (`01 · LEER`), keyboard shortcuts (`⌘K`), citations (`[1]`), and numeric metrics (`tabular-nums`).

## 4. Depth & Motion
- **Depth strategy:** `.seshat-card` hairline warm borders (`1px solid var(--border)`) + whisper-quiet `--shadow-card` (`0 1px 2px rgba(20, 21, 24, 0.04)`) and `--shadow-elevated` (`0 6px 20px -4px rgba(20, 21, 24, 0.08), 0 1px 3px rgba(20, 21, 24, 0.04)`).
- **Radii:** `12px` (`--radius`) for cards/inputs, `16px` (`rounded-2xl`) for floating composer & main panels, `9999px` for semantic pills.
- **Motion:** `--ease-seshat: cubic-bezier(0.23, 1, 0.32, 1)` (`150ms–220ms`) on explicit properties (`transform`, `opacity`, `color`, `background-color`, `border-color`, `box-shadow`); respects `prefers-reduced-motion`.
