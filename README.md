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

## Integrated booking flow

There is no separate point-of-sale search screen. Reservation starts from the existing live product journey:

- Hotels: search results → hotel details → room/rate selection → `/booking/checkout`.
- Flights: live search results → itinerary details → selected offer → `/booking/checkout`.
- The checkout asks for the traveler/contact identity, supports passport-photo OCR, rechecks availability and price with Nuitee, creates a temporary prebook, then confirms payment and booking.
- Hotel booking uses Nuitee `/rates/prebook` → payment → `/rates/book`. Flight booking uses `/flights/verify` → `/flights/prebooks` → payment → `/flights/bookings`.
- Passenger and checkout data are encrypted with AES-256-GCM in the server-only secure booking store. The uploaded passport image is sent to Google Cloud Vision for OCR and is not persisted by LuviaOS.
- The booking confirmation screen exposes a printable voucher (browser Print → Save as PDF), email delivery through Resend, and a WhatsApp share link that opens WhatsApp so the operator can choose the recipient.

## Payment and supplier coverage

- Current bookable supplier flows in this checkout: Nuitee flights and hotels.
- Nuitee's customer payment flow currently uses the Stripe PaymentIntent returned by its prebook endpoint. This is the supplier's payment integration, not an independent LuviaOS payment gateway.
- Bank transfer, PayPal and Mobile Money are not yet wired as real payment providers. They must not be shown as paid until the selected provider confirms settlement. Mobile Money requires selecting an aggregator/provider and obtaining its credentials.
- Experiences currently have search only; their booking-options → prebook → payment → book flow still needs to be connected.
- Cars and buses have no supplier search/booking API connected in this repository yet. Do not present manual records as supplier reservations.
- Nuitee can return `PENDING_CONFIRMATION`; a voucher is presented as confirmed only after the provider returns `CONFIRMED`.

Configure server-side variables before enabling live booking: `NUITEE_API_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `GOOGLE_VISION_API_KEY`, `RESEND_API_KEY`, `LUVIAOS_EMAIL_FROM`, `SUPABASE_SECRET_KEY` (or legacy `SUPABASE_SERVICE_ROLE_KEY`), `LUVIAOS_PII_ENCRYPTION_KEY`, and `LUVIAOS_INTEGRATIONS_ACCESS_TOKEN`. Never commit real keys to Git.

The secure booking table denies access to `anon` and `authenticated` roles. Passenger and checkout payloads are encrypted before storage; the service-role key and encryption key must remain server-only. Generate a unique 32-byte encryption key and store it as base64 or 64-character hex.

## Security notes

- Never expose Nuitée credentials in client code.
- Never use Supabase service-role or secret keys in the browser.
- Keep real customer data out of this no-login prototype.
- Restore authentication and per-agency RLS before production use.
