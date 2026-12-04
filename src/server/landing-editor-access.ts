import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LANDING_EDITOR_ROLES } from "@/features/landing-pages/catalog";
import { requireAccessUser } from "@/server/auth/access";
import { HttpError } from "@/server/http";
import { sessionToken } from "@/server/auth/session";

export async function requireLandingEditor() {
  try {
    await requireAccessUser(new Request("https://newwed.internal/admin/landing-pages", { headers: await headers() }), LANDING_EDITOR_ROLES);
  } catch (error) {
    if (error instanceof HttpError) {
      if (error.status === 401) redirect("/admin/login");
      if (error.status === 403) redirect("/admin");
    }
    throw error;
  }
}


export async function canEditPublicLanding() {
  const request = new Request("https://newwed.internal/", { headers: await headers() });
  if (!sessionToken(request) && !request.headers.has("cf-access-jwt-assertion")) return false;
  try {
    await requireAccessUser(request, LANDING_EDITOR_ROLES);
    return true;
  } catch (error) {
    if (!(error instanceof HttpError && [401, 403].includes(error.status))) {
      console.error(JSON.stringify({ event: "landing_pages.editor_authorization_failed" }));
    }
    return false;
  }
}
