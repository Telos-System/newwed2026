"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BarChart3,CalendarClock,Columns3,Flame,List,MessageSquare,RefreshCw,Search,Snowflake,X } from "lucide-react";
import {validBillingDocument} from '@/features/billing/billing-document';
import {formatLeadEntryDate,formatLeadOrigin,parseQualificationAnswers,resolveLeadTemperature,type LeadTemperature} from '@/features/admin/lead-presentation';
import {messageDelivery} from './message-delivery';
import { AdminAgents } from "@/features/admin/AdminAgents";
import { AdminWhatsApp } from "@/features/admin/AdminWhatsApp";
import { AdminFamtourRecovery } from "@/features/admin/AdminFamtourRecovery";
import { famtourCheckoutStage } from "@/features/famtour/lib/checkout-recovery";
import { AdminInbox } from "@/features/admin/AdminInbox";
import { AdminNotifications } from "@/features/admin/AdminNotifications";
import { AdminReports } from "@/features/admin/AdminReports";
import { adminApi as api } from "@/features/admin/api";
import { canManuallyTransition } from "@/features/pipeline/model";

const stages = ["NOVO","EM_ATENDIMENTO","QUALIFICADO","CHECKOUT_ENVIADO","AGUARDANDO_PAGAMENTO","PAGO","NUTRICAO","PERDIDO","CANCELADO"] as const;
type Stage = typeof stages[number];
type Lead = { id:string;name:string;email:string;phone:string;company?:string;city_state?:string;stage:Stage;edition_id?:string;edition_name?:string;assignee_id?:string;assignee_name?:string;origin?:string;source_system?:string;temperature?:LeadTemperature;next_task_due?:string;created_at?:string };
type Detail = { lead: Record<string, unknown>; answers: Array<Record<string, unknown>>; history: Array<Record<string, unknown>>; activities: Array<Record<string, unknown>>; conversations: Array<Record<string, unknown>>; checkouts: Array<Record<string, unknown>>; famtourCheckouts?: Array<Record<string, unknown>> };


function stageLabel(stage: string) { return stage.replaceAll("_", " "); }

