# Fenix 3D — Sistema de Gestão da Farm (design)

Data: 2026-11-18 · Dono: Davi (dono da Fenix 3D e do AtelIA) · Construção: Claude Code no Antigravity

Legenda: **[decidido]** = decidido pelo dono na conversa · **[proposta]** = escolha do arquiteto, pode ser revista.

---

## 1. Intenção e porquê

A Fenix 3D vai abrir uma farm de impressão 3D com **5 Flashforge AD5X** e quer o sistema pronto **antes** de começar a operação [decidido]. O sistema será a **fonte única da verdade** da empresa e **substitui o AtelIA** como ERP da Fenix 3D [decidido]. Os pedidos atuais (feitos com 1 impressora) estão no AtelIA e precisam ser migrados. **O AtelIA continua existindo como startup/produto para outros clientes** [decidido]: só a Fenix 3D sai dele. Este sistema não altera o AtelIA; a migração apenas lê os dados da conta da Fenix, que pode ser desativada após o corte.

A farm tem investimento externo **atrelado a máquinas**: cada investidor recebe um percentual do **faturamento bruto gerado pelas máquinas que ele financiou** [decidido]. Hoje há um investidor (20%, negociável) e a intenção é captar outros para comprar máquinas novas [decidido]. Isso torna a rastreabilidade mesa → máquina → venda um requisito central, não um detalhe.

Uso interno, hospedado no servidor próprio do Davi, acessado por iPhone, tablet Android e MacBook [decidido].

## 2. Usuários e acessos

| Perfil | Acesso | Vê |
|---|---|---|
| **Admin (Davi — dono da Fenix 3D e do AtelIA)** | Tudo | Tudo [decidido] |
| **Expositor** (loja parceira) | Login próprio, portal restrito [decidido] | Só o estoque consignado na loja dele, remessas, acertos e valores a acertar. Nunca custos, outras lojas, clientes. |
| **Investidor** | Login próprio, painel simples [decidido] + PDF mensal [decidido] | Vendas da(s) máquina(s) dele bem descritas (data, produto, qtd, canal, valor), repasse acumulado até o fechamento, histórico de meses pagos, **ocupação da máquina dele vs média da farm**. Nunca custos, margens, despesas ou dados pessoais de clientes (clientes aparecem como "Encomenda – Cliente #123" ou nome da loja) [proposta]. |

Sem funcionários por enquanto [decidido]; o modelo de permissões deve permitir adicionar um perfil "operador" depois [proposta].

## 3. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Nenhum pedido se perde; nenhuma máquina parada à toa.
- Preço de cada produto calculado com todos os custos e fatias (ver §5), por canal.
- Saber, a qualquer momento, quanto cada investidor tem a receber, com cálculo auditável.
- Estoque de filamento, embalagem e insumos com baixa automática.
- Consignação com expositores controlada por loja.

**Não-objetivos (agora)**
- Loja virtual própria / e-commerce público.
- Contabilidade formal (fica com contador; o sistema exporta dados).
- Suporte a impressoras não-Klipper.

**Anti-objetivos (seria fracasso mesmo funcionando)**
- O sistema dar **mais trabalho de digitação** do que fazer na mão (ex.: digitar gramas/tempo que o fatiador já sabe).
- O investidor conseguir ver custos/margens, ou o cálculo do repasse não ser explicável linha a linha.
- **Perda de dados** (é servidor caseiro): sem backup automático externo, o sistema não está pronto.
- Ficar lento/travado no celular na bancada.

## 4. Restrições

- **Servidor:** Ubuntu Server, AMD Athlon, 16 GB RAM, **sem GPU**, acessado via SSH [decidido]. Vai rodar este sistema **e** o Obico (e possivelmente a agência de agentes). Orçamento de RAM/CPU é apertado.
- **Orçamento:** baixo; preferir gratuito/open source.
- **Acesso externo:** sem domínio próprio. Não mexer no DNS do atelia.app.br (Vercel) [decidido]. → **Tailscale Funnel** (HTTPS gratuito, sem abrir portas) [decidido]; migrar para domínio próprio + Cloudflare Tunnel quando comprado [decidido, futuro].
- **Impressoras:** AD5X com **ZMOD** instalado (Klipper + Moonraker API na porta 7125) [decidido]. Versão do ZMOD deve casar com a versão do firmware da impressora.
- **Dispositivos:** iPhone (lê e grava NFC), tablet Android **sem** NFC, MacBook [decidido]. Web NFC não funciona no iOS.
- **Fatiador:** Orca/Flashforge (Orca-Flashforge ou Flash Studio) gerando **.3mf com placas/mesas**.
- O Davi constrói tudo com IA (Claude Code no Antigravity); preferir stack que ele já conhece (Next.js, Tailwind).

