import { env } from "cloudflare:workers";
import { describe, expect, it, vi } from "vitest";
import { POST as submitFamtourLead } from "../../app/api/public/leads/route";
import { POST as submitEbookLead } from "../../app/api/public/ebook/route";
import { GET as leadDetail } from "../../app/api/admin/leads/[id]/route";
import { POST as reconcileOutbox } from "../../app/api/admin/operations/outbox/[id]/reconcile/route";
import { POST as retryOutbox } from "../../app/api/admin/operations/outbox/[id]/retry/route";
import { GET as failuresReport } from "../../app/api/admin/operations/failures/route";
import { destinosEbook } from "@/content/destinos-ebook";
import { dispatchEvent } from "@/server/dispatch";
import { enqueueLeadWhatsAppAlerts, processLeadWhatsAppAlert, type LeadAlertEnv } from "@/server/lead-alerts";
import { publishOutbox, type QueueEvent } from "@/server/outbox";
import { processIncomingWhatsApp } from "@/server/conversation-processing";
import { acceptUazapiWebhook, processUazapiBatch } from "@/server/uazapi-webhook";
import eventsWorker from "../../workers/events";

const TEST_CINDY = "5581999990014";
const TEST_GROUP = "120363000000000001@g.us";
const TEST_LEAD_PHONE = "5581999990077";

const alertRecipientsJson = JSON.stringify([
  { key: "cindy", label: "Cindy", kind: "direct", target: TEST_CINDY },
  { key: "grupo-newwed", label: "Grupo New Wed", kind: "group", target: TEST_GROUP },
]);

const uazapiInstancesJson = JSON.stringify([
  { id: "atendimento", name: "Atendimento New Wed", baseUrl: "https://uazapi.example/", token: "synthetic-atendimento-token" },
]);

function alertRuntime(overrides: Record<string, unknown> = {}) {
  return Object.assign(env, {
    ENABLE_LEAD_ALERT: "true",
    LEAD_ALERT_LINE_ID: "atendimento",
    LEAD_ALERT_RECIPIENTS: alertRecipientsJson,
    UAZAPI_INSTANCES: uazapiInstancesJson,
    PUBLIC_APP_ORIGIN: "https://newwed.com.br",
    ...overrides,
  }) as unknown as LeadAlertEnv & Env;
}

async function seedEditionAndLine() {
  const now = new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(`INSERT OR IGNORE INTO editions (id,slug,name,destination,starts_at,ends_at,status,capacity,created_at,updated_at)
      VALUES ('ed-alagoas','alagoas-2027','Famtour Alagoas 2027','Alagoas','2027-04-01','2027-04-05','OPEN',20,?,?)`).bind(now, now),
    env.DB.prepare(`INSERT OR IGNORE INTO editions (id,slug,name,destination,starts_at,ends_at,status,capacity,created_at,updated_at)
      VALUES ('ed-pernambuco','pernambuco-2027','Famtour Pernambuco 2027','Pernambuco','2027-06-01','2027-06-05','OPEN',20,?,?)`).bind(now, now),
    env.DB.prepare(`INSERT OR IGNORE INTO whatsapp_instances (id,name,provider,state,phone,created_at,updated_at)
      VALUES ('atendimento','Atendimento New Wed','uazapi','connected','5581988880000',?,?)`).bind(now, now),
  ]);
}

function famtourRequest(overrides: Record<string, unknown> = {}, idempotencyKey = crypto.randomUUID()) {
  const payload = {
    nome: "VALIDACAO Marina Costa",
    email: "marina@example.test",
    telefone: TEST_LEAD_PHONE,
    instagram: "marinacosta",
    empresa: "Marina Assessoria",
    cidade_estado: "PE - Recife",
    editionSlug: "alagoas-2027",
    respostas_brutas: {
      status_dw: "JA_TRABALHA",
      tem_casal_nordeste: "sim",
      destino_interesse: "Alagoas",
      expectativa: "RESPOSTA_CONFIDENCIAL_FORMULARIO",
      maior_desafio: "DESAFIO_SECRETO_DO_LEAD",
    },
    consent: { version: "2026-09-11", accepted: true },
    lgpd: true,
    landingUrl: "https://newwed.com.br/destinos",
    utm: { utm_source: "instagram" },
    ...overrides,
  };
  return new Request("https://newwed.com.br/api/public/leads", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "idempotency-key": idempotencyKey,
      "cf-connecting-ip": "198.51.100.21",
    },
    body: JSON.stringify(payload),
  });
}

