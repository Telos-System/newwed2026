import { notFound } from "next/navigation";
import { LandingEditor } from "@/features/landing-pages/LandingEditor";
import { findLandingPage } from "@/features/landing-pages/catalog";
import { requireLandingEditor } from "@/server/landing-editor-access";
import { loadLanding } from "@/server/landing-pages";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireLandingEditor();
  const page = findLandingPage((await params).slug);
  if (!page) notFound();
  return <LandingEditor key={page.slug} page={page} initial={await loadLanding(page)} />;
}
