import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { POST as submitEbook } from "../../app/api/public/ebook/route";
import { POST as submitLead } from "../../app/api/public/leads/route";
import { GET as listLeads } from "../../app/api/admin/leads/route";
import { GET as getLead } from "../../app/api/admin/leads/[id]/route";
import { destinosEbook } from "@/content/destinos-ebook";

async function seedEdition() {
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT OR IGNORE INTO editions (id,slug,name,destination,starts_at,ends_at,status,capacity,created_at,updated_at)
    VALUES ('famtour-noronha-maio-2027','famtour-noronha-maio-2027','Famtour Fernando de Noronha','Fernando de Noronha','2027-05-02','2027-05-06','OPEN',15,?,?)`)
    .bind(now, now).run();
}

describe("CRM: temperatura quente/frio, origem real e data de entrada", () => {
  it("separa lead frio (e-book) de lead quente (formulário), filtra por temperatura e promove ao completar pré-inscrição", async () => {
    await seedEdition();

    // 1. Lead frio: apenas pediu o e-book de Noronha
    const ebookRes = await submitEbook(new Request("https://newwed.com.br/api/public/ebook", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "https://newwed.com.br", "cf-connecting-ip": "198.51.100.31" },
      body: JSON.stringify({
        nome: "VALIDACAO Lead Frio",
        empresa: "Assessoria Fria",
        email: "frio@example.test",
        telefone: "81999991111",
        consent: { accepted: true, version: destinosEbook.consentVersion },
      }),
    }));
    expect(ebookRes.status).toBe(200);

    // 2. Lead quente: preencheu o formulário completo vindo do Instagram
    const hotRes = await submitLead(new Request("https://newwed.com.br/api/public/leads", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(), "cf-connecting-ip": "198.51.100.32" },
      body: JSON.stringify({
        nome: "VALIDACAO House Cerimonial",
        email: "house@example.test",
        telefone: "5581999992222",
        empresa: "House Cerimonial",
        cidade_estado: "PE - Recife",
        editionSlug: "famtour-noronha-maio-2027",
        respostas_brutas: {
          status_dw: "JA_TRABALHA",
          tem_casal_nordeste: "sim",
          destino_interesse: "Fernando de Noronha",
          expectativa: "Fechar novos casamentos no destino",
        },
        lgpd: true,
        consent: { version: "2026-09-11", accepted: true },
        landingUrl: "https://newwed.com.br/destinos/formulario?utm_source=instagram",
        utm: { utm_source: "instagram" },
      }),
    }));
    expect(hotRes.status).toBe(201);
    const { leadId: hotLeadId } = await hotRes.json() as { leadId: string };

    // Listagem filtrada: somente QUENTE
    const hotList = await (await listLeads(new Request("https://newwed.com.br/api/admin/leads?temperature=QUENTE"))).json() as {
      items: Array<{ id: string; temperature: string; origin: string; created_at: string }>;
    };
    expect(hotList.items).toHaveLength(1);
    expect(hotList.items[0]).toMatchObject({ id: hotLeadId, temperature: "QUENTE", origin: "instagram" });
    expect(hotList.items[0].created_at).toBeTruthy();

    // Listagem filtrada: somente FRIO
    const coldList = await (await listLeads(new Request("https://newwed.com.br/api/admin/leads?temperature=FRIO"))).json() as {
      items: Array<{ name: string; temperature: string; origin: string; created_at: string }>;
    };
    expect(coldList.items).toHaveLength(1);
    expect(coldList.items[0]).toMatchObject({ name: "VALIDACAO Lead Frio", temperature: "FRIO", origin: "ebook-noronha" });
    expect(coldList.items[0].created_at).toBeTruthy();

    // 3. O lead frio volta e preenche o formulário completo (sem UTM): vira QUENTE e origem vira 'formulario'
    const upgradeRes = await submitLead(new Request("https://newwed.com.br/api/public/leads", {
      method: "POST",
      headers: { "content-type": "application/json", "idempotency-key": crypto.randomUUID(), "cf-connecting-ip": "198.51.100.33" },
      body: JSON.stringify({
        nome: "VALIDACAO Lead Frio",
        email: "frio@example.test",
        telefone: "5581999991111",
        empresa: "Assessoria Fria",
        cidade_estado: "PE - Recife",
        editionSlug: "famtour-noronha-maio-2027",
        respostas_brutas: {
          status_dw: "INTERESSE_COMECAR",
          tem_casal_nordeste: "nao",
          destino_interesse: "Fernando de Noronha",
          expectativa: "Participar do Famtour",
        },
        lgpd: true,
        consent: { version: "2026-09-11", accepted: true },
        landingUrl: "https://newwed.com.br/destinos/formulario",
        utm: {},
      }),
    }));
    expect(upgradeRes.status).toBe(200);
    const { leadId: upgradedId } = await upgradeRes.json() as { leadId: string };

    const detail = await (await getLead(new Request(`https://newwed.com.br/api/admin/leads/${upgradedId}`), { params: Promise.resolve({ id: upgradedId }) })).json() as {
      lead: { temperature: string; origin: string; source_system: string; created_at: string };
    };
    expect(detail.lead).toMatchObject({
      temperature: "QUENTE",
      origin: "formulario",
      source_system: "platform",
    });
    expect(detail.lead.created_at).toBeTruthy();
  });
});
