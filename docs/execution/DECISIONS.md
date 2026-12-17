# Registro de decisões

## D-001 — Projeto sem legado

O projeto começa vazio. Não haverá migração, conciliação nem compatibilidade Base44.

## D-002 — Qualificação e checkout humanos

Somente um usuário humano pode mover um lead para `QUALIFICADO` e autorizar checkout. O agente pode atender, coletar contexto e gerar handoff, mas não concluir essas ações.

## D-003 — Máquina de checkout

Estados principais: `CREATING → READY → SEND_PENDING → SENT → PENDING → PAID`. Saídas: `FAILED`, `OVERDUE`, `CANCELLED` e `REFUNDED`. A cobrança criada nunca equivale a pagamento.

## D-004 — Pagamentos

Pix é cobrança única. Cartão aceita de 1 até o limite configurado por edição, inicialmente 12. A aprovação inicial do cartão promove o lead a `PAGO`; parcelas posteriores seguem em conciliação financeira.

## D-005 — Inbox v1

A primeira versão oferece lista, busca, transcript, resposta manual, claim/release e falhas. Usa polling de 5 segundos com a página ativa e 30 segundos em segundo plano. WebSocket e roteamento avançado ficam fora da v1.

## D-006 — Contexto do agente

D1 é a fonte de contexto. A OpenAI recebe resumo, 12 mensagens recentes, lead, edição e catálogo com `store:false`. A resposta é estruturada como `{reply, confidence, handoff, reason}`.

## D-007 — Handoff obrigatório

Baixa confiança, intenção de compra, reclamação, pedido humano e falha da OpenAI pausam o agente e encaminham a conversa a uma pessoa.

## D-008 — Confirmação da equipe

No primeiro `PAGO`, criar uma notificação interna e um e-mail. O destinatário primário é o responsável pelo lead; sem responsável, gestores e administradores recebem. Deduplicação impede repetição.

## D-009 — E-mail

Usar o binding nativo Cloudflare `EMAIL`, com HTML e texto, envio por outbox, retry e destinatários/remetentes restritos na configuração.

## D-010 — Serviços externos

Testes automatizados mockam apenas Meta, OpenAI, Asaas e e-mail. Nenhuma mensagem, cobrança, e-mail, deploy ou tráfego real ocorre sem configuração e autorização específicas.

## D-011 — Testes Workers atuais

Usar `@cloudflare/vitest-plugin`, integração oficial para o runtime Workers, em vez do pacote legado `@cloudflare/vitest-pool-workers`. A versão `1.1.9` exige Vitest `^4.1.0`; portanto o projeto fixa Vitest `4.1.x` até que o contrato oficial aceite uma versão posterior. A configuração de teste usa bindings Miniflare explícitos e nunca carrega `.dev.vars`.

## D-012 — Estado do checkout em três eixos

`checkouts.status` representa a máquina técnica; `financial_status` representa a situação financeira e `send_status` representa o envio no WhatsApp. Os eixos não são inferidos um do outro, e timestamps registram cada marco.

## D-013 — Transições manuais e concorrência

`CHECKOUT_ENVIADO`, `AGUARDANDO_PAGAMENTO` e `PAGO` são etapas exclusivas das integrações. A API humana usa atualização otimista por etapa anterior; histórico, auditoria e tarefa só são inseridos quando a atualização modifica exatamente um lead.

## D-014 — Compatibilidade temporária da conversa

`conversations.mode` (`AGENT` ou `HUMAN`) é o estado autoritativo. `human_active` permanece apenas como espelho temporário para compatibilidade de rollout; nenhum fluxo decide por esse campo.

## D-015 — Checkout assíncrono e recuperável

A API apenas reserva a vaga e persiste checkout/outbox, retornando `202`. A Queue consulta o Asaas por `externalReference` antes de criar a cobrança. Leases, backoff e outbox permitem retomar falhas sem repetir a cobrança.

## D-016 — Aceite, entrega e pagamento são eventos distintos

`READY` indica cobrança válida; `SENT` e `CHECKOUT_ENVIADO` exigem aceite da Meta; `PENDING` e `AGUARDANDO_PAGAMENTO` exigem entrega Meta ou marcação humana auditada. Somente evento financeiro conciliado gera `PAGO`.

## D-017 — Cancelamento encerra cobranças abertas

Expiração ou cancelamento libera a reserva local e agenda a remoção da cobrança no Asaas. Cobrança única usa `/payments/:id`; parcelamento remove cobranças pendentes/vencidas por `/installments/:id/payments`. Uma confirmação financeira observada durante a corrida prevalece e volta à conciliação de capacidade.

## D-018 — Exclusão mútua agente/humano

O claim muda imediatamente a conversa para `HUMAN`, mas preserva um lease automático já em andamento até o worker observar a pausa. Enquanto esse lease existir, a API manual não aceita resposta. Assim, agente e vendedor não obtêm simultaneamente permissão de envio.

## D-019 — Ingestão Meta recuperável

Mensagem recebida e cada estado Meta usam identificadores de webhook distintos e outbox persistente antes da publicação na Queue. Repetição é segura, e eventos `sent`, `delivered` e `read` do mesmo message ID não colidem.

## D-020 — Rate limit persistente

Os limites v1 usam buckets atômicos no D1 e armazenam somente hashes de IP/identidade. Isso mantém comportamento determinístico em testes e entre instâncias; um binding nativo de Rate Limiting pode ser adicionado como primeira barreira após a criação dos recursos externos.

## D-021 — Correlação operacional

Cada entrada pública, autorização de checkout e webhook recebe `requestId`, devolvido em `x-request-id` e propagado por D1/outbox até conversa, mensagem e notificação. Payloads reais e segredos não entram em logs nem checkpoints.

## D-022 — Restrições de e-mail

O Worker de eventos aceita somente o remetente `marketing@newwed.com.br` e, até o provisionamento operacional, os dois destinatários públicos conhecidos. A allowlist deve ser substituída pelos usuários aprovados antes do piloto; destinatários fora dela falham de forma visível e retomável pela outbox.

## D-023 — Eventos financeiros fora de ordem

`REFUNDED` é terminal na conciliação local. Um pagamento já `PAID` não pode regredir por eventos posteriores `PENDING`, `OVERDUE` ou `CANCELLED`; somente um estorno explícito o altera. Isso vale tanto para webhooks quanto para snapshots recuperados durante a criação.

## D-024 — Lançamento exige gate humano

O código pode preparar e validar estaticamente staging/produção, mas não cria recursos, publica Workers nem gera tráfego de Meta, Asaas ou e-mail. Esses passos exigem IDs/credenciais externos e autorização específica registrada para a janela de validação ou piloto.

## D-025 — Página inicial institucional da onda 6

A página inicial institucional replica a composição da referência fornecida pelo usuário, mas usa branco e tons neutros em vez das cores oficiais. A referência passa a definir o conteúdo dos quatro indicadores dessa página. O hero usa uma foto editorial gerada sem texto ou logotipo; os demais retratos e fotos continuam sendo os arquivos do projeto. A mudança visual fica limitada à página inicial, pois não há referência de layout para as outras rotas.

## D-026 — Publicação inicial sem R2

Em 2026-09-30, o usuário autorizou a publicação do site na conta Cloudflare New Wed e escolheu não ativar a assinatura R2. O ambiente production mantém D1, Queue e assets do build, sem binding R2; desenvolvimento e staging preservam seus contratos. O consumidor de eventos e as integrações comerciais permanecem pendentes de configuração. O deploy utiliza o build já selecionado para production, sem recompilar no ambiente padrão.

