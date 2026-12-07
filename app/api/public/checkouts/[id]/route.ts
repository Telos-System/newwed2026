import { env } from "cloudflare:workers";
import { z } from "zod";
import { errorResponse,HttpError,json } from "@/server/http";
import { cancelOwnedPublicCheckout,publicCheckoutResponse,readPublicCheckout } from "@/server/public-checkout";
import { sha256 } from "@/server/normalization";
import { clientIp,enforceRateLimit } from "@/server/rate-limit";
import { getSecrets } from "@/server/secrets";
import { requestIdFrom,responseWithRequestId } from "@/server/request-context";

export async function GET(request: Request,{params}:{params:Promise<{id:string}>}) {
  const requestId = requestIdFrom(request);
  try {
    const id = z.string().uuid().parse((await params).id);
    const checkout = await readPublicCheckout(env,id);
    if (!checkout) throw new HttpError(404,"CHECKOUT_NOT_FOUND","Pedido não encontrado.");
    return responseWithRequestId(json(publicCheckoutResponse(checkout,env.ASAAS_API_URL),{headers:{"Cache-Control":"no-store"}}),requestId);
  } catch (error) { return responseWithRequestId(errorResponse(error,requestId),requestId); }
}

export async function DELETE(request: Request,{params}:{params:Promise<{id:string}>}) {
  const requestId = requestIdFrom(request);
  try {
    const id = z.string().uuid().parse((await params).id);
    const key = z.string().uuid().parse(request.headers.get("X-Checkout-Access"));
    await enforceRateLimit(env,{scope:"public.checkout.cancel",identity:clientIp(request),limit:10,windowSeconds:900});
    const checkout = await cancelOwnedPublicCheckout({...getSecrets(),DB:env.DB,ASAAS_API_URL:env.ASAAS_API_URL},id,await sha256(key));
    return responseWithRequestId(json(publicCheckoutResponse(checkout,env.ASAAS_API_URL)),requestId);
  } catch (error) { return responseWithRequestId(errorResponse(error,requestId),requestId); }
}
