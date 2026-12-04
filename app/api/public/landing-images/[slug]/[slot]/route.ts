import { findLandingPage } from "@/features/landing-pages/catalog";
import { errorResponse, HttpError } from "@/server/http";
import { publishedLandingImage } from "@/server/landing-pages";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; slot: string }> }) {
  try {
    const { slug, slot } = await params;
    const page = findLandingPage(slug);
    if (!page) throw new HttpError(404, "UNKNOWN_LANDING_IMAGE", "Imagem não encontrada.");
    return await publishedLandingImage(request, page, slot);
  } catch (error) {
    return errorResponse(error);
  }
}
