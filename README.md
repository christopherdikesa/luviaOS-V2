# LuviaOS

LuviaOS is a Next.js travel-agency workspace backed by Supabase Auth and Postgres.

## Stack
- Next.js App Router + TypeScript
- Supabase Auth (email/password) with HTTP-only cookies
- Supabase Postgres Data API with row-level security
- Server-side Nuitée integration boundary

## Environment

Copy `.env.example` to `.env.local` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://hanqcwxmlmklikeoybif.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
NUITEE_API_KEY=
NUITEE_BASE_URL=https://api.liteapi.travel/v3.0
```

The publishable key is not a secret. Do not add a Supabase service-role or secret key to this application. Database access uses the signed-in user's JWT and RLS.

## Supabase Auth setup

In Supabase Dashboard → Authentication → URL Configuration:
- Set Site URL to the deployed LuviaOS URL.
- Add the deployed LuviaOS URL and local development URL to Redirect URLs.

Email/password signup is enabled by default. If email confirmation is enabled, a new user must confirm their email before signing in.

## Run locally

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. Create an account on the login screen.

## Database

LuviaOS uses dedicated tables in the existing `luce agent` Supabase project:
- `public.luviaos_customers`
- `public.luviaos_quotes`
- `public.luviaos_bookings`

Each row has a `user_id` referencing `auth.users`. RLS policies restrict every operation to the authenticated owner. Quote acceptance is performed by an invoker-rights Postgres function so the quote update and booking creation are atomic.

The LuviaOS tables are separate from the other tables already present in the Supabase project. Existing tables were not altered.

## Current integration status

The Supabase data layer, authentication boundary, and customer/quote/booking screens are connected. Flight and hotel search still depend on the exact Nuitée API contract enabled for the account. The flight search route intentionally returns 501 until production access and payload are confirmed.

## Security notes

- Never expose Nuitée credentials in client code.
- Never use Supabase service-role or secret keys in `NEXT_PUBLIC_*` variables.
- Keep RLS enabled on all LuviaOS tables.
- The existing project has four unrelated tables without RLS (`messages`, `pending_actions`, `artifacts`, `luce_users`). They were not modified because their access policies belong to the other application using this project.
