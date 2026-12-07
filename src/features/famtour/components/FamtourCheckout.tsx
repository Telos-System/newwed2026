"use client";

import { useCallback,useEffect,useId,useRef,useState,useSyncExternalStore,type FormEvent } from "react";
import type { FamtourEdition,FamtourPaymentMethod } from "@/content/famtour-editions";
import { checkoutContactFields,checkoutDocumentField } from "../lib/schemas/checkout";
import { formatCurrency } from "../lib/famtours";
import { getTurnstileToken,removeTurnstile } from "../turnstile";

const messages = {
  PAID:"Pagamento confirmado. Sua vaga está garantida.",
  CANCELED:"Pagamento cancelado. Você pode tentar novamente.",
  EXPIRED:"O prazo do pagamento terminou. Você pode tentar novamente.",
  FAILED:"Não foi possível abrir o pagamento. Tente novamente.",
  PAYMENT_REVIEW:"O pagamento está em análise. Fale com a equipe New Wed e informe o código do pedido.",
};

type FinalStatus = keyof typeof messages;
type Checkout = {
  checkoutId:string;
  editionSlug:string;
  paymentMethod:FamtourPaymentMethod|null;
  status:"QUEUED"|"READY"|"AWAITING_CONFIRMATION"|FinalStatus;
  checkoutUrl:string|null;
};

const subscribe = () => () => {};
const pause = () => new Promise<void>(resolve => setTimeout(resolve,2000));
const finished = (checkout:Checkout) => Object.hasOwn(messages,checkout.status);
const canRetry = (checkout:Checkout) => ["CANCELED","EXPIRED","FAILED"].includes(checkout.status);

class CheckoutRequestError extends Error {
  constructor(message:string,readonly code?:string) { super(message); }
}

async function checkoutRequest<T = Checkout>(url:string,signal?:AbortSignal,init?:RequestInit):Promise<T> {
  const response = await fetch(url,{...init,signal,cache:"no-store"});
  if (!response.ok) {
    const data = await response.json().catch(() => null) as {message?:string;code?:string}|null;
    throw new CheckoutRequestError(data?.message ?? "O checkout está temporariamente indisponível. Tente novamente.",data?.code);
  }
  return await response.json() as T;
}
function readCheckout(id:string,signal:AbortSignal) {
  return checkoutRequest(`/api/public/checkouts/${encodeURIComponent(id)}`,signal);
}

const purchaseClass = "inline-flex min-h-12 items-center justify-center bg-[var(--color-destinos-turquoise)] px-5 py-3 text-center font-sans text-sm font-semibold text-[var(--color-destinos-ink)] hover:bg-[#8AB8B7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-destinos-ink)] disabled:opacity-60";

function checkoutDestination(url: string) {
  const destination = new URL(url);
  if (!["https://asaas.com","https://sandbox.asaas.com"].includes(destination.origin) || destination.pathname !== "/checkoutSession/show") {
    throw new Error("O endereço de pagamento é inválido. Fale com a equipe New Wed.");
  }
  return destination.href;
}

function clearAttempt(keyName: string) {
  sessionStorage.removeItem(keyName);
  sessionStorage.removeItem(`${keyName}.id`);
  sessionStorage.removeItem(`${keyName}.method`);
}

type PaymentOffer = Pick<FamtourEdition,"slug"|"valorAVistaCentavos"|"valorCartaoCentavos"|"parcelaCentavos"|"parcelaQuantidade">;

const initialContact = {name:"",phone:"",email:"",whatsappConsent:false};
const fieldClass = "mt-1 block min-h-11 w-full rounded-none border border-black/30 bg-white px-3 py-2 text-base";
const contactEndpoint = "/api/public/checkout-contact";
const checkoutEndpoint = "/api/public/checkouts";
const methodLabel = (method:FamtourPaymentMethod|null) => method==="PIX" ? "Pix" : "cartão";

type Step = "contact"|"details"|"payment";
type Progress = {editionSlug:string;detailsComplete:boolean;checkout:Checkout|null};

