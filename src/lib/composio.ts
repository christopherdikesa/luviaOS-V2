import "server-only";

export const COMPOSIO_API_BASE = "https://backend.composio.dev/api/v3.1";
export const COMPOSIO_USER_ID = process.env.COMPOSIO_USER_ID || "luviaos-workspace";

export type ComposioItem = Record<string, unknown>;

export function getComposioItems(value: unknown): ComposioItem[] {
  if (!value || typeof value !== "object") return [];
  const items = (value as { items?: unknown }).items;
  return Array.isArray(items) ? items.filter(x => x && typeof x === "object") as ComposioItem[] : [];
}

export async function composio<T = Record<string, unknown>>(path: string, init: RequestInit = {}): Promise<T> {
  const key = process.env.COMPOSIO_API_KEY;
  if (!key) throw new Error("COMPOSIO_API_KEY n’est pas configurée sur cet environnement.");
  const normalizedPath = path.startsWith("/") ? path : "/" + path;
  const response = await fetch(COMPOSIO_API_BASE + normalizedPath, {
    ...init,
    headers: {
      "x-api-key": key,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    cache: "no-store",
    signal: init.signal ?? AbortSignal.timeout(45000),
  });
  const raw = await response.text();
  let payload: unknown = {};
  try { payload = raw ? JSON.parse(raw) : {}; } catch { payload = { message: raw.slice(0, 1200) }; }
  if (!response.ok) {
    const root = payload && typeof payload === "object" ? payload as Record<string, unknown> : {};
    const nested = root.error && typeof root.error === "object" ? root.error as Record<string, unknown> : {};
    const message = String(nested.message ?? root.message ?? root.detail ?? "réponse sans message");
    const code = nested.code ?? root.code;
    throw new Error("Composio " + normalizedPath.split("?")[0] + " → HTTP " + response.status + (code ? " (" + String(code) + ")" : "") + ": " + message);
  }
  return payload as T;
}

export async function listConnectedAccounts() {
  const response = await composio<{ items?: ComposioItem[] }>("/connected_accounts?limit=200");
  return getComposioItems(response).filter(account => account.user_id === COMPOSIO_USER_ID);
}

export async function getToolkitTools(toolkit: string) {
  const params = new URLSearchParams({ toolkit_slug: toolkit, toolkit_versions: "latest", limit: "100" });
  const response = await composio<{ items?: ComposioItem[] }>("/tools?" + params.toString());
  return getComposioItems(response);
}

export async function executeComposioTool(toolSlug: string, connectedAccountId: string, argumentsValue: Record<string, unknown>) {
  const accounts = await listConnectedAccounts();
  const account = accounts.find(row => String(row.id ?? row.nanoid ?? "") === connectedAccountId);
  if (!account) throw new Error("Compte connecté introuvable dans ce workspace.");
  if (String(account.status ?? "").toUpperCase() !== "ACTIVE") throw new Error("Ce compte n’est pas actif. Réautorisez-le avant de lancer une action.");
  const toolkit = String((account.toolkit as { slug?: string } | undefined)?.slug ?? "");
  const tools = await getToolkitTools(toolkit);
  const tool = tools.find(item => String(item.slug ?? "").toUpperCase() === toolSlug.toUpperCase());
  if (!tool) throw new Error("Cette action n’appartient pas au service connecté.");
  const result = await composio<Record<string, unknown>>("/tools/execute/" + encodeURIComponent(toolSlug), {
    method: "POST",
    body: JSON.stringify({
      connected_account_id: connectedAccountId,
      user_id: COMPOSIO_USER_ID,
      version: "latest",
      arguments: argumentsValue,
    }),
  });
  if (result.successful === false || result.error) {
    throw new Error(String(result.error ?? "Composio n’a pas pu exécuter cette action."));
  }
  return { toolkit, toolSlug, result };
}
