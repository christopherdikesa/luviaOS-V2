import "server-only";

import { composio, COMPOSIO_USER_ID, getComposioItems, getToolkitTools } from "@/lib/composio";
import { integrationStore } from "@/lib/integration-storage";

type RecordType = "email" | "contact" | "event";
type ToolDefinition = Record<string, unknown>;

const SUPPORTED: Record<string, RecordType[]> = {
  gmail: ["email"],
  outlook: ["email", "event"],
  microsoft_365: ["email", "contact", "event"],
  googlecontacts: ["contact"],
  googlecalendar: ["event"],
};

const ARRAY_KEYS: Record<RecordType, string[]> = {
  email: ["messages", "emails", "threads", "items", "results", "records"],
  contact: ["connections", "contacts", "people", "items", "results", "records"],
  event: ["events", "items", "calendarEvents", "results", "records"],
};

function isObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function findArray(value: unknown, keys: string[], depth = 0): Record<string, unknown>[] {
  if (depth > 5 || !isObject(value)) return [];
  for (const key of keys) {
    const candidate = value[key];
    if (Array.isArray(candidate) && candidate.some(isObject)) return candidate.filter(isObject);
  }
  for (const candidate of Object.values(value)) {
    if (isObject(candidate)) {
      const found = findArray(candidate, keys, depth + 1);
      if (found.length) return found;
    }
  }
  return [];
}

function pickString(record: Record<string, unknown>, keys: string[]) {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number") return String(value);
  }
  return "";
}

function normalizeDate(value: unknown): string | null {
  if (typeof value === "number") {
    const ms = value < 100000000000 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (typeof value === "string" && value.trim()) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }
  if (isObject(value)) return normalizeDate(value.dateTime ?? value.date ?? value.startDateTime);
  return null;
}

function sanitizePayload(record: Record<string, unknown>) {
  const blocked = /^(body|bodyhtml|raw|rawbody|htmlbody|access_token|refresh_token|token|password|secret|attachment|attachments|filedata)$/i;
  return Object.fromEntries(Object.entries(record).filter(([key]) => !blocked.test(key)));
}

function normalizeRecord(record: Record<string, unknown>, type: RecordType) {
  const id = pickString(record, ["id", "messageId", "contactId", "eventId", "resourceName", "threadId"]);
  const start = isObject(record.start) ? record.start : {};
  const timestamp = type === "email"
    ? normalizeDate(record.internalDate ?? record.receivedDateTime ?? record.date ?? record.createdTime)
    : type === "event"
      ? normalizeDate(start.dateTime ?? start.date ?? record.startDateTime ?? record.start_time ?? record.created ?? record.updated)
      : normalizeDate(record.updated ?? record.updatedAt ?? record.created ?? record.createdTime);
  const title = type === "email"
    ? pickString(record, ["subject", "name", "title"]) || "E-mail sans objet"
    : type === "contact"
      ? pickString(record, ["displayName", "fullName", "name", "title"]) || "Contact"
      : pickString(record, ["summary", "subject", "title", "name"]) || "Événement";
  const summary = type === "email"
    ? pickString(record, ["snippet", "preview", "bodyPreview", "textBody"])
    : type === "contact"
      ? pickString(record, ["email", "emailAddress", "formattedValue", "company"])
      : pickString(record, ["description", "location", "htmlLink"]);
  return {
    remote_id: id || JSON.stringify(record).slice(0, 180),
    title,
    summary,
    occurred_at: timestamp,
    payload: sanitizePayload(record),
  };
}

function buildReadArguments(tool: ToolDefinition, type: RecordType) {
  const schema = isObject(tool.input_parameters) ? tool.input_parameters : {};
  const args: Record<string, unknown> = {};
  const now = Date.now();
  const missing: string[] = [];
  for (const [key, rawDefinition] of Object.entries(schema)) {
    const definition = isObject(rawDefinition) ? rawDefinition : {};
    const lowered = key.toLowerCase();
    let value: unknown = definition.default ?? definition.example;
    if (value === undefined && Array.isArray(definition.enum) && definition.enum.length) value = definition.enum[0];
    if (value === undefined) {
      if (lowered === "userid" || lowered === "user_id") value = "me";
      else if (/(maxresults|pagesize|page_size|limit|count)$/.test(lowered)) value = 50;
      else if (lowered === "calendarid" || lowered === "calendar_id") value = "primary";
      else if (lowered === "resourceName".toLowerCase()) value = "people/me";
      else if (lowered === "personfields" || lowered === "person_fields") value = "names,emailAddresses,phoneNumbers,organizations";
      else if (lowered === "timemin" || lowered === "time_min" || lowered === "startdate") value = new Date(now - 30 * 86400000).toISOString();
      else if (lowered === "timemax" || lowered === "time_max" || lowered === "enddate") value = new Date(now + 180 * 86400000).toISOString();
      else if (lowered === "orderby" || lowered === "order_by") value = "startTime";
      else if (lowered === "singleevents" || lowered === "single_events") value = true;
      else if (lowered === "includespamtrash" || lowered === "include_spam_trash" || lowered === "showdeleted") value = false;
      else if (lowered === "q" || lowered === "query" || lowered === "searchquery") value = type === "email" ? "newer_than:30d" : "";
    }
    if (value !== undefined) args[key] = value;
    else if (definition.required === true) missing.push(key);
  }
  return missing.length ? null : args;
}

