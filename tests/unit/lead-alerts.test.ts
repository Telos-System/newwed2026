import { describe, expect, it } from "vitest";
import {
  configuredLeadAlertLineId,
  configuredLeadAlertRecipients,
  formatFortalezaTimestamp,
  formatLeadAlertMessage,
  formatWhatsAppDisplay,
  isInternalAlertPhone,
  resolveCrmOrigin,
} from "@/server/lead-alerts";
import { localRecipientAllowed } from "@/server/integrations/uazapi";

describe("avisos de novo lead por WhatsApp", () => {
  it("valida destinatários diretos e grupos sem permitir duplicados ou formatos inválidos", () => {
    const recipients = configuredLeadAlertRecipients({
      LEAD_ALERT_RECIPIENTS: JSON.stringify([
        { key: "cindy", label: "Cindy", kind: "direct", target: "+55 81 99237-4014" },
        { key: "grupo-newwed", label: "Grupo New Wed", kind: "group", target: "120363000000000001@g.us" },
      ]),
    });
    expect(recipients).toEqual([
      { key: "cindy", label: "Cindy", kind: "direct", target: "5581992374014" },
      { key: "grupo-newwed", label: "Grupo New Wed", kind: "group", target: "120363000000000001@g.us" },
    ]);

    expect(() => configuredLeadAlertRecipients({ LEAD_ALERT_RECIPIENTS: "{" })).toThrow();
    expect(() => configuredLeadAlertRecipients({
      LEAD_ALERT_RECIPIENTS: JSON.stringify([
        { key: "a", label: "A", kind: "direct", target: "5581992374014" },
        { key: "a", label: "B", kind: "group", target: "120363000000000001@g.us" },
      ]),
    })).toThrow();
    expect(() => configuredLeadAlertRecipients({
      LEAD_ALERT_RECIPIENTS: JSON.stringify([
        { key: "grupo", label: "Grupo", kind: "group", target: "5581992374014" },
      ]),
    })).toThrow();
  });

  it("valida identificador da linha remetente", () => {
    expect(configuredLeadAlertLineId({})).toBeNull();
    expect(configuredLeadAlertLineId({ LEAD_ALERT_LINE_ID: "atendimento" })).toBe("atendimento");
    expect(() => configuredLeadAlertLineId({ LEAD_ALERT_LINE_ID: "Linha Inválida!" })).toThrow();
  });

  it("identifica destinatários diretos internos inclusive com variação do nono dígito", () => {
    const secrets = {
      LEAD_ALERT_RECIPIENTS: JSON.stringify([
        { key: "cindy", label: "Cindy", kind: "direct", target: "+55 81 99237-4014" },
        { key: "grupo", label: "Grupo", kind: "group", target: "120363000000000001@g.us" },
      ]),
    };
    expect(isInternalAlertPhone(secrets, "5581992374014")).toBe(true);
    expect(isInternalAlertPhone(secrets, "558192374014")).toBe(true);
    expect(isInternalAlertPhone(secrets, "5581999990001")).toBe(false);
    expect(isInternalAlertPhone({ LEAD_ALERT_RECIPIENTS: "inválido" }, "5581992374014")).toBe(false);
  });

  it("formata o aviso com título, fuso America/Fortaleza, sanitização e link do CRM", () => {
    const message = formatLeadAlertMessage({
      name: "Ana\nSilva\tCosta",
      phone: "5581999990001",
      interest: "Famtour\r\nAlagoas 2027",
      receivedAt: "2026-12-10T03:15:00.000Z",
      leadId: "lead-123",
      crmOrigin: "https://newwed.com.br",
    });
    expect(message).toBe([
      "NOVO LEAD — NEW WED",
      "Nome: Ana Silva Costa",
      "WhatsApp: +55 (81) 99999-0001",
      "Interesse/Famtour: Famtour Alagoas 2027",
      "Recebido em: 10/12/2026, 00:15 (America/Fortaleza)",
      "CRM: https://newwed.com.br/admin?lead=lead-123",
    ].join("\n"));

    const withoutCrm = formatLeadAlertMessage({
      name: "Marina",
      phone: "+558188880001",
      interest: "E-book: Noronha além do cenário",
      receivedAt: "2026-12-10T15:00:00.000Z",
      leadId: "lead-456",
      crmOrigin: null,
    });
    expect(withoutCrm).not.toContain("CRM:");
    expect(formatWhatsAppDisplay("558188880001")).toBe("+55 (81) 8888-0001");
    expect(formatFortalezaTimestamp("2026-12-10T15:00:00.000Z")).toBe("10/12/2026, 12:00 (America/Fortaleza)");
    expect(resolveCrmOrigin({ ENVIRONMENT: "production" })).toBe("https://newwed.com.br");
    expect(resolveCrmOrigin({ ENVIRONMENT: "development", PUBLIC_APP_ORIGIN: "http://localhost:3000" })).toBeNull();
  });

  it("permite JID de grupo somente quando autorizado explicitamente no modo local", () => {
    const env = {
      ENVIRONMENT: "development",
      LOCAL_TEST_MODE: "true",
      LOCAL_WHATSAPP_ALLOWED_RECIPIENTS: "5581999990014,120363000000000001@g.us",
    };
    expect(localRecipientAllowed(env, "120363000000000001@g.us")).toBe(true);
    expect(localRecipientAllowed(env, "120363999999999999@g.us")).toBe(false);
    expect(localRecipientAllowed(env, "5581999990014")).toBe(true);
    expect(localRecipientAllowed(env, "5581999990099")).toBe(false);
  });
});
