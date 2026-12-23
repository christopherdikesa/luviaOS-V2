import { NextResponse } from "next/server";
import { hasIntegrationSession } from "@/lib/integrations-auth";
import { COMPOSIO_USER_ID, composio, executeComposioTool, getComposioItems, getToolkitTools, listConnectedAccounts } from "@/lib/composio";

export const dynamic = "force-dynamic";

function mapSendArguments(tool: Record<string, unknown>, input: { recipient: string; subject: string; body: string }) {
  const schema = tool.input_parameters && typeof tool.input_parameters === "object"
    ? tool.input_parameters as Record<string, Record<string, unknown>>
    : {};
  const args: Record<string, unknown> = {};
  for (const [key, definition] of Object.entries(schema)) {
    const name = key.toLowerCase();
    if (/(^to$|to_email|recipient|email_to|^email$)/.test(name) && !/(from|sender)/.test(name)) {
      args[key] = definition.type === "array" ? [input.recipient] : input.recipient;
    } else if (name.includes("subject")) args[key] = input.subject;
    else if (/(body|message|content|text)/.test(name)) args[key] = input.body;
    else if (name === "userid" || name === "user_id") args[key] = "me";
    else if (definition.default !== undefined) args[key] = definition.default;
    else if (Array.isArray(definition.enum) && definition.enum.length) args[key] = definition.enum[0];
  }
  const missing = Object.entries(schema).filter(([key, definition]) => definition.required === true && args[key] === undefined).map(([key]) => key);
  if (missing.length) throw new Error("Les champs requis de l’action Composio n’ont pas pu être déterminés : " + missing.join(", "));
  return args;
}

export async function POST(request: Request) {
  if (!(await hasIntegrationSession())) return NextResponse.json({ error: "Accès au workspace requis." }, { status: 401 });
  try {
    const body = await request.json() as {
      action?: string; connectedAccountId?: string; toolSlug?: string; arguments?: Record<string, unknown>;
      recipient?: string; subject?: string; message?: string;
    };
    const accountId = String(body.connectedAccountId ?? "");
    if (!accountId) return NextResponse.json({ error: "Compte connecté requis." }, { status: 400 });
    const accounts = await listConnectedAccounts();
    const account = accounts.find(row => String(row.id ?? row.nanoid ?? "") === accountId);
    if (!account || account.user_id !== COMPOSIO_USER_ID) return NextResponse.json({ error: "Ce compte n’appartient pas au workspace." }, { status: 404 });
    if (String(account.status ?? "").toUpperCase() !== "ACTIVE") return NextResponse.json({ error: "Le compte n’est pas actif. Réautorisez-le." }, { status: 409 });
    const toolkit = String((account.toolkit as { slug?: string } | undefined)?.slug ?? "");
    if (body.action === "send_email") {
      const recipient = String(body.recipient ?? "").trim();
      const subject = String(body.subject ?? "").trim();
      const message = String(body.message ?? "").trim();
      if (!recipient || !subject || !message) return NextResponse.json({ error: "Destinataire, objet et message sont obligatoires." }, { status: 400 });
      if (!["gmail", "outlook", "microsoft_365"].includes(toolkit)) return NextResponse.json({ error: "Choisissez un compte Gmail ou Outlook actif." }, { status: 400 });
      const tools = await getToolkitTools(toolkit);
      const candidates = tools.filter(tool => {
        const slug = String(tool.slug ?? "").toUpperCase();
        return /(SEND|CREATE).*EMAIL/.test(slug) || /(SEND).*MESSAGE/.test(slug);
      });
      const tool = candidates.find(candidate => {
        try { mapSendArguments(candidate, { recipient, subject, body: message }); return true; } catch { return false; }
      });
      if (!tool) return NextResponse.json({ error: "Aucune action d’envoi compatible n’a été trouvée pour ce compte." }, { status: 409 });
      const result = await executeComposioTool(String(tool.slug), accountId, mapSendArguments(tool, { recipient, subject, body: message }));
      return NextResponse.json({ success: true, tool: result.toolSlug });
    }
    if (body.action === "execute") {
      const slug = String(body.toolSlug ?? "").trim().toUpperCase();
      if (!/^[A-Z0-9_]{3,120}$/.test(slug)) return NextResponse.json({ error: "Slug d’action invalide." }, { status: 400 });
      const args = body.arguments && typeof body.arguments === "object" ? body.arguments : {};
      const result = await executeComposioTool(slug, accountId, args);
      return NextResponse.json({ success: true, result: result.result });
    }
    return NextResponse.json({ error: "Action inconnue." }, { status: 400 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "L’action Composio a échoué." }, { status: 502 });
  }
}