## D-027 — Domínio institucional preservando DNS legado

Em 2026-09-30, o usuário solicitou conectar o domínio existente `newwed.com.br`. O apex possui A proxied para `70.38.123.170`, www é CNAME proxied para o apex e mail é CNAME DNS-only para o apex. Usar rotas Workers específicas `newwed.com.br/*` e `www.newwed.com.br/*` preserva esses destinos DNS, os registros de e-mail e os demais serviços do servidor. O Worker atende integralmente os caminhos web com seus assets; falhas permanecem fechadas, sem fallback para o site antigo. As duas rotas ficam no ambiente production do Wrangler para os deploys automáticos.

## D-028 — Institucional atual com navegação por seções

O usuário retirou o institucional escuro em 2026-09-30. Os menus do institucional branco passam a navegar por âncoras sobre, feira, destinos, guia, workshop e contato. As seis URLs antigas redirecionam para as respectivas âncoras, sem renderizar o conteúdo retirado. Destinos conecta a landing FAMTOUR; as demais chamadas de projetos conduzem ao contato atual. A composição da home e a operação da landing/admin são preservadas. A navegação da FAMTOUR segue D-029.

## D-029 — FAMTOUR navega dentro da própria landing

O usuário esclareceu que a navbar da FAMTOUR deve permanecer na landing. Navbar e rodapé usam seções Sobre o FAMTOUR, Edições anteriores, Edições abertas e Parceiros; Falar com a equipe conduz ao formulário. Na landing, âncoras locais preservam a edição selecionada na query string. Em páginas de galeria e inscrição, os mesmos links retornam a `/famtour#<seção>`. A marca retorna ao início da landing. Os alvos possuem margem para a navbar fixa e o menu mobile fecha após o clique.


## D-030 — Tipografia oficial local

A solicitação de 2026-10-14 aplica os arquivos oficiais fornecidos pelo cliente: Fedra Sans Std Light 300, Book 350 e Bold 700, e BlockGothicRR Medium Extra Cond 500 exclusivamente no título de destaque FAMTOUR. As quatro faces ficam em `public/assets/fonts` e são servidas pelo próprio site, sem Google Fonts. Utilitários de peso normal/medium usam Book; semibold/bold usam Bold. `font-synthesis: none` impede pesos e itálicos artificiais. O alias de CSS `font-serif` permanece por compatibilidade de componentes, mas passa a usar Fedra.

## D-031 — CTAs e retorno institucional explícitos

A solicitação de 2026-10-14 complementa D-029: a marca e os menus de seção continuam dentro da FAMTOUR; links separados Grupo New Wed e Projetos levam a `/` e `/#projetos`. Eles ficam no cabeçalho da landing/galerias, no rodapé e no cabeçalho da página de edição. Os cards usam Solicitar informações para selecionar a edição no formulário de contato e Ver informações da edição para os detalhes atuais. O formulário de inscrição continua sendo uma prévia, sem envio ou cobrança; o CTA não promete inscrição funcional.


## D-032 — Páginas próprias dos projetos institucionais

Em 2026-10-15, o usuário confirmou a solicitação do cliente e autorizou corrigir e publicar a navegação dos projetos. Esta decisão substitui D-028 para Feira, Guia e Workshop: `/feira`, `/guia` e `/workshop` voltam a renderizar páginas próprias com conteúdo recuperado do histórico anterior à onda 8, adaptado à paleta branca e às fontes oficiais. Cards e menus desktop/mobile abrem essas rotas; Destinos segue em `/famtour`. Sobre e Contato continuam como seções da home. As páginas incluem retorno a `/#projetos` e contato contextualizado com a equipe. Nenhum envio, cobrança, alteração de schema ou publicação do consumidor de eventos faz parte deste fix.


## D-033 — Login próprio de administração

Em 2026-10-15, após o onboarding do Zero Trust ficar bloqueado, o usuário solicitou autenticação própria por e-mail e senha. `/admin/login` passa a criar sessões D1 de oito horas; `/admin` e todas as APIs mantêm autorização por usuário ativo e papéis. A migration `0006` adiciona credenciais scrypt com salt e sessões cujo token é armazenado somente como hash. Provisionamento é uma operação explícita do operador, sem cadastro público, bootstrap automático nem credenciais versionadas. Logout revoga a sessão no servidor; rotação revoga todas as sessões do usuário. Login tem limite por IP em D1 e por identidade em Durable Object SQLite, e mutações com cookie exigem mesma origem. O RPC privado executa scrypt com o limite de CPU próprio de DO, compatível com o Workers Free sem assinatura; o handler HTTP delega a derivação. Access permanece compatível para usuários provisionados, validando issuer, audience e identidade assinada. Nenhuma assinatura Zero Trust, envio comercial ou consumidor de eventos faz parte desta onda.

## D-034 — Identidade visual e materiais de 15 de outubro

O usuário pediu executar os ajustes visuais enviados hoje na conversa indicada do WhatsApp. Aplicar o logo script oficial e seu marsala `#70112b` nos cabeçalhos em uso e nos botões institucionais; os quatro banners oficiais substituem as imagens da home sem sobrepor marcas duplicadas e preservam seus links. A foto fornecida entra na seção inferior sobre Cindy, com enquadramento que preserva o rosto. Parceiros da FAMTOUR usam fundo claro e grade fixa de duas colunas no mobile e quatro a partir de 768px, com superfícies escuras para as versões brancas oficiais. A marca da navbar FAMTOUR passa a retornar à home `/`, substituindo somente essa parte de D-029/D-031; menus e rodapé continuam locais. O usuário esclareceu que o vídeo principal será incluído depois: manter a imagem atual até receber o material, sem vídeo fictício ou chamada sem destino. O resumo de uma branch externa serve como referência; seus arquivos/branch não estão presentes no repositório canônico. Assets são entregues pelo próprio build, preservando a publicação sem R2.


## D-035 — UAZAPI por linha e reaproveitamento da Inbox

Em 2026-10-19, o usuário autorizou iniciar a implementação faltante por UAZAPI e conexão QR, reaproveitando o histórico e a Inbox. Cada linha usa token de instância configurado somente no servidor por `UAZAPI_INSTANCES`; a origem pública dos callbacks fica em `UAZAPI_WEBHOOK_BASE_URL`. Não há uso de admintoken, criação de instâncias, contratação ou exposição de tokens no painel. A migration `0007` adiciona metadados operacionais e a identidade da linha na conversa, preservando as conversas Meta. QR é efêmero, somente PNG e obtido de `/instance/status`; não é salvo no banco, logs ou evidências reais. Webhooks validam o token da linha antes de persistir somente campos normalizados. Ingressão, outbox e fan-out limitado preservam deduplicação e recuperação; importação de histórico não produz respostas. Conversas novas começam humanas; mensagens enviadas pelo celular pausam o agente. Respostas da Inbox são roteadas pela linha e recibos fora de ordem não regridem leitura. A implementação e validação usam UAZAPI simulada, ampliando D-010 para esse provider. Conexão de conta real e envio externo permanecem pendentes de configuração e autorização específica. OpenRouter, contexto editável por agente e sincronização completa de contatos ficam na próxima fatia.

## D-036 — Atendentes por linha com OpenRouter gratuito