export function FamtourCheckoutButton({edition,className,id}: {edition:PaymentOffer;className?:string;id?:string}) {
  const {slug,valorAVistaCentavos,valorCartaoCentavos,parcelaCentavos,parcelaQuantidade} = edition;
  const panelId = useId();
  const interactive = useSyncExternalStore(subscribe,() => true,() => false);
  const [open,setOpen] = useState(false);
  const [step,setStep] = useState<Step>("contact");
  const [contact,setContact] = useState(initialContact);
  const [document,setDocument] = useState("");
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState("");
  const [error,setError] = useState("");
  const [checkout,setCheckout] = useState<Checkout|null>(null);
  const [replacement,setReplacement] = useState<FamtourPaymentMethod|null>(null);
  const widget = useRef<HTMLDivElement>(null);
  const sectionHeading = useRef<HTMLHeadingElement>(null);
  const running = useRef<AbortController|null>(null);
  const contactSave = useRef(Promise.resolve());
  const access = useRef("");
  const saved = useRef<{fingerprint:string;identity:string}|null>(null);
  const storageKey = `newwed.famtour.access.${slug}`;

  useEffect(() => {
    const element = widget.current;
    return () => {
      running.current?.abort();
      removeTurnstile(element);
    };
  },[]);

  useEffect(() => {
    if (open && step!=="contact") sectionHeading.current?.focus();
  },[open,step]);

  const saveContact = useCallback((values:typeof initialContact) => {
    const identity = `${values.email.toLowerCase()}|${values.phone.replace(/\D/g,"")}`;
    const fingerprint = JSON.stringify(values);
    const work = contactSave.current.then(async () => {
      if (saved.current?.fingerprint === fingerprint && access.current) return;
      if (saved.current && saved.current.identity !== identity) {
        access.current = "";
        saved.current = null;
      }
      const key = access.current || crypto.randomUUID();
      access.current = key;
      const turnstileToken = saved.current ? undefined : await getTurnstileToken(widget.current,"public_checkout");
      await checkoutRequest(contactEndpoint,undefined,{
        method:"POST",
        headers:{"Content-Type":"application/json","X-Checkout-Access":key},
        body:JSON.stringify({...values,editionSlug:slug,turnstileToken}),
      });
      saved.current = {fingerprint,identity};
      localStorage.setItem(storageKey,key);
    });
    contactSave.current = work.catch(() => undefined);
    return work;
  },[slug,storageKey]);

  useEffect(() => {
    if (!open || step!=="contact") return;
    const parsed = checkoutContactFields.safeParse(contact);
    if (!parsed.success) return;
    const timeout = window.setTimeout(() => {
      void saveContact(parsed.data).then(() => {
        setNotice("Dados de contato salvos.");
        setError("");
      },() => undefined);
    },450);
    return () => window.clearTimeout(timeout);
  },[contact,open,saveContact,step]);

  async function run(action:(signal:AbortSignal)=>Promise<void>) {
    if (running.current) return;
    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await action(controller.signal);
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível continuar. Tente novamente.");
    } finally {
      if (!controller.signal.aborted) {
        setBusy(false);
        setNotice("");
      }
      running.current = null;
    }
  }

  function resetContact() {
    localStorage.removeItem(storageKey);
    access.current = "";
    saved.current = null;
    setContact(initialContact);
    setDocument("");
    setCheckout(null);
    setReplacement(null);
    setStep("contact");
  }

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    const key = localStorage.getItem(storageKey);
    if (!key || access.current) return;
    void run(async signal => {
      try {
        const progress = await checkoutRequest<Progress>(contactEndpoint,signal,{headers:{"X-Checkout-Access":key}});
        if (progress.editionSlug!==slug) return;
        access.current = key;
        setCheckout(progress.checkout);
        setStep(progress.detailsComplete ? "payment" : "details");
      } catch (reason) {
        if (!(reason instanceof CheckoutRequestError && reason.code==="CHECKOUT_CONTACT_NOT_FOUND")) throw reason;
        localStorage.removeItem(storageKey);
      }
    });
  }

  function submitContact(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = checkoutContactFields.safeParse(contact);
    if (!parsed.success) {
      setError("Confira seu nome, WhatsApp com DDD e e-mail.");
      return;
    }
    void run(async () => {
      await saveContact(parsed.data);
      setStep("details");
    });
  }

  function submitDetails(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = checkoutDocumentField.safeParse(document);
    if (!parsed.success) {
      setError("Confira o CPF ou CNPJ do pagador.");
      return;
    }
    void run(async signal => {
      await checkoutRequest(contactEndpoint,signal,{
        method:"PATCH",
        headers:{"Content-Type":"application/json","X-Checkout-Access":access.current},
        body:JSON.stringify({document:parsed.data}),
      });
      setDocument("");
      setStep("payment");
    });
  }

  function paymentKey(method:FamtourPaymentMethod) {
    return `${storageKey}.${access.current}.${method}`;
  }

  async function follow(result:Checkout,signal:AbortSignal,stop:(current:Checkout)=>boolean) {
    for (let count=0;count<20 && !stop(result) && !signal.aborted;count++) {
      await pause();
      result = await readCheckout(result.checkoutId,signal);
      setCheckout(result);
    }
    return result;
  }

  async function startPayment(method:FamtourPaymentMethod,signal:AbortSignal) {
    const keyName = paymentKey(method);
    const key = localStorage.getItem(keyName) ?? crypto.randomUUID();
    localStorage.setItem(keyName,key);
    setNotice("Preparando o pagamento no Asaas…");
    let result = await checkoutRequest(checkoutEndpoint,signal,{
      method:"POST",
      headers:{"Content-Type":"application/json","Idempotency-Key":key,"X-Checkout-Access":access.current},
      body:JSON.stringify({editionSlug:slug,paymentMethod:method}),
    });
    setCheckout(result);
    if (!finished(result) && result.paymentMethod && result.paymentMethod!==method) {
      setReplacement(method);
      return;
    }
    result = await follow(result,signal,state=>state.status!=="QUEUED");
    if (result.status==="READY" && result.checkoutUrl) {
      window.location.assign(checkoutDestination(result.checkoutUrl));
    } else if (!finished(result)) {
      setError("A confirmação do Asaas está pendente. Consulte novamente em instantes.");
    }
  }

  function choosePayment(method:FamtourPaymentMethod) {
    if (checkout && !canRetry(checkout) && !finished(checkout) && checkout.paymentMethod && checkout.paymentMethod!==method) {
      setReplacement(method);
      return;
    }
    if (checkout && canRetry(checkout) && checkout.paymentMethod===method) localStorage.removeItem(paymentKey(method));
    void run(signal=>startPayment(method,signal));
  }

  function replacePayment() {
    if (!checkout || !replacement) return;
    const method = replacement;
    const previous = checkout;
    const url = `${checkoutEndpoint}/${encodeURIComponent(previous.checkoutId)}`;
    void run(async signal => {
      setNotice("Aguardando o cancelamento confirmado pelo Asaas…");
      let result = await readCheckout(previous.checkoutId,signal);
      if (result.status==="READY" && result.checkoutUrl) {
        result = await checkoutRequest(url,signal,{method:"DELETE",headers:{"X-Checkout-Access":access.current}});
      }
      setCheckout(result);
      result = await follow(result,signal,finished);
      if (!finished(result)) {
        setError("O Asaas ainda não confirmou o encerramento. Consulte novamente antes de escolher outro meio.");
        return;
      }
      setReplacement(null);
      if (!canRetry(result)) return;
      if (previous.paymentMethod) localStorage.removeItem(paymentKey(previous.paymentMethod));
      localStorage.removeItem(paymentKey(method));
      await startPayment(method,signal);
    });
  }

  const closed = checkout?.status==="PAID" || checkout?.status==="PAYMENT_REVIEW";

  return <div id={id} className={className}>
    <button type="button" onClick={toggle} disabled={!interactive || busy} aria-expanded={open} aria-controls={panelId} className={`${purchaseClass} w-full`}>
      Garantir minha vaga
    </button>
    <section id={panelId} hidden={!open} aria-label="Checkout do Famtour" className="mt-3 border border-black/15 bg-[#F7F4EE] p-4 font-sans text-sm text-[#191010] sm:p-5">
      <div ref={widget}/>
      {step==="contact" && <form onSubmit={submitContact}>
        <h3 className="text-base font-semibold">1 de 3 · Seus dados</h3>
        <div className="mt-3 grid gap-3">
          <label>Nome completo<input className={fieldClass} autoComplete="name" maxLength={120} required value={contact.name} onChange={event=>setContact({...contact,name:event.target.value})}/></label>
          <label>WhatsApp com DDD<input className={fieldClass} type="tel" autoComplete="tel" maxLength={24} required value={contact.phone} onChange={event=>setContact({...contact,phone:event.target.value})}/></label>
          <label>E-mail<input className={fieldClass} type="email" autoComplete="email" maxLength={254} required value={contact.email} onChange={event=>setContact({...contact,email:event.target.value})}/></label>
        </div>
        <label className="mt-4 flex items-start gap-2">
          <input className="mt-1 size-4 shrink-0 accent-[#2E7473]" type="checkbox" checked={contact.whatsappConsent} onChange={event=>setContact({...contact,whatsappConsent:event.target.checked})}/>
          Quero receber ajuda por WhatsApp se eu deixar a compra incompleta.
        </label>
        <button type="submit" className={`${purchaseClass} mt-4 w-full`} disabled={busy}>Continuar</button>
      </form>}
      {step==="details" && <form onSubmit={submitDetails}>
        <h3 ref={sectionHeading} tabIndex={-1} className="text-base font-semibold">2 de 3 · Dados para cobrança</h3>
        <label className="mt-3 block">CPF ou CNPJ do pagador<input className={fieldClass} maxLength={24} autoComplete="off" required value={document} onChange={event=>setDocument(event.target.value)}/></label>
        <button type="submit" className={`${purchaseClass} mt-4 w-full`} disabled={busy}>Ver formas de pagamento</button>
        <button type="button" className="mt-3 min-h-10 underline" disabled={busy} onClick={resetContact}>Usar outros dados de contato</button>
      </form>}
      {step==="payment" && <div>
        <h3 ref={sectionHeading} tabIndex={-1} className="text-base font-semibold">3 de 3 · Forma de pagamento</h3>
        {checkout && finished(checkout) && <p className="mt-3" role="status">{messages[checkout.status as FinalStatus]}</p>}
        {checkout && !finished(checkout) && <p className="mt-3">Pagamento por {methodLabel(checkout.paymentMethod)} {checkout.status==="READY" ? "disponível" : "em confirmação"}.</p>}
        {!closed && <div role="group" aria-label="Escolha a forma de pagamento" className="mt-3 grid gap-2">
          <button type="button" disabled={busy} onClick={()=>choosePayment("PIX")} className="min-h-12 border border-current px-4 py-2 text-left disabled:opacity-60">
            Pix · {formatCurrency(valorAVistaCentavos)}
          </button>
          <button type="button" disabled={busy} onClick={()=>choosePayment("CREDIT_CARD")} className="min-h-12 border border-current px-4 py-2 text-left disabled:opacity-60">
            Cartão · {formatCurrency(valorCartaoCentavos)} no total{parcelaQuantidade>1 && <span className="block">Até {parcelaQuantidade}x de aprox. {formatCurrency(parcelaCentavos)}</span>}
          </button>
          {parcelaQuantidade>1 && <details>
            <summary className="cursor-pointer py-2 underline underline-offset-4">Ver valores por parcela</summary>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-1 border-y border-black/15 py-2 text-xs">
              {Array.from({length:parcelaQuantidade},(_,index)=>{
                const installment = index+1;
                const amount = installment===parcelaQuantidade ? parcelaCentavos : Math.round(valorCartaoCentavos/installment);
                return <li key={installment}>{installment}x de {formatCurrency(amount)}</li>;
              })}
            </ul>
            <p className="mt-2 text-xs">Valores aproximados. Confirme o parcelamento no Asaas.</p>
          </details>}
        </div>}
        {replacement && !closed && <div className="mt-4 border-t border-black/20 pt-3">
          <p>Para mudar para {methodLabel(replacement)}, o Asaas precisa confirmar o encerramento da tentativa anterior.</p>
          <button type="button" disabled={busy} onClick={replacePayment} className={`${purchaseClass} mt-2`}>Confirmar troca</button>
          <button type="button" disabled={busy} onClick={()=>setReplacement(null)} className="ml-3 min-h-11 underline">Manter pagamento atual</button>
        </div>}
      </div>}
      {busy && <p role="status" className="mt-3">{notice || "Aguarde…"}</p>}
      {!busy && notice && <p role="status" className="mt-3">{notice}</p>}
      {error && <p role="alert" className="mt-3 text-[#7A2535]">{error}</p>}
    </section>
  </div>;
}

