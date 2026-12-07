import type { z } from "zod";
import type { checkoutContactFields } from "@/features/famtour/lib/schemas/checkout";
import { HttpError } from "@/server/http";
import { normalizeEmail, normalizePhone, sha256 } from "@/server/normalization";

type ContactDb = Pick<Env, "DB">;
type ContactFields = z.infer<typeof checkoutContactFields>;
const whatsappConsentVersion = "famtour-checkout-recovery-v1";

export function readFamtourAccess(env: ContactDb, accessHash: string) {
  return env.DB.prepare(`SELECT c.id AS contact_id, c.lead_id, c.edition_id, e.slug,
    l.normalized_email, l.normalized_phone, a.billing_document_ciphertext
    FROM famtour_checkout_access a JOIN famtour_checkout_contacts c ON c.id=a.contact_id
    JOIN leads l ON l.id=c.lead_id JOIN editions e ON e.id=c.edition_id WHERE a.access_hash=?`)
    .bind(accessHash).first<{
      contact_id:string; lead_id:string; edition_id:string; slug:string;
      normalized_email:string; normalized_phone:string; billing_document_ciphertext:string|null;
    }>();
}

export async function captureFamtourContact(env: ContactDb, accessHash: string, editionSlug: string, input: ContactFields, requestId: string) {
  const email = normalizeEmail(input.email);
  const phone = normalizePhone(input.phone);
  const prior = await readFamtourAccess(env, accessHash);
  if (prior && (prior.slug !== editionSlug || prior.normalized_email !== email || prior.normalized_phone !== phone)) {
    throw new HttpError(409, "CHECKOUT_CONTACT_CHANGED", "Os dados de contato mudaram. Inicie uma nova identificação.");
  }
  const edition = await env.DB.prepare("SELECT id FROM editions WHERE slug=? AND status='OPEN'")
    .bind(editionSlug).first<{ id:string }>();
  if (!edition) throw new HttpError(422, "EDITION_UNAVAILABLE", "Esta edição não está disponível para compra.");
  const dedupeKey = await sha256(`${email}|${phone}`);
  const now = new Date().toISOString();
  const leadId = crypto.randomUUID();
  const boundLead = `SELECT id FROM leads WHERE normalized_email=? AND normalized_phone=?
    ORDER BY (dedupe_key=?) DESC, created_at, id LIMIT 1`;
  const consentAt = input.whatsappConsent ? now : null;
  const consentVersion = input.whatsappConsent ? whatsappConsentVersion : null;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO leads
      (id,name,email,normalized_email,phone,normalized_phone,edition_id,stage,consent_version,consent_at,source_system,dedupe_key,request_id,created_at,updated_at)
      SELECT ?,?,?,?,?,?,?,'NOVO','famtour-checkout-v1',?,'platform',?,?,?,?
      WHERE NOT EXISTS (SELECT 1 FROM leads WHERE normalized_email=? AND normalized_phone=?)
      ON CONFLICT(dedupe_key) DO NOTHING`)
      .bind(leadId,input.name,email,email,input.phone,phone,edition.id,now,dedupeKey,requestId,now,now,email,phone),
    env.DB.prepare(`INSERT INTO pipeline_history (id,lead_id,from_stage,to_stage,actor_id,reason,created_at)
      SELECT ?,id,NULL,'NOVO',NULL,'Checkout do Famtour',? FROM leads WHERE id=?`)
      .bind(crypto.randomUUID(),now,leadId),
    env.DB.prepare(`INSERT INTO famtour_checkout_contacts (id,lead_id,edition_id,step,last_activity_at,created_at)
      SELECT ?,id,?,'DETAILS',?,? FROM (${boundLead}) WHERE true
      ON CONFLICT(lead_id,edition_id) DO NOTHING`)
      .bind(crypto.randomUUID(),edition.id,now,now,email,phone,dedupeKey),
    env.DB.prepare(`INSERT INTO famtour_checkout_access (access_hash,contact_id)
      SELECT ?,id FROM famtour_checkout_contacts WHERE edition_id=? AND lead_id=(${boundLead})
      ON CONFLICT(access_hash) DO NOTHING`)
      .bind(accessHash,edition.id,email,phone,dedupeKey),
    env.DB.prepare(`UPDATE famtour_checkout_contacts SET
      whatsapp_consent_at=CASE WHEN ? IS NULL THEN NULL ELSE coalesce(whatsapp_consent_at,?) END,
      whatsapp_consent_version=?,whatsapp_consent_phone=?,last_activity_at=?
      WHERE id=(SELECT contact_id FROM famtour_checkout_access WHERE access_hash=?)
      AND edition_id=? AND lead_id=(${boundLead})`)
      .bind(consentAt,consentAt,consentVersion,input.whatsappConsent ? phone : null,now,accessHash,edition.id,email,phone,dedupeKey),
  ]);
  const access = await readFamtourAccess(env, accessHash);
  if (!access || access.slug !== editionSlug || access.normalized_email !== email || access.normalized_phone !== phone) {
    throw new HttpError(409, "CHECKOUT_CONTACT_CHANGED", "Os dados de contato mudaram. Inicie uma nova identificação.");
  }
  return access;
}

export async function storeFamtourCheckoutDocument(env: ContactDb, accessHash: string, ciphertext: string) {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare("UPDATE famtour_checkout_access SET billing_document_ciphertext=? WHERE access_hash=?")
      .bind(ciphertext,accessHash),
    env.DB.prepare(`UPDATE famtour_checkout_contacts SET step='PAYMENT',last_activity_at=?
      WHERE id=(SELECT contact_id FROM famtour_checkout_access WHERE access_hash=?)`)
      .bind(now,accessHash),
  ]);
}
