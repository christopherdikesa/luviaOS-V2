import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const API_BASE = "https://backend.composio.dev/api/v3.1";
const userId = process.env.COMPOSIO_USER_ID || "luviaos-workspace";

const catalog = [
  { id: "gmail", name: "Gmail", toolkit: "gmail", categories: ["inbox"], description: "E-mails entrants, réponses et suivi des conversations." },
  { id: "outlook", name: "Outlook", toolkit: "outlook", categories: ["inbox", "calendar"], description: "E-mails et calendrier Microsoft Outlook." },
  { id: "slack", name: "Slack", toolkit: "slack", categories: ["communication"], description: "Messages, canaux et conversations d’équipe." },
  { id: "teams", name: "Microsoft Teams", toolkit: "microsoft_teams", categories: ["communication", "inbox"], description: "Chats, canaux, réunions et collaboration Microsoft Teams." },
  { id: "microsoft-365", name: "Microsoft 365", toolkit: "microsoft_365", categories: ["inbox", "contacts", "calendar", "communication", "management"], description: "Suite Microsoft Graph : Outlook, Teams, calendrier, contacts et fichiers." },
  { id: "whatsapp", name: "WhatsApp", toolkit: "whatsapp", categories: ["communication", "inbox"], description: "Conversations WhatsApp et échanges clients." },
  { id: "google-contacts", name: "Google Contacts", toolkit: "googlecontacts", categories: ["contacts"], description: "Carnet d’adresses et contacts Google." },
  { id: "google-calendar", name: "Google Calendar", toolkit: "googlecalendar", categories: ["calendar"], description: "Événements, disponibilités et rendez-vous." },
  { id: "hubspot", name: "HubSpot", toolkit: "hubspot", categories: ["crm"], description: "Contacts, entreprises, deals et pipeline commercial." },
  { id: "salesforce", name: "Salesforce", toolkit: "salesforce", categories: ["crm"], description: "CRM, comptes, opportunités et activités commerciales." },
  { id: "pipedrive", name: "Pipedrive", toolkit: "pipedrive", categories: ["crm"], description: "Leads, activités et progression des ventes." },
  { id: "quickbooks", name: "QuickBooks", toolkit: "quickbooks", categories: ["finance"], description: "Factures, dépenses, clients et comptabilité." },
  { id: "xero", name: "Xero", toolkit: "xero", categories: ["finance"], description: "Comptabilité, facturation et rapprochement." },
  { id: "stripe", name: "Stripe", toolkit: "stripe", categories: ["finance"], description: "Paiements, remboursements et transactions." },
  { id: "notion", name: "Notion", toolkit: "notion", categories: ["management"], description: "Notes, documents, bases de connaissances et opérations." },
  { id: "trello", name: "Trello", toolkit: "trello", categories: ["management"], description: "Tableaux, cartes et suivi des opérations." },
  { id: "asana", name: "Asana", toolkit: "asana", categories: ["management"], description: "Projets, tâches, échéances et coordination." },
] as const;

type RemoteItem = Record<string, unknown>;
const getItems = (value: unknown): RemoteItem[] =>
  value && typeof value === "object" && Array.isArray((value as { items?: unknown }).items)
    ? (value as { items: RemoteItem[] }).items : [];

async function composio(path: string, init: RequestInit = {}) {
  const key = process.env.COMPOSIO_API_KEY;
  if (!key) throw new Error("COMPOSIO_API_KEY n’est pas configurée.");
  const response = await fetch(API_BASE + path, {
    ...init,
    headers: {
      "x-api-key": key,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20000),
  });
  const text = await response.text();
  let result: unknown = {};
  try { result = text ? JSON.parse(text) : {}; } catch { result = { message: text }; }
  if (!response.ok) {
    const payload = result && typeof result === "object" ? result as Record<string, unknown> : {};
    const nestedError = payload.error && typeof payload.error === "object"
      ? payload.error as Record<string, unknown>
      : {};
    const message = String(nestedError.message ?? payload.message ?? payload.detail ?? "réponse sans message");
    const code = nestedError.code ?? payload.code;
    throw new Error("Composio " + path.split("?")[0] + " → HTTP " + response.status + (code ? " (" + String(code) + ")" : "") + ": " + message);
  }
  return result;
}

