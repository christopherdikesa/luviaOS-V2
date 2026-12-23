# LuviaOS

LuviaOS is a single-workspace travel-agency operations prototype built with Next.js and Supabase.

## Stack
- Next.js App Router + TypeScript
- Supabase Postgres Data API using a publishable key
- Server-side Nuitée integration boundary
- No application login or user accounts in the current prototype

## Environment

Copy `.env.example` to `.env.local` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NUITEE_API_KEY=
NUITEE_BASE_URL=https://api.liteapi.travel/v3.0
COMPOSIO_API_KEY=
COMPOSIO_USER_ID=luviaos-workspace
```

The publishable key is public by design. Never place a Supabase service-role or secret key in `NEXT_PUBLIC_*` variables.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Database

LuviaOS uses its own tables in the existing Supabase project:
- `public.luviaos_customers`
- `public.luviaos_quotes`
- `public.luviaos_bookings`

The current no-login prototype is a **single shared workspace**. Its three LuviaOS tables allow unauthenticated access through the publishable key so the prototype can be used without a sign-in screen. This is intentionally temporary and is **not suitable for real customer personal data or production use on a public URL**. Anyone who can reach the application can read and modify this workspace. Add authentication and tenant-level RLS before entering real customer records.

The migration `202612220002_single_workspace_no_auth.sql` changes only these three LuviaOS tables. It does not alter the other application's tables.

## Current integration status

- `/price-calendar` compares city-level hotel price indices and flexible-date flight prices across destinations. Hotel figures are indicative city averages per night, not bookable availability. Flight comparisons use the flexible-date matrix when the account is enabled; otherwise they fall back to standard live rate searches.
- `/integrations` lists connectors by workflow category and starts hosted Composio authorization flows. Configure `COMPOSIO_API_KEY` server-side and create enabled auth configs for the toolkits you intend to use. `COMPOSIO_USER_ID` defaults to `luviaos-workspace` for this shared development workspace.
- Customer, quote, booking, dashboard, finance and other agency data continue to use the existing Supabase integration.

## Security notes

- Never expose Nuitée credentials in client code.
- Never use Supabase service-role or secret keys in the browser.
- Keep real customer data out of this no-login prototype.
- Restore authentication and per-agency RLS before production use.
