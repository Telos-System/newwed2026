import { mkdir } from "node:fs/promises";
import { expect,test } from "@playwright/test";

const origin = process.env.VISUAL_BASE_URL ?? "http://localhost:4173";
const slug = "famtour-alagoas-fevereiro-2027";
const checkoutId = "e7beae9b-8b7f-4a27-81e4-28dd58c6caae";
const sandbox = "https://sandbox.asaas.com/checkoutSession/show?id=8daef6e9-9954-418b-9d9d-3065b72b0cf4";
const session = {checkoutId,editionSlug:slug,paymentMethod:"PIX",checkoutUrl:null};

test("salva o contato antes da cobrança e retoma o mesmo pedido",async ({page}) => {
  const keys:string[] = [];
  const contactSaves:unknown[] = [];
  let detailsComplete = false;
  let accessKey = "";
  let frame = 0;
  async function captureFrame() {
    const directory = process.env.FAMTOUR_GIF_FRAMES;
    if (!directory) return;
    await mkdir(directory,{recursive:true});
    frame++;
    await page.screenshot({path:`${directory}/${String(frame).padStart(3,"0")}.png`,animations:"disabled"});
  }
  await page.route("**/api/public/config",route=>route.fulfill({json:{checkoutContactEnabled:true,publicCheckoutEnabled:true,turnstileSiteKey:"test-site-key"}}));
  await page.route("https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",route=>route.fulfill({
    contentType:"application/javascript",
    body:`window.turnstile = {
      render(element, options) { this.options = options; return "checkout-widget"; },
      reset() {}, remove() {},
      execute() { this.options.callback(this.options.action); }
    };`,
  }));
  await page.route("**/api/public/checkout-contact",route=>{
    const request = route.request();
    if (request.method()==="POST") {
      accessKey = request.headers()["x-checkout-access"];
      contactSaves.push(request.postDataJSON());
      return route.fulfill({json:{saved:true}});
    }
    expect(request.headers()["x-checkout-access"]).toBe(accessKey);
    if (request.method()==="PATCH") {
      expect(request.postDataJSON()).toEqual({document:"52998224725"});
      detailsComplete = true;
      return route.fulfill({json:{saved:true}});
    }
    return route.fulfill({json:{editionSlug:slug,detailsComplete,checkout:null}});
  });
  await page.route("**/api/public/checkouts",route=>{
    const request = route.request();
    expect(detailsComplete).toBe(true);
    expect(request.headers()["x-checkout-access"]).toBe(accessKey);
    expect(request.postDataJSON()).toEqual({editionSlug:slug,paymentMethod:"PIX"});
    keys.push(request.headers()["idempotency-key"]);
    if (keys.length===1) return route.fulfill({status:503,json:{message:"Tente novamente."}});
    return route.fulfill({status:202,json:{...session,status:"QUEUED"}});
  });
  await page.route(`**/api/public/checkouts/${checkoutId}`,route=>route.fulfill({
    json:{...session,status:"READY",checkoutUrl:sandbox},
  }));
  await page.route(sandbox,route=>route.fulfill({contentType:"text/html",body:"<h1>Checkout Sandbox</h1>"}));
  await page.setViewportSize({width:430,height:790});
  await page.goto(`${origin}/destinos/inscricao/${slug}`);
  const button = page.getByRole("button",{name:"Garantir minha vaga",exact:true});
  await expect(button).toHaveCount(1);
  await expect(button).toBeEnabled();
  await expect(page.getByRole("group",{name:"Escolha a forma de pagamento"})).toHaveCount(0);
  await button.scrollIntoViewIfNeeded();
  await captureFrame();
  await button.click();
  const checkout = page.getByRole("region",{name:"Checkout do Famtour"});
  await checkout.getByLabel("Nome completo").fill("Pessoa de Teste");
  await checkout.getByLabel("WhatsApp com DDD").fill("(81) 99999-1234");
  await checkout.getByLabel("E-mail").fill("famtour@example.test");
  await expect(checkout.getByRole("checkbox")).not.toBeChecked();
  await expect.poll(()=>contactSaves[0]).toMatchObject({
    editionSlug:slug,email:"famtour@example.test",whatsappConsent:false,turnstileToken:"public_checkout",
  });
  expect(keys).toEqual([]);
  await checkout.getByRole("checkbox").check();
  await captureFrame();
  await checkout.getByRole("button",{name:"Continuar",exact:true}).click();
  await expect.poll(()=>contactSaves.at(-1)).toMatchObject({whatsappConsent:true});
  await expect(checkout.getByRole("group",{name:"Escolha a forma de pagamento"})).toHaveCount(0);
  await checkout.getByLabel("CPF ou CNPJ do pagador").fill("52998224725");
  await captureFrame();
  await checkout.getByRole("button",{name:"Ver formas de pagamento"}).click();
  await expect(checkout.getByRole("button",{name:/Cartão.*668,10/})).toBeVisible();
  await checkout.getByText("Ver valores por parcela",{exact:true}).click();
  await expect(checkout.getByText(/^12x de R\$\s+668,10$/)).toBeVisible();
  await captureFrame();
  await checkout.getByRole("button",{name:/Pix.*7.697,00/}).click();
  await expect(checkout.getByRole("alert")).toHaveText("Tente novamente.");
  await page.reload();
  await button.click();
  await checkout.getByRole("button",{name:/Pix.*7.697,00/}).click();
  await expect(page).toHaveURL(sandbox);
  expect(keys).toEqual([keys[0],keys[0]]);
  expect(keys[0]).toMatch(/^[a-f0-9-]{36}$/);
});

test("retorno do Asaas confirma a vaga somente quando o pedido está pago",async ({page}) => {
  let paid = false;
  await page.route(`**/api/public/checkouts/${checkoutId}`,route => route.fulfill({
    json:{...session,status:paid ? "PAID" : "READY"},
  }));
  await page.goto(`${origin}/destinos/inscricao/${slug}?checkout=${checkoutId}&retorno=concluido`);
  const result = page.getByRole("region",{name:"Situação do pagamento"});
  await expect(result.getByRole("status")).toHaveText("Aguardando a confirmação do Asaas.");
  paid = true;
  await expect(result.getByRole("status")).toHaveText("Pagamento confirmado. Sua vaga está garantida.");
});
