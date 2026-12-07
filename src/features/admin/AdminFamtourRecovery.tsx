"use client";

import { useCallback,useEffect,useState } from "react";
import { adminApi } from "@/features/admin/api";
import { famtourCheckoutStage,type CheckoutRecoveryItem } from "@/features/famtour/lib/checkout-recovery";

type Cursor = {at:string;id:string};
type RecoveryPage = {items:CheckoutRecoveryItem[];nextCursor:Cursor|null};

export function AdminFamtourRecovery({onOpenLead}:{onOpenLead:(id:string)=>void}) {
  const [page,setPage] = useState<RecoveryPage|null>(null);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState(false);

  const load = useCallback(async (cursor?:Cursor,signal?:AbortSignal) => {
    setBusy(true);
    setError("");
    try {
      const query = cursor ? `?${new URLSearchParams(cursor)}` : "";
      const result = await adminApi<RecoveryPage>(`/api/admin/famtour-recovery${query}`,{signal});
      setPage(current=>cursor && current ? {...result,items:[...current.items,...result.items]} : result);
    } catch (reason) {
      if (!signal?.aborted) setError(reason instanceof Error ? reason.message : "Não foi possível carregar a fila.");
    } finally {
      if (!signal?.aborted) setBusy(false);
    }
  },[]);

  useEffect(() => {
    const controller = new AbortController();
    void load(undefined,controller.signal);
    return () => controller.abort();
  },[load]);

  return <section className="mx-auto max-w-[1600px] px-5 py-7 md:px-8">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="serif text-4xl font-light">Recuperação de checkout</h1>
      <button type="button" onClick={()=>void load()} disabled={busy} className="border border-black/20 bg-white px-4 py-2 text-sm">Atualizar fila</button>
    </div>
    {error && <p className="mb-4 text-sm text-[#7A2535]" role="alert">{error}</p>}
    {!page && busy && <p role="status" className="py-5 text-sm">Carregando fila…</p>}
    {page && !page.items.length && <p className="py-5 text-sm">Nenhum checkout aguarda recuperação.</p>}
    {!!page?.items.length && <ul className="divide-y divide-black/10 border border-black/10 bg-white">
      {page.items.map(item=><li key={item.id} className="grid gap-3 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <button type="button" onClick={()=>onOpenLead(item.leadId)} className="font-medium underline underline-offset-4">{item.name}</button>
          <p className="break-all text-xs text-black/60">{item.email}</p>
          <p className="text-xs text-black/60">{item.phone}</p>
        </div>
        <div>
          <p className="text-sm font-medium">{item.edition}</p>
          <p className="text-sm">{famtourCheckoutStage(item.step,item.paymentStatus)}</p>
        </div>
        <div className="text-xs text-black/65">
          <p>Última atividade</p>
          <time dateTime={item.lastActivityAt}>{new Date(item.lastActivityAt).toLocaleString("pt-BR",{timeZone:"America/Recife"})}</time>
        </div>
        {item.canContact
          ? <a href={`/api/admin/famtour-recovery/${encodeURIComponent(item.id)}`} target="_blank" rel="noopener noreferrer" className="justify-self-start border border-[#2E7473] px-3 py-2 text-sm text-[#215B59]">Abrir WhatsApp</a>
          : <span className="text-xs text-black/55">Contato indisponível</span>}
      </li>)}
    </ul>}
    {page?.nextCursor && <button type="button" disabled={busy} onClick={()=>void load(page.nextCursor ?? undefined)} className="mt-4 border border-black/20 px-4 py-2 text-sm">Carregar mais</button>}
  </section>;
}