Em 2026-10-19, o usuário solicitou priorizar OpenRouter e modelos gratuitos para atendentes WhatsApp com contexto editável. A migration `0008` cria atendentes com vínculo opcional e exclusivo por linha UAZAPI; rascunhos independem da conexão WhatsApp. Admin/gestor editam contexto/modelo e testam uma mensagem sem histórico de cliente nem envio. `OPENROUTER_API_KEY` permanece apenas no servidor. A cada geração, o catálogo deve confirmar um modelo de texto `:free` ou `openrouter/free` com preços zero; o pedido impõe teto zero e não usa fallback pago/plugins. Isso substitui D-006 para linhas UAZAPI, preservando OpenAI no caminho Meta. Histórico, resumo e mensagens recentes continuam no D1 existente. Conversas novas entram automáticas somente quando houver configuração habilitada e chave; histórico e conversas humanas não são promovidos. Falhas/JSON inválido/cota esgotada pausam para humano. Desativação/desvinculação pausa conversas; a checagem de versão/identidade antes do envio impede geração obsoleta de responder. Sem publicação ou WhatsApp real nesta onda. O usuário autorizou criar uma chave dedicada com teto US$ 0/30 dias, guardar localmente e testar somente mensagem fictícia.

A validação real no painel identificou que o workerd alvo aceita apenas `follow/manual` em redirect: os clientes OpenRouter e UAZAPI usam `manual` e rejeitam 3xx para preservar credenciais. O contexto institucional editado pela equipe é conhecimento confiável em mensagem de sistema; histórico/mensagem atual são dados separados. Ausência de catálogo não exige handoff para perguntas institucionais que o contexto já responde.

## D-037 — Publicação UAZAPI limitada ao recebimento

Em 2026-10-20, o usuário retomou a correção do webhook e autorizou o Wrangler na conta New Wed, em perfil exclusivo. Publicar o receptor e migrations 0007/0008 sem ativar as integrações comerciais: eventos UAZAPI usam fila/consumidor próprios, com DLQ, e o cron recupera apenas essa família. O consumidor força atendimento humano sem chave OpenRouter, não processa envios, e-mail ou cobrança e não recebe credenciais de provedores. A fila comercial permanece sem consumidor. A ativação do webhook no provedor deve aguardar autenticação, deduplicação, ingestão até a Inbox e limpeza de um evento sintético; QR, pareamento e mensagens reais não fazem parte desta autorização.

## D-038 — Estado conectado com JID textual UAZAPI

Em 2026-10-20, a conexão real confirmou que `/instance/status` retorna `status.jid` textual com sufixo de dispositivo. O parser passa a aceitar texto e o objeto legado com user, sem alterar o estado no provider. O número é extraído somente de um JID individual válido e somente no estado connected; grupos/LIDs não viram telefones. Essa correção utiliza apenas refresh/GET e não reconecta, desconecta, gera QR nem envia mensagens.

## D-039 — Novo QR somente por ação explícita

Em 2026-10-21, o usuário relatou que o WhatsApp rejeitou o QR. As consultas consecutivas ao status retornaram a mesma imagem, e a tentativa passou a `disconnected`; a UI não tinha ação para substituir um QR de uma tentativa pendente. Quando o operador pedir outro QR, a UI oferece **Gerar novo QR Code** somente em `connecting`. O backend usa o lock por linha, confirma o estado antes de desconectar, verifica a desconexão e só então inicia uma nova conexão QR. Não há renovação automática nem envio de mensagens. A ação pode habilitar o webhook configurado para recebimento.

## D-040 — Polling de status somente durante conexão

Em 2026-10-21, o usuário confirmou a linha conectada e relatou o botão **Atualizar estado** sendo acionado repetidamente. A UI fazia refresh automático a cada cinco segundos sem considerar o estado. Faça uma consulta inicial ao abrir/selecionar a linha e mantenha polling somente enquanto `connecting`; pare ao conectar, desconectar ou pausar. A atualização manual permanece disponível. Não desconecte a linha nem altere o webhook.

## D-041 — Importação de histórico sem Queue por mensagem

Em 2026-10-21, a UAZAPI confirmou a linha conectada, mas a Inbox local estava vazia. O callback configurado apontava ao domínio publicado, enquanto `localhost:4173` usa um D1 isolado; a consulta somente de contagens encontrou 236 conversas e 9.401 mensagens no D1 publicado, contra zero local. Também havia 201 mensagens históricas pendentes após a Queue exceder o limite diário de escrita. Processe o histórico em grupos limitados diretamente no D1 e recupere eventos pendentes pelo cron, sem respostas automáticas ou cópia de dados reais para o D1 local.

## D-042 — Conclusão comercial com UAZAPI

Em 2026-10-25, o usuário aprovou atendimento, checkout e confirmação textual na mesma linha UAZAPI. Qualificação e autorização de cobrança continuam humanas. Novos checkouts vinculam conversa e linha; checkouts Meta anteriores permanecem conciliáveis. Anexos, agenda, grupos e LID ficam fora desta versão. Manter a imagem do hero até receber o vídeo.

## D-043 — Liberação progressiva e proteção do backlog

Envio manual, agente, checkout, confirmação e e-mail possuem controles independentes, desligados por padrão. Operações anteriores à ativação ficam retidas para revisão, nunca são disparadas só porque o consumidor foi publicado. Aceite incerto exige reconciliação e não reenvio automático. O receptor de entrada continua sem credenciais externas.

## D-044 — Capacidade e validação local

Otimizar e medir antes de propor capacidade paga; contratação exige orçamento aprovado. Homologação usa D1 e filas isolados, sem R2. O usuário escolheu testar localmente; Asaas sandbox e e-mail ainda precisam ser preparados. Validar código com fixtures sintéticas sem substituir testes externos por resultados simulados. Não redirecionar o webhook da linha ativa ao localhost.

## D-045 — Confirmação e estorno sem repetição cega

A confirmação textual do pagamento tem identidade estável por checkout e usa exclusivamente a conversa/linha UAZAPI autorizadas na criação. Resultado incerto é conciliado individualmente; falha conhecida pode ser reenviada por ação auditada. O estado de comunicação não desfaz PAID. Estorno solicitado/em andamento/parcial não libera toda a vaga; somente o evento de estorno concluído faz essa transição, e eventos de pagamento atrasados não revertem REFUNDED.

## D-046 — Operação observável sem inventar disponibilidade

Contagens operacionais vêm de agregações completas, e publicação de Queue não significa conclusão. Ausência de métrica/cron aparece como desconhecida ou desatualizada. Coleta de cota usa a conta inteira e orçamentos explicitamente definidos pelo titular; 80% pausa importação. Alertas internos são deduplicados por critério/dia e não liberam backlog. Rollback posterior à 0011 deve usar consumidor compatível com HELD/flags; consumidores anteriores não são seguros para o schema novo.


## D-047 — Atendimento real pela stack local

Em 2026-10-25, o usuário pediu testar UAZAPI integralmente no localhost antes de qualquer deploy e autorizou explicitamente usar a linha `atendimento` no local. Para esta linha, substitui a restrição de callback de D-044 e autoriza importar os dados disponíveis da própria UAZAPI para o D1 local, sem copiar o D1 de produção. Aplicação, filas, consumidores, cron, sessões e banco executam localmente; a UAZAPI continua externa, com callback HTTPS transportado por túnel restrito ao webhook. O callback anterior é preservado em arquivo privado ignorado e restaurado no encerramento normal, somente se ainda pertencer ao túnel atual. Encerramento forçado ou falta de rede exigem recuperação operacional explícita.

A importação distingue lista de conversas, cache de mensagens do provider e recuperação antiga do celular. Não anuncia histórico completo quando o provider não devolve mensagens. O usuário está sem acesso ao aparelho; os pedidos de recuperação do celular ficam pausados com progresso salvo, sem reconexão ou renovação de QR.

