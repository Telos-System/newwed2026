import { z } from "zod";
import { capabilityEnabled } from "@/server/capabilities";
import { HttpError } from "@/server/http";
import { configuredInstances, sendUazapiText } from "@/server/integrations/uazapi";
import { sha256 } from "@/server/normalization";
import { publishOutbox } from "@/server/outbox";
import type { RuntimeSecrets } from "@/server/secrets";
import { uncertainSend } from "@/server/send-outcome";
import { sameWhatsAppRecipient } from "@/server/whatsapp-phone";

const LINE_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
const RECIPIENT_KEY_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;
const PHONE_DIGITS_PATTERN = /^\d{10,15}$/;
const GROUP_JID_PATTERN = /^\d{5,30}(?:-\d{1,15})?@g\.us$/;

const recipientSchema = z.object({
  key: z.string().regex(RECIPIENT_KEY_PATTERN),
  label: z.string().trim().min(1).max(80),
  kind: z.enum(["direct", "group"]),
  target: z.string().trim().min(5).max(80),
}).transform((item, ctx) => {
  if (item.kind === "direct") {
    const digits = item.target.replace(/\D/g, "");
    if (!PHONE_DIGITS_PATTERN.test(digits)) {
      ctx.addIssue({ code: "custom", message: "Número do destinatário inválido." });
      return z.NEVER;
    }
    return { ...item, target: digits };
  }
  if (!GROUP_JID_PATTERN.test(item.target)) {
    ctx.addIssue({ code: "custom", message: "Identificador de grupo WhatsApp inválido." });
    return z.NEVER;
  }
  return item;
});

export type LeadAlertRecipient = z.infer<typeof recipientSchema>;
export type LeadAlertSource = "famtour" | "ebook";

export type LeadAlertEnv = Pick<Env, "DB" | "EVENTS_QUEUE"> & RuntimeSecrets & {
  ENVIRONMENT?: string;
  ENABLE_LEAD_ALERT?: string;
};

export type LeadSubmissionAlertInput = {
  leadId: string;
  submissionId: string;
  source: LeadAlertSource;
  editionId?: string;
  interestLabel?: string;
  submittedAt?: string;
  crmOrigin?: string;
  requestId?: string;
};

