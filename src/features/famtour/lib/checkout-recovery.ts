export type CheckoutRecoveryItem = {
  id:string; leadId:string; name:string; email:string; phone:string;
  edition:string; step:"DETAILS"|"PAYMENT"; lastActivityAt:string;
  paymentStatus:string|null; canContact:boolean;
};

const paymentLabels:Record<string,string> = {
  QUEUED:"Preparando pagamento",
  SUBMITTING:"Pagamento em confirmação",
  READY:"Pagamento pendente",
  AWAITING_CONFIRMATION:"Aguardando confirmação do Asaas",
  PAID:"Pagamento confirmado",
  CANCELED:"Pagamento cancelado",
  EXPIRED:"Pagamento expirado",
  FAILED:"Pagamento indisponível",
  PAYMENT_REVIEW:"Pagamento em análise",
};

export function famtourCheckoutStage(step:string,status:string|null) {
  if (status) return paymentLabels[status] ?? "Pagamento";
  return step==="DETAILS" ? "Dados para cobrança" : "Escolha do pagamento";
}
