import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "");
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
function encryptionKey() {
  const raw = process.env.LUVIAOS_PII_ENCRYPTION_KEY ?? "";
  const key = /^[a-f0-9]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("LUVIAOS_PII_ENCRYPTION_KEY doit contenir une clé AES-256 de 32 octets (base64 ou hex).");
  return key;
}
export function encryptPosPayload(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
}
export function decryptPosPayload<T>(value: string): T {
  const [iv, tag, data] = value.split(".");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64"));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8")) as T;
}
async function db(path: string, init: RequestInit = {}) {
  if (!supabaseUrl || !serviceKey) throw new Error("Le stockage sécurisé POS exige SUPABASE_SERVICE_ROLE_KEY côté serveur.");
  const response = await fetch(supabaseUrl + "/rest/v1/" + path, {
    ...init, headers: { apikey: serviceKey, ...(serviceKey.startsWith("sb_secret_") ? {} : { Authorization: "Bearer " + serviceKey }), "Content-Type": "application/json", Prefer: "return=representation", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  const raw = await response.text();
  if (!response.ok) throw new Error("Stockage sécurisé POS HTTP " + response.status + ": " + raw.slice(0, 400));
  return raw ? JSON.parse(raw) as unknown : [];
}
export async function savePosSecureRecord(id: string, type: string, payload: unknown, status: string, bookingId?: string) {
  const rows = await db("luviaos_pos_secure_records?on_conflict=id", {
    method: "POST", headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({ id, record_type: type, payload_encrypted: encryptPosPayload(payload), status, booking_id: bookingId ?? null, updated_at: new Date().toISOString(), expires_at: (type === "FLIGHT_CHECKOUT" || type === "BOOKING_CHECKOUT") ? new Date(Date.now() + 30 * 60 * 1000).toISOString() : null }),
  }) as Array<{id:string}>;
  return rows[0];
}
export async function getPosSecureRecord<T>(id: string) {
  const rows = await db("luviaos_pos_secure_records?id=eq." + encodeURIComponent(id) + "&select=id,record_type,payload_encrypted,status,booking_id,expires_at") as Array<{id:string;record_type:string;payload_encrypted:string;status:string;booking_id:string|null;expires_at:string|null}>;
  const row = rows[0];
  if (!row) return null;
  if (row.expires_at && Date.parse(row.expires_at) < Date.now()) throw new Error("Cette session de réservation a expiré. Recommencez la vérification du tarif.");
  return { ...row, payload: decryptPosPayload<T>(row.payload_encrypted) };
}
export async function updatePosSecureStatus(id: string, status: string, bookingId?: string) {
  await db("luviaos_pos_secure_records?id=eq." + encodeURIComponent(id), {
    method: "PATCH", body: JSON.stringify({ status, ...(bookingId ? { booking_id: bookingId } : {}), expires_at: null, updated_at: new Date().toISOString() }),
  });
}
