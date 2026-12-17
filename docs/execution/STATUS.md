# Status de execução

Atualizado em 2026-12-17.

## Objetivo ativo

Sincronização de 17/12/2026: a branch publicada em produção (`codex/wave-61-famtour-checkout`, ondas 57 a 61) foi integrada ao `main` junto com as ondas do `main` de 10 e 11/12. Para evitar colisão de numeração, as ondas do `main` passam a D-079/CP-62 e D-080/CP-63, e a migration de alertas passa a `0025_lead_whatsapp_alerts.sql`.

Onda 60 (D-080/CP-63): retirada do popup/atalho de e-book de `/` e `/destinos`, e-book inline apenas em `/destinos/inscricao/famtour-noronha-maio-2027`, página dedicada `/destinos/formulario` (com redirects `/formulario` e `/aplicar`), Instagram da página principal atualizado para `https://www.instagram.com/cindy.newwed/` e CRM com data de entrada no card (desktop/mobile), separação Quente/Frio, origem real e respostas de qualificação legíveis. Branch `codex/wave-60-destinos-form-crm`; sem migration.

Onda 59 (D-079/CP-62, Issue #44): automação de aviso de novo lead no WhatsApp (`/api/public/leads` e `/api/public/ebook`) integrada em `main` (`f6b6398`) com `ENABLE_LEAD_ALERT=true` em produção e migration `0025`. Aguarda configuração dos secrets da Cindy (`LEAD_ALERT_LINE_ID=atendimento` e `LEAD_ALERT_RECIPIENTS`) no Worker `new-wed-platform-events`.

Onda 61 (D-078/CP-61). Checkout do Famtour com captura no CRM e fila manual publicado em produção em 07/12/2026. Migration 0024 aplicada. Validação do Asaas Sandbox aguarda chave ativa.

Onda 60 (D-077/CP-60). Edição dentro das landing pages públicas, com atualização ao vivo e confirmação antes de publicar.

Onda 59 (D-076/CP-59). Editor de títulos, textos e imagens das landing pages do FamTour, Feira, Guia e Workshop. Prévia autenticada e publicação explícita. React 19.3.1 e migration 0023 validados em homologação e publicados em produção em 04/12/2026.

Ondas 45 a 58. Ajustes públicos da Home e das páginas de projeto, checkout público, Pix e cartão, acervo e vídeo institucional. Resultados e pendências nos respectivos checkpoints.

Onda 44: compactar o popup no celular (D-064/CP-44), conforme relato do contato e orientação do usuário. Branch `codex/wave-44-ebook-mobile`, base `38de100`; somente CSS mobile e testes de dimensão/horizontal. Nove cenários dedicados aprovados; gate completo em andamento. Contato avisado, mensagem lida às 12:39. Produção segue na onda 43/PR 28, web `1c0778f4-c58d-4e61-87e8-e8b2864be570`; abertura imediata preservada. Cópia de trabalho em `/Users/victorcorreia/.codex/recovery/newwed41-20261105`.

- Texto e vendas completos; anexos, agenda, grupos e LID fora desta versão.
- Chave Asaas de produção armazenada e validada em CP-37. Checkout remoto habilitado. Revalidação local usa Asaas Sandbox.
- Não contratar capacidade paga sem orçamento aprovado; não liberar mensagens, cobranças ou e-mails antigos ao ativar consumidor.
- O usuário autorizou usar `atendimento` no localhost e importar o histórico UAZAPI desta linha. D-047 autorizou o callback local; D-053 autoriza a publicação e a devolução do callback para produção.
- Em 26/10 o usuário autorizou zerar todas as conversas de produção: limpeza concluída em CP-36/D-056, com backup cifrado. Diagnóstico de mensagem não recebida aguarda destino/horário; não repetir a limpeza ou fabricar recebimento.

## Base preservada

- Ondas 0–16: funcionalidades e publicações em CP-00 a CP-16.
- Ondas 17–20: parser de conexão, renovação explícita de QR, fim do polling conectado e recuperação de histórico; CP-17 a CP-20.
- Migrations em produção até 0024. Produção usa D1 `2263d378-59c9-4e5a-8d9b-a6e0140767dd`.
- Conta Cloudflare New Wed: `41245f76790f4922487ec395c9e3bcec`, perfil Wrangler `newwed-production`.

## Ondas 21–25 concluídas

- Dependências, preflight por capacidades, staging isolado e recuperação de produção verificados em CP-21.
- Histórico limitado/retomável, paginação estável, erros globais e polling serial em CP-22/CP-23.
- Retenção/lease da outbox, flags independentes, revisão de envio incerto e checkout/confirmação UAZAPI em CP-24/CP-25; legado Meta preservado.
- Gates aprovados por onda; CP-25: 97 unitários, 49 Workers, 57 visuais, D1/recuperação, tipos/lint/build/auditoria.

## Ondas 26–27 — Operação e stack locais

- CP-26: métricas, alertas, backup/restauração e fixtures; gates completos aprovados, sem deploy ou envio real.
- CP-27: UAZAPI na stack local autorizada, histórico limitado sem resposta automática; dados/progresso privados preservados. Checkout/e-mail desligados. 100 unitários, 61 Workers e 63 visuais verificados; PR 13. Detalhes operacionais e de retomada nos checkpoints.

## Onda 28 — Recuperação local e estados de entrega

- Branch `codex/wave-28-inbox-delivery-local`, base `a92c713`; CP-28. Nenhum deploy ou migration remota.
- Migration 0015 aditiva: horários observados e metadados de consulta de estados. Recibos e consultas por ID/linha progridem sem regredir leitura; variação brasileira do nono dígito validada, sem misturar contatos.
- Reinício do runtime local retorna 503 estável, sem overlay de compilação para falha de transporte; erros de código continuam visíveis. Somente GET/HEAD têm repetição limitada.
- Inbox mostra Na fila/Enviando/Aceita/Enviada/Entregue/Lida e permite conferir entrega sem reenviar. Páginas antigas recebem atualizações de estado sem perder texto/posição.
- Teste externo explicitamente autorizado: uma mensagem pelo fluxo manual local, confirmação DELIVERED no provider e na Inbox. Sem segunda tentativa do mesmo envio.
- Usuário também autorizou IA local somente para o destinatário de teste e escolheu enviar a pergunta pelo próprio WhatsApp. Prévia com openrouter/free aprovada após 429 no modelo inicial; conversa original liberada em modo Agente para o contato autorizado. Não fabricar mensagem recebida.
- Gate completo aprovado: 104 unitários, 67 Workers, 65 visuais, D1/recuperação, tipos/lint, build, auditoria zero e preflights. Código `c598df4`; CI consultável nas [execuções da branch](https://github.com/newwed-org-plus/newwed2026/actions?query=branch%3Acodex%2Fwave-28-inbox-delivery-local).

## Onda 29 — IA gratuita com retomada e conhecimento oficial

- Branch `codex/wave-29-free-ai-knowledge`, base `4952a9b`; CP-29. Migration 0016 somente local; sem deploy ou contratação. PR 15 mesclada externamente na branch 28; ajustes complementares nesta branch, sem merge pelo agente.
- 429/503 transitórios usam espera durável, cooldown por conta/modelo, pacing e até três alternativas gratuitas verificadas com teto zero. Cota global exige aguardar; flag remota desligada. D-049 substitui o handoff por limite de D-048 quando habilitada.
- Respostas deduplicadas por pergunta, lease recuperável somente antes de efeito externo, claim/opt-out/versão preservados. Inbox mostra a espera. FAQs oficiais e resumos extrativos locais reduzem consumo.
- Fonte comum de conteúdo entre páginas/IA cobre Feira Tendência, Destinos/FAMTOUR, Guia, Workshop e quatro edições publicadas. Preços anunciados não prometem reserva; capacidade publicada não é vaga restante. Fixtures e componentes antigos não montados excluídos.
- Corrida entre pull de cache e callback corrigida: somente o envelope ao vivo autenticado pode promover a mesma mensagem já importada. Histórico isolado nunca responde.
- Teste real autorizado: pergunta de produtos retomada uma vez, resposta READ; nova pergunta sobre Feira recebeu resposta DELIVERED. Conversa permanece AGENT. Prévia gratuita real aprovada sobre quatro projetos, formatos, combos e datas; dados privados somente em `.local-runtime`.
- Gate aprovado: 126 unitários, 76 Workers (após correção final), 66 visuais, D1/recuperação, tipos/lint, build, auditoria zero e preflights. CI da implementação `756061f` aprovado. Ajustes finais: rotação persistida entre ciclos e indisponibilidade de endpoint, com prévia comercial real aprovada.

## Onda 30 — Conhecimento público e memória de assunto

- Branch `codex/wave-30-product-memory`, base `4db2426`; CP-30. Migration 0017 somente local, aditiva; sem deploy, merge ou contratação.
- Usuário determinou usar somente preços publicados. Quatro edições FAMTOUR com valores à vista/12 parcelas; Feira, Guia e Workshop sob consulta. D-050. Conteúdo comum inclui formulários e galerias anteriores, sem ofertas legadas.
- Memória D1 guarda apenas projetos/destinos e cursor/revisão por conversa; IN define assunto, OUT não. Correção, mudança e esquecimento são preservados. Reconstrução limitada e retomável adia a resposta até concluir, sem inventar seleção.
- FAQ comercial e prévia utilizam fonte direta sem geração. Prompt retira preços privados; guard bloqueia valores/parcelas/juros/desconto/datas/estoque/promessas sem fonte. Resposta automática registra versão e hash da base.
- Gestão pode consultar preços, formatos e pendências de informação em Atendentes → Ver conhecimento dos produtos. API somente leitura, sem dados de clientes. Prévia gratuita real comparou corretamente formatos de Guia e Workshop; sem novo WhatsApp.
- Verificações locais: 161 unitários, 83 Workers, 69 visuais, D1/recuperação, tipos/lint/build, auditoria zero e preflights. CP-30. Stack local/túnel preservados, automação continua restrita ao contato autorizado.

## Onda 31 — Asaas Sandbox e webhook local

- Branch `codex/wave-31-asaas-local`, base `51102d0`; CP-31. Sem migration, deploy, merge ou cobrança.
- Sandbox vinculado e chave exclusiva autorizados, validade até 24/11/2026, saque por API desligado. Credenciais/token somente em arquivo privado 0600; produção preservada.
- API cadastral aprovada; webhook exclusivo ativo, autenticado e sequencial. Túnel expõe somente os webhooks permitidos; painel bloqueado. Cadastro incerto é conciliado e encerramento pausa antes de fechar o túnel; não reativar fila interrompida.
- Validação pública: sem token 401, token válido/payload inválido 422, painel 404, receptor UAZAPI 200. Nenhum cliente, cobrança ou evento financeiro fictício criado. Checkout, confirmação e e-mail desligados.
- Gate aprovado: 180 unitários finais, 83 Workers, 69 visuais, D1/recuperação, tipos/lint/build, auditoria zero e preflights. Evidências no CP-31; testes financeiros externos pendentes.

## Onda 32 — Checkout e confirmação no Sandbox local

- Branch `codex/wave-32-sandbox-checkout`, base `38934d0`; CP-32. Autorização D-052, sem migration/deploy. Checkout e confirmação locais habilitados somente para o contato autorizado; e-mail e backlog continuam retidos.
- Edição/lote sintéticos: Pix R$ 1.200,00, capacidade 8. UI qualifica/autoriza; consumidor cria cobrança e envia pela conversa/linha existentes. Documento sintético explícito somente no Sandbox, notificações nativas Asaas desligadas.
- API e consumidor bloqueiam outro contato antes de cobrar. Webhook aceita opcionais nulos sem relaxar ID/status/valor; rejeição real 422 corrigida e retomada natural validada com HTTP 200.
- Ciclo validado: uma cobrança PAID, lead PAGO, link e confirmação READ, uma notificação, uma transição e uma vaga vendida. Replay do evento original e mesma chave de criação não duplicam efeitos. Painel mostra estados separados com atualização sem reenvio.
- Gate aprovado: 185 unitários, 85 Workers, 72 visuais, D1/recuperação, tipos/lint/build, auditoria zero e preflights. CP-32. Cartão/parcelas/estorno externos e produção fora deste aceite.

## Onda 33 — Produção publicada; aceite externo parcial

- Branch codex/wave-33-production-launch, base 04137df. D-053 e CP-33.
- Backup cifrado de schema/dados com recuperação da chave pelo Chaveiro verificada; 358 conversas/14.908 mensagens preservadas após migrations 0009–0018. 76 operações antigas HELD.
- Dados fiscais do checkout protegidos; gate aprovado: 189 unitários, 89 Workers, 72 visuais, D1/recuperação, tipos/lint/build e auditoria zero.
- Revalidação local: Marina Costa, Famtour Alagoas/R$ 7.697,00, uma cobrança Pix Sandbox PAID, lead PAGO e link/confirmação entregues. Nenhuma cobrança real.
- Web, receptor e consumidor publicados; recebimento, envio manual e IA gratuitos habilitados. Callback atendimento em produção e conectado; histórico remoto pausado e operações antigas HELD.
- Consumo real D1/filas coletado pelo cron; falha de transporte resolvida com redirect manual. Plano gratuito/e-mail desligado por decisão do usuário. Checkout/confirmação aguardavam SMS Asaas; chave validada posteriormente em CP-37.
- Local revalidado: Pix e cartão em 12 parcelas com nomes comuns, cobrança/notificação/confirmação únicas. Login autenticado remoto e teste de token real do formulário dependem do usuário.

## Onda 34 — Login de produção recuperado

- Branch codex/wave-34-production-login, base 388a0a4. CP-34 e D-054.
- Cota diária D1 impedia criar a sessão; login normal recuperado, senha/autenticação preservadas e plano Free mantido.
- Migration 0019: índices parciais eliminam varreduras ociosas; cron sintético com 3 mil mensagens e eventos usa menos de 100 leituras.
- Erro de cota informa motivo e renovação, preservando DATABASE_UNAVAILABLE e 503; falha transitória continua distinta.
- Gate aprovado: 190 unitários, 91 Workers, 73 visuais e auditoria zero; CI da PR 21/main aprovado. Migration 0019 aplicada staging → produção após renovação autorizada.
- Web `ae14f7d9-3e1c-4a36-ae78-3577eaba08ea` e comercial `bf22461a-8804-44dd-a1b6-a79d1f1eacd1`. Login normal e Inbox com 100 conversas validados; 16 prints já enviados ao Lucas, sem repetição.
- Cron recuperado, dados e retenções preservados. Custo adicional dos eventos históricos corrigido em CP-35.

## Onda 35 — Isolamento do orçamento comercial

- Branch codex/wave-35-commercial-read-budget, base 9590340. CP-35/D-055, migration aditiva 0020.
- Índice parcial aplicado staging → produção: três consultas passaram de 34.698 para nove leituras; eventos históricos/HELD preservados. Gate completo aprovado: 190 unitários, 91 Workers, 73 visuais e auditoria zero.
- PR 22/CI de main aprovados, merge 32faae1; web `4af762f7-ab5a-4d69-8543-d71a7883c6e7`. Login normal, sessão após publicação e Inbox paginada aprovados. Retomada concluída, sem WhatsApp adicional ou contratação.

## Onda 36 — Limpeza operacional autorizada

- Branch codex/wave-36-inbox-cleanup, sem código, migration ou deploy. Removidas 359 conversas, 14.911 mensagens e a memória; payloads de webhooks apagados, marcadores deduplicadores preservados.
- Inbox vazia confirmada pela UI/API, autenticação e atendentes preservados. Backup cifrado/recuperação verificados, ensaio local e FKs aprovados. Recebimento autenticado 200; último envio manual estava entregue. Destino/horário do relato pendentes.

## Onda 37 — Chave Asaas de produção

- Chave gerada pelo usuário, guardada exclusivamente no secret comercial ASAAS_API_KEY e validada por consulta de leitura HTTP 200. CP-37/D-057. Sem cobrança real ou alteração de flags.

## Onda 38 — Hero FAMTOUR mobile

- Correção solicitada pelo usuário e detalhada pelo contato indicado: retirar cartão branco da marca, ocultar subtítulo repetido e subir conteúdo/botão no mobile. CP-38/D-058.
- PNG original com transparência preservado; marca e destinos brancos sobre a foto no mobile, desktop preservado. CTA integralmente visível em 320×568 e 390×844; sem overflow lateral.
- Tipos/lint/TypeScript, 190 unitários, build final e 73 cenários visuais verificados (72 + repetição mobile após nova referência). CI da PR 23 aprovado no Linux; auditoria: três avisos moderados preexistentes, zero alto/crítico.
- Merge `6bc9c3b` publicado; web `2d54d1d0-5cf6-4337-b980-2985c1fe0cca`. Mobile/CTA, HTTP público 200 e API sem sessão 401 aprovados. Contato avisado e mensagem lida. Flags preservadas; CI de main `41117338586` aprovado.

## Onda 39 — Prioridade para Destinos

- `/destinos` e páginas internas publicadas com redirects 308 e parâmetros preservados; cabeçalho branco e hero mobile compacto. D-059/CP-39.
- PR 24/merge `4234bb3`, web `c4de0d38-1c49-4a25-b5ce-690a04df4198`: logs do CI aprovaram 190 unitários, 91 Workers e 75 visuais; cinco smokes públicos aprovados. Flags preservadas; contato avisado com entrega confirmada. Metadados do GitHub atrasaram; usar logs finais do job como evidência.

## Onda 40 — Paleta oficial e parceiros

- Branch `codex/wave-40-destinos-brand`, base `4234bb3`; D-060/CP-40. Sem migration.
- Manual original/guia em `docs/brand/`; tokens oficiais centralizados e aplicados à feature Destinos. CTA e parceiros turquesa `#5B9998`; apenas Azul e Empetur.
- PR 25/merge `085efd5`, web `3fb8f8eb-33b9-459c-be8e-e22a326a1e5a`; CI da PR aprovado pelos logs finais: 190 unitários, 91 Workers e 75 visuais. Seis testes públicos aprovados; flags preservadas; confirmação enviada às 14:49 e entregue ao contato.

## Onda 41 — Conteúdo final e recuperação do acervo

- Branch `codex/wave-41-client-content`; textos/fotos aprovados, identidade por produto, navegação e origem aérea Congonhas. Histórico real 2016–2019 e vídeo oficial 2019 recuperados.
- CP-41 registra validações e pendências: acervo completo, vídeos finais, fotos, Guia/Workshop, tabela e links de compra, cupons e arquivo do e-book. Contato autorizado consultado; não inventar conteúdo ou ativar cobrança.
- 190 unitários, 91 Workers e 75 cenários visuais existentes verificados; conferência adicional das cinco páginas em 320/390/430/768/1440 px aprovada. CI final aprovou 190 unitários, 91 Workers e 75 visuais após revisar nove referências Linux. Publicado pela PR 26; smoke remoto das cinco páginas/cinco larguras aprovado. Sem migration.

## Bloqueios externos

- Issue #44 (avisos de lead no WhatsApp): sessão Wrangler local expirada — aguardando `npx wrangler login` na conta New Wed (`41245f76790f4922487ec395c9e3bcec`) para aplicar migration `0025`, gravar secrets da Cindy (`atendimento`) e publicar `web` + `events`. Grupo (`@g.us`) pendente de confirmação com Paulo (entra depois só atualizando o secret).
- Asaas produção: chave validada em CP-37; webhook e aceite financeiro remoto pendentes. Checkout/confirmação/e-mail desligados; domínio de e-mail pendente.
- Sem linha de teste separada configurada em homologação; nunca usar a linha ativa para fixtures.
- Vídeo final não fornecido; imagem atual preservada.
- Piloto real e observação por 24h ainda pendentes.
