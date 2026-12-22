"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const accessCookie = "luviaos_access_token";
const refreshCookie = "luviaos_refresh_token";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase URL or publishable key is missing.");
  return { url: url.replace(/\/$/, ""), key };
}

function cookieOptions(maxAge: number) {
  return { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax" as const, path: "/", maxAge };
}

async function saveSession(data: { access_token?: string; refresh_token?: string; expires_in?: number }) {
  if (!data.access_token || !data.refresh_token) return false;
  const jar = await cookies();
  jar.set(accessCookie, data.access_token, cookieOptions(data.expires_in ?? 3600));
  jar.set(refreshCookie, data.refresh_token, cookieOptions(60 * 60 * 24 * 30));
  return true;
}

export async function signIn(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const requestedNext = String(form.get("next") ?? "/");
  const next = requestedNext.startsWith("/") && !requestedNext.startsWith("//") ? requestedNext : "/";
  if (!email || password.length < 8) redirect("/login?error=credentials");
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }), cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok || !await saveSession(data)) redirect("/login?error=invalid");
  redirect(next);
}

export async function signUp(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email.includes("@") || password.length < 10) redirect("/login?mode=signup&error=signup");
  const { url, key } = config();
  const response = await fetch(`${url}/auth/v1/signup`, {
    method: "POST", headers: { apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }), cache: "no-store",
  });
  const data = await response.json();
  if (!response.ok) redirect("/login?mode=signup&error=signup");
  if (await saveSession(data)) redirect("/");
  redirect("/login?registered=1");
}

export async function signOut() {
  const { url, key } = config();
  const jar = await cookies();
  const token = jar.get(accessCookie)?.value;
  if (token) await fetch(`${url}/auth/v1/logout`, { method: "POST", headers: { apikey: key, Authorization: `Bearer ${token}` }, cache: "no-store" }).catch(() => undefined);
  jar.delete(accessCookie);
  jar.delete(refreshCookie);
  redirect("/login");
}
