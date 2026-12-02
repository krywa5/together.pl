# together.pl

Aplikacja desktopowa (z architekturą **API-first** gotową pod przyszłą aplikację mobilną) pomagająca młodym ludziom szybko znajdować towarzystwo do spacerów i spotkań w okolicy.

## Architektura i stack (0 zł, bez zamrażania bazy)

- **Monorepo:** `npm workspaces` (`packages/shared`, `apps/api`, `apps/web`)
- **Frontend (`apps/web`):** React 19 + TypeScript + Vite + **Mantine v8** + **React Hook Form + Zod** + **TanStack Query** + **TanStack Router** + **OpenStreetMap / Leaflet** + **Vitest** + **Storybook**
- **Backend (`apps/api`):** **Hono + `@hono/zod-openapi`** na **Cloudflare Workers** + **Cloudflare D1 (SQLite)** + **Drizzle ORM** + **Nodemailer (Gmail SMTP)**
- **Współdzielone (`packages/shared`):** schematy walidacji Zod, typy TS oraz logika geograficzna (Haversine + bounding box dla promienia `0–100 km`)

## Szybki start lokalny (bez Dockera)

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

## Konfiguracja wysyłki e-mail przez Gmail SMTP

Domyślnie lokalnie działa tryb `EMAIL_PROVIDER=dev` (maile trafiają do tabeli `email_logs` oraz konsoli).

Aby włączyć prawdziwą wysyłkę przez Gmail SMTP (0 zł):
1. Włącz weryfikację dwuetapową (2FA) na swoim koncie Google i utwórz 16-znakowe **Hasło aplikacji (App Password)**.
2. Skopiuj `apps/api/.dev.vars.example` jako `apps/api/.dev.vars` i uzupełnij:
   ```ini
   EMAIL_PROVIDER=gmail-smtp
   GMAIL_USER=twoj.adres@gmail.com
   GMAIL_APP_PASS=xxxx xxxx xxxx xxxx
   GMAIL_FROM_NAME=together.pl
   JWT_SECRET=losowy-dlugi-sekret-min-32-znaki
   ```

## Testy i build

```bash
npm run test             # Vitest w shared, api i web
npm run build            # TypeScript typecheck + build web i api
npm run build-storybook  # Build Storybooka
```

## Darmowy deploy na Cloudflare (0 zł, bez zamrażania D1)

1. Zaloguj się w CLI: `npx wrangler login`
2. Utwórz bazę D1: `npx wrangler d1 create together-db` i wpisz jej `database_id` do `apps/api/wrangler.jsonc`.
3. Zastosuj migrację na zdalnej D1: `npm run db:migrate:remote`
4. Ustaw sekrety produkcyjne:
   ```bash
   cd apps/api
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put GMAIL_USER
   npx wrangler secret put GMAIL_APP_PASS
   ```
5. Wdróż API: `npm run deploy -w apps/api`, a frontend (`apps/web/dist`) na Cloudflare Pages (z `VITE_API_BASE_URL` wskazującym na adres Workera).
