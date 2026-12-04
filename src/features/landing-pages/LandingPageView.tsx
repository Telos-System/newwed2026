import { Suspense } from "react";
import { FamtourLanding } from "@/features/famtour/FamtourLanding";
import { DestinosSiteHeader } from "@/features/institutional/components/InstitutionalHeader";
import { ProjectPage } from "@/features/institutional/components/ProjectPage";
import type { LandingSlug, LandingValues } from "./catalog";

export function LandingPageView({ slug, values, preview = false }: {
  slug: LandingSlug;
  values: LandingValues;
  preview?: boolean;
}) {
  return slug === "destinos" ? (
    <>
      <DestinosSiteHeader />
      <Suspense><FamtourLanding values={values} preview={preview} /></Suspense>
    </>
  ) : <ProjectPage projectId={slug} values={values} />;
}