async function loadComposio() {
  // Fetch the first page without array-valued filters. Composio's REST query
  // parser expects array query parameters in its own serialization format;
  // applying filters locally avoids rejecting single-value user_ids or a
  // comma-joined toolkit_slugs value on some API deployments.
  const [authResponse, accountResponse] = await Promise.all([
    composio("/auth_configs?limit=200"),
    composio("/connected_accounts?limit=200"),
  ]);
  const authConfigs = getItems(authResponse).filter(auth =>
    auth.is_composio_managed === true,
  );
  const accounts = getItems(accountResponse).filter(account => account.user_id === userId);
  return { authConfigs, accounts };
}

export async function GET() {
  if (!process.env.COMPOSIO_API_KEY) {
    return NextResponse.json({
      configured: false,
      userId,
      integrations: catalog.map(item => ({ ...item, connected: false, available: false, accounts: [] })),
    });
  }
  try {
    const { authConfigs, accounts } = await loadComposio();
    const integrations = catalog.map(item => {
      const config = authConfigs.find(auth =>
        String((auth.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === item.toolkit.toLowerCase() &&
        String(auth.status ?? "ENABLED").toUpperCase() === "ENABLED",
      );
      const connected = accounts.filter(account =>
        String((account.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === item.toolkit.toLowerCase(),
      ).map(account => ({
        id: String(account.id ?? ""),
        alias: String(account.alias ?? item.name),
        status: String(account.status ?? "UNKNOWN"),
      }));
      return { ...item, available: Boolean(config), connected: connected.some(account => account.status === "ACTIVE"), accounts: connected };
    });
    return NextResponse.json({ configured: true, userId, integrations });
  } catch (error) {
    return NextResponse.json({
      configured: true,
      error: error instanceof Error ? error.message : "Impossible de contacter Composio.",
      integrations: catalog.map(item => ({ ...item, connected: false, available: false, accounts: [] })),
    }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!process.env.COMPOSIO_API_KEY) {
    return NextResponse.json({ error: "Ajoutez COMPOSIO_API_KEY aux variables d’environnement du projet pour activer les connexions Composio." }, { status: 503 });
  }
  try {
    const body = await request.json() as { toolkit?: string };
    const toolkit = String(body.toolkit ?? "").trim().toLowerCase();
    const integration = catalog.find(item => item.toolkit === toolkit);
    if (!integration) return NextResponse.json({ error: "Intégration inconnue." }, { status: 400 });

    const configsQuery = new URLSearchParams({
      toolkit_slug: toolkit,
      is_composio_managed: "true",
      limit: "50",
    });
    // composio() already prefixes API_BASE (/api/v3.1), so pass only
    // the endpoint-relative path here to avoid duplicating the API version.
    const configsResponse = await composio("/auth_configs?" + configsQuery.toString());
    const authConfig = getItems(configsResponse).find(config =>
      String((config.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === toolkit &&
      String(config.status ?? "ENABLED").toUpperCase() === "ENABLED",
    );
    if (!authConfig?.id) {
      return NextResponse.json({
        error: "Aucune configuration d’authentification active n’a été trouvée pour " + integration.name + ". Activez une configuration Composio pour ce toolkit.",
      }, { status: 409 });
    }

    const callbackUrl = new URL("/integrations?connected=1", request.url).toString();
    const link = await composio("/connected_accounts/link", {
      method: "POST",
      body: JSON.stringify({
        auth_config_id: String(authConfig.id),
        user_id: userId,
        alias: "luviaos-" + toolkit + "-" + Date.now(),
        callback_url: callbackUrl,
      }),
    }) as { redirect_url?: string; link_token?: string };
    if (!link.redirect_url) throw new Error("Composio n’a pas retourné de lien d’autorisation.");
    return NextResponse.json({ redirectUrl: link.redirect_url });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "La connexion Composio a échoué." }, { status: 502 });
  }
}
