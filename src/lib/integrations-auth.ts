import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE_NAME = "luviaos_integrations_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;

function secret() {
  const value = process.env.LUVIAOS_INTEGRATIONS_ACCESS_TOKEN;
  if (!value || value.length < 32) throw new Error("LUVIAOS_INTEGRATIONS_ACCESS_TOKEN is not configured.");
  return value;
}

function signature(expiresAt: string) {
  return createHmac("sha256", secret()).update("luviaos-integrations:" + expiresAt).digest("hex");
}

export function isValidIntegrationAccessToken(candidate: string) {
  try {
    const expected = Buffer.from(secret());
    const received = Buffer.from(candidate);
    return expected.length === received.length && timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

export async function hasIntegrationSession() {
  try {
    const jar = await cookies();
    const raw = jar.get(COOKIE_NAME)?.value ?? "";
    const [expiresAt, suppliedSignature] = raw.split(".");
    if (!expiresAt || !suppliedSignature || Number(expiresAt) <= Math.floor(Date.now() / 1000)) return false;
    const expected = Buffer.from(signature(expiresAt), "hex");
    const received = Buffer.from(suppliedSignature, "hex");
    return expected.length === received.length && timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

export async function createIntegrationSession() {
  const jar = await cookies();
  const expiresAt = String(Math.floor(Date.now() / 1000) + SESSION_SECONDS);
  jar.set(COOKIE_NAME, expiresAt + "." + signature(expiresAt), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}

export async function clearIntegrationSession() {
  const jar = await cookies();
  jar.set(COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}
