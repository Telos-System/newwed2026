import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { landingPages } from "@/features/landing-pages/catalog";
import { requireLandingEditor } from "@/server/landing-editor-access";

export const dynamic = "force-dynamic";

export default async function Page() {
  await requireLandingEditor();

  return (
    <main className="min-h-screen bg-[#F7F4EE] px-5 py-8 text-[#191010] md:px-8">
      <div className="mx-auto max-w-5xl">
        <Link href="/admin" className="inline-flex items-center gap-2 text-sm hover:underline">
          <ArrowLeft aria-hidden="true" size={17} /> Voltar ao painel
        </Link>
        <h1 className="serif mt-7 text-4xl font-light md:text-5xl">Editar Landing Pages</h1>
        <p className="mt-3 text-black/65">Escolha uma página pública do New Wed para editar.</p>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {landingPages.map(page => (
            <li key={page.slug}>
              <Link href={`/admin/landing-pages/${page.slug}`}
                className="flex min-h-28 items-center justify-between gap-4 border border-black/10 bg-white px-5 py-4 hover:border-[#7A2535]">
                <span>
                  <span className="serif block text-2xl">{page.name}</span>
                  <span className="mt-1 block text-sm text-black/60">/{page.slug}</span>
                </span>
                <ArrowRight aria-hidden="true" size={20} className="text-[#7A2535]" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
