import "server-only";

type Json = Record<string, unknown>;

export async function integrationStore(operation: string, data: Json = {}) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const token = process.env.LUVIAOS_INTEGRATIONS_STORAGE_TOKEN;
  if (!url || !key || !token) throw new Error("Le stockage privé des intégrations n’est pas configuré.");
  const response = await fetch(url + "/rest/v1/rpc/luviaos_integration_store", {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_token: token, p_operation: operation, p_data: data }),
    cache: "no-store",
    signal: AbortSignal.timeout(25000),
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Supabase private integration storage → HTTP " + response.status + ": " + raw.slice(0, 500));
  return raw ? JSON.parse(raw) : {};
}
