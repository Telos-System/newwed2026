import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { LANDING_EDITOR_ROLES } from "@/features/landing-pages/catalog";
import { requireAccessUser } from "@/server/auth/access";
import { HttpError } from "@/server/http";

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