function sanitizeLine(value: string) {
  return value.replace(/[\r\n\t]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

export function safePublicOrigin(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash) return null;
    if (url.pathname !== "/") return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function resolveCrmOrigin(env: Pick<LeadAlertEnv, "PUBLIC_APP_ORIGIN" | "ENVIRONMENT">, fallbackOrigin?: string): string | null {
  return safePublicOrigin(env.PUBLIC_APP_ORIGIN)
    ?? safePublicOrigin(fallbackOrigin)
    ?? (env.ENVIRONMENT === "production" ? "https://newwed.com.br" : null);
}

export function configuredLeadAlertLineId(env: RuntimeSecrets): string | null {
  const raw = env.LEAD_ALERT_LINE_ID?.trim();
  if (!raw) return null;
  if (!LINE_ID_PATTERN.test(raw)) {
    throw new HttpError(503, "LEAD_ALERT_CONFIG_INVALID", "A linha de WhatsApp configurada para avisos de lead é inválida.");
  }
  return raw;
}

export function configuredLeadAlertRecipients(env: RuntimeSecrets): LeadAlertRecipient[] {
  if (!env.LEAD_ALERT_RECIPIENTS?.trim()) return [];
  try {
    const parsed = z.array(recipientSchema).max(10).parse(JSON.parse(env.LEAD_ALERT_RECIPIENTS));
    const uniqueKeys = new Set(parsed.map((item) => item.key));
    const uniqueTargets = new Set(parsed.map((item) => item.target));
    if (uniqueKeys.size !== parsed.length || uniqueTargets.size !== parsed.length) throw new Error();
    return parsed;
  } catch {
    throw new HttpError(503, "LEAD_ALERT_CONFIG_INVALID", "A lista de destinatários para avisos de lead precisa ser revisada.");
  }
}

export function isInternalAlertPhone(env: RuntimeSecrets, phone: string): boolean {
  const digits = phone.replace(/\D/g, "");
  if (!PHONE_DIGITS_PATTERN.test(digits)) return false;
  try {
    return configuredLeadAlertRecipients(env).some(
      (recipient) => recipient.kind === "direct" && sameWhatsAppRecipient(recipient.target, `${digits}@s.whatsapp.net`),
    );
  } catch {
    return false;
  }
}

export function formatWhatsAppDisplay(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === 13 && digits.startsWith("55")) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith("55")) {
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (PHONE_DIGITS_PATTERN.test(digits)) return `+${digits}`;
  return sanitizeLine(raw);
}

export function formatFortalezaTimestamp(iso: string): string {
  const parsed = new Date(iso);
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(date).map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year}, ${parts.hour}:${parts.minute} (America/Fortaleza)`;
}

export function formatLeadAlertMessage(input: {
  name: string;
  phone: string;
  interest: string;
  receivedAt: string;
  leadId: string;
  crmOrigin: string | null;
}): string {
  const lines = [
    "NOVO LEAD — NEW WED",
    `Nome: ${sanitizeLine(input.name)}`,
    `WhatsApp: ${formatWhatsAppDisplay(input.phone)}`,
    `Interesse/Famtour: ${sanitizeLine(input.interest)}`,
    `Recebido em: ${formatFortalezaTimestamp(input.receivedAt)}`,
  ];
  if (input.crmOrigin) {
    lines.push(`CRM: ${input.crmOrigin}/admin?lead=${encodeURIComponent(input.leadId)}`);
  }
  return lines.join("\n");
}

export async function enqueueLeadWhatsAppAlerts(env: LeadAlertEnv, input: LeadSubmissionAlertInput) {
  if (!capabilityEnabled(env, "leadAlert")) return { queued: 0, skipped: "disabled" as const };
  const lineId = configuredLeadAlertLineId(env);
  const recipients = configuredLeadAlertRecipients(env);
  if (!lineId || !recipients.length) return { queued: 0, skipped: "unconfigured" as const };

  const instances = configuredInstances(env);
  if (!instances.some((item) => item.id === lineId)) {
    throw new HttpError(503, "LEAD_ALERT_CONFIG_INVALID", "A linha de WhatsApp para avisos de lead não está em UAZAPI_INSTANCES.");
  }

  const now = new Date().toISOString();
  let queued = 0;

  for (const recipient of recipients) {
    const dedupeKey = `lead.alert.whatsapp:${input.submissionId}:${recipient.key}`;
    const eventId = `lead-alert:${await sha256(dedupeKey)}`;
    const payload = {
      deliveryId: eventId,
      leadId: input.leadId,
      submissionId: input.submissionId,
      source: input.source,
      editionId: input.editionId,
      interestLabel: input.interestLabel,
      submittedAt: input.submittedAt ?? now,
      crmOrigin: input.crmOrigin,
      recipientKey: recipient.key,
      requestId: input.requestId,
    };

    await env.DB.batch([
      env.DB.prepare(`INSERT OR IGNORE INTO outbox_events
        (id,type,aggregate_id,dedupe_key,payload_json,attempts,request_id,created_at)
        VALUES (?,'lead.alert.whatsapp',?,?,?,0,?,?)`)
        .bind(eventId, input.leadId, dedupeKey, JSON.stringify(payload), input.requestId ?? null, now),
      env.DB.prepare(`INSERT OR IGNORE INTO lead_alert_deliveries
        (id,outbox_event_id,lead_id,submission_id,source,recipient_key,recipient_kind,recipient_label,recipient_target,whatsapp_instance_id,status,request_id,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,'PENDING',?,?,?)`)
        .bind(eventId, eventId, input.leadId, input.submissionId, input.source, recipient.key, recipient.kind, recipient.label, recipient.target, lineId, input.requestId ?? null, now, now),
    ]);

    const pending = await env.DB.prepare("SELECT published_at,dispatch_state FROM outbox_events WHERE id=?")
      .bind(eventId).first<{ published_at: string | null; dispatch_state: string }>();
    if (pending && !pending.published_at && pending.dispatch_state === "PENDING") {
      const published = await publishOutbox(env, {
        id: eventId,
        type: "lead.alert.whatsapp",
        deliveryId: eventId,
        leadId: input.leadId,
        submissionId: input.submissionId,
        recipientKey: recipient.key,
        requestId: input.requestId,
      });
      if (published) queued += 1;
    }
  }

  return { queued, skipped: null };
}

type StoredDelivery = {
  id: string;
  outbox_event_id: string;
  lead_id: string;
  submission_id: string;
  source: string;
  recipient_key: string;
  recipient_kind: string;
  recipient_label: string;
  recipient_target: string;
  whatsapp_instance_id: string;
  status: string;
  created_at: string;
  lead_name: string;
  lead_phone: string;
  edition_name: string | null;
  outbox_payload: string;
};

export async function processLeadWhatsAppAlert(env: LeadAlertEnv, outboxEventId: string, fetcher: typeof fetch = fetch) {
  const delivery = await env.DB.prepare(`SELECT d.*,
      l.name AS lead_name, l.phone AS lead_phone,
      e.name AS edition_name, o.payload_json AS outbox_payload
    FROM lead_alert_deliveries d
    JOIN leads l ON l.id = d.lead_id
    JOIN outbox_events o ON o.id = d.outbox_event_id
    LEFT JOIN editions e ON e.id = coalesce(json_extract(o.payload_json, '$.editionId'), l.edition_id)
    WHERE d.outbox_event_id = ?`)
    .bind(outboxEventId).first<StoredDelivery>();

  if (!delivery) return { sent: false as const, paused: true };
  if (delivery.status === "SENT") return { sent: true as const, duplicate: true };
  if (["SENDING", "SEND_UNKNOWN"].includes(delivery.status)) return { sent: false as const, uncertain: true };
  if (delivery.status === "FAILED") return { sent: false as const, status: "FAILED" as const };

  const startedAt = new Date().toISOString();
  const claimed = await env.DB.prepare(`UPDATE lead_alert_deliveries
    SET status='SENDING', send_started_at=?, attempts=attempts+1, last_error_code=NULL, last_error=NULL, updated_at=?
    WHERE id=? AND status='PENDING'`)
    .bind(startedAt, startedAt, delivery.id).run();
  if (!claimed.meta.changes) return { sent: false as const, paused: true };

  const payload = JSON.parse(delivery.outbox_payload) as {
    interestLabel?: string;
    submittedAt?: string;
    crmOrigin?: string;
  };
  const interest = payload.interestLabel
    ?? delivery.edition_name
    ?? (delivery.source === "ebook" ? "E-book Destinos" : "Pré-inscrição Famtour");
  const text = formatLeadAlertMessage({
    name: delivery.lead_name,
    phone: delivery.lead_phone,
    interest,
    receivedAt: payload.submittedAt ?? delivery.created_at,
    leadId: delivery.lead_id,
    crmOrigin: resolveCrmOrigin(env, payload.crmOrigin),
  });

  try {
    const response = await sendUazapiText(env, delivery.whatsapp_instance_id, delivery.recipient_target, text, fetcher, "automated");
    const providerMessageId = response.messages[0].id;
    const sentAt = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare(`UPDATE lead_alert_deliveries
        SET status='SENT', provider_message_id=?, sent_at=?, last_error_code=NULL, last_error=NULL, updated_at=?
        WHERE id=? AND status='SENDING'`)
        .bind(providerMessageId, sentAt, sentAt, delivery.id),
      env.DB.prepare("UPDATE outbox_events SET last_error=NULL WHERE id=?").bind(outboxEventId),
    ]);
    return { sent: true as const, providerMessageId };
  } catch (error) {
    const uncertain = uncertainSend(error);
    const failedAt = new Date().toISOString();
    const errorCode = error instanceof HttpError ? error.code : "LEAD_ALERT_SEND_FAILED";
    const errorMessage = (error instanceof Error ? error.message : "Não foi possível enviar o aviso de lead.").slice(0, 1000);
    await env.DB.batch([
      env.DB.prepare(`UPDATE lead_alert_deliveries
        SET status=?, last_error_code=?, last_error=?, failed_at=?, updated_at=?
        WHERE id=? AND status='SENDING'`)
        .bind(uncertain ? "SEND_UNKNOWN" : "FAILED", errorCode, errorMessage, failedAt, failedAt, delivery.id),
      env.DB.prepare("UPDATE outbox_events SET last_error=? WHERE id=?").bind(errorMessage, outboxEventId),
    ]);
    return { sent: false as const, uncertain, status: uncertain ? "SEND_UNKNOWN" as const : "FAILED" as const };
  }
}
