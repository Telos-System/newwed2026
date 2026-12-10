"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpen, Check } from "lucide-react";
import { destinosEbook } from "@/content/destinos-ebook";
import { ebookLeadSchema } from "@/features/leads/ebook-schema";
import { getTurnstileToken, removeTurnstile, resetTurnstile } from "../turnstile";

export function NoronhaEbookSection() {
  const verification = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const attemptKey = useRef<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ downloadUrl: string | null } | null>(null);

  useEffect(() => {
    const element = verification.current;
    return () => removeTurnstile(element);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const fields = new FormData(event.currentTarget);
    const input = {
      nome: fields.get("nome"),
      empresa: fields.get("empresa"),
      email: fields.get("email"),
      telefone: fields.get("telefone"),
      consent: {
        accepted: fields.get("consent") === "on",
        version: destinosEbook.consentVersion,
      },
    };
    const parsed = ebookLeadSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Confira os campos do cadastro.");
      return;
    }
    busy.current = true;
    setSending(true);
    setError("");
    try {
      const turnstileToken = await getTurnstileToken(verification.current);
      if (!attemptKey.current) attemptKey.current = crypto.randomUUID();
      const response = await fetch("/api/public/ebook", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "idempotency-key": attemptKey.current,
        },
        body: JSON.stringify({ ...parsed.data, turnstileToken }),
        signal: AbortSignal.timeout(20000),
      });
      const body = (await response.json()) as {
        accepted?: boolean;
        downloadUrl?: string | null;
        message?: string;
      };
      if (!response.ok || body.accepted !== true) {
        throw new Error(body.message || "Não foi possível salvar seu cadastro. Tente novamente.");
      }
      attemptKey.current = null;
      setResult({ downloadUrl: body.downloadUrl ?? null });
    } catch (failure) {
      setError(
        failure instanceof Error && failure.name !== "TimeoutError"
          ? failure.message
          : "A conexão demorou. Tente novamente; seu pedido não será duplicado.",
      );
    } finally {
      busy.current = false;
      setSending(false);
      resetTurnstile(verification.current);
    }
  }

  return (
    <section
      id="ebook-noronha"
      aria-labelledby="ebook-noronha-title"
      className="border-t border-black/10 bg-white px-6 py-12 md:px-10 md:py-16"
    >
      <div className="mx-auto grid max-w-5xl gap-8 border border-[var(--color-destinos-marsala)]/20 bg-[#F7F4EE] p-6 md:grid-cols-2 md:p-10">
        <div>
          <p className="inline-flex items-center gap-2 font-sans text-xs uppercase tracking-[0.18em] text-[var(--color-destinos-turquoise)]">
            <BookOpen size={16} aria-hidden="true" />
            Material exclusivo · Fernando de Noronha
          </p>
          <h2 id="ebook-noronha-title" className="mt-3 font-serif text-3xl font-light text-[var(--color-destinos-marsala)] md:text-4xl">
            {destinosEbook.title}
          </h2>
          <p className="mt-4 font-sans text-sm leading-relaxed text-[#191010]/75">
            {destinosEbook.downloadUrl
              ? "Preencha seu cadastro abaixo para baixar gratuitamente o e-book exclusivo de Fernando de Noronha."
              : "Deixe seu contato abaixo para receber gratuitamente o e-book exclusivo de Fernando de Noronha assim que o arquivo estiver disponível."}
          </p>
        </div>

        <div>
          {result ? (
            <div role="status" className="border border-[var(--color-destinos-turquoise)]/40 bg-white p-6">
              <div className="flex items-center gap-2 text-[var(--color-destinos-marsala)]">
                <Check size={22} aria-hidden="true" />
                <h3 className="font-serif text-2xl font-light">Cadastro recebido!</h3>
              </div>
              {result.downloadUrl ? (
                <div className="mt-4 space-y-3">
                  <p className="font-sans text-sm text-[#191010]/75">Seu e-book de Fernando de Noronha está disponível.</p>
                  <a
                    href={result.downloadUrl}
                    download
                    className="inline-flex min-h-11 items-center bg-[var(--color-destinos-marsala)] px-5 py-3 font-sans text-xs font-semibold uppercase tracking-[0.12em] text-white"
                  >
                    Baixar e-book
                  </a>
                </div>
              ) : (
                <p className="mt-3 font-sans text-sm leading-relaxed text-[#191010]/75">
                  Seu interesse foi registrado com a equipe New Wed. O arquivo ainda não está disponível para download.
                </p>
              )}
              <a
                href="/destinos/formulario?edicao=famtour-noronha-maio-2027"
                className="mt-4 inline-flex min-h-11 items-center font-sans text-xs font-semibold uppercase tracking-[0.12em] text-[var(--color-destinos-marsala)] underline underline-offset-4"
              >
                Fazer pré-inscrição para Noronha
              </a>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid gap-3">
                <label className="block font-sans text-xs font-medium text-[#191010]">
                  Nome completo
                  <input
                    name="nome"
                    autoComplete="name"
                    required
                    minLength={3}
                    maxLength={160}
                    placeholder="Seu nome completo"
                    className="mt-1 block min-h-11 w-full border border-black/15 bg-white px-3 py-2 text-base text-[#191010]"
                  />
                </label>
                <label className="block font-sans text-xs font-medium text-[#191010]">
                  Nome da empresa
                  <input
                    name="empresa"
                    autoComplete="organization"
                    required
                    maxLength={160}
                    placeholder="Sua empresa"
                    className="mt-1 block min-h-11 w-full border border-black/15 bg-white px-3 py-2 text-base text-[#191010]"
                  />
                </label>
                <label className="block font-sans text-xs font-medium text-[#191010]">
                  E-mail
                  <input
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    placeholder="voce@empresa.com.br"
                    className="mt-1 block min-h-11 w-full border border-black/15 bg-white px-3 py-2 text-base text-[#191010]"
                  />
                </label>
                <label className="block font-sans text-xs font-medium text-[#191010]">
                  WhatsApp com DDD
                  <input
                    name="telefone"
                    type="tel"
                    autoComplete="tel"
                    required
                    maxLength={24}
                    placeholder="(81) 99999-9999"
                    className="mt-1 block min-h-11 w-full border border-black/15 bg-white px-3 py-2 text-base text-[#191010]"
                  />
                </label>
              </div>
              <label className="flex items-start gap-2.5 font-sans text-xs leading-relaxed text-[#191010]/80">
                <input name="consent" type="checkbox" required className="mt-0.5 size-4 shrink-0" />
                <span>Autorizo o Grupo New Wed a usar meus dados para atender a este pedido de e-book.</span>
              </label>
              <div ref={verification} />
              {error && (
                <p role="alert" className="font-sans text-xs text-[var(--color-destinos-marsala)]">
                  {error}
                </p>
              )}
              <button
                type="submit"
                disabled={sending}
                className="inline-flex min-h-11 w-full items-center justify-center bg-[var(--color-destinos-marsala)] px-5 py-3 font-sans text-xs font-semibold uppercase tracking-[0.14em] text-white disabled:opacity-50"
              >
                {sending ? "Enviando cadastro…" : "Receber e-book"}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