Após o usuário tentar enviar uma mensagem na Inbox e relatar o bloqueio, o perfil local passa a permitir respostas manuais para a conversa escolhida pelo operador autenticado, preservando claim, opt-out, pausa e idempotência. A exceção exige intenção manual e flags locais explícitas; IA e outros envios automáticos continuam restritos ao contato de teste autorizado. Nenhuma mensagem de validação é disparada pelo agente nem tentativa falhada é reenviada automaticamente. Checkout, confirmação e e-mail continuam desligados. Credenciais e conteúdo real permanecem fora do Git e das evidências.


## D-048 — Estados verificáveis e teste de IA local

Em 2026-10-25, o usuário autorizou corrigir as falhas transitórias do runtime local, atualizar os estados da Inbox e enviar uma mensagem a um destinatário de teste informado nesta conversa. Aceite não equivale a entrega: recibo ou snapshot da UAZAPI deve identificar a mesma linha e o mesmo ID; entrega e leitura nunca regridem por eventos antigos. A variação brasileira do nono dígito só é aceita junto dessa correlação, sem trocar destinatário ou reenviar. A consulta de estado é uma leitura e não dispara envio. Retentativas automáticas do cliente ficam restritas a GET/HEAD; mutações preservam a chave de idempotência e exigem conferir o resultado após falha de conexão. Erros reais de compilação permanecem visíveis.

O usuário autorizou também liberar a IA no localhost exclusivamente para o contato de teste já configurado e escolheu enviar uma pergunta pelo próprio WhatsApp. Preservar o contexto existente do atendente, usar somente modelo gratuito verificado, sem fallback pago, liberar somente a conversa autorizada e manter as demais humanas. Não simular mensagem recebida em nome do usuário. Falha ou limite do provedor deve encaminhar ao humano de forma explícita.

## D-049 — Recuperação gratuita e base oficial de produtos

Em 2026-10-25, o usuário pediu continuidade da IA local após 429, exclusivamente com modelos gratuitos, e revisão do conhecimento sobre todos os produtos do site/LP. Com `ENABLE_FREE_AI_RETRY=true`, substitui o handoff por limite/indisponibilidade temporária de D-048 por espera durável e retomada, sem modificar claim, opt-out, intenção de compra, incerteza ou salvaguardas de envio. Distinguir limite de upstream de limite global/diário, respeitar Retry-After/reset, limitar a três tentativas por execução e usar somente modelos do catálogo atual com todos os preços zero e teto zero. Nunca contornar cota global nem contratar créditos. Os configs remotos permanecem desligados.

Persistir cooldown por conta/modelo e pacing compartilhado, suspender geração enquanto bloqueada e reduzir chamadas com resumos extrativos e respostas institucionais verificadas. Deduplicar a resposta por pergunta recebida; recuperar automaticamente apenas geração sem efeito externo, nunca aceite incerto. Habilitar a função não reabre conversas humanas nem backlog antigo. Retomar a pergunta real pendente do contato já autorizado exige ação explícita, local e auditada; não fabricar mensagens recebidas.

O conhecimento de Feira Tendência, Destinos/FAMTOUR, Guia e Workshop usa a mesma fonte das páginas ativas, incluindo formatos, combos e edições publicadas. Não ingerir componentes antigos não montados nem ofertas de demonstração. Preços/datas anunciados são referências publicadas; capacidade anunciada não é estoque disponível. Condições não publicadas e disponibilidade comercial dependem de catálogo operacional/equipe. Não prometer ausência absoluta de alucinação: validar respostas e manter handoff quando faltar informação necessária.

## D-050 — Conhecimento público verificável e assunto persistente

Em 2026-10-25, o usuário pediu reforço da memória da IA sobre todos os produtos e preços e determinou usar **somente preços publicados**. A fonte comum do site/LP é a referência de produtos, formatos, datas, inclusões e valores à vista/parcelados. Feira, Guia e Workshop permanecem sob consulta. Não criar tabela privada nem inferir desconto, juros, validade, hotel, voo, transfer, seguro, reembolso ou estoque a partir de ausência de dados. Não transformar soma calculada das parcelas em preço à vista publicado.

A base é versionada e identificada por hash, disponibilizada em consulta administrativa de leitura para admin/gestor e anexada às evidências de resposta automática. Contexto editável, resumo e fala de cliente não sobrescrevem fatos publicados. Preços privados de lotes não são enviados ao modelo UAZAPI como tabela pública. Perguntas comerciais conhecidas usam dados publicados sem geração; respostas geradas passam por verificação de valores, vínculo com destino, datas, parcelas, desconto/juros, vagas e promessas de reserva/pagamento.

O assunto de cada conversa é persistido no D1 como IDs de projeto/destino, ano solicitado e cursor/revisão, sem copiar conteúdo pessoal para essa memória. Atualização usa somente mensagens IN daquela conversa, preserva correções e esquecimento e ignora sugestões OUT como seleção do cliente. Reconstrução é limitada a 128 registros de assunto por execução e persiste progresso; geração aguarda quando incompleta. Não depender de modelo específico, resumo truncado ou memória do processo. Valores continuam na fonte oficial, nunca na memória do cliente. Esta proteção reduz erros; não é uma promessa de ausência absoluta de alucinação.


## D-051 — Asaas Sandbox vinculado exclusivamente ao local

Em 2026-10-25, o usuário autorizou criar o Sandbox vinculado e a chave **Newwed Local Sandbox**, com validade de 30 dias, guardada somente no projeto local. A chave de produção existente estava desabilitada e não foi reativada, substituída nem removida. A nova chave expira em 24/11/2026 e mantém saques por API desabilitados. Não há autorização de cobrança real, deploy ou contratação.

Credenciais ficam em `.dev.vars` ignorado com permissão 0600; token de webhook independente, metadados operacionais em `.local-runtime` privado e sem segredos em Git, logs, screenshots ou respostas. O perfil local aceita somente o host oficial Sandbox e bloqueia credenciais de ambiente incompatível; transporte usa prazo, resposta limitada e não segue redirect com credencial.

O túnel autorizado expõe também POST exato de Asaas, limitado a 128 KiB e autenticado. O launcher gerencia um webhook exclusivo, preserva intenção antes de cadastro, concilia aceite incerto e não substitui configurações alteradas por outro operador nem reativa fila interrompida. Encerramento pausa e verifica o webhook antes de fechar o transporte; falha mantém runtime ativo para recuperação. Configuração e autenticação foram validadas sem criar cliente, cobrança ou evento financeiro fictício. Checkout, confirmação e e-mail permanecem desligados até validação própria.


## D-052 — Checkout local e ciclo financeiro Sandbox autorizados

Em 2026-10-25, o usuário autorizou liberar checkout e confirmação no localhost, criar/confirmar uma cobrança Sandbox e enviar o link e a confirmação ao contato de teste informado, sem deploy. A janela é esta validação. Usar edição/lote sintéticos **VALIDACAO local — demonstração**, Pix único de R$ 1.200,00, capacidade 8 e vencimento calculado em Recife. O valor é de fixture, não uma oferta publicada. A qualificação e autorização são ações do operador autenticado; a IA não cria nem aprova checkout.

A liberação existe somente em `.dev.vars` privado e nos Workers locais gerados. Exige Sandbox oficial, chave de homologação, modo local e destinatário autorizado. Conferir tanto o telefone do lead quanto o da conversa na API e novamente antes de chamar o Asaas; outros contatos são bloqueados antes de criar cobrança. Recebimento permanece sem credenciais externas; e-mail continua desligado e operações antigas retidas não são liberadas.

