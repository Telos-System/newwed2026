import { notFound } from "next/navigation";
import { findLandingPage } from "@/features/landing-pages/catalog";
import { LandingPreviewFrame } from "@/features/landing-pages/LandingPreviewFrame";
import { requireLandingEditor } from "@/server/landing-editor-access";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireLandingEditor();
  const page = findLandingPage((await params).slug);
  if (!page) notFound();
  return <LandingPreviewFrame slug={page.slug} />;
}
