---
name: spacepet-dev
description: Development, D1 database, route optimizer testing, and UI/preview verification workflow for SpacePet Banho & Tosa (Vite + React PWA + Cloudflare Workers + D1).
---
# SpacePet Banho & Tosa — Project Workflow

Use this skill when developing features, updating styles, modifying D1 schemas, or verifying the SpacePet Banho & Tosa application.

## Stack & Conventions

- **Frontend PWA**: React 19 + React Router 8 + handcrafted Vanilla CSS design tokens (`src/client/styles/tokens.css`, `base.css`, `layout.css`, `components.css`) + Leaflet with OpenStreetMap tiles (`https://tile.openstreetmap.org/{z}/{x}/{y}.png`). Follow `web-app-development` and `modern-web-guidance` (native `<dialog>` with `showModal()`, `color-scheme: light dark`, no purple-on-dark accents, Android 390px mobile bottom-bar ergonomics).
- **Backend Runtime**: Cloudflare Workers (`src/worker/index.ts`) using Hono + Cloudflare D1 (`DB` binding) + Workers Static Assets (`ASSETS` binding) configured in `wrangler.jsonc` and executed locally via `@cloudflare/vite-plugin` (`workerd`).
- **Shared Engines**:
  - `src/shared/routeOptimizer.ts`: Capacitated time-window pickup & delivery route optimizer (2-opt + Or-opt) comparing dedicated single trips vs. combined TaxiDog waves.
  - `src/shared/quickCapture.ts`: Portuguese natural-language voice/WhatsApp parser.
  - `src/shared/whatsapp.ts`: Humanized WhatsApp message templates and `wa.me` builders.

## Repeatable Commands

1. **Sync Worker types after changing `wrangler.jsonc`**:
   ```bash
   npm run cf-typegen
   ```
2. **Apply D1 SQLite migrations locally**:
   - Add new numbered SQL files under `migrations/` (e.g., `migrations/0002_*.sql`) and keep `ensureSchemaAndSeed` in `src/worker/bootstrap.ts` aligned.
   ```bash
   npm run db:migrate:local
   npm run db:seed:local
   ```
3. **Run unit tests and full TypeScript + Vite production build**:
   ```bash
   npm test
   npm run build
   ```
4. **Preview & UI Verification**:
   - Start the dev server on `http://localhost:5173` (`npm run dev -- --port 5173 --strictPort`).
   - Verify both desktop (`1366x860`) and Android mobile (`390x844`) layouts, confirming the 5-tab bottom bar and topbar controls fit cleanly without horizontal overflow.