Sandbox utiliza documento fiscal sintético explícito em `ASAAS_SANDBOX_TEST_DOCUMENT`, somente no modo local com host/chave Sandbox. Não copiar documento de teste para produção nem substituir dados legítimos de pagadores. Novos clientes Asaas usam notificações nativas desligadas para preservar o canal UAZAPI. Mensagens locais identificam TESTE SANDBOX e não prometem participação real.

A validação encontrou campos opcionais nulos no webhook real. Aceitar null somente nesses campos e normalizar para ausência; manter ID, status e valor positivos obrigatórios. Conciliação por snapshot recupera pagamentos enquanto há falha de callback; retomada do evento original não regride PAID nem repete confirmação/notificação. Não confirmar novamente o pagamento para reproduzir um webhook; usar replay exato do evento original. Não remover penalização repetidamente nem reativar filas desconhecidas.


## D-053 — Publicação autorizada e dados fiscais protegidos

Em 25/10/2026, o usuário autorizou publicar e configurar produção e repetir o ciclo local com nomes comuns de clientes fictícios. Esta decisão substitui a proibição de deploy de D-047/D-052, preservando a separação Sandbox/produção, as operações antigas em retenção e a exigência de orçamento para contratar capacidade. Revalidação local utiliza Marina Costa e a oferta publicada do Famtour Alagoas; os testes pagos anteriores permanecem intactos. Não criar cobranças reais para validação.

Checkout em produção exige CPF/CNPJ legítimo informado pelo operador. O documento é validado, cifrado com AES-GCM/nonce exclusivo e vinculado ao checkout, excluído das respostas administrativas e auditoria e removido após vincular o pagador no Asaas. Chave de cifra pertence aos secrets web/comercial. Documento sintético continua restrito ao Sandbox local. Divergência com pagador já vinculado bloqueia nova cobrança.

Usuário aprovou a chave Asaas Produção, sem saques e com validade até 24/11/2026 às 23:59, exclusivamente no secret do consumidor comercial. O Asaas exigiu SMS no telefone cadastrado; o usuário informou não ter acesso. Nenhuma chave foi criada e checkout/confirmação remotos ficam desligados até concluir essa etapa. A origem de produção está configurada; não copiar chave Sandbox nem simular pagamento real.

Usuário aprovou token Cloudflare temporário Account.Turnstile:Edit, restrito à conta Newwed por 30 dias, no Chaveiro local. Widget cobre os domínios públicos e hosts locais; produção valida somente newwed.com.br/www.newwed.com.br e action public_lead. Secret somente no Worker web. Credencial inicialmente exposta na saída de acessibilidade foi substituída antes de uso; apenas a substituta foi guardada.

Produção mantém orçamento conservador diário do plano gratuito (D1: 5 milhões de leituras/100 mil escritas; Queues: 10 mil operações); não representa medição de consumo. Importação continua desligada até medir e dimensionar. Atendimento usa somente OpenRouter gratuito, sem fallback pago. A implantação começa com funções externas desligadas; versões compatíveis e migrations são registradas antes da ativação progressiva.

Usuário escolheu manter o plano gratuito e e-mail desligado após ver preço e cobrança por uso. Não habilitar Email Sending nem alterar MX para contornar essa escolha. Pico medido em sete dias excede a capacidade gratuita para escrita/fila ao dobrar o volume; não ampliar importação nem prometer essa capacidade sem novo dimensionamento/orçamento.

Usuário autorizou leitura automática das métricas: token temporário Account Analytics:Read, somente conta Newwed, até 25/11/2026 e exclusivamente no Worker comercial. Consultas reais D1/Queues verificadas. O plano gratuito determina lotes pequenos por execução e orçamento histórico remoto zero; retomada durável preserva as pendências.

## D-054 — Login indisponível por cota e demonstração local

Em 26/10/2026, a tentativa com a senha salva chegou à criação da sessão, mas o D1 recusou a operação por limite diário de leituras. A conta permanece Free, sem contratação autorizada. Não alterar senha, criar sessão fora do fluxo, copiar autenticação para outro banco ou contornar o limite. Informar a renovação da cota em meia-noite UTC pelo Retry-After e pela hora local na tela.

O cron comercial fazia varreduras de mensagens e outbox mesmo sem pendências. A migration 0019 adiciona índices parciais para leases de mensagens/conversas e progresso comercial; o snapshot ignora timestamps nulos para usar o índice. Aplicar sequencialmente em homologação e produção após a cota permitir; não afirmar recuperação remota antes de confirmar o login normal.

O usuário autorizou capturar as funcionalidades internas localmente e enviar o material ao contato Lucas Ximenes pelo próprio WhatsApp. Usar demonstração isolada com pessoas fictícias e preços publicados, sem mensagens de clientes, credenciais ou dados financeiros reais. Diferenciar resposta de prévia da IA, envio em fila e entrega real; não simular comprovante de entrega.

## D-055 — Evidências históricas fora das consultas comerciais

Na retomada autorizada de 26/10 às 21h05, a medição remota após 0019 encontrou 11.563 eventos UAZAPI antigos PENDING que ainda eram percorridos pelo cron comercial. A migration aditiva 0020 cria índice parcial de estado, horário e tipo somente para eventos comerciais. Não apagar, concluir artificialmente, republicar ou liberar os registros históricos para reduzir consumo. A regressão deve conservar milhares de eventos UAZAPI PENDING publicados, sem Queue ou efeitos externos, e medir o cron inteiro. Aplicar staging antes de produção e manter flags, callbacks, autenticação e operações HELD.

## D-056 — Limpeza de conversas expressamente autorizada

Em 26/10/2026, após esclarecer o alcance da exclusão, o usuário confirmou **Todas as conversas de produção** e pediu retirar seu contato de teste. Essa autorização substitui a preservação dos registros de conversa de D-054/D-055 somente para esta limpeza; não autoriza apagar usuários, credenciais, linhas, atendentes ou dados financeiros.

Preservar backup cifrado com recuperação verificada antes da operação. Apagar mensagens, conversas, memórias e operações assíncronas correspondentes, inclusive as antigas retidas, sem executá-las. Remover o conteúdo dos webhooks e manter somente marcadores de deduplicação já processados para evitar que uma repetição restaure o histórico. Preservar alertas operacionais e suas retenções, autenticação, configurações e dados financeiros. Não apagar o histórico do aplicativo WhatsApp ou o Sandbox local, reimportar dados antigos, desconectar a linha da equipe ou enviar novo WhatsApp por conta dessa limpeza.


## D-057 — Credencial de produção Asaas concluída

Em 27/10/2026, o usuário concluiu a autenticação no Asaas, gerou a chave de produção e pediu armazenamento sem passar pelo chat. A pendência de SMS/chave de D-053 está resolvida. A credencial foi transferida por FIFO privado para stdin do Wrangler, sem arquivo de texto, saída de terminal, argumento de processo ou conteúdo no chat, e guardada exclusivamente como `ASAAS_API_KEY` no Worker comercial de produção. Consulta autenticada somente de leitura retornou HTTP 200.

A atualização do secret preservou o código já implantado e todas as flags. Checkout, confirmação e e-mail continuam desligados; não houve cliente ou cobrança de validação real. Webhook de produção e aceite comercial permanecem pendentes antes da liberação progressiva. Não copiar a chave para o ambiente local, Sandbox ou receptor de mensagens.

## D-058 — Hero FAMTOUR compacto e transparente no mobile