## 5. Regras de negócio decididas

### 5.1 Unidade de produção = mesa
- Davi sempre imprime **mesas cheias** (mín. ~10 peças pequenas) [decidido].
- **Cada mesa tem um único destino**: um pedido, ou um produto para estoque (pronta-entrega ou reposição de expositor). **Nunca mistura** [decidido].
- Davi monta as mesas no fatiador e **envia o .3mf já com as mesas organizadas** [decidido]. O sistema precisa extrair de cada mesa: **quantas peças, quais peças**, tempo estimado, gramas por filamento/slot, purga/desperdício [decidido].
- Identificação de peças: nome do objeto no .3mf mapeado a um produto do catálogo; o mapeamento é aprendido (primeira vez o Davi associa; depois é automático; nomes novos geram pergunta) [proposta].
- Pedido grande pode ocupar várias mesas; mostra progresso "3/5 mesas" [proposta].
- Ao terminar a mesa, as peças entram como um **lote** com origem (mesa, máquina, data). O Davi marca peças falhas [proposta].

### 5.2 Custo e preço
Custos que entram [decidido]: filamento, energia (mesmo sendo solar, entra no preço), desgaste da máquina, embalagem, mão de obra, tempo de impressão, taxa do canal, imposto, despesas fixas, marketing, envio, **fatia do investidor**.

Fórmula [proposta, aceita pelo Davi na conversa]:

```
custo_mesa = Σ(gramas_por_filamento × R$/g do rolo) + purga
           + horas × (energia_R$/h + desgaste_R$/h)
           + horas × fixos_R$/hora-máquina
custo_peça = custo_mesa rateado pelas peças (por peso de cada peça)
           + embalagem + mão_de_obra (minutos × R$/min)

preço_canal = custo_peça ÷ (1 − taxa_canal − imposto − marketing − investidor − margem) + envio
```

- Fatias percentuais calculadas **sobre o preço final**, não sobre o custo [proposta].
- `fixos_R$/hora-máquina` = despesas fixas do mês ÷ horas produtivas previstas da farm [proposta].
- `desgaste_R$/h` = valor da máquina ÷ vida útil estimada em horas (+ peças de reposição) [proposta, valores configuráveis].
- **Margem padrão 30%**, ajustável por orçamento até um valor competitivo e "agradável para ambos" [decidido].
- **Investidor: 20% sobre o faturamento bruto**, percentual configurável por contrato e **negociável** [decidido]. O orçamento **sempre inclui** a fatia do investidor (pior caso), porque a máquina ainda não é conhecida; se a mesa roda em máquina própria, a fatia vira lucro do Davi [proposta].
- **Preço por canal**: direto/encomenda, Mercado Livre, Shopee, TikTok Shop e **preço de expositor** (mais barato; a loja coloca a comissão dela por cima) [decidido].
- **Simulador de preço** no orçamento [proposta, motivado pela conversa]: mostra cada fatia em R$, preço calculado vs **preço de mercado informado**, margem real se baixar o preço, e cenários ("e se investidor = 15%?"). Serve para decidir e para negociar com investidores. Alerta (não bloqueia) quando a margem real cai abaixo de um mínimo configurável [proposta].

### 5.3 Consignação (expositores)
- Peças ficam **em consignação** [decidido]: continuam sendo da Fenix.
- Cada expositor é um **local de estoque**. **Remessa**: peças + qtd + preço de expositor saem do estoque Fenix para o da loja.
- **Acerto periódico**: Davi informa a contagem; vendido = enviado − devolvido − em loja; gera valor a receber; marca pago. **A receita só entra no faturamento no acerto** (importa para o repasse) [proposta].
- Visão por loja: peças paradas há muito tempo, giro, valor em mercadoria emprestada [proposta].
- Fiscal: remessa em consignação normalmente exige nota de remessa e depois nota de venda — confirmar com contador; dados prontos para o ERP emitir [proposta].