function chooseReadTool(tools: ToolDefinition[], type: RecordType) {
  const matcher = type === "email" ? /(EMAIL|MESSAGE|THREAD)/ : type === "contact" ? /(CONTACT|PEOPLE)/ : /(EVENT|CALENDAR)/;
  const candidates = tools.filter(tool => {
    const slug = String(tool.slug ?? "").toUpperCase();
    return matcher.test(slug) && /(LIST|SEARCH|FETCH|GET)/.test(slug) &&
      !/(SEND|CREATE|UPDATE|DELETE|TRASH|DRAFT|ATTACHMENT|BATCH)/.test(slug);
  }).map(tool => {
    const slug = String(tool.slug ?? "").toUpperCase();
    const args = buildReadArguments(tool, type);
    const score = (/(LIST|SEARCH)/.test(slug) ? 10 : 0) + (/FETCH/.test(slug) ? 2 : 0) - (args ? 0 : 100);
    return { tool, args, score };
  }).filter(item => item.args !== null).sort((a,b) => b.score - a.score);
  return candidates[0] ?? null;
}

export async function syncConnectedAccounts() {
  const accounts = await (async () => {
    const response = await composio<{ items?: Record<string, unknown>[] }>("/connected_accounts?limit=200");
    return getComposioItems(response).filter(account =>
      account.user_id === COMPOSIO_USER_ID && String(account.status ?? "").toUpperCase() === "ACTIVE"
    );
  })();
  const results: Array<Record<string, unknown>> = [];
  for (const account of accounts) {
    const connectedAccountId = String(account.id ?? account.nanoid ?? "");
    const toolkit = String((account.toolkit as { slug?: string } | undefined)?.slug ?? "");
    const types = SUPPORTED[toolkit] ?? [];
    if (!connectedAccountId || !types.length) continue;
    const tools = await getToolkitTools(toolkit);
    for (const type of types) {
      try {
        const selected = chooseReadTool(tools, type);
        if (!selected) throw new Error("Aucune action de lecture compatible n’a été trouvée pour " + toolkit + " (" + type + ").");
        const execution = await composio<Record<string, unknown>>("/tools/execute/" + encodeURIComponent(String(selected.tool.slug)), {
          method: "POST",
          body: JSON.stringify({
            connected_account_id: connectedAccountId,
            user_id: COMPOSIO_USER_ID,
            version: "latest",
            arguments: selected.args,
          }),
          signal: AbortSignal.timeout(90000),
        });
        if (execution.successful === false || execution.error) throw new Error(String(execution.error ?? "Échec d’exécution Composio."));
        const records = findArray(execution.data ?? execution, ARRAY_KEYS[type]).slice(0, 100).map(item => normalizeRecord(item, type));
        const stored = await integrationStore("upsert_records", {
          connected_account_id: connectedAccountId,
          toolkit,
          record_type: type,
          records,
        }) as { upserted?: number };
        const count = Number(stored.upserted ?? records.length);
        await integrationStore("save_sync_state", {
          connected_account_id: connectedAccountId,
          toolkit,
          record_type: type,
          status: "ok",
          records_count: count,
          last_synced_at: new Date().toISOString(),
          last_error: null,
        });
        results.push({ connectedAccountId, toolkit, recordType: type, status: "ok", records: count, tool: selected.tool.slug });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Erreur de synchronisation.";
        await integrationStore("save_sync_state", {
          connected_account_id: connectedAccountId,
          toolkit,
          record_type: type,
          status: "error",
          records_count: 0,
          last_synced_at: new Date().toISOString(),
          last_error: message.slice(0, 700),
        }).catch(() => undefined);
        results.push({ connectedAccountId, toolkit, recordType: type, status: "error", error: message });
      }
    }
  }
  return { connectedAccounts: accounts.length, results };
}