Em 30/10/2026, o usuário pediu corrigir o Newwed a partir do relato do contato indicado e autorizou a comunicação direta. O print e o áudio esclarecem o escopo: remover o cartão branco atrás da marca Destinos, retirar a pequena repetição de FAMTOUR/edição e subir o título e o CTA no mobile. O PNG oficial já possui alpha; a causa é o fundo CSS do cartão. Preservar o arquivo original e apresentar a marca e os destinos em branco sobre a foto somente abaixo de 768px. Compactar o título e o espaçamento para que o CTA caiba inclusive em 320×568. Desktop mantém painel branco, cores oficiais e tipografia de 80px. Nenhuma mudança comercial, de autenticação, schema ou configuração de provedores faz parte desta correção.


## D-059 — Destinos como endereço principal e identidade do hero

Em 04/11/2026, o usuário pediu aplicar os ajustes encaminhados pelo contato indicado, priorizar Destinos e responder ao contato. `/destinos` passa a hospedar a landing e suas páginas de edição/inscrição; `/famtour` e seus caminhos antigos redirecionam permanentemente, preservando query strings e fragmentos do navegador. Links institucionais, retornos e URLs da fonte pública de conhecimento usam o endereço novo; nomes comerciais, slugs, preços e dados existentes não mudam.

O cabeçalho da landing usa a marca oficial branca e transparente, com navegação mais legível e alinhada. O CTA principal fica azul com texto branco e foco visível. Preservar a composição desktop e o hero mobile compacto aprovado em D-058, inclusive o botão visível em 320×568. Não há mudança de schema, flags, callbacks, credenciais, consumidor comercial ou mensagens automáticas. A resposta autorizada ao contato resume somente o estado efetivamente validado.


## D-060 — Paleta oficial de Destinos e parceiros atuais

Em 04/11/2026, após receber dois prints, quatro áudios e o manual oficial de marca encaminhados pelo contato indicado, o usuário pediu resolver os pontos e avisar ao contato. Esta orientação substitui o azul aproximado de D-059 e a grade de quatro parceiros de D-034. Botão principal e superfícies das marcas parceiras usam o turquesa Destinos `#5B9998`; manter somente Azul e Empetur. Os acentos e o marsala da feature Destinos passam a usar `#5B9998` e `#7C2341` através de tokens centralizados, com taupe `#A29585` e marsala profundo `#431021` como apoios oficiais.

O manual original é preservado em `docs/brand/Manual_Grupo_New_Wed_2026.pdf`, com guia de uso/proveniência em `docs/brand/README.md`, para evitar perder a referência. Não recolorir ou redesenhar as artes oficiais. Fontes solicitadas em D-030, navegação, hero compacto mobile, slugs, dados e configurações comerciais são preservados. A resposta autorizada ao contato deve descrever somente o resultado efetivamente publicado e validado.

## D-061 — Conteúdo final da cliente e pendências de acervo

Em 05/11/2026, o usuário pediu concluir o New Wed com os materiais encaminhados pela equipe e autorizou esclarecer dúvidas diretamente com o contato. O briefing de 04/11, reenviado em 05/11, fica preservado em `docs/briefs/New_Wed_Especificacoes_Mudancas_Cindy_2026-11-04.pdf`. Os textos de Home, Feira, Destinos, Guia e Workshop substituem as versões resumidas. Usar as duas fotografias aprovadas no banner institucional, mantendo a imagem horizontal no desktop e a vertical no mobile, sem texto sobre o rosto. Manter 2014 na trajetória da fundadora e 2016 na Feira; a cobertura confirmada inclui Pernambuco, Alagoas e Rio Grande do Norte.

Aplicar as cores de cada produto do manual, manter os perfis Instagram já existentes no código e assegurar retorno da marca à Home também nas páginas de edição. A origem aérea de Congonhas é informação fornecida no briefing e passa à fonte comum do site e do atendimento.

A retirada dos parceiros de Destinos conflita com a orientação posterior de D-060: aguardar confirmação do contato antes de substituir a decisão. Não inventar vídeos finais, acervo, matérias, fotos aprovadas, dados da próxima edição, valores parcelados, cupons ou links de compra. O pedido adicional de e-book exige o arquivo final antes de oferecer download. Não confundir contato comercial com checkout operacional, nem habilitar cobrança real sem homologação. D-053/D-057 e as flags comerciais permanecem preservados.

## D-062 — Popup de e-book em Destinos

Em 05/11/2026, o usuário pediu resolver o popup solicitado pela cliente através do contato autorizado. Às 18h58–18h59, o contato encaminhou a referência “Um presente para você / Noronha além do cenário” e confirmou a inclusão de empresa logo após nome completo; os outros campos são e-mail e WhatsApp com DDD. O popup pertence à landing `/destinos`. Às 19h03, o contato confirmou que ainda não possui o vídeo nem o e-book e pediu fazer o disponível. Não oferecer arquivo fictício, envio automático ou promessa de entrega concluída.

Captar o interesse com aviso explícito de indisponibilidade do arquivo e consentimento restrito ao pedido. Guardar no painel atual, sem vincular uma edição, qualificar, cobrar, iniciar conversa ou criar outbox. Preservar cadastro, origem e etapa de leads existentes. Repetição do mesmo contato/campanha é idempotente; verificar telefone, payload limitado, rate limit e Turnstile existentes no servidor. Sem migration ou mudança de flags. O link final do material permanece nulo até recebimento/aprovação.

Abrir após 12 segundos, uma vez por sessão, sem interromper formulário em foco, aba oculta ou navegação por edição/âncora. Manter botão de reabertura, Escape, foco contido, retorno de foco e rolagem interna em telas pequenas. Aplicar fontes oficiais e tons marsala/creme da referência. Os dois áudios também perguntam dimensões e fonte do vídeo da Home; respondido ao contato com 1920×1080/1080×1920 e Fedra Sans Std. Duas fotos da Feira de 2025/2026 foram recebidas, mas não fazem parte do popup e não substituem o banner aprovado sem indicação de uso.

## D-063 — Popup imediato ao entrar em Destinos

Em 06/11/2026, o usuário determinou que o popup apareça imediatamente ao entrar na página e autorizou avisar o contato de que o assistente assumiria o ajuste enquanto ele corta o cabelo. Esta orientação substitui somente o comportamento de abertura de D-062: abrir assim que a landing estiver interativa, sem timer, clique prévio, bloqueio por sessão anterior ou exceções de edição/âncora. Recarregar ou entrar novamente na landing volta a apresentá-lo; fechar permanece válido durante a montagem atual, com reabertura manual disponível. Não montar nas demais páginas. Preservar formulário, consentimento, acessibilidade e a informação de arquivo ainda indisponível.

## D-064 — Popup compacto no celular

Em 06/11/2026, o usuário pediu retomar a conversa com o contato e destacou que o popup está grande no celular. Compactar somente a apresentação em telas estreitas ou celulares na horizontal: limitar a largura a 340px e a altura a 640px ou à área disponível, reduzir margens/espaçamentos e a tipografia de apoio. Preservar os quatro campos, consentimento, inputs de 16px, alvos de toque de pelo menos 44px para inputs/ação principal/X, rolagem interna e abertura imediata de D-063. Desktop e fluxo de cadastro permanecem iguais. Avisar o contato depois de validar a publicação.


## D-065 — Feedback público de 07/11

Aplicar o material correspondente a cada anotação: Home com a faixa Azul/Empetur/Governo de Pernambuco e Ceará no rodapé; Feira com foto 2026 no ecossistema, Instagram no cabeçalho e acervo datado, preservando o vídeo 2019 em destaque; Destinos com as cinco fotos encaminhadas e com a paleta solicitada na seção explicativa. Só publicar mídia com ano confirmado.

