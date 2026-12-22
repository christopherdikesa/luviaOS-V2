/** Client Nuitée (LiteAPI v3.0), côté serveur uniquement. */
import "server-only";

const apiKey = process.env.NUITEE_API_KEY || process.env.LITEAPI_KEY;
const baseUrl = (process.env.NUITEE_BASE_URL || "https://api.liteapi.travel/v3.0").replace(/\/$/, "");

export const nuiteeConfigured = () => Boolean(apiKey);

export async function nuiteeRequest<T>(path: string, body?: unknown): Promise<T> {
  if (!apiKey) throw new Error("Clé absente : ajoutez NUITEE_API_KEY dans .env puis relancez.");
  const res = await fetch(baseUrl + path, {
    method: body ? "POST" : "GET",
    headers: { accept: "application/json", "content-type": "application/json", "X-API-Key": apiKey },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`Nuitée a répondu ${res.status} sur ${path.split("?")[0]} : ${(await res.text()).slice(0, 300)}`);
  return res.json() as Promise<T>;
}
