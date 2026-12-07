import type { CheckoutRecoveryItem } from "@/features/famtour/lib/checkout-recovery";
import { HttpError } from "@/server/http";
import { publicCheckoutResponse, readPublicCheckout } from "@/server/public-checkout";

type RecoveryDb = Pick<Env,"DB"|"ASAAS_API_URL">;
const inactivityMs = 60 * 60_000;

type RecoveryRow = Omit<CheckoutRecoveryItem,"canContact"> & {
  canContact:number; normalizedPhone:string; slug:string; checkoutId:string|null;
};

const recoveryQuery = `SELECT c.id,c.lead_id AS leadId,l.name,l.email,l.phone,l.normalized_phone AS normalizedPhone,
  e.name AS edition,e.slug,c.step,c.last_activity_at AS lastActivityAt,p.id AS checkoutId,
  CASE WHEN p.status='READY' AND p.expires_at<=? THEN 'AWAITING_CONFIRMATION' ELSE p.status END AS paymentStatus,
  (c.whatsapp_consent_at IS NOT NULL AND c.whatsapp_consent_phone=l.normalized_phone
  AND coalesce(p.status,'')<>'PAYMENT_REVIEW' AND e.status='OPEN' AND NOT EXISTS (
    SELECT 1 FROM conversations v WHERE v.channel='whatsapp' AND v.opted_out_at IS NOT NULL
    AND (v.lead_id=c.lead_id OR v.contact_phone=substr(l.normalized_phone,2))
  )) AS canContact
  FROM famtour_checkout_contacts c JOIN leads l ON l.id=c.lead_id JOIN editions e ON e.id=c.edition_id
  LEFT JOIN public_checkout_sessions p ON p.id=(
    SELECT id FROM public_checkout_sessions WHERE contact_id=c.id
    ORDER BY (status='PAYMENT_REVIEW') DESC,created_at DESC,id DESC LIMIT 1
  )
  WHERE c.last_activity_at<=?
  AND NOT EXISTS (SELECT 1 FROM public_checkout_sessions WHERE contact_id=c.id AND status='PAID')
  AND NOT EXISTS (SELECT 1 FROM checkouts WHERE lead_id=c.lead_id AND edition_id=c.edition_id AND status='PAID')`;

export async function listFamtourRecovery(env: RecoveryDb,cursor?:{at:string;id:string},now = new Date()) {
  const cutoff = new Date(now.getTime()-inactivityMs).toISOString();
  const rows = await env.DB.prepare(`${recoveryQuery}
    AND (? IS NULL OR (c.last_activity_at,c.id)>(?,?))
    ORDER BY c.last_activity_at,c.id LIMIT 51`)
    .bind(now.toISOString(),cutoff,cursor?.at??null,cursor?.at??null,cursor?.id??null).all<RecoveryRow>();
  const items = rows.results.slice(0,50).map((row):CheckoutRecoveryItem => ({
    id:row.id,leadId:row.leadId,name:row.name,email:row.email,phone:row.phone,edition:row.edition,
    step:row.step,lastActivityAt:row.lastActivityAt,paymentStatus:row.paymentStatus,canContact:Boolean(row.canContact),
  }));
  const last = items.at(-1);
  return {items,nextCursor:rows.results.length>50 && last ? {at:last.lastActivityAt,id:last.id} : null};
}

export async function famtourRecoveryDestination(env: RecoveryDb,id: string) {
  const now = new Date();
  const row = await env.DB.prepare(`${recoveryQuery} AND c.id=?`)
    .bind(now.toISOString(),new Date(now.getTime()-inactivityMs).toISOString(),id).first<RecoveryRow>();
  if (!row?.canContact || !/^\+55\d{10,11}$/.test(row.normalizedPhone)) {
    throw new HttpError(409,"RECOVERY_CONTACT_UNAVAILABLE","Este checkout já foi retomado, pago ou está sem autorização de contato.");
  }

  let purchaseUrl = new URL(`/destinos/inscricao/${encodeURIComponent(row.slug)}#checkout`,"https://newwed.com.br").href;
  if (row.checkoutId) {
    const checkout = await readPublicCheckout(env,row.checkoutId);
    if (checkout?.status==="PAID") throw new HttpError(409,"RECOVERY_CONTACT_UNAVAILABLE","Este checkout já foi pago.");
    if (checkout) purchaseUrl = publicCheckoutResponse(checkout,env.ASAAS_API_URL).checkoutUrl ?? purchaseUrl;
  }
  const whatsapp = new URL(`https://wa.me/${row.normalizedPhone.slice(1)}`);
  whatsapp.searchParams.set("text",`Olá, ${row.name.split(/\s+/)[0]}! Aqui é da New Wed. Você quer ajuda para continuar sua inscrição no ${row.edition}? Você pode retomar por aqui: ${purchaseUrl}`);
  return whatsapp.href;
}