A inscrição de Destinos mostra as condições existentes e encaminha ao formulário real de interesse da edição. O fluxo não vende vaga nem habilita cobrança. O modal de e-book cresce no celular vertical, preserva a abertura imediata na entrada habitual e não interrompe as duas navegações explícitas para edição/preenchimento. A URL estável de edições abertas do e-book pode ser incorporada ao PDF quando o arquivo final estiver disponível. Não anunciar entrega por e-mail nem vender o Guia Profissional sem arquivo, remetente e condições comerciais confirmados.


## D-067 — Filtro da Feira, marcas brancas e Instagram contextual

Em 08/11/2026, o usuário autorizou implementar as novas correções confirmadas pelo contato: filtro vermelho na foto do card Feira em Nosso ecossistema (Home), Governo de Pernambuco e parceiros em branco, e Instagram próprio no menu superior de cada projeto. Aplicar o tom marsala pela camada CSS do card, preservando o arquivo e o enquadramento; não alterar a galeria interna. As marcas conservam o alpha original e recebem filtro branco de apresentação. Home usa @new_wed; Feira, Destinos, Guia e Workshop mantêm os perfis já centralizados no código. Links externos abrem em nova aba com proteção noopener/noreferrer. Escopo local, sem publicação, mensagens, schema ou configuração comercial.

Complemento antes da publicação: manter a foto 2026 no card Feira, tratá-la com o marsala oficial #7C2341 e aplicar a marca oficial Feira Tendência sobreposta, extraída sem alterações do manual. Não substituir a foto nova pelo banner antigo nem redesenhar lettering. CTAs comerciais, compra direta, juros e detalhes de voo ficam fora desta onda visual.

## D-068 — Referência original da Feira e compra direta de Destinos

Na revisão de 08/11/2026, a cliente apontou o retângulo branco e a diferença de tratamento da foto da Feira. O contato encaminhou a composição original como referência. Restaurar o banner original completo no ecossistema da Home. A foto de 2026 permanece no acervo da Feira. Manter os quatro CTAs do ecossistema e as marcas parceiras brancas.

Expor compra direta nos cards e no topo e nas condições de cada edição de Destinos. Separar os detalhes e o pedido de contato, que continua no formulário. A página de detalhes apresenta os voos previstos na cotação Azul encaminhada em 08/11, com ida e volta, aeroportos, horários e números dos voos, sujeitos a alteração. Bagagem despachada é à parte. A contratação dos voos não é inferida da cotação. Não definir novos valores para cartão ou Pix sem condições comerciais confirmadas.

## D-069 — Mosaico e vídeo oficial da Feira de 2026

Em 08/11/2026, a cliente pediu voltar ao mosaico e encaminhou o vídeo de 2026. Mostrar as oito edições disponíveis em grade de quatro colunas, com duas em telas pequenas. Preservar ampliação, navegação por teclado e links de cada edição. Destacar o vídeo de 2026 e manter o de 2019 no cartão correspondente. Usar o acervo disponível até a equipe enviar as novas fotografias e o vídeo de 2027.

## D-070 — Escolha e preço por forma de pagamento

A cliente pediu Pix à vista abaixo do total parcelado, repasse simulado no Asaas e um caminho para a equipe quando a pessoa precisar de outra forma de pagamento. A escolha de Pix ou cartão acontece no site antes de abrir o checkout hospedado. As quatro edições recebem os totais em 12x confirmados no simulador da conta, com repasse e sem antecipação.

Cada nova tentativa grava o método e o total em centavos no momento da reserva. Preços vêm da mesma fonte do site, comparada com o lote ativo. O total enviado ao Asaas é exclusivo do método escolhido. Uma tentativa já aberta conserva o preço e o método originais. O formulário da equipe atende outras modalidades sob consulta.

## D-071 — Revisão das capas e unidade visual de Destinos

Os áudios de 08/11 às 19h33 esclarecem que o card Feira deve conservar o filtro vinho e a marca em negativo, sobre a foto com o buquê da edição de 2026. Usar os originais encaminhados para as capas de 2022 a 2025 e conservar a capa de 2026 conforme confirmação da equipe. No Guia, usar a imagem das duas revistas do banner institucional na página de detalhes.

Destinos adota o mesmo cabeçalho institucional de Feira, Guia e Workshop. A navegação interna do Famtour continua disponível em um menu próprio. A capa adota a mesma ordem dos outros projetos, com título, descrição e CTA à esquerda e fotos à direita no desktop. A marca de Destinos fica integrada ao conteúdo, e a área antes separada só para ela é removida. Preservar o acesso à compra, aos voos, aos formulários e às edições.

## D-072 — Carrossel de Destinos e marcas nas páginas dos projetos

Em 09/11/2026, o usuário autorizou publicar a revisão visual do vídeo de 08/11 e do print marcado às 20h36. O carrossel existente na abertura de Destinos recebe as dez fotos encaminhadas às 20h28, na ordem do envio. As setas, a indicação da posição e a pausa mantêm o painel operável no celular. A rotação respeita a preferência de movimento reduzido. O título de Destinos usa a mesma tipografia das páginas de projeto, com a edição em uma linha menor. A marca de Destinos também fica menor.

As marcas Feira Tendência e Guia Nordeste vêm dos objetos 140 e 49 do Manual Grupo New Wed 2026 e aparecem acima do título de cada projeto. O menu institucional mantém a marca do grupo. O acervo, o e-book e as integrações comerciais não fazem parte desta alteração.

## D-073 — Revisão de 09/11 e e-book de Noronha

Priorizar a parcela nos cards e no botão de cartão. Mostrar o total em separado ao escolher o meio de pagamento, antes do Asaas, sem alterar valores ou integrações. Na abertura de Destinos, ajustar o título e explicar as visitas e conexões do Famtour. Edições com vídeo público confirmado apresentam o CTA de vídeo. Preservar as demais páginas de edição.

Na Feira, aplicar a foto encaminhada na abertura, reenquadrar a capa de 2023, ligar o vídeo de 2024 ao acervo e voltar a destacar 2019. O Workshop recebe a foto encaminhada e a marca do manual.

O PDF gratuito de Noronha recebido em 09/11 tem links para a oferta Hotmart e para edições abertas. Disponibilizar o download após o cadastro. A confirmação reflete a ação efetivamente concluída. A integração de e-mail atual atende destinatários internos e não entrega o PDF aos cadastrados.

## D-074 — Vídeo institucional, banner do Guia e confirmação do e-book

O vídeo indicado para a Home substitui a foto na abertura. A versão web preserva o enquadramento horizontal, fica ao lado do texto no desktop e abaixo do texto no celular. Reproduz sem som e oferece pausa. Com movimento reduzido, a reprodução depende do visitante.

A arte horizontal do Guia, enviada sem texto, aparece na Home e na página Guia. O título e a descrição são texto do site. O PDF de Noronha enviado é idêntico ao arquivo publicado. A instrução de deixar o contato aparece somente antes de concluir o cadastro.

## D-075 — Arte do Guia no ecossistema da Home

Na revisão de 10/11, a cliente confirmou que a arte horizontal da onda 57 era só para a página interna do Guia. Restaurar a arte vertical anterior no card Guia da Home e usar a mesma composição dos outros cards do ecossistema. A página interna mantém a arte horizontal.

## D-076 — Conteúdo editável das landing pages públicas

O painel oferece o menu Editar Landing Pages a administradores e gestores. O catálogo inicial usa as páginas de projeto existentes do FamTour, Feira, Guia e Workshop. Os campos e as posições de imagem são definidos no código. O valor original permanece como padrão até a primeira edição do campo.