export function AdminDashboard({ userName,canManageWhatsApp = false,canEditLandingPages = false }: { userName: string;canManageWhatsApp?:boolean;canEditLandingPages?:boolean }) {
  const [signingOut, setSigningOut] = useState(false);
  const [clientReady,setClientReady] = useState(false);
  useEffect(() => { setClientReady(true); },[]);
  const logout = async () => {
    setSigningOut(true);
    try { await api("/api/auth/logout", { method: "POST" }); window.location.replace("/admin/login"); }
    catch { setSigningOut(false); setError("Não foi possível sair. Tente novamente."); }
  };
  const [leads,setLeads] = useState<Lead[]>([]);
  const [query,setQuery] = useState("");
  const [view,setView] = useState<"kanban"|"list">("kanban");
  const [workspace,setWorkspace] = useState<"pipeline"|"inbox"|"reports"|"whatsapp"|"agents"|"recovery">("pipeline");
  const [selected,setSelected] = useState<Detail|null>(null);
  const [users,setUsers] = useState<Array<{id:string;name:string}>>([]);
  const [editions,setEditions] = useState<Array<{id:string;name?:string;destination?:string}>>([]);
  const [stageFilter,setStageFilter] = useState("");
  const [editionFilter,setEditionFilter] = useState("");
  const [assigneeFilter,setAssigneeFilter] = useState("");
  const [originFilter,setOriginFilter] = useState("");
  const [temperatureFilter,setTemperatureFilter] = useState("");
  const [from,setFrom] = useState("");
  const [to,setTo] = useState("");
  const [overdue,setOverdue] = useState(false);
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try { const params=new URLSearchParams({q:query});if(stageFilter)params.set("stage",stageFilter);if(editionFilter)params.set("editionId",editionFilter);if(assigneeFilter)params.set("assigneeId",assigneeFilter);if(originFilter)params.set("origin",originFilter);if(temperatureFilter)params.set("temperature",temperatureFilter);if(from)params.set("from",from);if(to)params.set("to",`${to}T23:59:59.999Z`);if(overdue)params.set("overdue","true");setLeads((await api<{items: Lead[]}>(`/api/admin/leads?${params}`)).items); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível carregar os leads."); }
    finally { setLoading(false); }
  },[query,stageFilter,editionFilter,assigneeFilter,originFilter,temperatureFilter,from,to,overdue]);

  useEffect(() => { const timeout = setTimeout(load,250); return () => clearTimeout(timeout); },[load]);
  useEffect(()=>{Promise.all([api<{users:Array<{id:string;name:string}>}>("/api/admin/users"),api<{editions:Array<{id:string;name?:string;destination?:string}>}>("/api/catalog/editions")]).then(([people,catalog])=>{setUsers(people.users);setEditions(Array.from(new Map(catalog.editions.map((edition)=>[edition.id,edition])).values()));}).catch(()=>undefined);},[]);

  const grouped = useMemo(() => Object.fromEntries(stages.map((stage) => [stage,leads.filter((lead) => lead.stage === stage)])) as Record<Stage,Lead[]>,[leads]);
  const temperatureCounts = useMemo(() => leads.reduce((acc, lead) => {
    if (resolveLeadTemperature(lead) === "QUENTE") acc.hot += 1;
    else acc.cold += 1;
    return acc;
  }, { hot: 0, cold: 0 }), [leads]);
  const openLead = useCallback(async (id: string) => { try { setSelected(await api<Detail>(`/api/admin/leads/${id}`)); } catch (reason) { setError(reason instanceof Error ? reason.message : "Erro"); } },[]);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("lead")?.trim();
    if (requested && /^[a-f0-9-]{8,64}$/i.test(requested)) void openLead(requested);
  },[openLead]);
  const refreshSelected = async () => { if (selected) setSelected(await api<Detail>(`/api/admin/leads/${selected.lead.id}`)); };
  const transition = async (stage: Stage) => {
    if (!selected) return;
    const payload: { stage:Stage;reason?:string;nextAction?:string;nextActionAt?:string } = { stage };
    if (stage === "PERDIDO" || stage === "CANCELADO") {
      const reason = window.prompt(`Motivo da mudança para ${stageLabel(stage)}:`)?.trim();
      if (!reason) return;
      payload.reason = reason;
    }
    if (stage === "NUTRICAO") {
      const nextAction = window.prompt("Qual é a próxima ação?")?.trim();
      if (!nextAction) return;
      const scheduledFor = window.prompt("Quando executar? Use data e hora, por exemplo 2026-10-01 09:00")?.trim();
      if (!scheduledFor) return;
      const parsedDate = new Date(scheduledFor);
      if (Number.isNaN(parsedDate.getTime())) { setError("Informe uma data e hora válidas para a próxima ação.");return; }
      payload.nextAction = nextAction;
      payload.nextActionAt = parsedDate.toISOString();
    }
    try {
      await api(`/api/admin/leads/${selected.lead.id}/transitions`,{ method:"POST",body:JSON.stringify(payload) });
      setSelected(await api<Detail>(`/api/admin/leads/${selected.lead.id}`));
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Não foi possível mover o lead."); }
  };

  return <main className="min-h-screen bg-[#F7F4EE] text-[#191010]">
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#191010] px-5 py-4 text-white md:px-8">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-5">
        <div><div className="serif text-xl tracking-[0.18em]">NEW WED</div><div className="mt-1 text-[9px] uppercase tracking-[0.22em] text-white/45">Comercial</div></div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => setWorkspace("pipeline")} disabled={!clientReady} aria-label="Pipeline" className={`flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "pipeline" ? "bg-white text-[#191010]" : "text-white/65"}`}><Columns3 size={16}/> Pipeline</button>
          <button onClick={() => setWorkspace("recovery")} disabled={!clientReady} className={`flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "recovery" ? "bg-white text-[#191010]" : "text-white/65"}`}>Recuperação</button>
          <button onClick={() => setWorkspace("inbox")} disabled={!clientReady} aria-label="Inbox" className={`flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "inbox" ? "bg-white text-[#191010]" : "text-white/65"}`}><MessageSquare size={16}/> Inbox</button>
          <button onClick={() => setWorkspace("reports")} disabled={!clientReady} aria-label="Relatórios" className={`flex items-center gap-2 px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "reports" ? "bg-white text-[#191010]" : "text-white/65"}`}><BarChart3 size={16}/> Relatórios</button>
          {canManageWhatsApp && <button onClick={() => setWorkspace("agents")} aria-label="Atendentes" disabled={!clientReady} className={`px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "agents" ? "bg-white text-[#191010]" : "text-white/65"}`}>Atendentes</button>}
          {canManageWhatsApp && <button onClick={() => setWorkspace("whatsapp")} aria-label="WhatsApp" disabled={!clientReady} className={`px-3 py-2 text-[9px] uppercase tracking-[0.12em] ${workspace === "whatsapp" ? "bg-white text-[#191010]" : "text-white/65"}`}>WhatsApp</button>}
          {canEditLandingPages && <Link href="/admin/landing-pages" className="px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-white/65 hover:text-white">Editar Landing Pages</Link>}
          <AdminNotifications/>
          <span className="hidden text-xs text-white/60 lg:block">{userName}</span>
          <button onClick={logout} disabled={signingOut} className="px-2 py-2 text-xs text-white/70 disabled:opacity-40">{signingOut ? "Saindo…" : "Sair"}</button>
          {workspace === "pipeline" && <><button onClick={() => setView("kanban")} aria-label="Kanban" className={`p-2 ${view === "kanban" ? "text-white" : "text-white/45"}`}><Columns3 size={17}/></button><button onClick={() => setView("list")} aria-label="Lista" className={`p-2 ${view === "list" ? "text-white" : "text-white/45"}`}><List size={17}/></button><button onClick={load} aria-label="Atualizar" className="p-2 text-white/65 hover:text-white"><RefreshCw size={17}/></button></>}
        </div>
      </div>
    </header>
    {workspace === "agents" ? <AdminAgents/> : workspace === "whatsapp" ? <AdminWhatsApp/> : workspace === "inbox" ? <AdminInbox/> : workspace === "reports" ? <AdminReports/> : workspace === "recovery" ? <AdminFamtourRecovery onOpenLead={openLead}/> : <section className="mx-auto max-w-[1600px] px-5 py-7 md:px-8">
      <div className="mb-7 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="text-[9px] uppercase tracking-[0.24em] text-[#2E8E8E]">Pipeline</p>
          <h1 className="serif mt-2 text-4xl font-light md:text-5xl">Relacionamentos em movimento.</h1>
          <div className="mt-3 flex flex-wrap gap-2 text-[10px] uppercase tracking-[0.12em]">
            <span className="inline-flex items-center gap-1.5 bg-[#7A2535]/10 px-2.5 py-1 font-medium text-[#7A2535]"><Flame size={12} aria-hidden="true"/> {temperatureCounts.hot} quentes</span>
            <span className="inline-flex items-center gap-1.5 bg-slate-200/80 px-2.5 py-1 font-medium text-slate-700"><Snowflake size={12} aria-hidden="true"/> {temperatureCounts.cold} frios</span>
          </div>
        </div>
        <label className="flex min-w-72 items-center gap-3 border-b border-black/20 py-2"><Search size={16} className="text-black/40"/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome, e-mail ou telefone" className="w-full bg-transparent text-sm outline-none"/></label>
      </div>
      <div className="mb-6 grid gap-2 border-y border-black/10 py-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8"><FilterSelect label="Temperatura" value={temperatureFilter} onChange={setTemperatureFilter} options={[{value:"QUENTE",label:"Quente (formulário)"},{value:"FRIO",label:"Frio (incompleto/e-book)"}]}/><FilterSelect label="Etapa" value={stageFilter} onChange={setStageFilter} options={stages.map((stage)=>({value:stage,label:stageLabel(stage)}))}/><FilterSelect label="Edição" value={editionFilter} onChange={setEditionFilter} options={editions.map((edition)=>({value:edition.id,label:edition.name??edition.destination??edition.id}))}/><FilterSelect label="Responsável" value={assigneeFilter} onChange={setAssigneeFilter} options={users.map((user)=>({value:user.id,label:user.name}))}/><label className="text-[8px] uppercase tracking-[0.14em] text-black/40">Origem<input value={originFilter} onChange={(event)=>setOriginFilter(event.target.value)} placeholder="Ex.: instagram" className="mt-1 block w-full border border-black/15 bg-white px-3 py-2 text-xs normal-case tracking-normal text-black"/></label><DateFilter label="De" value={from} onChange={setFrom}/><DateFilter label="Até" value={to} onChange={setTo}/><label className="flex items-end gap-2 border border-black/10 bg-white px-3 py-2 text-[9px] uppercase tracking-[0.12em]"><input type="checkbox" checked={overdue} onChange={(event)=>setOverdue(event.target.checked)}/><CalendarClock size={14}/> Tarefa vencida</label></div>
      {error && <div className="mb-5 border border-[#7A2535]/30 bg-white p-4 text-sm text-[#7A2535]">{error}</div>}
      {loading ? <div className="py-20 text-center text-xs uppercase tracking-[0.2em] text-black/40">Carregando pipeline…</div> : view === "kanban" ?
        <div className="flex snap-x gap-3 overflow-x-auto pb-5">{stages.map((stage) => <section key={stage} className="w-[285px] shrink-0 snap-start">
          <div className="mb-3 flex items-center justify-between border-t-2 border-[#7A2535] pt-3"><h2 className="text-[10px] font-medium uppercase tracking-[0.16em]">{stageLabel(stage)}</h2><span className="text-xs text-black/40">{grouped[stage].length}</span></div>
          <div className="space-y-2">{grouped[stage].map((lead) => <LeadCard key={lead.id} lead={lead} onClick={() => openLead(lead.id)}/>)}</div>
        </section>)}</div> :
        <div className="overflow-x-auto border border-black/10 bg-white"><table className="w-full min-w-[760px] text-left text-sm"><thead className="border-b border-black/10 text-[9px] uppercase tracking-[0.18em] text-black/45"><tr><th className="p-4">Lead</th><th className="p-4">Status</th><th className="p-4">Origem</th><th className="p-4">Edição</th><th className="p-4">Etapa</th><th className="p-4">Entrada</th></tr></thead><tbody>{leads.map((lead) => {const temp=resolveLeadTemperature(lead);return <tr key={lead.id} onClick={() => openLead(lead.id)} className="cursor-pointer border-b border-black/5 hover:bg-[#F7F4EE]"><td className="p-4"><b className="font-medium">{lead.name}</b><div className="text-xs text-black/45">{lead.company || lead.email}</div></td><td className="p-4"><TemperatureBadge temperature={temp}/></td><td className="p-4 text-xs">{formatLeadOrigin(lead.origin,lead.source_system)}</td><td className="p-4">{lead.edition_name || "—"}</td><td className="p-4 text-xs uppercase">{stageLabel(lead.stage)}</td><td className="p-4 text-xs whitespace-nowrap">{formatLeadEntryDate(lead.created_at)}</td></tr>;})}</tbody></table></div>}
    </section>}
    {(workspace === "pipeline" || workspace === "recovery") && selected && <DetailPanel detail={selected} onClose={() => setSelected(null)} onTransition={transition} onRefresh={refreshSelected}/>}
  </main>;
}

