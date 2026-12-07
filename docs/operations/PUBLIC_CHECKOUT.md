# Checkout público do Famtour

## Jornada

- **Garantir minha vaga** abre a identificação. O navegador valida nome, WhatsApp e e-mail e salva o contato antes de avançar. A autorização opcional de recuperação por WhatsApp começa desmarcada.
- `POST /api/public/checkout-contact` usa `X-Checkout-Access` com UUID aleatório e valida Turnstile na primeira captura. A combinação de e-mail e WhatsApp normalizados identifica o lead. A edição e o progresso ficam em `famtour_checkout_contacts`. O token do navegador é armazenado somente como hash no servidor.
- `PATCH /api/public/checkout-contact` valida e cifra o CPF/CNPJ para cobrança. Os dados do cartão ficam no Asaas.
- `POST /api/public/checkouts` exige o cadastro anterior, `X-Checkout-Access` e `Idempotency-Key`. O corpo inclui `editionSlug` e `paymentMethod`. Use a mesma chave para repetir a mesma solicitação. Sessões anteriores podem ser consultadas e retomadas pela chave original.
- A New Wed mostra os valores de Pix e cartão do lote. No cartão, o comprador confirma o número de parcelas no checkout hospedado.
- Link e reserva duram 15 minutos. Enquanto o checkout anterior puder receber pagamento, a API reaproveita a tentativa autorizada. A troca de meio solicita cancelamento com `DELETE /api/public/checkouts/{id}` e aguarda o evento `CHECKOUT_CANCELED`. Um resultado de criação indefinido exige conciliação antes de abrir outro checkout.
- O Asaas volta a `/destinos/inscricao/{editionSlug}?checkout={checkoutId}&retorno={concluido|cancelado|expirado}`. Use `GET /api/public/checkouts/{id}` para consultar o estado. Só `PAID` confirma a vaga.

## Recuperação no CRM

- Em **Recuperação**, o CRM lista a edição, a etapa interrompida e o estado do pagamento após uma hora sem atividade. Compras confirmadas saem da fila.
- **Abrir WhatsApp** revalida a permissão, o opt-out e o estado antes de abrir a conversa. A equipe decide se envia a mensagem. O endereço de retomada usa o link existente se ainda estiver válido ou a página da edição se for preciso recomeçar.
- Quando um checkout está em análise financeira, a equipe pode consultar o estado na ficha antes de orientar o cliente.

## Configuração e verificação

- Ative `ENABLE_PUBLIC_CHECKOUT` no ambiente autorizado. Configure `BILLING_ENCRYPTION_KEY` no Worker web e no consumidor de eventos. O consumidor usa a chave Asaas do ambiente para vincular o cadastro e abrir o checkout.
- Cadastre um webhook exclusivo em `/api/webhooks/asaas/checkout` para `CHECKOUT_CREATED`, `CHECKOUT_PAID`, `CHECKOUT_CANCELED` e `CHECKOUT_EXPIRED`. Configure o token `ASAAS_CHECKOUT_WEBHOOK_TOKEN` no Worker web.
- Execute `npm run test:workers -- tests/workers/public-checkout.test.ts` para verificar persistência, retomada, deduplicação, cancelamento, confirmação e fila.
- Execute `npx playwright test tests/visual/public-checkout.spec.ts` para verificar a jornada no navegador. Para a demonstração, defina `FAMTOUR_GIF_FRAMES` com o diretório onde o Playwright deve salvar os quadros.
