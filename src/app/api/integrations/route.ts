import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { composio, COMPOSIO_USER_ID, getComposioItems } from "@/lib/composio";
import { integrationStore } from "@/lib/integration-storage";

export const dynamic = "force-dynamic";

const catalog = [
  { id: "gmail", name: "Gmail", toolkit: "gmail", icon: "gmail", categories: ["inbox"], description: "E-mails entrants, réponses et suivi des conversations." },
  { id: "outlook", name: "Outlook", toolkit: "outlook", icon: "microsoftoutlook", categories: ["inbox", "calendar"], description: "E-mails et calendrier Microsoft Outlook." },
  { id: "slack", name: "Slack", toolkit: "slack", icon: "slack", categories: ["communication"], description: "Messages, canaux et conversations d’équipe." },
  { id: "teams", name: "Microsoft Teams", toolkit: "microsoft_teams", icon: "microsoftteams", categories: ["communication", "inbox"], description: "Chats, canaux, réunions et collaboration Microsoft Teams." },
  { id: "microsoft-365", name: "Microsoft 365", toolkit: "microsoft_365", icon: "microsoft365", categories: ["inbox", "contacts", "calendar", "communication", "management"], description: "Suite Microsoft : Outlook, Teams, calendrier, contacts et fichiers." },
  { id: "whatsapp", name: "WhatsApp", toolkit: "whatsapp", icon: "whatsapp", categories: ["communication", "inbox"], description: "Conversations WhatsApp et échanges clients." },
  { id: "google-contacts", name: "Google Contacts", toolkit: "googlecontacts", icon: "googlecontacts", categories: ["contacts"], description: "Carnet d’adresses et contacts Google." },
  { id: "google-calendar", name: "Google Calendar", toolkit: "googlecalendar", icon: "googlecalendar", categories: ["calendar"], description: "Événements, disponibilités et rendez-vous." },
  { id: "hubspot", name: "HubSpot", toolkit: "hubspot", icon: "hubspot", categories: ["crm"], description: "Contacts, entreprises, deals et pipeline commercial." },
  { id: "salesforce", name: "Salesforce", toolkit: "salesforce", icon: "salesforce", categories: ["crm"], description: "CRM, comptes, opportunités et activités commerciales." },
  { id: "pipedrive", name: "Pipedrive", toolkit: "pipedrive", icon: "pipedrive", categories: ["crm"], description: "Leads, activités et progression des ventes." },
  { id: "quickbooks", name: "QuickBooks", toolkit: "quickbooks", icon: "quickbooks", categories: ["finance"], description: "Factures, dépenses, clients et comptabilité." },
  { id: "xero", name: "Xero", toolkit: "xero", icon: "xero", categories: ["finance"], description: "Comptabilité, facturation et rapprochement." },
  { id: "stripe", name: "Stripe", toolkit: "stripe", icon: "stripe", categories: ["finance"], description: "Paiements, remboursements et transactions." },
  { id: "notion", name: "Notion", toolkit: "notion", icon: "notion", categories: ["management"], description: "Notes, documents, bases de connaissances et opérations." },
  { id: "trello", name: "Trello", toolkit: "trello", icon: "trello", categories: ["management"], description: "Tableaux, cartes et suivi des opérations." },
  { id: "asana", name: "Asana", toolkit: "asana", icon: "asana", categories: ["management"], description: "Projets, tâches, échéances et coordination." },
] as const;

const logoDomains: Record<string, string> = {
  gmail: "mail.google.com",
  microsoftoutlook: "outlook.com",
  slack: "slack.com",
  microsoftteams: "teams.microsoft.com",
  microsoft365: "microsoft365.com",
  whatsapp: "whatsapp.com",
  googlecontacts: "contacts.google.com",
  googlecalendar: "calendar.google.com",
  hubspot: "hubspot.com",
  salesforce: "salesforce.com",
  pipedrive: "pipedrive.com",
  quickbooks: "quickbooks.intuit.com",
  xero: "xero.com",
  stripe: "stripe.com",
  notion: "notion.so",
  trello: "trello.com",
  asana: "asana.com",
};
const fallbackLogo = (icon: string) => {
  const domain = logoDomains[icon];
  return domain
    ? "https://www.google.com/s2/favicons?sz=128&domain=" + domain
    : "https://cdn.simpleicons.org/" + icon;
};

