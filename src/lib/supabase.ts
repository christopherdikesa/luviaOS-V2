import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const accessCookie = "luviaos_access_token";

function config() {
  if (!url || !key) throw new Error("Supabase environment variables are missing.");
  return { url: url.replace(/\/$/, ""), key };
}

export type AuthUser = { id: string; email?: string };

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (!url || !key) return null;
  const { url: projectUrl, key: publishableKey } = config();
  const token = (await cookies()).get(accessCookie)?.value;
  if (!token) return null;
  const response = await fetch(`${projectUrl}/auth/v1/user`, {
    headers: { apikey: publishableKey, Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) return null;
  return response.json() as Promise<AuthUser>;
}

export async function requireUser(): Promise<AuthUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const { url, key } = config();
  const token = (await cookies()).get(accessCookie)?.value;
  if (!token) redirect("/login");
  const headers = new Headers(init.headers);
  headers.set("apikey", key);
  headers.set("Authorization", `Bearer ${token}`);
  headers.set("Content-Type", "application/json");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    ...init, headers, cache: "no-store",
  });
  if (response.status === 401) redirect("/login?error=session");
  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Supabase request failed (${response.status}): ${message.slice(0, 300)}`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export function selectRows<T>(table: string, query: Record<string, string>): Promise<T[]> {
  const params = new URLSearchParams({ select: "*", ...query });
  return request<T[]>(`${table}?${params.toString()}`);
}

export function insertRow<T>(table: string, row: Record<string, unknown>): Promise<T[]> {
  return request<T[]>(table, {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(row),
  });
}

export function updateRows<T>(table: string, filters: Record<string, string>, values: Record<string, unknown>): Promise<T[]> {
  const params = new URLSearchParams(filters);
  return request<T[]>(`${table}?${params.toString()}`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify(values),
  });
}

export function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  return request<unknown>(`rpc/${name}`, { method: "POST", body: JSON.stringify(args) });
}