A prévia usa os componentes públicos em uma rota autenticada, com alterações mantidas na memória da aba até a confirmação. A publicação grava textos e imagens juntos no D1, verifica a revisão carregada e registra o autor e a data. As imagens JPG, PNG e WebP são limitadas a 512 KB após a preparação no navegador. O D1 guarda a imagem atual de cada posição e a URL pública leva a versão. A solução usa o D1 existente para preservar a decisão de operar sem assinatura R2.

## D-077 — Editar na própria landing page

A cliente autenticada como administradora ou gestora entra na página pública e usa o botão Editar. Clicar no conteúdo abre o campo correspondente. O rascunho aparece nos mesmos componentes usados pelos visitantes e pode ser conferido com a barra lateral recolhida. A confirmação grava textos e imagens pela API existente e publica em uma única revisão. O catálogo do painel serve de atalho para o modo de edição dessas mesmas páginas.


## D-078 — Captura de lead antes do pagamento no Famtour

A jornada pública começa em **Garantir minha vaga**. Nome, WhatsApp e e-mail validados entram no CRM com o interesse por edição. A etapa seguinte pede os dados mínimos de inscrição e cobrança. A New Wed apresenta as condições de Pix e cartão, e o Asaas confirma o número de parcelas.

O WhatsApp de recuperação tem autorização opcional e começa desmarcado. A fila sinaliza checkout não pago após uma hora sem atividade, incluindo quem já chegou ao pagamento. A equipe faz o contato manual.

Link de pagamento e reserva duram 15 minutos. O sistema reaproveita a tentativa pagável e só troca o meio após o Asaas confirmar o cancelamento. Compra confirmada sai da fila.

[Plano aprovado](https://chatgpt.com/space/page_c93e146a809c8191ad96c471999d6685). A verificação da implementação está em CP-61.

## D-079 — Aviso automático de novo lead por WhatsApp (Issue #44)

Em 10/12/2026, para atender à solicitação urgente de visibilidade comercial dos cadastros públicos da New Wed (Cindy e grupo de acompanhamento), foi definido o fluxo assíncrono de aviso via UAZAPI:

- **Regra de negócio × deduplicação técnica**: toda submissão válida e persistida nos formulários públicos de pré-inscrição Famtour (`/api/public/leads`) e de e-book (`/api/public/ebook`) dispara aviso, mesmo quando o contato já existe na base ou escolhe outra edição. Reenvios técnicos (mesma `Idempotency-Key` ou reentrega de fila/outbox) são bloqueados por chaves determinísticas (`idempotency_keys`, `outbox_events.dedupe_key` e `UNIQUE(submission_id, recipient_key)` em `lead_alert_deliveries`).
- **Isolamento por destinatário e recuperação controlada**: a migration aditiva `0025_lead_whatsapp_alerts.sql` cria `lead_alert_deliveries` (com índice parcial de lease `SENDING` para preservar o orçamento de leituras D1 ocioso). Cada destinatário configurado recebe seu próprio evento `lead.alert.whatsapp` na outbox; falha em um destinatário não afeta o cadastro do lead nem exige reenvio para destinatários já confirmados. Falhas conhecidas viram `FAILED` (com retry individual auditado em `/admin`); falhas de transporte/timeout viram `SEND_UNKNOWN`/`HELD` e exigem conciliação explícita antes de qualquer reenvio.
- **Conteúdo mínimo e segurança**: mensagem padronizada com título `NOVO LEAD — NEW WED`, Nome, WhatsApp, Interesse/Famtour, horário em `America/Fortaleza` e link autenticado `/admin?lead=<id>` (sem enviar respostas completas do formulário). Destinatários e linha remetente ficam exclusivamente em configuração/secrets (`ENABLE_LEAD_ALERT`, `LEAD_ALERT_LINE_ID`, `LEAD_ALERT_RECIPIENTS`, `PUBLIC_APP_ORIGIN`), nunca no código nem usando o telefone do lead como destino. Telefones diretos cadastrados em `LEAD_ALERT_RECIPIENTS` são mantidos em modo `HUMAN` caso respondam na linha, impedindo acionamento do agente de IA.
- **Zero disparo retroativo e rollout controlado**: `ENABLE_LEAD_ALERT` permanece `false` em desenvolvimento e staging. Em 10/12/2026, o usuário autorizou habilitar `ENABLE_LEAD_ALERT=true` em produção pela linha `atendimento` inicialmente somente para a Cindy (via Workers Secrets, sem número pessoal no Git) enquanto o JID do grupo (`@g.us`) aguarda confirmação de Paulo. Cadastros históricos e eventos `lead.submitted` anteriores sem `submissionId` nunca disparam avisos. A ativação remota exige autenticação Wrangler na conta New Wed, aplicação da migration `0023` em staging → produção, gravação dos secrets e publicação dos Workers `web` e `events`.

## D-080 — Retirada do popup de e-book, página dedicada do formulário, Instagram da Cindy e CRM quente/frio

Em 10/12/2026, a partir das decisões de reunião da equipe New Wed (Cindy, Ed, Rafa e Paulo), foram definidas as correções de captação e CRM sem alteração de schema:

- **Fim do popup obrigatório**: o popup e o atalho flutuante do e-book de Noronha saem completamente de `/` e `/destinos` (substituindo D-062/D-063/D-064 quanto à montagem na landing), evitando competir com o formulário de pré-inscrição.
- **E-book exclusivo de Noronha**: o formulário de solicitação do e-book (*Noronha além do cenário*) passa a existir apenas como seção inline (`#ebook-noronha`) dentro da página `/destinos/inscricao/famtour-noronha-maio-2027`, mantendo `/api/public/ebook` com origem `ebook-noronha`.
- **Página dedicada do formulário**: `/destinos/formulario` (com aliases `/formulario` e `/aplicar` redirecionando e preservando query strings/UTMs) exibe somente o formulário de pré-inscrição, sem popup ou distrações, para uso direto no Instagram e no ManyChat.
- **Instagram da página principal**: o link antigo `@new_wed` na página principal (`INSTAGRAM_URL` em `src/features/institutional/contact.ts`, usado no cabeçalho da Home e na seção da Cindy) passa para `https://www.instagram.com/cindy.newwed/`. Perfis dos projetos (`/destinos`, `/feira`, `/guia`, `/workshop`) permanecem preservados.
- **CRM (data no card, quente × frio, origem e respostas legíveis)**: sem migration nova, `GET /api/admin/leads` e `GET /api/admin/leads/[id]` calculam `temperature` (`QUENTE` para formulário completo/edição/etapa avançada × `FRIO` para captura apenas de e-book/incompleta) e normalizam `origin` (promovendo `source_system='platform'` e gravando `utm_source` real ou `'formulario'` ao concluir `/api/public/leads`). O card do pipeline exibe data de entrada (`America/Fortaleza`), selo Quente/Frio e origem tanto no mobile quanto no desktop, com filtro por temperatura e respostas da qualificação legíveis no topo da ficha do lead.

## D-081 — Logo do Governo de Pernambuco em Destinos

Em 17/12/2026, a cliente solicitou incluir a logomarca oficial do Governo de Pernambuco (`/assets/brand/governo-pernambuco-branca.webp`) na seção **Marcas e parceiros** de `/destinos` (`src/features/famtour/components/Parceiros.tsx`), mantendo o fundo claro `#f7f4ee`, os blocos turquesa `#5B9998` (`bg-destinos-turquoise`) e a mesma ordem exibida na Home: Azul, Empetur e Governo de Pernambuco (em grade de três colunas na mesma linha). Sem alteração de schema, flags ou APIs.