### 5.4 Investidores e máquinas
- Toda máquina cadastrada tem **origem**: recurso próprio **ou** investidor X (com % e termos do contrato) [decidido].
- Investidor recebe **somente pelo faturamento das máquinas que financiou** (atual e futuros) [decidido].
- Atribuição: cada mesa registra a máquina; faturamento de pedido com várias mesas é dividido proporcionalmente às peças de cada mesa; peças de estoque/consignação carregam a origem do lote, e quando vendem (mesmo meses depois) a venda é atribuída à máquina de origem [proposta].
- Base do cálculo: faturamento **bruto** (valor pago pelo cliente; no expositor, o valor que a Fenix recebe no acerto) [decidido + proposta para o caso expositor].
- **Distribuição justa das mesas** [decidido: "da forma mais justa possível"]: o sistema escolhe a máquina automaticamente — próxima livre com os filamentos certos carregados; empate → rodízio. Troca manual permitida com **motivo registrado** (auditável). Painel do investidor mostra ocupação da máquina dele vs média [proposta].
- Fechamento mensal: trava o mês, gera PDF por investidor, painel mostra "a pagar" até marcar pago [proposta].

### 5.5 Financeiro
- Caixa (entradas/saídas), faturamento, por canal, por máquina, por produto.
- **Destino de verbas** [decidido]: (1) "para onde foi" — toda saída tem categoria; (2) "para onde deve ir o resto" — regras de divisão do que sobra em caixinhas (ex.: reserva, fundo de máquinas novas, marketing, retirada), mostrando o previsto vs o real [proposta].
- Investidores, contratos, repasses (§5.4).
- Despesas fixas alimentam o custo por hora-máquina (§5.2).

### 5.6 Estoque e materiais
- Cadastro de **filamentos, embalagens, ferramentas, acessórios, itens complementares de impressão e qualquer material** usado nos pedidos [decidido].
- Locais de estoque: Fenix (insumos), pronta-entrega (produtos acabados), cada expositor, cada slot de máquina (rolo carregado) [proposta].
- Baixa automática: ao concluir mesa, desconta gramas por slot do rolo carregado; embalagens descontadas ao embalar [proposta]. Mesa falha: Davi informa % impresso, desconta proporcional [proposta].
- **Painel pronta-entrega** para marketplaces [decidido].

### 5.7 NFC e etiquetas
- Tag NFC (NTAG215) **dentro de etiquetas reutilizáveis impressas em 3D**, presas ao rolo; **as informações ficam dentro da tag** [decidido].
- Conteúdo da tag: (1) dados do rolo (ID, material, cor, marca, peso inicial, data de abertura); (2) registro NDEF de **URL** para a página do rolo [proposta]. Avaliar padrão aberto de tag de filamento (ex.: OpenPrintTag) antes de inventar formato [proposta].
- **Caminho C** [decidido]:
  1. **Estação NFC ESP32 + PN532** na bancada, Wi-Fi, conversa com o sistema: grava tags novas e, ao ler, abre no tablet "o que fazer com este rolo" (carregar na máquina X / slot Y, retirar, pesar sobra, descartar).
  2. **iPhone lê pelo link** NDEF nativamente (sem app).
  3. Depois: **app nativo iOS** (feito no MacBook) para ler/gravar; Davi aceita reinstalar a cada 7 dias (sem conta paga Apple) [decidido].
- **Impressora térmica de etiqueta de envio** padrão 100×150 mm, a comprar [decidido]; recomendação: compatível com **ZPL**, impressão direta pela rede [proposta].

### 5.8 Monitoramento e IA de falhas
- Visualização em tempo real de cada máquina (status, progresso, temperaturas, câmera) via Moonraker/ZMOD [decidido: tempo real; proposta: como].
- IA de falhas: **Obico self-hosted** [decidido]. **Pausar só em último caso** [decidido]: pausa automática apenas com confiança muito alta; na dúvida, alerta com foto no celular [proposta]. Validar carga no Athlon sem GPU; se não aguentar, reduzir frequência de análise por máquina.
- Gestão de máquinas: cadastro, origem (§5.4), horas acumuladas, manutenções, histórico de falhas [proposta].

