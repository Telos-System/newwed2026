import { describe, expect, it } from "vitest";
import {
  formatLeadEntryDate,
  formatLeadOrigin,
  parseQualificationAnswers,
  resolveLeadTemperature,
} from "@/features/admin/lead-presentation";

describe("apresentação de leads no CRM", () => {
  it("formata data de entrada em America/Fortaleza e trata ausências com segurança", () => {
    expect(formatLeadEntryDate("2026-12-10T16:30:00.000Z")).toBe("10/12/2026 · 13:30");
    expect(formatLeadEntryDate(undefined)).toBe("—");
    expect(formatLeadEntryDate("data-invalida")).toBe("—");
  });

  it("normaliza origem comercial sem confundir formulário com e-book", () => {
    expect(formatLeadOrigin("ebook-destinos", "ebook")).toBe("E-book Noronha");
    expect(formatLeadOrigin("ebook-noronha", "ebook")).toBe("E-book Noronha");
    expect(formatLeadOrigin("formulario", "platform")).toBe("Formulário");
    expect(formatLeadOrigin("instagram", "platform")).toBe("Instagram");
    expect(formatLeadOrigin(null, "platform")).toBe("Formulário");
    expect(formatLeadOrigin(null, "ebook")).toBe("E-book Noronha");
  });

  it("separa lead quente de lead frio de forma consistente", () => {
    expect(resolveLeadTemperature({ temperature: "QUENTE" })).toBe("QUENTE");
    expect(resolveLeadTemperature({ temperature: "FRIO" })).toBe("FRIO");
    expect(resolveLeadTemperature({ source_system: "ebook", edition_id: null, stage: "NOVO" })).toBe("FRIO");
    expect(resolveLeadTemperature({ source_system: "platform", edition_id: "famtour-noronha-maio-2027", stage: "NOVO" })).toBe("QUENTE");
  });

  it("converte respostas brutas de qualificação em rótulos legíveis", () => {
    const entries = parseQualificationAnswers(JSON.stringify({
      status_dw: "JA_TRABALHA",
      trabalha_sozinho: "equipe",
      tem_casal_nordeste: "sim",
      destino_interesse: "Fernando de Noronha",
      expectativa: "Conhecer fornecedores locais",
      maior_desafio: "Logística aérea",
      consent: { accepted: true },
    }));
    expect(entries).toEqual([
      { label: "Destination Wedding", value: "Já trabalha com Destination Wedding" },
      { label: "Estrutura da equipe", value: "Tem equipe" },
      { label: "Casal com data no Nordeste", value: "Sim" },
      { label: "Destino de interesse", value: "Fernando de Noronha" },
      { label: "Expectativa no Famtour", value: "Conhecer fornecedores locais" },
      { label: "Maior desafio atual", value: "Logística aérea" },
    ]);
  });
});
