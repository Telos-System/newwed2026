import { findLandingPage, LANDING_EDITOR_ROLES } from "@/features/landing-pages/catalog";
import { requireAccessUser } from "@/server/auth/access";
import { requireSameOrigin } from "@/server/auth/session";
import { errorResponse, HttpError, json } from "@/server/http";
import { publishLanding } from "@/server/landing-pages";

export async function PUT(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const user = await requireAccessUser(request, LANDING_EDITOR_ROLES);
    requireSameOrigin(request);
    const page = findLandingPage((await params).slug);
    if (!page) throw new HttpError(404, "UNKNOWN_LANDING_PAGE", "Página indisponível para edição.");
    return json(await publishLanding(request, page, user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
