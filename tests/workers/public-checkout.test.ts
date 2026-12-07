import { env } from "cloudflare:workers";
import { expect,it,vi } from "vitest";
import { POST as reserve } from "../../app/api/public/checkouts/route";
import { POST as capture, PATCH as details } from "../../app/api/public/checkout-contact/route";
import { GET as status } from "../../app/api/public/checkouts/[id]/route";
import { POST as webhook } from "../../app/api/webhooks/asaas/checkout/route";
import { cancelOwnedPublicCheckout,createAsaasPublicCheckout,expireUnissuedPublicCheckouts,reservePublicCheckout } from "@/server/public-checkout";
import { famtourRecoveryDestination,listFamtourRecovery } from "@/server/famtour-recovery";
import { sha256 } from "@/server/normalization";
import type { AsaasEnvironment } from "@/server/integrations/asaas";

const slug = "famtour-alagoas-fevereiro-2027";
const workerEnv = env as Env & AsaasEnvironment;
const providerId = "2bd251f0-09b2-44ff-8a0c-a5cb29e5bbda";
const hookUrl = "https://newwed.test/api/webhooks/asaas/checkout";
const contactUrl = "https://newwed.test/api/public/checkout-contact";
const buyer = {name:"Pessoa de Teste",email:"famtour@example.test",phone:"(81) 99999-1234",whatsappConsent:true};
const document = "52998224725";

function contactRequest(method:string,access:string,body:unknown) {
  return new Request(contactUrl,{method,headers:{"content-type":"application/json","x-checkout-access":access},body:JSON.stringify(body)});
}

async function startContact(fields=buyer) {
  const access = crypto.randomUUID();
  expect((await capture(contactRequest("POST",access,{editionSlug:slug,...fields}))).status).toBe(200);
  return access;
}

async function prepareCheckout(fields=buyer) {
  const access = await startContact(fields);
  expect((await details(contactRequest("PATCH",access,{document}))).status).toBe(200);
  return access;
}

function providerFetcher(checkouts:typeof fetch = async () => Response.json({id:providerId})) {
  return vi.fn<typeof fetch>((url,init) => String(url).includes("/customers")
    ? Promise.resolve(Response.json({data:[{id:"cus_newwed_test",cpfCnpj:document}]}))
    : checkouts(url,init));
}

async function seedOffer() {
  await env.DB.prepare("UPDATE editions SET capacity=1 WHERE slug=?").bind(slug).run();
}

function reserveRequest(key = crypto.randomUUID(),ip = "198.51.100.42",paymentMethod: "PIX"|"CREDIT_CARD"|null = "CREDIT_CARD",access?:string) {
  return new Request("https://newwed.test/api/public/checkouts",{
    method:"POST",
    headers:{"content-type":"application/json","idempotency-key":key,"cf-connecting-ip":ip,...(access ? {"x-checkout-access":access} : {})},
    body:JSON.stringify({editionSlug:slug,paymentMethod:paymentMethod ?? undefined,amountCents:1}),
  });
}

function hook(event: string,checkout: Record<string,unknown>,token = "test-asaas-checkout-webhook-token") {
  return webhook(new Request(hookUrl,{method:"POST",headers:{"asaas-access-token":token},
    body:JSON.stringify({event,checkout:{id:providerId,...checkout}})}));
}

const inventory = () => env.DB.prepare("SELECT reserved,sold FROM availability WHERE edition_id=?").bind(slug).first();
const readStatus = (id: string) => status(new Request(`https://newwed.test/api/public/checkouts/${id}`),{params:Promise.resolve({id})});