### 5.9 Decisões complementares (padrões adotados após revisão; não contestado)
- **Arquivo e disparo:** Davi exporta o **arquivo já fatiado** (.gcode.3mf com todas as mesas). O sistema extrai as mesas, **envia cada mesa à máquina escolhida e inicia a impressão via Moonraker**. Antes de cada envio, Davi confirma no tablet "mesa limpa" [padrão].
- **Slots fixos de cor por máquina** (ex.: slot 1 = branco). Se a máquina escolhida não tiver os filamentos da mesa nos slots esperados, ela não é candidata (ou o sistema pede troca de rolo) [padrão; remapeamento automático de T0–T3 fica como melhoria futura].
- **Orçamento de encomenda:** upload do arquivo fatiado; produtos de catálogo usam o custo da última mesa real (custo padrão atualizado a cada produção) [padrão].
- **Faturamento bruto do investidor:** exclui frete cobrado e cupons/descontos (vale o valor efetivamente pago pelo produto); venda conta na **data do pagamento recebido**; devolução após fechamento entra como lançamento negativo no mês seguinte; **mês fechado nunca é reaberto** [padrão, configurável no contrato].
- **Contratos:** **um investidor por máquina**; data de término e/ou teto opcionais (ex.: até 3× o investido); manutenção por conta da Fenix; máquina vendida/substituída transfere o contrato para a substituta [padrão; modelo deve permitir evoluir para cotas múltiplas].
- **Venda de estoque:** baixa pelo **lote mais antigo (FIFO)**; o lote define a máquina creditada [padrão].
- **Portal do expositor:** somente leitura na v1; contagem e acerto feitos pelo Davi [padrão].
- **Migração AtelIA:** corte único (sem operar em paralelo). Tudo que vier do AtelIA conta como **máquina própria, sem repasse** [padrão]. A vitrine do AtelIA vira a galeria interna de fotos por produto (que também alimenta a agência); sem página pública na v1 [padrão].
- **Ordem de prioridade dentro da camada 1:** produção (máquinas, mesas, fila), pedidos, estoque, preço e financeiro/investidor primeiro; consignação, NFC e migração em seguida, de modo que a abertura possa acontecer com o núcleo se a data apertar [padrão — data de abertura não informada].

## 6. Abordagens consideradas

| | Abordagem | Trade-off | Decisão |
|---|---|---|---|
| **A** | **Sistema próprio sob medida** (Next.js + PostgreSQL, Docker no servidor, PWA) | Tudo do zero, construído módulo a módulo; em troca, modela exatamente mesas, consignação, investidor por máquina, NFC | **Escolhida [decidido]** |
| B | ERP open source (Odoo/ERPNext) customizado | Financeiro/estoque/fiscal prontos, mas pesado para 16 GB junto ao Obico; regras centrais (mesa, consignação por origem, repasse por máquina) brigam com o framework; UI ruim no celular | Descartada |
| C | Colagem de ferramentas prontas (ERP + Spoolman + SimplyPrint/Obico) + painel | Rápido, mas dados espalhados; cruzar mesa→máquina→venda para o investidor fica inviável de forma confiável | Descartada |

**Integrações externas dentro da A** [decidido: "A com o Bling ou outro sistema mais barato"]: usar um **ERP como hub** de marketplaces + NF-e, em vez de integrar cada marketplace direto.
- Candidato 1: **UpSeller** — plano grátis, NF-e gratuita, integra ML/Shopee/TikTok Shop; **API aberta recém-lançada (nov/2026)**; NF-e automática só a partir do plano pago "Inicial".
- Candidato 2: **Bling** — pago (~R$ 49–149/mês conforme plano), API v3 madura, integra ML/Shopee/TikTok Shop.
- **Decisão [proposta]:** camada de adaptador ("porta" `ErpGateway`) para trocar de ERP sem mexer no resto. Spike na fase de integrações: se a API do UpSeller cobrir importar pedidos de marketplace, criar pedido manual, emitir NF-e de venda/remessa em consignação e sincronizar estoque → UpSeller; senão → Bling.

## 7. Arquitetura [proposta]

```
[iPhone/tablet/Mac] ──HTTPS (Tailscale Funnel)──► [Servidor Ubuntu — Docker Compose]
                                                    ├─ app: Next.js (UI + API), PWA
                                                    ├─ worker: filas (jobs de integração, polling, PDFs)
                                                    ├─ postgres
                                                    ├─ redis (fila + pub/sub tempo real)
                                                    ├─ obico-server (IA de falhas)
                                                    └─ backup (pg_dump + arquivos → nuvem externa)
[Estação NFC ESP32] ──Wi-Fi/HTTP──► app
[5× AD5X ZMOD] ◄──Moonraker HTTP/WebSocket + câmera──► worker/app
[Térmica ZPL] ◄──TCP 9100── worker
[ERP hub (UpSeller/Bling)] ◄──API── worker
[Agência de agentes] ◄──API── app
```