export async function GET() {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  if (!process.env.COMPOSIO_API_KEY) {
    return NextResponse.json({ configured: false, integrations: catalog.map(item => ({ ...item, logo: fallbackLogo(item.icon), connected: false, available: false, accounts: [] })) });
  }
  try {
    const [authResponse, accountResponse, syncResponse] = await Promise.all([
      composio<{ items?: Record<string, unknown>[] }>("/auth_configs?limit=200"),
      composio<{ items?: Record<string, unknown>[] }>("/connected_accounts?limit=200"),
      integrationStore("list_sync_state", {}) as Promise<{ states?: Record<string, unknown>[] }>,
    ]);
    const authConfigs = getComposioItems(authResponse).filter(auth => auth.is_composio_managed === true);
    const accounts = getComposioItems(accountResponse).filter(account => account.user_id === COMPOSIO_USER_ID);
    const states = syncResponse.states ?? [];
    const integrations = catalog.map(item => {
      const config = authConfigs.find(auth =>
        String((auth.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === item.toolkit.toLowerCase() &&
        String(auth.status ?? "ENABLED").toUpperCase() === "ENABLED"
      );
      const connected = accounts.filter(account =>
        String((account.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === item.toolkit.toLowerCase()
      ).map(account => ({
        id: String(account.id ?? account.nanoid ?? ""),
        alias: String(account.alias ?? item.name),
        status: String(account.status ?? "UNKNOWN").toUpperCase(),
        createdAt: String(account.created_at ?? account.createdAt ?? ""),
      }));
      const logo = String(((config?.toolkit as { logo?: string } | undefined)?.logo) ?? (fallbackLogo(item.icon)));
      const lastSync = states.filter(state => connected.some(account => account.id === state.connected_account_id))
        .sort((a,b) => String(b.last_synced_at ?? "").localeCompare(String(a.last_synced_at ?? "")))[0] ?? null;
      return {
        ...item,
        logo,
        available: Boolean(config),
        connected: connected.some(account => account.status === "ACTIVE"),
        accounts: connected,
        lastSyncedAt: lastSync?.last_synced_at ?? null,
        syncError: lastSync?.last_error ?? null,
      };
    });
    return NextResponse.json({ configured: true, userId: COMPOSIO_USER_ID, integrations, syncStates: states });
  } catch (error) {
    return NextResponse.json({
      configured: true,
      error: error instanceof Error ? error.message : "Impossible de contacter Composio.",
      integrations: catalog.map(item => ({ ...item, logo: fallbackLogo(item.icon), connected: false, available: false, accounts: [] })),
    }, { status: 502 });
  }
}

export async function POST(request: Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  if (!process.env.COMPOSIO_API_KEY) return NextResponse.json({ error: "COMPOSIO_API_KEY n’est pas configurée." }, { status: 503 });
  try {
    const body = await request.json() as { toolkit?: string; reauthorizeAccountId?: string };
    const toolkit = String(body.toolkit ?? "").trim().toLowerCase();
    const integration = catalog.find(item => item.toolkit === toolkit);
    if (!integration) return NextResponse.json({ error: "Intégration inconnue." }, { status: 400 });
    const callbackUrl = new URL("/integrations?connected=1&toolkit=" + encodeURIComponent(toolkit), request.url).toString();
    const reauthorizeAccountId = String(body.reauthorizeAccountId ?? "").trim();
    if (reauthorizeAccountId) {
      const accounts = getComposioItems(await composio<{ items?: Record<string, unknown>[] }>("/connected_accounts?limit=200"));
      const account = accounts.find(item => String(item.id ?? item.nanoid ?? "") === reauthorizeAccountId && item.user_id === COMPOSIO_USER_ID);
      if (!account) return NextResponse.json({ error: "Ce compte n’appartient pas à ce workspace." }, { status: 404 });
      try {
        const refreshed = await composio<{ redirect_url?: string }>("/connected_accounts/" + encodeURIComponent(reauthorizeAccountId) + "/refresh", {
          method: "POST",
          body: JSON.stringify({ redirect_url: callbackUrl }),
        });
        if (refreshed.redirect_url) return NextResponse.json({ redirectUrl: refreshed.redirect_url });
      } catch {
        // The legacy refresh endpoint can be unavailable. Fall back to a fresh Connect Link below.
      }
    }
    const configsQuery = new URLSearchParams({ toolkit_slug: toolkit, is_composio_managed: "true", limit: "50" });
    const configsResponse = await composio<{ items?: Record<string, unknown>[] }>("/auth_configs?" + configsQuery.toString());
    const authConfig = getComposioItems(configsResponse).find(config =>
      String((config.toolkit as { slug?: string } | undefined)?.slug ?? "").toLowerCase() === toolkit &&
      String(config.status ?? "ENABLED").toUpperCase() === "ENABLED"
    );
    if (!authConfig?.id) {
      return NextResponse.json({ error: "Aucune configuration d’authentification active n’a été trouvée pour " + integration.name + "." }, { status: 409 });
    }
    const link = await composio<{ redirect_url?: string }>("/connected_accounts/link", {
      method: "POST",
      body: JSON.stringify({
        auth_config_id: String(authConfig.id),
        user_id: COMPOSIO_USER_ID,
        alias: "luviaos-" + toolkit + "-" + Date.now(),
        callback_url: callbackUrl,
      }),
    });
    if (!link.redirect_url) throw new Error("Composio n’a pas retourné de lien d’autorisation.");
    return NextResponse.json({ redirectUrl: link.redirect_url });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "La connexion Composio a échoué." }, { status: 502 });
  }
}

export async function DELETE(request: Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  try {
    const body = await request.json() as { connectedAccountId?: string };
    const id = String(body.connectedAccountId ?? "").trim();
    if (!id) return NextResponse.json({ error: "Identifiant de connexion requis." }, { status: 400 });
    const accounts = getComposioItems(await composio<{ items?: Record<string, unknown>[] }>("/connected_accounts?limit=200"));
    const account = accounts.find(item => String(item.id ?? item.nanoid ?? "") === id && item.user_id === COMPOSIO_USER_ID);
    if (!account) return NextResponse.json({ error: "Ce compte n’appartient pas à ce workspace." }, { status: 404 });
    await composio("/connected_accounts/" + encodeURIComponent(id) + "?revoke_on_delete=true", { method: "DELETE" });
    const cleanup = await integrationStore("clear_account_data", { connected_account_id: id });
    return NextResponse.json({ success: true, cleanup });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "La déconnexion a échoué." }, { status: 502 });
  }
}