function TemperatureBadge({temperature}:{temperature:LeadTemperature}) {
  return temperature === "QUENTE"
    ? <span className="inline-flex items-center gap-1 bg-[#7A2535]/12 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#7A2535]"><Flame size={11} aria-hidden="true"/> Quente</span>
    : <span className="inline-flex items-center gap-1 bg-slate-200/80 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-700"><Snowflake size={11} aria-hidden="true"/> Frio</span>;
}

function LeadCard({lead,onClick}:{lead:Lead;onClick:()=>void}) {
  const temperature = resolveLeadTemperature(lead);
  const entryDate = formatLeadEntryDate(lead.created_at);
  const originLabel = formatLeadOrigin(lead.origin, lead.source_system);
  return <button onClick={onClick} className="w-full border border-black/10 bg-white p-4 text-left shadow-[0_8px_20px_rgba(25,16,16,0.04)] transition hover:-translate-y-0.5 hover:border-[#7A2535]/40">
    <div className="mb-2 flex items-center justify-between gap-2">
      <TemperatureBadge temperature={temperature}/>
      <span className="text-[10px] font-medium text-black/60">{entryDate}</span>
    </div>
    <div className="serif text-xl leading-tight">{lead.name}</div>
    <div className="mt-1.5 text-[11px] text-black/55">{lead.company || lead.email}</div>
    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-black/5 pt-3 text-[9px] uppercase tracking-[0.1em] text-[#2E8E8E]">
      <span>{lead.edition_name || "Sem edição"}</span>
      <span className="text-right text-black/50">{originLabel}</span>
      <span className="col-span-2 text-black/45">{lead.assignee_name || "Sem responsável"}</span>
      {lead.next_task_due && <span className={`col-span-2 ${new Date(lead.next_task_due)<new Date()?"text-[#7A2535]":"text-black/40"}`}>Próxima tarefa: {new Date(lead.next_task_due).toLocaleString("pt-BR")}</span>}
    </div>
  </button>;
}

function DetailPanel({detail,onClose,onTransition,onRefresh}:{detail:Detail;onClose:()=>void;onTransition:(stage:Stage)=>Promise<void>;onRefresh:()=>Promise<void>}) {
  const lead = detail.lead;
  const [users,setUsers] = useState<Array<{id:string;name:string}>>([]);
  const [editions,setEditions] = useState<Array<{id:string;price_batch_id:string;price_batch_name:string;amount_cents:number;installment_count:number}>>([]);
  const [assignee,setAssignee] = useState("");
  const [task,setTask] = useState("");
  const [taskDue,setTaskDue] = useState("");
  const [taskAssignee,setTaskAssignee] = useState("");
  const [taskPriority,setTaskPriority] = useState("NORMAL");
  const [method,setMethod] = useState<"PIX"|"CREDIT_CARD">("PIX");
  const [installmentCount,setInstallmentCount] = useState(1);
  const [notice,setNotice] = useState("");
  const eligibleConversations=detail.conversations.filter(row=>row.whatsapp_instance_id&&!row.opted_out_at);
  const [conversationId,setConversationId]=useState(eligibleConversations.length===1?String(eligibleConversations[0].id):"");
  const [checkoutBusy,setCheckoutBusy]=useState(false);
  const [cpfCnpj,setCpfCnpj]=useState("");
  const checkoutKey=useRef<string|null>(null);
  const [catalogLoading,setCatalogLoading]=useState(true);
  const [catalogError,setCatalogError]=useState("");
  const offer=editions.find(edition=>edition.id===lead.edition_id&&edition.price_batch_id);
  const loadCatalog=useCallback(async()=>{
    setCatalogLoading(true);setCatalogError("");
    try{const catalog=await api<{editions:typeof editions}>("/api/catalog/editions");setEditions(catalog.editions);}
    catch(reason){setCatalogError(reason instanceof Error?reason.message:"Não foi possível carregar a oferta desta edição.");}
    finally{setCatalogLoading(false);}
  },[]);
  useEffect(()=>{
    void api<{users:Array<{id:string;name:string}>}>("/api/admin/users").then(people=>setUsers(people.users)).catch(()=>undefined);
    void loadCatalog();
  },[loadCatalog]);
  const assign = async () => { if (!assignee) return; await api(`/api/admin/leads/${lead.id}/assign`,{method:"POST",body:JSON.stringify({userId:assignee})});setNotice("Responsável atualizado.");await onRefresh(); };
  const createTask = async () => { if (!task.trim()) return; await api(`/api/admin/leads/${lead.id}/activities`,{method:"POST",body:JSON.stringify({title:task,dueAt:taskDue?new Date(taskDue).toISOString():undefined,assignedTo:taskAssignee||undefined,priority:taskPriority})});setTask("");setTaskDue("");setNotice("Tarefa criada.");await onRefresh(); };
  const completeTask = async (id:string,completed:boolean) => { await api(`/api/admin/activities/${id}`,{method:"PATCH",body:JSON.stringify({completed})});setNotice(completed?"Tarefa concluída.":"Tarefa reaberta.");await onRefresh(); };
  const createCheckout = async () => {
    if(catalogLoading||catalogError)return;
    if (!offer) { setNotice("Não há lote ativo para esta edição.");return; }
    if(!conversationId||checkoutBusy)return;
    setCheckoutBusy(true);checkoutKey.current??=crypto.randomUUID();
    try {
      const result = await api<{checkoutId:string;status:string}>(`/api/admin/leads/${lead.id}/checkouts`,{method:"POST",headers:{"Idempotency-Key":checkoutKey.current},body:JSON.stringify({cpfCnpj,conversationId,editionId:offer.id,priceBatchId:offer.price_batch_id,method,installmentCount:method === "PIX" ? 1 : installmentCount})});
      checkoutKey.current=null;setCpfCnpj("");setNotice(`Checkout ${result.checkoutId} reservado e em processamento.`);await onRefresh();
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : "Não foi possível criar o checkout."); } finally {setCheckoutBusy(false);}
  };
  return <div className="fixed inset-0 z-50 flex justify-end bg-black/45" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
    <aside className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl">
      <div className="sticky top-0 z-10 flex items-start justify-between border-b border-black/10 bg-white px-6 py-5"><div><p className="text-[9px] uppercase tracking-[0.2em] text-[#2E8E8E]">Ficha do lead</p><h2 className="serif mt-2 text-3xl">{String(lead.name)}</h2></div><button onClick={onClose} aria-label="Fechar" className="p-2"><X/></button></div>
      <div className="space-y-9 p-6">
        <section className="grid gap-4 border-b border-black/10 pb-7 sm:grid-cols-2"><Info label="Data de entrada" value={formatLeadEntryDate(lead.created_at)}/><Info label="Temperatura" value={resolveLeadTemperature(lead) === "QUENTE" ? "Lead quente (formulário completo)" : "Lead frio (incompleto / e-book)"}/><Info label="Origem" value={formatLeadOrigin(lead.origin, lead.source_system)}/><Info label="Edição" value={lead.edition_name}/><Info label="E-mail" value={lead.email}/><Info label="WhatsApp" value={lead.phone}/><Info label="Empresa" value={lead.company}/><Info label="Cidade" value={lead.city_state}/><Info label="Etapa atual" value={stageLabel(String(lead.stage))}/></section>
        <QualificationAnswersSection rows={detail.answers}/>
        <section><h3 className="mb-3 text-[10px] uppercase tracking-[0.2em] text-black/45">Mover no pipeline</h3><div className="flex flex-wrap gap-2">{stages.filter((stage) => stage !== lead.stage && canManuallyTransition(lead.stage as Stage,stage)).map((stage) => <button key={stage} onClick={() => onTransition(stage)} className="border border-black/15 px-3 py-2 text-[9px] uppercase tracking-[0.12em] hover:border-[#7A2535] hover:text-[#7A2535]">{stageLabel(stage)}</button>)}</div></section>
        {notice && <div className="border border-[#2E8E8E]/30 bg-[#F7F4EE] p-3 text-xs leading-relaxed text-[#0A2B28] break-all">{notice}</div>}
        <section className="grid gap-4 border-y border-black/10 py-6 md:grid-cols-2">
          <div><h3 className="mb-3 text-[10px] uppercase tracking-[0.2em] text-black/45">Responsável</h3><div className="flex gap-2"><select value={assignee} onChange={(event) => setAssignee(event.target.value)} className="min-w-0 flex-1 border border-black/15 bg-white px-3 py-2 text-xs"><option value="">Selecionar</option>{users.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select><button onClick={assign} className="bg-[#191010] px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-white">Atribuir</button></div></div>
          <div><h3 className="mb-3 text-[10px] uppercase tracking-[0.2em] text-black/45">Nova tarefa</h3><div className="grid grid-cols-2 gap-2"><input value={task} onChange={(event) => setTask(event.target.value)} placeholder="Ex.: Retornar amanhã" className="col-span-2 min-w-0 border border-black/15 px-3 py-2 text-xs"/><input aria-label="Prazo da tarefa" type="datetime-local" value={taskDue} onChange={(event)=>setTaskDue(event.target.value)} className="border border-black/15 px-2 py-2 text-xs"/><select aria-label="Prioridade" value={taskPriority} onChange={(event)=>setTaskPriority(event.target.value)} className="border border-black/15 bg-white px-2 py-2 text-xs"><option value="LOW">Baixa</option><option value="NORMAL">Normal</option><option value="HIGH">Alta</option><option value="URGENT">Urgente</option></select><select aria-label="Responsável da tarefa" value={taskAssignee} onChange={(event)=>setTaskAssignee(event.target.value)} className="border border-black/15 bg-white px-2 py-2 text-xs"><option value="">Eu</option>{users.map((user)=><option key={user.id} value={user.id}>{user.name}</option>)}</select><button onClick={createTask} className="bg-[#191010] px-3 py-2 text-[9px] uppercase tracking-[0.12em] text-white">Criar</button></div></div>
        </section>
        <section className="border border-[#7A2535]/25 bg-[#7A2535]/[0.04] p-5"><h3 className="text-[10px] uppercase tracking-[0.2em] text-[#7A2535]">Checkout autorizado</h3><p className="mt-2 text-xs text-black/55">Disponível somente para gestores e administradores quando o lead estiver qualificado. A cobrança e o envio são processados em segundo plano.</p>{catalogLoading&&<p role="status" className="mt-3 text-xs text-black/55">Carregando oferta da edição…</p>}{catalogError&&<div role="alert" className="mt-3 text-xs text-[#7A2535]"><p>{catalogError}</p><button onClick={loadCatalog} className="mt-2 underline">Tentar carregar oferta novamente</button></div>}{!catalogLoading&&!catalogError&&!offer&&<p className="mt-3 text-xs text-[#7A2535]">Não há lote ativo para esta edição.</p>}<label className="mt-4 block text-xs">Conversa para o checkout<select aria-label="Conversa para o checkout" value={conversationId} onChange={event=>{setConversationId(event.target.value);checkoutKey.current=null;}} className="mt-2 block w-full border border-black/15 bg-white px-3 py-2"><option value="">Selecione a conversa e a linha</option>{eligibleConversations.map(row=><option key={String(row.id)} value={String(row.id)}>{String(row.contact_name||row.contact_phone||row.external_id)} · {String(row.whatsapp_instance_id)}</option>)}</select></label>{!eligibleConversations.length&&<p className="mt-2 text-xs text-[#7A2535]">Vincule uma conversa UAZAPI deste lead antes de enviar o checkout.</p>}<label className="mt-4 block text-xs">CPF/CNPJ do pagador<input aria-label="CPF/CNPJ do pagador" autoComplete="off" maxLength={24} value={cpfCnpj} onChange={event=>{setCpfCnpj(event.target.value);checkoutKey.current=null;}} className="mt-2 block w-full border border-black/15 bg-white px-3 py-2"/></label><p className="mt-2 text-xs text-black/50">Usado somente para a cobrança. O documento não aparece no histórico ou na Inbox.</p><div className="mt-4 flex flex-wrap gap-2"><select value={method} onChange={(event) => { const next = event.target.value as "PIX"|"CREDIT_CARD";setMethod(next);if (next === "PIX") setInstallmentCount(1); }} className="border border-black/15 bg-white px-3 py-2 text-xs"><option value="PIX">Pix</option><option value="CREDIT_CARD">Cartão</option></select>{method === "CREDIT_CARD" && <select aria-label="Parcelas" value={installmentCount} onChange={(event) => setInstallmentCount(Number(event.target.value))} className="border border-black/15 bg-white px-3 py-2 text-xs">{Array.from({length:Math.max(1,editions.find((edition) => edition.id === lead.edition_id)?.installment_count ?? 1)},(_,index) => index + 1).map((count) => <option key={count} value={count}>{count}x</option>)}</select>}<button onClick={createCheckout} disabled={!validBillingDocument(cpfCnpj)||lead.stage !== "QUALIFICADO"||!conversationId||checkoutBusy||catalogLoading||Boolean(catalogError)||!offer} className="bg-[#7A2535] px-4 py-2 text-[9px] uppercase tracking-[0.12em] text-white disabled:cursor-not-allowed disabled:opacity-35">Criar checkout</button></div></section>
        <Timeline title="Timeline" rows={detail.history} primary="to_stage" secondary="reason"/>
        <TaskTimeline rows={detail.activities} onComplete={completeTask}/>
        <Timeline title="Conversas" rows={detail.conversations} primary="channel" secondary="external_id"/>
        {!!detail.famtourCheckouts?.length && <Timeline title="Checkout público do Famtour"
          rows={detail.famtourCheckouts.map(row=>({...row,stage:famtourCheckoutStage(String(row.step),row.status ? String(row.status) : null)}))}
          primary="edition_name" secondary="stage"/>}
        <CheckoutTimeline rows={detail.checkouts} onRefresh={onRefresh}/>
      </div>
    </aside>
  </div>;
}

function Info({label,value}:{label:string;value:unknown}) { return <div><div className="text-[8px] uppercase tracking-[0.2em] text-black/40">{label}</div><div className="mt-1 text-sm">{value ? String(value) : "—"}</div></div>; }
function Timeline({title,rows,primary,secondary}:{title:string;rows:Array<Record<string,unknown>>;primary:string;secondary?:string}) { return <section><h3 className="mb-4 text-[10px] uppercase tracking-[0.2em] text-black/45">{title}</h3>{rows.length ? <div className="border-l border-[#7A2535]/25 pl-5">{rows.map((row,index) => <div key={String(row.id ?? index)} className="relative pb-5 before:absolute before:-left-[23px] before:top-1 before:size-[5px] before:rounded-full before:bg-[#7A2535]"><div className="text-sm font-medium whitespace-pre-wrap">{String(row[primary] ?? "—")}</div>{secondary && row[secondary] ? <div className="mt-1 text-xs leading-relaxed text-black/55">{String(row[secondary])}</div> : null}<div className="mt-1 text-[9px] uppercase tracking-[0.12em] text-black/35">{row.created_at ? new Date(String(row.created_at)).toLocaleString("pt-BR") : ""}</div></div>)}</div> : <p className="text-sm text-black/35">Nenhum registro.</p>}</section>; }
function TaskTimeline({rows,onComplete}:{rows:Array<Record<string,unknown>>;onComplete:(id:string,completed:boolean)=>Promise<void>}) {return <section><h3 className="mb-4 text-[10px] uppercase tracking-[0.2em] text-black/45">Tarefas e atividades</h3>{rows.length?<div className="space-y-2">{rows.map((row,index)=>{const isTask=row.type==="TASK";const completed=Boolean(row.completed_at);return <article key={String(row.id??index)} className={`border p-3 ${completed?"border-black/5 bg-black/[0.02] opacity-60":"border-black/10"}`}><div className="flex items-start justify-between gap-3"><div><div className={`text-sm font-medium ${completed?"line-through":""}`}>{String(row.title??"—")}</div>{Boolean(row.body)&&<p className="mt-1 text-xs text-black/55">{String(row.body)}</p>}<div className="mt-2 flex flex-wrap gap-3 text-[9px] uppercase tracking-[0.1em] text-black/40">{Boolean(row.priority)&&<span>{String(row.priority)}</span>}{Boolean(row.assignee_name)&&<span>{String(row.assignee_name)}</span>}{Boolean(row.due_at)&&<span className={!completed&&new Date(String(row.due_at))<new Date()?"text-[#7A2535]":""}>{new Date(String(row.due_at)).toLocaleString("pt-BR")}</span>}</div></div>{isTask&&<button onClick={()=>onComplete(String(row.id),!completed)} className="shrink-0 border border-black/15 px-2 py-1 text-[8px] uppercase tracking-[0.1em]">{completed?"Reabrir":"Concluir"}</button>}</div></article>})}</div>:<p className="text-sm text-black/35">Nenhum registro.</p>}</section>}
function FilterSelect({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:Array<{value:string;label:string}>}) {return <label className="text-[8px] uppercase tracking-[0.14em] text-black/40">{label}<select value={value} onChange={(event)=>onChange(event.target.value)} className="mt-1 block w-full border border-black/15 bg-white px-3 py-2 text-xs normal-case tracking-normal text-black"><option value="">Todos</option>{options.map((option)=><option key={option.value} value={option.value}>{option.label}</option>)}</select></label>}
function DateFilter({label,value,onChange}:{label:string;value:string;onChange:(value:string)=>void}) {return <label className="text-[8px] uppercase tracking-[0.14em] text-black/40">{label}<input type="date" value={value} onChange={(event)=>onChange(event.target.value)} className="mt-1 block w-full border border-black/15 bg-white px-3 py-2 text-xs text-black"/></label>}
function QualificationAnswersSection({rows}:{rows:Array<Record<string,unknown>>}) {
  if (!rows.length) return <section className="border-b border-black/10 pb-7"><h3 className="mb-3 text-[10px] uppercase tracking-[0.2em] text-black/45">Respostas da qualificação</h3><p className="text-sm text-black/40">Nenhuma resposta registrada.</p></section>;
  return <section className="border-b border-black/10 pb-7">
    <h3 className="mb-4 text-[10px] uppercase tracking-[0.2em] text-black/45">Respostas da qualificação</h3>
    <div className="space-y-4">
      {rows.map((row, index) => {
        const entries = parseQualificationAnswers(row.answers_json);
        return <article key={String(row.id ?? index)} className="border border-black/10 bg-[#F7F4EE]/70 p-4">
          <div className="mb-3 text-[9px] uppercase tracking-[0.14em] text-black/45">{formatLeadEntryDate(row.created_at)}</div>
          <dl className="grid gap-3 sm:grid-cols-2">
            {entries.map((entry) => <div key={`${entry.label}-${entry.value}`} className={entry.value.length > 60 ? "sm:col-span-2" : undefined}><dt className="text-[8px] uppercase tracking-[0.16em] text-black/45">{entry.label}</dt><dd className="mt-0.5 text-sm text-[#191010] whitespace-pre-wrap">{entry.value}</dd></div>)}
          </dl>
        </article>;
      })}
    </div>
  </section>;
}

function CheckoutTimeline({rows,onRefresh}:{rows:Array<Record<string,unknown>>;onRefresh:()=>Promise<void>}) {
 const [busy,setBusy]=useState<string|null>(null);const [notice,setNotice]=useState("");const keys=useRef(new Map<string,string>());
 const refresh=async()=>{setBusy("refresh");try{await onRefresh();setNotice("Pagamentos e confirmações atualizados.");}catch(error){setNotice(error instanceof Error?error.message:"Não foi possível atualizar os pagamentos. Os últimos estados foram preservados.");}finally{setBusy(null);}};
 const action=async(id:string,kind:"send"|"confirmation")=>{
  const reason=window.prompt(kind==="confirmation"?"Confirme a evidência de que a confirmação anterior não foi enviada:":"Confirme o motivo do novo envio do link:")?.trim();if(!reason||reason.length<8)return;
  setBusy(id);const key=`${id}:${kind}`;if(!keys.current.has(key))keys.current.set(key,crypto.randomUUID());
  try{await api(`/api/admin/checkouts/${id}/${kind}`,{method:"POST",headers:{"Idempotency-Key":keys.current.get(key)!},body:JSON.stringify({reason})});keys.current.delete(key);setNotice("Solicitação registrada. Acompanhe o envio pela Inbox.");await onRefresh();}catch(error){setNotice(error instanceof Error?error.message:"Falha na solicitação.");}finally{setBusy(null);}
 };
 return <section><div className="mb-4 flex flex-wrap items-center justify-between gap-3"><h3 className="text-[10px] uppercase tracking-[0.2em] text-black/45">Pagamentos</h3><button onClick={refresh} disabled={busy!==null} className="text-xs underline disabled:opacity-40">Atualizar pagamentos</button></div>{notice&&<p role="status" className="mb-3 text-xs">{notice}</p>}{!rows.length&&<p className="text-sm text-black/35">Nenhum registro.</p>}<div className="space-y-3">{rows.map(row=><article key={String(row.id)} className="border border-black/10 p-3 text-xs"><p>Pagamento: {({PAID:"Pago",PENDING:"Aguardando pagamento",NOT_STARTED:"Não iniciado",CANCELLED:"Cancelado",OVERDUE:"Vencido",REFUNDED:"Estornado"} as Record<string,string>)[String(row.financial_status??row.status)]??String(row.financial_status??row.status)}</p><p className="mt-1">Envio: {row.send_status==="UNKNOWN"?"Envio não confirmado — confira a Inbox":row.send_status==="NOT_REQUESTED"?"Não solicitado":row.send_status==="PENDING"?"Na fila de envio":messageDelivery(String(row.send_status)).label}</p><p className="mt-1">Confirmação ao cliente: {row.confirmation_status?messageDelivery(String(row.confirmation_status)).label:row.status==="PAID"?"Aguardando envio":"Aguardando pagamento"}</p>{Boolean(row.url)&&<a className="mt-2 block break-all underline" href={String(row.url)} target="_blank" rel="noreferrer">Abrir checkout</a>}{Boolean(row.last_error)&&<p className="mt-2 text-[#7A2535]">{String(row.last_error)}</p>}<div className="mt-3 flex flex-wrap gap-3">{["READY","FAILED"].includes(String(row.status))&&row.send_status!=="UNKNOWN"&&Boolean(row.url)&&<button disabled={busy!==null} className="underline disabled:opacity-40" onClick={()=>action(String(row.id),"send")}>Enviar link</button>}{row.status==="PAID"&&row.confirmation_status==="FAILED"&&<button disabled={busy!==null} className="underline disabled:opacity-40" onClick={()=>action(String(row.id),"confirmation")}>Tentar confirmação novamente</button>}</div></article>)}</div></section>;
}