it("protege a última vaga, envia o preço do lote e confirma somente pelo webhook",async () => {
  await seedOffer();
  const key = crypto.randomUUID();
  const access = await prepareCheckout();
  const [initial,concurrent] = await Promise.all([
    reserve(reserveRequest(key,undefined,"CREDIT_CARD",access)),
    reserve(reserveRequest(key,undefined,"CREDIT_CARD",access)),
  ]);
  expect([initial.status,concurrent.status].sort()).toEqual([200,202]);
  const {checkoutId} = await initial.json() as {checkoutId:string};
  expect(await concurrent.json()).toMatchObject({checkoutId,status:"QUEUED",checkoutUrl:null});
  expect((await reserve(reserveRequest(key,undefined,"PIX",access))).status).toBe(409);
  const otherBrowser = await prepareCheckout();
  expect((await reserve(reserveRequest(undefined,undefined,"CREDIT_CARD",otherBrowser))).status).toBe(409);
  expect(await env.DB.prepare("SELECT count(*) AS count FROM famtour_checkout_contacts").first()).toEqual({count:1});
  expect(await env.DB.prepare("SELECT count(*) AS count FROM leads").first()).toEqual({count:1});
  expect(await inventory()).toEqual({reserved:1,sold:0});
  expect(await env.DB.prepare("SELECT count(*) AS count FROM outbox_events WHERE type='publicCheckout.create'").first()).toEqual({count:1});

  const fetcher = providerFetcher();
  await Promise.all([createAsaasPublicCheckout(workerEnv,checkoutId,fetcher),createAsaasPublicCheckout(workerEnv,checkoutId,fetcher)]);
  expect(fetcher).toHaveBeenCalledTimes(2);
  expect(fetcher.mock.calls[1][0]).toBe("https://api-sandbox.asaas.com/v3/checkouts");
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toMatchObject({
    customer:"cus_newwed_test",
    externalReference:checkoutId,
    billingTypes:["CREDIT_CARD"],
    chargeTypes:["DETACHED","INSTALLMENT"],
    installment:{maxInstallmentCount:12},
    items:[{quantity:1,value:8017.29}],
  });
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({
    status:"READY",checkoutUrl:`https://sandbox.asaas.com/checkoutSession/show?id=${providerId}`,
  });
  expect((await hook("CHECKOUT_PAID",{},"wrong-token")).status).toBe(401);
  expect(await inventory()).toEqual({reserved:1,sold:0});

  const paid = {items:[{quantity:1,value:8017.29}],customerData:{cpfCnpj:"unused"}};
  expect((await hook("CHECKOUT_PAID",paid)).status).toBe(200);
  expect((await hook("CHECKOUT_PAID",paid)).status).toBe(200);
  expect((await hook("CHECKOUT_EXPIRED",{})).status).toBe(200);
  expect(await inventory()).toEqual({reserved:0,sold:1});
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({status:"PAID",checkoutUrl:null});
});

it("recupera criação incerta pelo callback e devolve a vaga ao expirar",async () => {
  await seedOffer();
  const access = await prepareCheckout();
  const response = await reserve(reserveRequest(undefined,undefined,"CREDIT_CARD",access));
  const {checkoutId} = await response.json() as {checkoutId:string};
  const transportFailure = providerFetcher(vi.fn<typeof fetch>().mockRejectedValue(new Error("timeout")));
  expect(await createAsaasPublicCheckout(workerEnv,checkoutId,transportFailure)).toEqual({uncertain:true});
  await createAsaasPublicCheckout(workerEnv,checkoutId,transportFailure);
  await expireUnissuedPublicCheckouts(env,new Date(Date.now()+20*60_000));
  expect(await inventory()).toEqual({reserved:1,sold:0});
  expect(transportFailure).toHaveBeenCalledTimes(2);
  const callback = JSON.parse(String(transportFailure.mock.calls[1][1]?.body)).callback;
  expect((await hook("CHECKOUT_CREATED",{callback})).status).toBe(200);
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({status:"READY"});
  expect((await hook("CHECKOUT_EXPIRED",{})).status).toBe(200);
  expect((await hook("CHECKOUT_EXPIRED",{})).status).toBe(200);
  expect(await inventory()).toEqual({reserved:0,sold:0});
  expect((await reserve(reserveRequest(undefined,undefined,"CREDIT_CARD",access))).status).toBe(202);
  expect((await hook("CHECKOUT_PAID",{items:[{quantity:1,value:8017.29}]})).status).toBe(200);
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({status:"PAYMENT_REVIEW"});
  expect(await inventory()).toEqual({reserved:1,sold:0});
});

it("recolhe reservas de sessões que nunca receberam link",async () => {
  await seedOffer();
  const access = await prepareCheckout();
  const response = await reserve(reserveRequest(undefined,undefined,"CREDIT_CARD",access));
  const {checkoutId} = await response.json() as {checkoutId:string};
  await expireUnissuedPublicCheckouts(env,new Date(Date.now()+20*60_000));
  expect(await inventory()).toEqual({reserved:0,sold:0});
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({status:"EXPIRED"});
});

it("usa o preço à vista e emite somente Pix",async () => {
  await seedOffer();
  expect((await reserve(reserveRequest(undefined,undefined,null))).status).toBe(422);
  const access = await prepareCheckout();
  const created = await reserve(reserveRequest(undefined,undefined,"PIX",access));
  expect(created.status).toBe(202);
  const {checkoutId} = await created.json() as {checkoutId:string};
  const fetcher = providerFetcher();
  await createAsaasPublicCheckout(workerEnv,checkoutId,fetcher);
  const checkout = JSON.parse(String(fetcher.mock.calls[1][1]?.body));
  expect(checkout).toMatchObject({
    billingTypes:["PIX"],chargeTypes:["DETACHED"],items:[{quantity:1,value:7697}],
  });
  expect(checkout).not.toHaveProperty("installment");
  await hook("CHECKOUT_PAID",{items:[{quantity:1,value:8017.29}]});
  expect(await (await readStatus(checkoutId)).json()).toMatchObject({status:"PAYMENT_REVIEW"});
  expect(await inventory()).toEqual({reserved:1,sold:0});
});

