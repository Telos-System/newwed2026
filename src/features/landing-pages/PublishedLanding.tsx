import { canEditPublicLanding } from "@/server/landing-editor-access";
import { loadPublicLanding } from "@/server/landing-pages";
import { findLandingPage, type LandingSlug } from "./catalog";
import { LandingEditor } from "./LandingEditor";
import { LandingPageView } from "./LandingPageView";

export async function PublishedLanding({ slug }: { slug: LandingSlug }) {
  const page = findLandingPage(slug)!;
  const [snapshot, editable] = await Promise.all([loadPublicLanding(page), canEditPublicLanding()]);
  if (editable && "revision" in snapshot) return <LandingEditor key={slug} page={page} initial={snapshot} />;
  return <LandingPageView slug={slug} values={{ copy: snapshot.copy, images: snapshot.images }} />;
}
