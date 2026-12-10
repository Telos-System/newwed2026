export type LeadTemperature = "QUENTE" | "FRIO";

export function formatLeadEntryDate(iso: unknown): string {
  if (typeof iso !== "string" || !iso.trim()) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("pt-BR", {
      timeZone: "America/Fortaleza",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );
  return `${parts.day}/${parts.month}/${parts.year} · ${parts.hour}:${parts.minute}`;
}

export function formatLeadOrigin(origin: unknown, sourceSystem?: unknown): string {
  const raw = typeof origin === "string" ? origin.trim() : "";
  const normalized = raw.toLowerCase();
  if (normalized === "ebook-destinos" || normalized === "ebook-noronha") return "E-book Noronha";
  if (normalized === "formulario") return "Formulário";
  if (normalized === "instagram") return "Instagram";
  if (normalized === "manychat") return "ManyChat";
  if (raw) return raw;
  if (sourceSystem === "ebook") return "E-book Noronha";
  return "Formulário";
}

export function resolveLeadTemperature(lead: {
  temperature?: unknown;
  source_system?: unknown;
  edition_id?: unknown;
  stage?: unknown;
}): LeadTemperature {
  if (lead.temperature === "QUENTE" || lead.temperature === "FRIO") return lead.temperature;
  if (lead.source_system === "ebook" && !lead.edition_id) return "FRIO";
  if (lead.edition_id || ["QUALIFICADO", "CHECKOUT_ENVIADO", "AGUARDANDO_PAGAMENTO", "PAGO"].includes(String(lead.stage ?? ""))) {
    return "QUENTE";
  }
  return lead.source_system === "platform" ? "QUENTE" : "FRIO";
}

const ANSWER_LABELS: Record<string, string> = {
  destino_interesse: "Destino de interesse",
  destino_outro: "Outro destino",
  status_dw: "Destination Wedding",
  trabalha_sozinho: "Estrutura da equipe",
  tem_casal_nordeste: "Casal com data no Nordeste",
  expectativa: "Expectativa no Famtour",
  maior_desafio: "Maior desafio atual",
  ebook: "E-book solicitado",
  finalidade: "Finalidade",
  origem: "Origem",
};

const VALUE_LABELS: Record<string, string> = {
  JA_TRABALHA: "Já trabalha com Destination Wedding",
  INTERESSE_COMECAR: "Tem interesse em começar",
  sozinho: "Trabalha sozinho(a)",
  equipe: "Tem equipe",
  sim: "Sim",
  nao: "Ainda não",
};

const HIDDEN_KEYS = new Set(["consent", "nome", "empresa", "email", "telefone", "requestedAt"]);

export type QualificationEntry = { label: string; value: string };

export function parseQualificationAnswers(raw: unknown): QualificationEntry[] {
  if (typeof raw !== "string" || !raw.trim()) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [{ label: "Registro", value: raw.trim() }];
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return [{ label: "Registro", value: String(parsed) }];
  }
  const entries: QualificationEntry[] = [];
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (HIDDEN_KEYS.has(key) || value === null || value === undefined) continue;
    const text = typeof value === "string" ? value.trim() : JSON.stringify(value);
    if (!text) continue;
    entries.push({
      label: ANSWER_LABELS[key] ?? key.replaceAll("_", " "),
      value: VALUE_LABELS[text] ?? text,
    });
  }
  return entries;
}