export function FamtourCheckoutReturn({id,slug,contactHref}:{id:string;slug:string;contactHref:string}) {
  const [checkout,setCheckout] = useState<Checkout|null>(null);
  const [message,setMessage] = useState("Consultando seu pagamento…");
  const [attempt,setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const {signal} = controller;
    async function follow() {
      try {
        for (let count=0; count<20 && !signal.aborted; count++) {
          const result = await readCheckout(id,signal);
          if (result.editionSlug!==slug) throw new Error("Este pedido pertence a outra edição.");
          setCheckout(result);
          if (finished(result)) {
            const keyName = `newwed.checkout.${slug}`;
            if (canRetry(result) && sessionStorage.getItem(`${keyName}.id`)===id) {
              clearAttempt(keyName);
            }
            setMessage(messages[result.status as FinalStatus]);
            return;
          }
          setMessage("Aguardando a confirmação do Asaas.");
          await pause();
        }
        if (!signal.aborted) setMessage("A confirmação ainda está pendente. Você pode consultar novamente.");
      } catch (error) {
        if (!signal.aborted) setMessage(error instanceof Error ? error.message : "Não foi possível consultar o pagamento.");
      }
    }
    void follow();
    return () => controller.abort();
  },[id,slug,attempt]);

  return (
    <section aria-label="Situação do pagamento" className="mx-auto max-w-5xl px-6 py-8">
      <p role="status" className="font-sans text-lg text-[var(--color-destinos-marsala)]">{message}</p>
      <p className="mt-2 break-all font-sans text-xs">Pedido {id}</p>
      {!checkout || !finished(checkout) ? (
        <button type="button" className="mt-3 underline" onClick={() => setAttempt(value => value+1)}>Consultar novamente</button>
      ) : checkout.status==="PAYMENT_REVIEW" ? (
        <a className="mt-3 inline-block underline" href={contactHref}>Falar com a equipe New Wed</a>
      ) : canRetry(checkout) ? (
        <a className="mt-3 inline-block underline" href="#checkout">Voltar ao checkout</a>
      ) : null}
    </section>
  );
}