function ebookRequest(idempotencyKey?: string, overrides: Record<string, unknown> = {}) {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: "https://newwed.com.br",
    "cf-connecting-ip": "198.51.100.22",
  };
  if (idempotencyKey) headers["idempotency-key"] = idempotencyKey;
  return new Request("https://newwed.com.br/api/public/ebook", {
    method: "POST",
    headers,
    body: JSON.stringify({
      nome: "VALIDACAO Carla Mendes",
      empresa: "Carla Eventos",
      email: "carla@example.test",
      telefone: "81999990088",
      consent: { accepted: true, version: destinosEbook.consentVersion },
      ...overrides,
    }),
  });
}

function adminPost(body: unknown) {
  return new Request("https://newwed.com.br/api/admin/operations", {
    method: "POST",
    headers: { origin: "https://newwed.com.br", "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function runPendingOutbox(runtime: LeadAlertEnv & Env, fetcher: typeof fetch) {
  const rows = await runtime.DB.prepare("SELECT id,type,payload_json FROM outbox_events WHERE dispatch_state IN ('PENDING','PUBLISHED') ORDER BY created_at,id")
    .all<{ id: string; type: string; payload_json: string }>();
  for (const row of rows.results) {
    const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
    await dispatchEvent(runtime, { ...parsed, id: row.id, type: row.type } as QueueEvent, async (event) => {
      if (event.type === "lead.submitted" && event.leadId) {
        const now = new Date().toISOString();
        await runtime.DB.prepare("INSERT OR IGNORE INTO activities (id,lead_id,type,title,created_at,updated_at) VALUES (?,?,'LEAD_CREATED','Pré-inscrição recebida',?,?)")
          .bind(event.id, event.leadId, now, now).run();
        if (event.submissionId) {
          await enqueueLeadWhatsAppAlerts(runtime, {
            leadId: event.leadId,
            submissionId: event.submissionId,
            source: event.source === "ebook" ? "ebook" : "famtour",
            editionId: event.editionId,
            interestLabel: event.interestLabel,
            submittedAt: event.submittedAt,
            crmOrigin: event.crmOrigin,
            requestId: event.requestId,
          });
        }
        return;
      }
      if (event.type === "lead.alert.whatsapp" && event.id) {
        return processLeadWhatsAppAlert(runtime, event.id, fetcher);
      }
      throw new Error(`Unexpected event ${event.type}`);
    });
  }
}

describe("avisos automáticos de novo lead no WhatsApp", () => {
  it("envia avisos independentes para Cindy e para o grupo sem vazar respostas nem disparar ao próprio lead", async () => {
    const runtime = alertRuntime();
    await seedEditionAndLine();

    const sentPayloads: Array<{ number: string; text: string }> = [];
    const provider = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { number: string; text: string };
      sentPayloads.push(body);
      return new Response(JSON.stringify({ messageid: `msg-${sentPayloads.length}` }), { status: 200 });
    });

    const response = await submitFamtourLead(famtourRequest());
    expect(response.status).toBe(201);
    const created = await response.json() as { leadId: string };

    // Processa lead.submitted e em seguida os dois eventos filhos lead.alert.whatsapp
    await runPendingOutbox(runtime, provider);
    await runPendingOutbox(runtime, provider);

    expect(sentPayloads).toHaveLength(2);
    expect(sentPayloads.map((item) => item.number).sort()).toEqual([TEST_GROUP, TEST_CINDY].sort());
    expect(sentPayloads.some((item) => item.number === TEST_LEAD_PHONE)).toBe(false);

    for (const item of sentPayloads) {
      expect(item.text).toContain("NOVO LEAD — NEW WED");
      expect(item.text).toContain("Nome: VALIDACAO Marina Costa");
      expect(item.text).toContain("WhatsApp: +55 (81) 99999-0077");
      expect(item.text).toContain("Interesse/Famtour: Famtour Alagoas 2027");
      expect(item.text).toContain("(America/Fortaleza)");
      expect(item.text).toContain(`CRM: https://newwed.com.br/admin?lead=${created.leadId}`);
      expect(item.text).not.toContain("RESPOSTA_CONFIDENCIAL_FORMULARIO");
      expect(item.text).not.toContain("DESAFIO_SECRETO_DO_LEAD");
    }

    const detail = await (await leadDetail(new Request(`https://newwed.com.br/api/admin/leads/${created.leadId}`), { params: Promise.resolve({ id: created.leadId }) })).json() as {
      leadAlerts: Array<{ recipient_key: string; status: string; provider_message_id: string }>;
    };
    expect(detail.leadAlerts).toHaveLength(2);
    expect(detail.leadAlerts.every((row) => row.status === "SENT" && row.provider_message_id.startsWith("uazapi:atendimento:"))).toBe(true);
  });

  it("bloqueia replay técnico mas avisa novamente em uma nova submissão válida do mesmo contato", async () => {
    const runtime = alertRuntime();
    await seedEditionAndLine();
    const provider = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ messageid: crypto.randomUUID() }), { status: 200 }));

    const sameKey = crypto.randomUUID();
    expect((await submitFamtourLead(famtourRequest({}, sameKey))).status).toBe(201);
    // Replay técnico da mesma requisição
    expect((await submitFamtourLead(famtourRequest({}, sameKey))).status).toBe(200);

    await runPendingOutbox(runtime, provider);
    await runPendingOutbox(runtime, provider);
    expect(provider).toHaveBeenCalledTimes(2);

    // Replay técnico do evento já concluído
    const alertEvents = await runtime.DB.prepare("SELECT id FROM outbox_events WHERE type='lead.alert.whatsapp'").all<{ id: string }>();
    for (const row of alertEvents.results) {
      expect(await processLeadWhatsAppAlert(runtime, row.id, provider)).toMatchObject({ sent: true, duplicate: true });
    }
    expect(provider).toHaveBeenCalledTimes(2);

    // Nova submissão válida do mesmo contato escolhendo outra edição
    expect((await submitFamtourLead(famtourRequest({ editionSlug: "pernambuco-2027" }, crypto.randomUUID()))).status).toBe(200);
    await runPendingOutbox(runtime, provider);
    await runPendingOutbox(runtime, provider);
    expect(provider).toHaveBeenCalledTimes(4);
  });

  it("dispara aviso para o popup de e-book quando habilitado e bloqueia replay por Idempotency-Key", async () => {
    const runtime = alertRuntime();
    await seedEditionAndLine();
    const sent: Array<{ number: string; text: string }> = [];
    const provider = vi.fn<typeof fetch>(async (_url, init) => {
      sent.push(JSON.parse(String(init?.body)) as { number: string; text: string });
      return new Response(JSON.stringify({ messageid: `ebook-${sent.length}` }), { status: 200 });
    });

    const key = crypto.randomUUID();
    expect((await submitEbookLead(ebookRequest(key))).status).toBe(200);
    expect((await submitEbookLead(ebookRequest(key))).status).toBe(200);

    await runPendingOutbox(runtime, provider);
    await runPendingOutbox(runtime, provider);

    expect(sent).toHaveLength(2);
    expect(sent[0].text).toContain("NOVO LEAD — NEW WED");
    expect(sent[0].text).toContain("Nome: VALIDACAO Carla Mendes");
    expect(sent[0].text).toContain(`Interesse/Famtour: E-book: ${destinosEbook.title}`);
  });

  it("isola falha no grupo sem reenviar Cindy e permite retry controlado somente do destinatário falho", async () => {
    const runtime = alertRuntime();
    await seedEditionAndLine();

    let groupFail = true;
    const targets: string[] = [];
    const provider = vi.fn<typeof fetch>(async (_url, init) => {
      const body = JSON.parse(String(init?.body)) as { number: string };
      targets.push(body.number);
      if (body.number === TEST_GROUP && groupFail) {
        return new Response(JSON.stringify({ error: "group unavailable" }), { status: 400 });
      }
      return new Response(JSON.stringify({ messageid: `ok-${targets.length}` }), { status: 200 });
    });

    expect((await submitFamtourLead(famtourRequest())).status).toBe(201);
    await runPendingOutbox(runtime, provider);
    await runPendingOutbox(runtime, provider);

    const rows = (await runtime.DB.prepare("SELECT outbox_event_id,recipient_key,status FROM lead_alert_deliveries ORDER BY recipient_key").all<{ outbox_event_id: string; recipient_key: string; status: string }>()).results;
    expect(rows.find((row) => row.recipient_key === "cindy")?.status).toBe("SENT");
    const groupRow = rows.find((row) => row.recipient_key === "grupo-newwed")!;
    expect(groupRow.status).toBe("FAILED");

    // Reenvio controlado apenas do grupo após correção
    groupFail = false;
    const retryResponse = await retryOutbox(adminPost({ reason: "VALIDACAO grupo ajustado na instância" }), { params: Promise.resolve({ id: groupRow.outbox_event_id }) });
    expect(retryResponse.status).toBe(202);
    await runPendingOutbox(runtime, provider);

    expect(targets.filter((target) => target === TEST_CINDY)).toHaveLength(1);
    expect(targets.filter((target) => target === TEST_GROUP)).toHaveLength(2);
    expect((await runtime.DB.prepare("SELECT status FROM lead_alert_deliveries WHERE outbox_event_id=?").bind(groupRow.outbox_event_id).first<{ status: string }>())?.status).toBe("SENT");
  });

  it("retém resultado incerto (timeout) sem reenvio cego e exige conciliação explícita antes de tentar novamente", async () => {
    const runtime = alertRuntime({
      LEAD_ALERT_RECIPIENTS: JSON.stringify([{ key: "cindy", label: "Cindy", kind: "direct", target: TEST_CINDY }]),
    });
    await seedEditionAndLine();

    const timeoutProvider = vi.fn<typeof fetch>(async () => { throw new Error("synthetic network timeout"); });
    expect((await submitFamtourLead(famtourRequest())).status).toBe(201);
    await runPendingOutbox(runtime, timeoutProvider);
    await runPendingOutbox(runtime, timeoutProvider);

    const delivery = (await runtime.DB.prepare("SELECT outbox_event_id,status FROM lead_alert_deliveries").first<{ outbox_event_id: string; status: string }>())!;
    expect(delivery.status).toBe("SEND_UNKNOWN");
    const outbox = (await runtime.DB.prepare("SELECT dispatch_state,hold_reason FROM outbox_events WHERE id=?").bind(delivery.outbox_event_id).first<{ dispatch_state: string; hold_reason: string }>())!;
    expect(outbox).toEqual({ dispatch_state: "HELD", hold_reason: "SEND_UNKNOWN" });

    // Retry direto antes de conciliar é bloqueado
    expect((await retryOutbox(adminPost({ reason: "VALIDACAO tentativa sem conciliar" }), { params: Promise.resolve({ id: delivery.outbox_event_id }) })).status).toBe(409);

    // Relatório operacional exibe o aviso incerto
    const report = await (await failuresReport(new Request("https://newwed.com.br/api/admin/operations/failures"))).json() as {
      counts: { uncertainLeadAlerts: number; held: number };
    };
    expect(report.counts.uncertainLeadAlerts).toBe(1);
    expect(report.counts.held).toBeGreaterThanOrEqual(1);

    // Operador confere no WhatsApp que não chegou, concilia como not-sent e só então reenvia
    expect((await reconcileOutbox(adminPost({ outcome: "not-sent", reason: "VALIDACAO conferido no aparelho da linha" }), { params: Promise.resolve({ id: delivery.outbox_event_id }) })).status).toBe(200);
    expect((await retryOutbox(adminPost({ reason: "VALIDACAO reenvio autorizado após conciliação" }), { params: Promise.resolve({ id: delivery.outbox_event_id }) })).status).toBe(202);

    const okProvider = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ messageid: "recovered-1" }), { status: 200 }));
    await runPendingOutbox(runtime, okProvider);
    expect(okProvider).toHaveBeenCalledTimes(1);
    expect((await runtime.DB.prepare("SELECT status FROM lead_alert_deliveries WHERE outbox_event_id=?").bind(delivery.outbox_event_id).first<{ status: string }>())?.status).toBe("SENT");
  });

  it("não dispara retroativamente para leads históricos e respeita pausa da flag", async () => {
    const runtime = alertRuntime({ ENABLE_LEAD_ALERT: "false" });
    await seedEditionAndLine();
    const now = new Date().toISOString();

    // Evento histórico (sem submissionId) anterior à automação
    await runtime.DB.batch([
      runtime.DB.prepare(`INSERT INTO leads (id,name,email,normalized_email,phone,normalized_phone,edition_id,stage,consent_version,consent_at,dedupe_key,created_at,updated_at)
        VALUES ('old-lead','Lead Histórico','old@example.test','old@example.test','5581999990000','+5581999990000','ed-alagoas','NOVO','2026-09-11',?,'old-key',?,?)`).bind(now, now, now),
      runtime.DB.prepare(`INSERT INTO outbox_events (id,type,aggregate_id,payload_json,attempts,created_at)
        VALUES ('old-submitted','lead.submitted','old-lead',?,0,?)`).bind(JSON.stringify({ leadId: "old-lead", editionId: "ed-alagoas" }), now),
    ]);

    runtime.ENABLE_LEAD_ALERT = "true";
    const provider = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ messageid: "never" }), { status: 200 }));
    await runPendingOutbox(runtime, provider);
    expect(provider).not.toHaveBeenCalled();
    expect((await runtime.DB.prepare("SELECT count(*) AS n FROM lead_alert_deliveries").first<{ n: number }>())?.n).toBe(0);

    // Com a flag pausada, evento de aviso em voo fica retido como CAPABILITY_DISABLED
    const syntheticOutboxId = "lead-alert:paused-test";
    await runtime.DB.prepare("INSERT INTO outbox_events (id,type,aggregate_id,payload_json,attempts,created_at) VALUES (?,'lead.alert.whatsapp','old-lead','{}',0,?)")
      .bind(syntheticOutboxId, now).run();
    runtime.ENABLE_LEAD_ALERT = "false";
    expect(await publishOutbox(runtime, { id: syntheticOutboxId, type: "lead.alert.whatsapp" })).toBe(false);
    expect(await runtime.DB.prepare("SELECT dispatch_state,hold_reason FROM outbox_events WHERE id=?").bind(syntheticOutboxId).first()).toEqual({
      dispatch_state: "HELD",
      hold_reason: "CAPABILITY_DISABLED",
    });
  });

  it("impede o agente de IA de responder automaticamente quando a destinatária interna responde na linha", async () => {
    const runtime = alertRuntime({ ENABLE_AGENT: "true" });
    await seedEditionAndLine();
    const now = new Date().toISOString();
    await runtime.DB.prepare("INSERT INTO whatsapp_agents (id,instance_id,name,instructions,model,enabled,updated_by,created_at,updated_at) VALUES ('ag-1','atendimento','Atendente','Contexto','openrouter/free',1,'admin',?,?)")
      .bind(now, now).run();

    await acceptUazapiWebhook(runtime, "atendimento", {
      token: "synthetic-atendimento-token",
      EventType: "messages",
      message: { messageid: "cindy-reply-1", chatid: `${TEST_CINDY}@s.whatsapp.net`, text: "Obrigada, já vou falar com ele!", fromMe: false, messageTimestamp: Date.now() },
    }, "req-cindy-reply");

    const batch = (await runtime.DB.prepare("SELECT external_id FROM webhook_events WHERE event_type='uazapi.batch'").first<{ external_id: string }>())!;
    await processUazapiBatch(runtime, batch.external_id);
    const incoming = (await runtime.DB.prepare("SELECT external_id FROM webhook_events WHERE event_type='uazapi.incoming'").first<{ external_id: string }>())!;
    await processIncomingWhatsApp(runtime, incoming.external_id, {}, "uazapi", "receive-only");

    expect(await runtime.DB.prepare("SELECT mode FROM conversations WHERE contact_phone=?").bind(TEST_CINDY).first()).toEqual({ mode: "HUMAN" });
    expect((await runtime.DB.prepare("SELECT count(*) AS n FROM outbox_events WHERE type='conversation.reply.requested'").first<{ n: number }>())?.n).toBe(0);
  });

  it("cron marca entregas presas em SENDING após lease expirado como SEND_UNKNOWN", async () => {
    const runtime = alertRuntime();
    await seedEditionAndLine();
    const stale = new Date(Date.now() - 15 * 60_000).toISOString();
    await runtime.DB.batch([
      runtime.DB.prepare(`INSERT INTO leads (id,name,email,normalized_email,phone,normalized_phone,edition_id,stage,consent_version,consent_at,dedupe_key,created_at,updated_at)
        VALUES ('stale-lead','Lead Stale','stale@example.test','stale@example.test','5581999990002','+5581999990002','ed-alagoas','NOVO','2026-09-11',?,'stale-key',?,?)`).bind(stale, stale, stale),
      runtime.DB.prepare(`INSERT INTO outbox_events (id,type,aggregate_id,payload_json,dispatch_state,processing_started_at,created_at)
        VALUES ('stale-alert','lead.alert.whatsapp','stale-lead','{}','PROCESSING',?,?)`).bind(stale, stale),
      runtime.DB.prepare(`INSERT INTO lead_alert_deliveries (id,outbox_event_id,lead_id,submission_id,source,recipient_key,recipient_kind,recipient_label,recipient_target,whatsapp_instance_id,status,send_started_at,created_at,updated_at)
        VALUES ('stale-alert','stale-alert','stale-lead','sub-stale','famtour','cindy','direct','Cindy',?,'atendimento','SENDING',?,?,?)`).bind(TEST_CINDY, stale, stale, stale),
    ]);

    await eventsWorker.scheduled({} as ScheduledController, runtime);

    expect(await runtime.DB.prepare("SELECT status,last_error_code FROM lead_alert_deliveries WHERE id='stale-alert'").first()).toEqual({
      status: "SEND_UNKNOWN",
      last_error_code: "DELIVERY_UNKNOWN",
    });
    expect(await runtime.DB.prepare("SELECT dispatch_state,hold_reason FROM outbox_events WHERE id='stale-alert'").first()).toEqual({
      dispatch_state: "HELD",
      hold_reason: "PROCESSING_RESULT_UNKNOWN",
    });
  });
});
