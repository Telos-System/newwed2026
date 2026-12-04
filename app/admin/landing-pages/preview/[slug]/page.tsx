import { notFound, redirect } from "next/navigation";
import { findLandingPage } from "@/features/landing-pages/catalog";
import { requireLandingEditor } from "@/server/landing-editor-access";

export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  await requireLandingEditor();
  const page = findLandingPage((await params).slug);
  if (!page) notFound();
  redirect(`/${page.slug}?editar=1`);
}
