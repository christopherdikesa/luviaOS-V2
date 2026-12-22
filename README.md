# Luvia Travel OS

Single-user travel agency workspace starter. No authentication and no multi-tenancy.

## Stack
- Next.js App Router + TypeScript
- SQLite + Prisma
- Server-side Nuitée integration boundary

## Requirements
- Node.js 20.9+
- npm

## Run locally

```bash
npm install
cp .env.example .env
npx prisma generate
npx prisma db push
npm run dev
```

Open http://localhost:3000.

On Windows PowerShell, use:

```powershell
Copy-Item .env.example .env
```

## Nuitée configuration

Add your credentials to `.env`:

```env
NUITEE_API_KEY="your-production-key"
NUITEE_BASE_URL="the-exact-base-url-from-your-Nuitee-account-docs"
```

Never commit `.env`, expose the API key in client components, or send it to the browser.

### Current integration status

The server-side API client and health check are in place. The hotel and flight routes are deliberately not connected to guessed endpoints or request bodies. Before enabling live search, map each route to the exact endpoint, headers, payload and response contract documented for your Nuitée production account. Confirm flight production access separately.

## Current scope
- Workspace overview UI
- Hotel and flight search page shells
- SQLite data model for customers, quotes and bookings
- Server-only provider client boundary
- API health endpoint

## Not included yet
- Authentication
- Multi-tenancy
- Payment processing
- Live provider search / booking
- Customer and quote CRUD screens

## Useful commands

```bash
npm run dev
npm run lint
npm run build
npm run db:studio
```

## Outil interne
L'app n'écoute que sur 127.0.0.1 : ne pas l'exposer sans authentification. `npm run backup` (app arrêtée) copie la base dans `backups/`.