it("retoma o checkout misto criado antes da migração",async () => {
  await seedOffer();
  const key = crypto.randomUUID();
  const {checkout:{id:checkoutId}} = await reservePublicCheckout(env,{key:await sha256(key),editionSlug:slug,paymentMethod:"CREDIT_CARD",requestId:"legacy-test"});
  await env.DB.prepare("UPDATE public_checkout_sessions SET payment_method=NULL,amount_cents=769700 WHERE id=?").bind(checkoutId).run();
  expect((await reserve(reserveRequest(key,undefined,null))).status).toBe(200);
  expect((await reserve(reserveRequest(key,undefined,"PIX"))).status).toBe(409);
  const fetcher = vi.fn<typeof fetch>(async () => Response.json({id:providerId}));
  await createAsaasPublicCheckout(workerEnv,checkoutId,fetcher);
  expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toMatchObject({
    billingTypes:["PIX","CREDIT_CARD"],chargeTypes:["DETACHED","INSTALLMENT"],
    items:[{quantity:1,value:7697}],installment:{maxInstallmentCount:12},
  });
});

it("captura antes de cobrar e libera recuperação só após uma hora e com permissão",async () => {
  await seedOffer();
  const access = await startContact({...buyer,whatsappConsent:false});
  expect((await reserve(reserveRequest(undefined,undefined,"PIX",access))).status).toBe(422);
  expect(await env.DB.prepare("SELECT count(*) AS count FROM public_checkout_sessions").first()).toEqual({count:0});
  const row = await env.DB.prepare("SELECT id,last_activity_at FROM famtour_checkout_contacts").first<{id:string;last_activity_at:string}>();
  expect(row).toBeTruthy();
  const activity = Date.parse(row!.last_activity_at);
  expect((await listFamtourRecovery(env,undefined,new Date(activity+3_599_999))).items).toEqual([]);
  const abandoned = await listFamtourRecovery(env,undefined,new Date(activity+3_600_000));
  expect(abandoned.items).toEqual([expect.objectContaining({step:"DETAILS",email:buyer.email,canContact:false})]);
  expect((await capture(contactRequest("POST",access,{editionSlug:slug,...buyer}))).status).toBe(200);
  await env.DB.prepare("UPDATE famtour_checkout_contacts SET last_activity_at=?").bind(new Date(Date.now()-3_601_000).toISOString()).run();
  expect(new URL(await famtourRecoveryDestination(env,row!.id)).hostname).toBe("wa.me");

  expect((await details(contactRequest("PATCH",access,{document}))).status).toBe(200);
  const {checkoutId} = await (await reserve(reserveRequest(undefined,undefined,"PIX",access))).json() as {checkoutId:string};
  await createAsaasPublicCheckout(workerEnv,checkoutId,providerFetcher());
  await env.DB.prepare("UPDATE famtour_checkout_contacts SET last_activity_at=?").bind(new Date(Date.now()-3_601_000).toISOString()).run();
  expect((await listFamtourRecovery(env)).items).toEqual([expect.objectContaining({paymentStatus:"READY",canContact:true})]);
  expect((await hook("CHECKOUT_PAID",{items:[{quantity:1,value:7697}]})).status).toBe(200);
  expect((await listFamtourRecovery(env)).items).toEqual([]);
  await expect(famtourRecoveryDestination(env,row!.id)).rejects.toMatchObject({status:409});
});

it("só gera outro meio depois do cancelamento confirmado no Asaas",async () => {
  await seedOffer();
  const access = await prepareCheckout();
  const pix = await reserve(reserveRequest(undefined,undefined,"PIX",access));
  const {checkoutId} = await pix.json() as {checkoutId:string};
  await createAsaasPublicCheckout(workerEnv,checkoutId,providerFetcher());

  const cancelFetcher = vi.fn<typeof fetch>(async () => Response.json({status:"CANCELED"}));
  const hash = await sha256(access);
  await expect(cancelOwnedPublicCheckout(workerEnv,checkoutId,await sha256(crypto.randomUUID()),cancelFetcher))
    .rejects.toMatchObject({status:404});
  expect(cancelFetcher).not.toHaveBeenCalled();
  expect(await cancelOwnedPublicCheckout(workerEnv,checkoutId,hash,cancelFetcher)).toMatchObject({status:"READY"});
  expect(cancelFetcher.mock.calls[0][0]).toBe(`https://api-sandbox.asaas.com/v3/checkouts/${providerId}/cancel`);

  const cardKey = crypto.randomUUID();
  const before = await reserve(reserveRequest(cardKey,undefined,"CREDIT_CARD",access));
  expect(await before.json()).toMatchObject({checkoutId,paymentMethod:"PIX"});
  expect(await inventory()).toEqual({reserved:1,sold:0});

  expect((await hook("CHECKOUT_CANCELED",{})).status).toBe(200);
  const after = await reserve(reserveRequest(cardKey,undefined,"CREDIT_CARD",access));
  expect(after.status).toBe(202);
  const replacement = await after.json() as {checkoutId:string;paymentMethod:string};
  expect(replacement.checkoutId).not.toBe(checkoutId);
  expect(replacement.paymentMethod).toBe("CREDIT_CARD");
  expect(await inventory()).toEqual({reserved:1,sold:0});
});
