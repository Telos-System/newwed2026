import { env } from "cloudflare:workers";
import { z } from "zod";
import { checkoutContactFields, checkoutDocumentField, checkoutEditionSlug } from "@/features/famtour/lib/schemas/checkout";
import { encryptBillingDocument } from "@/server/billing-document";
import { requireCapability } from "@/server/capabilities";
import { captureFamtourContact, readFamtourAccess, storeFamtourCheckoutDocument } from "@/server/famtour-checkout-contact";
import { errorResponse, HttpError, json } from "@/server/http";
import { verifyTurnstile } from "@/server/integrations/turnstile";
import { sha256 } from "@/server/normalization";
import { latestOwnedPublicCheckout, publicCheckoutResponse } from "@/server/public-checkout";
import { clientIp, enforceRateLimit } from "@/server/rate-limit";
import { readJsonWithLimit, requestIdFrom, responseWithRequestId } from "@/server/request-context";
import { getSecrets } from "@/server/secrets";

const accessKey = z.string().uuid();
const contactInput = checkoutContactFields.extend({
  editionSlug: checkoutEditionSlug,
  turnstileToken: z.string().max(2048).optional(),
});
const documentInput = z.object({ document: checkoutDocumentField });
const keyHash = (request: Request) => sha256(accessKey.parse(request.headers.get("X-Checkout-Access")));

export async function GET(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    const hash = await keyHash(request);
    const access = await readFamtourAccess(env,hash);
    if (!access) throw new HttpError(404,"CHECKOUT_CONTACT_NOT_FOUND","Preencha seus dados para continuar.");
    const checkout = await latestOwnedPublicCheckout(env,access.contact_id,hash);
    return responseWithRequestId(json({
      editionSlug:access.slug,
      detailsComplete:Boolean(access.billing_document_ciphertext),
      checkout:checkout ? publicCheckoutResponse(checkout,env.ASAAS_API_URL) : null,
    },{headers:{"Cache-Control":"no-store"}}),requestId);
  } catch (error) {
    return responseWithRequestId(errorResponse(error,requestId),requestId);
  }
}

export async function POST(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    requireCapability(env,"publicCheckout");
    const hash = await keyHash(request);
    const input = contactInput.parse(await readJsonWithLimit(request,4096));
    if (!await readFamtourAccess(env,hash)) {
      await enforceRateLimit(env,{scope:"public.checkout.contact",identity:clientIp(request),limit:10,windowSeconds:900});
      await verifyTurnstile(input.turnstileToken,request.headers.get("cf-connecting-ip"),"public_checkout");
    }
    await captureFamtourContact(env,hash,input.editionSlug,input,requestId);
    return responseWithRequestId(json({saved:true}),requestId);
  } catch (error) {
    return responseWithRequestId(errorResponse(error,requestId),requestId);
  }
}

export async function PATCH(request: Request) {
  const requestId = requestIdFrom(request);
  try {
    requireCapability(env,"publicCheckout");
    const hash = await keyHash(request);
    if (!await readFamtourAccess(env,hash)) throw new HttpError(404,"CHECKOUT_CONTACT_NOT_FOUND","Preencha seus dados para continuar.");
    const {document} = documentInput.parse(await readJsonWithLimit(request,1024));
    const ciphertext = await encryptBillingDocument(getSecrets(),hash,document);
    await storeFamtourCheckoutDocument(env,hash,ciphertext);
    return responseWithRequestId(json({saved:true}),requestId);
  } catch (error) {
    return responseWithRequestId(errorResponse(error,requestId),requestId);
  }
}
