# together.pl

Aplikacja desktopowa (z architekturą **API-first** gotową pod przyszłą aplikację mobilną) pomagająca młodym ludziom szybko znajdować towarzystwo do spacerów i spotkań w okolicy.

**Live demo:** https://together-pl.krywa5.workers.dev/

## Architektura i stack

- **Monorepo:** `npm workspaces` (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend (`apps/web`):** React 19 + TypeScript + Vite + **Mantine v8** + **React Hook Form + Zod** + **TanStack Query** + **TanStack Router** + **OpenStreetMap / Leaflet** + **Vitest** + **Storybook**
- **Backend (`apps/api`):** **Hono + `@hono/zod-openapi`** na **Cloudflare Workers** + **Cloudflare D1 (SQLite)** + **Drizzle ORM** + **Nodemailer (Gmail SMTP)**
- **Współdzielone (`packages/shared`):** schematy walidacji Zod, typy TS oraz logika geograficzna (Haversine + bounding box dla promienia `0–100 km`)

## Szybki start lokalny

1. Zainstaluj zależności:
   ```bash
   npm install
   ```
2. Zastosuj migrację lokalnej bazy Cloudflare D1:
   ```bash
   npm run db:migrate:local
   ```
3. Uruchom jednocześnie API (`http://localhost:8787`) i aplikację webową (`http://localhost:5173`):
   ```bash
   npm run dev
   ```
4. Przydatne adresy lokalne:
   - Aplikacja: `http://localhost:5173`
   - Dokumentacja OpenAPI (Swagger UI pod przyszły mobile): `http://localhost:8787/api/v1/ui`
   - Podgląd powiadomień e-mail w trybie dev: `http://localhost:8787/api/v1/dev/emails`
   - Storybook: `npm run storybook` (`http://localhost:6006`)

## Testy i build

```bash
npm run test             # Vitest w shared, api i web
npm run build            # TypeScript typecheck + build web i api
npm run build-storybook  # Build Storybooka
```
