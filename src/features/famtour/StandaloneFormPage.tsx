"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Toaster } from "sonner";
import { InterestFormHeading } from "@/features/famtour/components/FamtourLandingCopy";
import { PreInscricaoForm } from "@/features/famtour/components/PreInscricaoForm";
import { SuccessScreen } from "@/features/famtour/components/SuccessScreen";
import { FAMTOUR_EDITIONS, toLegacyFamTour } from "@/features/famtour/lib/famtours";
import type { PreInscricaoData } from "@/features/famtour/lib/schemas/preInscricao";
import { landingContent } from "@/features/landing-pages/catalog";

const { copy } = landingContent("destinos", { copy: {}, images: {} });

export function StandaloneFormPage() {
  const searchParams = useSearchParams();
  const edicao = searchParams.get("edicao") ?? undefined;
  const formFamtours = FAMTOUR_EDITIONS.map(toLegacyFamTour);
  const [success, setSuccess] = useState<{
    data: PreInscricaoData;
    famtourNome: string;
  } | null>(null);

  return (
    <div className="min-h-screen bg-white text-[#191010]">
      <Toaster position="top-center" richColors />
      <header className="border-b border-white/10 bg-[#191010] px-5 py-4 text-white md:px-10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <a
            href="/destinos"
            aria-label="New Wed Destinos"
            className="focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            <img
              src="/assets/brand/new-wed-marsala.png"
              width={1167}
              height={927}
              alt="New Wed"
              className="h-11 w-auto brightness-0 invert"
            />
          </a>
          <a
            href="/destinos#famtours"
            className="font-sans text-[0.7rem] uppercase tracking-[0.14em] text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
          >
            Ver edições abertas
          </a>
        </div>
      </header>

      <main className="famtour-landing bg-white">
        {!success ? (
          <section id="form" className="mx-auto max-w-[720px] px-6 py-10 md:py-16">
            <InterestFormHeading title={copy("interestTitle")} description={copy("interestDescription")} />
            <PreInscricaoForm
              famtours={formFamtours}
              preSelectedSlug={edicao}
              onSuccess={(data, famtourNome) => setSuccess({ data, famtourNome })}
            />
          </section>
        ) : (
          <SuccessScreen
            nome={success.data.nome}
            telefoneFormatado={success.data.telefone}
            famtourNome={success.famtourNome}
          />
        )}
      </main>
    </div>
  );
}
