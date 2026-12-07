import { env } from "cloudflare:workers";
import { z } from "zod";
import { requireAccessUser } from "@/server/auth/access";
import { listFamtourRecovery } from "@/server/famtour-recovery";
import { errorResponse,json } from "@/server/http";

const cursorSchema = z.object({at:z.string().datetime(),id:z.string().uuid()});

export async function GET(request: Request) {
  try {
    await requireAccessUser(request);
    const query = new URL(request.url).searchParams;
    const cursor = query.has("at") || query.has("id") ? cursorSchema.parse({at:query.get("at"),id:query.get("id")}) : undefined;
    return json(await listFamtourRecovery(env,cursor));
  } catch (error) { return errorResponse(error); }
}
