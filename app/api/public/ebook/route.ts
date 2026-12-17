import {env} from 'cloudflare:workers';
import {destinosEbook} from '@/content/destinos-ebook';
import {ebookLeadSchema} from '@/features/leads/ebook-schema';
import {capabilityEnabled, requireCapability} from '@/server/capabilities';
import {errorResponse, HttpError, json} from '@/server/http';
import {verifyTurnstile} from '@/server/integrations/turnstile';
import {safePublicOrigin} from '@/server/lead-alerts';
import {normalizeEmail, normalizePhone, sha256} from '@/server/normalization';
import {publishOutbox} from '@/server/outbox';
import {clientIp, enforceRateLimit} from '@/server/rate-limit';
import {readJsonWithLimit, requestIdFrom, responseWithRequestId} from '@/server/request-context';

function optionalIdempotencyKey(request: Request) {
  const raw = request.headers.get('idempotency-key')?.trim();
  if (!raw) return null;
  if (raw.length < 8 || raw.length > 128) throw new HttpError(400, 'INVALID_IDEMPOTENCY_KEY', 'Chave de idempotência inválida.');
  return raw;
}

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    requireCapability(env, 'publicLeads');
    const origin = request.headers.get('origin');
    const requestOrigin = new URL(request.url).origin;
    if (origin && origin !== requestOrigin) throw new HttpError(403, 'INVALID_ORIGIN', 'Origem não permitida.');
    const idempotencyKey = optionalIdempotencyKey(request);
    if (idempotencyKey) {
      const prior = await env.DB.prepare("SELECT response_json FROM idempotency_keys WHERE key=? AND scope='public_ebook'")
        .bind(idempotencyKey).first<{response_json: string}>();
      if (prior) return responseWithRequestId(json(JSON.parse(prior.response_json)), requestId);
    }
    await enforceRateLimit(env, {scope: 'public.ebook', identity: clientIp(request), limit: 5, windowSeconds: 60});
    const input = ebookLeadSchema.parse(await readJsonWithLimit(request, 8192));
    await verifyTurnstile(input.turnstileToken, request.headers.get('cf-connecting-ip'));
    const email = normalizeEmail(input.email);
    const phone = normalizePhone(input.telefone);
    const dedupeKey = await sha256(`${email}|${phone}`);
    const captureKey = await sha256(`${destinosEbook.id}|${dedupeKey}`);
    const now = new Date().toISOString();
    const leadId = crypto.randomUUID();
    const source = 'ebook-noronha';
    const landingUrl = `${requestOrigin}/destinos/inscricao/famtour-noronha-maio-2027`;
    const responseBody = {accepted: true, downloadUrl: destinosEbook.downloadUrl};
    // A captura não altera cadastro/edição/etapa de um lead existente.
    // As chaves determinísticas impedem duplicação até em requisições simultâneas.
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO leads
        (id,name,email,normalized_email,phone,normalized_phone,company,stage,consent_version,consent_at,source_system,dedupe_key,request_id,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,'NOVO',?,?,'ebook',?,?,?,?) ON CONFLICT(dedupe_key) DO NOTHING`)
        .bind(leadId,input.nome,input.email,email,input.telefone,phone,input.empresa,destinosEbook.consentVersion,now,dedupeKey,requestId,now,now),
      env.DB.prepare(`INSERT INTO lead_answers (id,lead_id,answers_json,created_at)
        SELECT ?,id,?,? FROM leads WHERE dedupe_key=? ON CONFLICT(id) DO NOTHING`)
        .bind(`ebook:${captureKey}`,JSON.stringify({origem: source, ebook: destinosEbook.title, nome: input.nome, empresa: input.empresa, email: input.email, telefone: input.telefone, consent: input.consent, finalidade: 'Receber o e-book solicitado', requestedAt: now}),now,dedupeKey),
      env.DB.prepare(`INSERT INTO pipeline_history (id,lead_id,from_stage,to_stage,actor_id,reason,created_at)
        SELECT ?,id,NULL,'NOVO',NULL,?,? FROM leads WHERE id=? ON CONFLICT(id) DO NOTHING`)
        .bind(`ebook-history:${captureKey}`,`Solicitação de e-book: ${destinosEbook.title}`,now,leadId),
      env.DB.prepare(`INSERT INTO lead_attribution (id,lead_id,touch_type,landing_url,utm_source,utm_campaign,created_at)
        SELECT ?,id,'FIRST',?,?,?,? FROM leads WHERE dedupe_key=? ON CONFLICT(lead_id,touch_type) DO NOTHING`)
        .bind(`ebook-first:${captureKey}`,landingUrl,source,destinosEbook.id,now,dedupeKey),
      env.DB.prepare(`INSERT INTO lead_attribution (id,lead_id,touch_type,landing_url,utm_source,utm_campaign,created_at)
        SELECT ?,id,'LAST',?,?,?,? FROM leads WHERE dedupe_key=? ON CONFLICT(lead_id,touch_type) DO NOTHING`)
        .bind(`ebook-last:${captureKey}`,landingUrl,source,destinosEbook.id,now,dedupeKey),
    ]);

    const persisted = await env.DB.prepare('SELECT id FROM leads WHERE dedupe_key=?').bind(dedupeKey).first<{id: string}>();
    if (idempotencyKey && persisted) {
      await env.DB.prepare("INSERT INTO idempotency_keys (key,scope,resource_id,response_json,created_at) VALUES (?,'public_ebook',?,?,?) ON CONFLICT(key) DO NOTHING")
        .bind(idempotencyKey, persisted.id, JSON.stringify(responseBody), now).run();
    }

    if (capabilityEnabled(env, 'leadAlert') && persisted) {
      const submissionId = idempotencyKey ? `ebook:${await sha256(idempotencyKey)}` : `ebook:${captureKey}`;
      const outboxId = `lead.submitted:${submissionId}`;
      const crmOrigin = safePublicOrigin(requestOrigin) ?? undefined;
      const submittedPayload = {
        leadId: persisted.id,
        submissionId,
        source: 'ebook' as const,
        interestLabel: `E-book: ${destinosEbook.title}`,
        submittedAt: now,
        crmOrigin,
        requestId,
      };
      await env.DB.prepare(`INSERT OR IGNORE INTO outbox_events
        (id,type,aggregate_id,dedupe_key,payload_json,attempts,request_id,created_at)
        VALUES (?,'lead.submitted',?,?,?,0,?,?)`)
        .bind(outboxId, persisted.id, outboxId, JSON.stringify(submittedPayload), requestId, now).run();
      const pending = await env.DB.prepare('SELECT published_at FROM outbox_events WHERE id=?')
        .bind(outboxId).first<{published_at: string | null}>();
      if (pending && !pending.published_at) {
        await publishOutbox(env, {id: outboxId, type: 'lead.submitted', ...submittedPayload});
      }
    }

    return responseWithRequestId(json(responseBody), requestId);
  } catch (error) {
    return responseWithRequestId(errorResponse(error, requestId), requestId);
  }
}
