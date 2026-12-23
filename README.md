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

## POS checkout integrations

The POS includes the following integration boundaries:

- Passport photo OCR: Google Cloud Vision receives the selected image for text extraction. LuviaOS does not persist the uploaded image. The extracted text is parsed locally and must be checked against the original document.
- Flight booking: Nuitee Connect flow is `verify → prebook → Stripe confirmation → bookings → status reconciliation`. The airline ticket is not shown as issued until Nuitee reports `CONFIRMED`.
- Stripe: Nuitee creates the payment intent during prebook. The browser confirms the returned client secret with Stripe.js; the server then calls Nuitee bookings using the matching transaction ID. This is not a separate LuviaOS direct-charge integration.
- Notifications: Email uses Resend. WhatsApp uses Meta WhatsApp Cloud API. WhatsApp free-form messages require an eligible customer-service window; approved templates are needed outside it.
- Mobile Money is deliberately not enabled yet. The payment boundary is kept separate so providers can be added later without treating a manual payment note as a verified transaction.

Configure these server-side variables before enabling the integrations: `NUITEE_API_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `GOOGLE_VISION_API_KEY`, `RESEND_API_KEY`, `LUVIAOS_EMAIL_FROM`, `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`), `LUVIAOS_PII_ENCRYPTION_KEY`, and `LUVIAOS_INTEGRATIONS_ACCESS_TOKEN`. The integrations access token protects the POS API routes through an HttpOnly session cookie.

The secure POS table denies access to `anon` and `authenticated` roles. Passenger and checkout payloads are encrypted with AES-256-GCM before being stored; the service-role key and encryption key must remain server-only. Generate a unique 32-byte encryption key and store it as base64 or 64-character hex. Never commit real keys to Git.

The secure checkout migration has been applied to the linked Supabase project. Apply the same migration in any separate staging or production project before flight checkout can store sessions. This single-workspace password gate is a transitional control, not a replacement for per-agent/per-tenant Supabase Auth and tenant RLS. Do not use it as the final production identity model.

## Security notes

- Never expose Nuitée credentials in client code.
- Never use Supabase service-role or secret keys in the browser.
- Keep real customer data out of this no-login prototype.
- Restore authentication and per-agency RLS before production use.
