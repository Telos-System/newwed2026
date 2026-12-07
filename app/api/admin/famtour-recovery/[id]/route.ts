import { env } from "cloudflare:workers";
import { z } from "zod";
import { requireAccessUser } from "@/server/auth/access";
import { famtourRecoveryDestination } from "@/server/famtour-recovery";
import { errorResponse } from "@/server/http";

export async function GET(request: Request,{params}:{params:Promise<{id:string}>}) {
  try {
    await requireAccessUser(request);
    const id = z.string().uuid().parse((await params).id);
    const location = await famtourRecoveryDestination(env,id);
    return new Response(null,{status:303,headers:{Location:location,"Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
  } catch (error) { return errorResponse(error); }
}
