import { loadPublicLanding } from "@/server/landing-pages";
import { findLandingPage, type LandingSlug } from "./catalog";
import { LandingPageView } from "./LandingPageView";

export async function PublishedLanding({ slug }: { slug: LandingSlug }) {
  const values = await loadPublicLanding(findLandingPage(slug)!);
  return <LandingPageView slug={slug} values={values} />;
}