- **Stack:** Next.js (App Router) + TypeScript + Tailwind; PostgreSQL; ORM com migrações; Redis + fila de jobs; WebSocket/SSE para tempo real; Docker Compose [proposta].
- **Auth:** e-mail + senha com perfis admin / expositor / investidor; isolamento de dados por perfil aplicado no servidor (não só na UI) [proposta].
- **Tempo real das máquinas:** worker mantém conexão WebSocket com cada Moonraker, publica estado no Redis, UI recebe via SSE/WebSocket [proposta].
- **Câmera:** proxy do stream do ZMOD pelo servidor (as impressoras ficam só na rede local) [proposta].
- **Backups:** diário, automático, cópia fora do servidor (ex.: Google Drive de 5 TB do Davi via rclone) + teste de restauração documentado. **Condição de "pronto"** [proposta].
- **Arquivos:** .3mf, fotos de produtos e de mesas guardados no disco do servidor, com backup [proposta].
- **IA na aplicação:** chamadas a LLM (se houver) com retries/timeout/fallback (omniout) [proposta].

## 8. Integrações

| Integração | Camada | Notas |
|---|---|---|
| Moonraker (ZMOD) | 1 | Status, progresso, temperaturas, enviar arquivo, pausar/retomar/cancelar, câmera |
| Parser .3mf | 1 | Mesas, objetos por mesa, tempo, gramas por filamento, purga. **Confirmar formato exato do .3mf do fatiador Flashforge na pesquisa técnica** |
| Estação NFC ESP32 | 1 | Firmware + endpoint autenticado por token do dispositivo |
| Importação AtelIA | 1 | Migração única de pedidos, estoque, caixa, vitrine. AtelIA é do próprio Davi (Next.js + Firebase) → acesso aos dados disponível |
| PDF (relatório investidor, orçamento) | 1 | |
| ERP hub (UpSeller ou Bling) | 2 | Pedidos dos marketplaces, NF-e (venda, remessa/retorno de consignação), estoque pronta-entrega |
| Etiqueta de envio ZPL | 2 | Do ERP/marketplace direto para a térmica |
| Obico self-hosted | 2 | Alertas + pausa só com alta confiança |
| Agência de agentes (Paperclip) | 2 | API para a agência ler produtos/fotos/estoque/vendas; galeria de fotos por produto como fonte para os agentes de marketing. Substitui a integração antes planejada com o AtelIA |
| Notificações | 1–2 | Push PWA e/ou Telegram (o Davi já usa Telegram com a agência) |
| App iOS nativo NFC | 2+ | |

## 9. Camadas de entrega

**Camada 1 — "pronto para abrir"** (necessário antes da farm operar)
1. Fundação: deploy Docker, Tailscale Funnel, auth e perfis, PWA, **backup automático**.
2. Catálogo de produtos + insumos + locais de estoque.
3. Máquinas (com origem/investidor) + conexão Moonraker + painel ao vivo.
4. Importação de .3mf → mesas → fila de produção com distribuição automática justa → conclusão de mesa gera lotes e baixa de filamento.
5. Precificação, orçamento e simulador.
6. Clientes e pedidos (entrada manual).
7. Consignação + portal do expositor.
8. Financeiro: caixa, categorias, caixinhas, despesas fixas, investidores, fechamento mensal, PDF, painel do investidor.
9. NFC: estação ESP32 + leitura via link no iPhone.
10. Migração do AtelIA.

**Camada 2 — "pronto para crescer"** (estrutura de dados prevista desde a camada 1)
ERP hub + marketplaces + NF-e; etiqueta de envio ZPL; Obico; integração com a agência; app iOS NFC; domínio próprio.

A ordem exata dentro de cada camada fica para o plano de implementação.

## 10. Deixado para quem constrói

- Escolha de bibliotecas específicas (ORM, auth, fila, UI kit), desde que respeitem §7 e a RAM do servidor.
- Layout das telas (mobile-first; tablet na bancada; desktop para financeiro).
- Modelagem detalhada do banco, desde que suporte: lote com origem (mesa/máquina), locais de estoque, contratos de investidor por máquina, mês fechado imutável.
- Firmware da estação NFC e desenho da caixa.
- Estratégia de testes.

## 11. Pendências conhecidas (não bloqueiam o plano)

- Regime tributário e % de imposto → configurável; confirmar com contador.
- Tratamento fiscal da consignação → confirmar com contador.
- Planos/limites atuais do UpSeller e do Bling → spike da camada 2.
- Capacidade do Athlon para o Obico com 5 câmeras → medir.
- Novo acordo com o investidor (percentual) → configurável por contrato.
- Data de abertura da farm → não informada; ordem de prioridade em §5.9 permite abrir com o núcleo.
- Formato exato do .gcode.3mf do fatiador Flashforge (metadados por mesa) → validar com um arquivo real do Davi no início da implementação.
