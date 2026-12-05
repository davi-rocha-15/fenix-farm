# CONTEXT.md: handoff do projeto Fenix Farm + Nodus Maker

> Arquivo de contexto para continuar o projeto em outro ambiente ou agente.
> Atualizado em 2026-12-05. Leia este arquivo inteiro antes de mexer no código, depois
> `docs/superpowers/specs/2026-11-18-fenix-farm-gestao-design.md` (a spec, que é a autoridade)
> e o plano em execução em `docs/superpowers/plans/`.

---

## 1. O negócio

- **Fenix 3D** é uma farm de impressão 3D com **5 Flashforge AD5X**, todas com **ZMOD** (Klipper e a API Moonraker na porta 7125).
- **Dono e único admin:** Davi. Ainda sem funcionários; o modelo de permissões já prevê um perfil "operador" no futuro.
- **O sistema é a fonte única da verdade** da empresa. Ele substitui o AtelIA como ERP da Fenix. O AtelIA continua existindo como produto para outros clientes, e só os dados da Fenix são migrados de lá (uma vez, num corte único).
- **Investidores por máquina:** cada investidor recebe um percentual do **faturamento bruto das máquinas que financiou** (hoje: 1 investidor, 20%). Por isso a rastreabilidade **mesa → máquina → lote → venda** é central.
- **Expositores** são lojas parceiras com estoque em consignação. Cada um tem um portal restrito que mostra só o estoque dele.
- **Unidade de produção = mesa** (plate): sempre mesas cheias, cada mesa com **um único destino** (um pedido, ou estoque). Davi exporta o arquivo já fatiado (`.gcode.3mf` com todas as mesas). O sistema extrai as mesas, escolhe a máquina de forma justa (próxima livre com os filamentos certos, empate em rodízio) e envia/inicia via Moonraker depois de "mesa limpa" ser confirmado no tablet.
- **Slots de cor fixos por máquina** (ex.: slot 1 = branco).
- **Regras do repasse ao investidor:** frete e descontos ficam fora; a venda conta na data do pagamento; um mês fechado nunca é reaberto (devolução vira desconto no mês seguinte); um investidor por máquina. O que vier do AtelIA conta como máquina própria, sem repasse.
- **Marketplaces e NF-e:** via um ERP que funciona como hub (UpSeller ou Bling), atrás de uma porta `ErpGateway`. Fica para a camada 2.
- **Monitoramento de falhas:** Obico auto-hospedado. Pausa só com confiança muito alta; nos outros casos só avisa.

### Restrições de infraestrutura
- Servidor caseiro: Ubuntu Server, AMD Athlon, 16 GB RAM, **sem GPU**. Vai rodar este sistema, o Obico e talvez a agência de agentes. RAM apertada: pool de banco pequeno, sem serviços desnecessários.
- Acesso externo hoje pelo **Tailscale Funnel** (sem domínio próprio). O futuro é domínio próprio + **Cloudflare Tunnel**.
- Dispositivos: iPhone (com NFC), tablet Android (sem NFC), MacBook. Tudo mobile-first, textos em **pt-BR**.
- Anti-objetivos: dar mais digitação do que fazer na mão; o investidor ver custos ou margens; perder dados; ficar lento no celular.

---

## 2. Repositório e stack

- **Repo:** `github.com/davi-rocha-15/fenix-farm`, branch principal `master`.
- **Stack:** Next.js 15 (App Router) + React 19 + TypeScript, Tailwind v4 + shadcn/ui (base-ui), **Drizzle ORM** + **PostgreSQL 16**, **Better Auth** (plugin admin, papéis admin/expositor/investidor), Zod 4, `decimal.js`, `qrcode`, Vitest, Playwright, Docker Compose, pnpm 12, Node 22.
- **Estrutura:**
  - `src/lib/`: env (`env.ts`, validada com Zod), db (`db/client.ts` exporta `db` e `pool`; `db/schema/index.ts` reexporta todos os schemas), auth (`auth/server.ts`, `auth/users.ts`, `auth/access.ts`, `auth/require-area.ts`, `auth/admin-action.ts`), `decimal.ts`, `form-data.ts`.
  - `src/modules/<domínio>/`: lógica por domínio (`catalog`, `inventory`; os próximos são `machines`, `production`, `orders`…).
  - `src/app/admin|expositor|investidor/`: uma área por papel. **Toda página chama `requireArea(role)`**, não só o layout.
  - `src/components/shell/nav-items.ts`: menu por papel. Cada href precisa começar pela home do papel (há teste para isso).
  - `drizzle/`: migrações SQL (geradas com `pnpm db:generate`, aplicadas no boot do container).
  - `docs/ops/`: deploy, backup e acesso externo. `docs/superpowers/`: spec e planos.
- **Segurança:** cada papel só entra na própria área (admin incluso). Server actions de admin passam por `runAdmin()` (`src/lib/auth/admin-action.ts`), que confere a sessão no servidor e devolve `{ ok:false, error:"Acesso negado" }` a quem não for admin.

---

## 3. Como rodar e testar

```bash
pnpm install --frozen-lockfile
# Postgres de desenvolvimento na porta 5433, com os bancos fenix e fenix_test (usuário e senha: fenix)
docker compose -f docker-compose.dev.yml up -d      # ou um Postgres 16 nativo na 5433
cp .env.example .env   # para dev: BETTER_AUTH_URL=TRUSTED_ORIGINS=http://localhost:3000 e um BETTER_AUTH_SECRET de 32+ caracteres
pnpm db:migrate
pnpm seed:admin --email voce@exemplo.com --password "senha-com-10+" --name "Davi"
pnpm dev

pnpm vitest run        # unit + integração (usa fenix_test; migra sozinho no globalSetup)
pnpm typecheck
pnpm playwright test   # e2e contra o build de produção na porta 3100 (precisa do Chromium do Playwright)
```

Senha de admin esquecida: `pnpm seed:admin --reset-password --email … --password …` (em produção: `docker compose exec app node scripts/seed-admin.mjs --reset-password …`).

Deploy no servidor: `docs/ops/deploy.md` (Docker, Tailscale Funnel, `.env`, seed do admin, smoke test, backup com rclone no Google Drive e timer do systemd). **O deploy real no servidor ainda não foi feito.** O `Dockerfile` e o compose nunca foram construídos numa máquina com Docker.

---

## 4. Planos e estado atual

Roteiro (um plano por módulo; cada plano é escrito só quando o anterior termina, a partir do código real):

| # | Plano | Estado |
|---|---|---|
| P01 | Fundação: PWA, login com 3 papéis, Docker, Tailscale, backup | **Mergeado no `master`** (PR #1, 2026-12-05). Deploy no servidor pendente. |
| P02 | Catálogo e estoque | **Em andamento**, PR #2 (rascunho), branch `p02-catalogo-estoque` |
| P03 | Máquinas + conexão Moonraker + painel ao vivo | Não escrito |
| P04 | Importação de `.3mf` → mesas → fila com distribuição justa → conclusão gera lotes e baixa de filamento | Não escrito (precisa de um `.gcode.3mf` real do fatiador) |
| P05 | Preço (todos os custos e fatias, por canal) | Não escrito |
| P06 | Clientes e pedidos (entrada manual) | Não escrito |
| P07 | Financeiro + investidor (repasse, PDF mensal) | Não escrito |
| P08 | Consignação (expositores) | Não escrito |
| P09 | NFC (tags de rolo, iPhone) | Não escrito |
| P10 | Migração do AtelIA | Não escrito |
| Camada 2 | ERP hub (UpSeller/Bling), marketplaces, NF-e, etiqueta ZPL, Obico, agência, domínio próprio | Depois |

### P02: o que está pronto (todo com TDD; `pnpm vitest run` → 90/90 no último commit)
- **Tarefa 0:** a barra no fim de `TRUSTED_ORIGINS` e `BETTER_AUTH_URL` agora é removida; aviso no `deploy.md` sobre `POSTGRES_PASSWORD`, que só vale na criação do volume; `resetPassword()` + `seed-admin --reset-password`.
- **Tarefa 1:** schema (`src/modules/catalog/schema.ts`, `src/modules/inventory/schema.ts`, migração `drizzle/0001_catalog_inventory.sql`):
  `product`, `material` (tipos: filament/packaging/tool/accessory/print_supply/other; filamento sempre em g e com `spoolNetGrams`), `stock_location` (dois locais criados pela migração com ids fixos: `LOCATION_WAREHOUSE_ID = 00000000-0000-4000-8000-000000000001` "Fenix — Insumos" e `LOCATION_READY_STOCK_ID = …0002` "Pronta-entrega"), `spool` (código `R-0001` a partir da sequence `spool_code_seq`), `product_lot` (com `machineId` e `plateId`, cujas FKs entram no P03/P04), `stock_movement` (**livro imutável: um trigger bloqueia UPDATE e DELETE**).
- **Tarefa 2:** `src/modules/inventory/ledger.ts`: `withTx`, `recordMovement(tx, …)` (trava a linha do item e recusa saldo negativo com `InsufficientStockError` em pt-BR), `getBalance`, `getBalancesByLocation`. Em `src/lib/decimal.ts`: `toCents` (half-up) e `formatQty`.
- **Tarefa 3:** `src/modules/inventory/lots.ts`: `createLot`, `allocateFifo`, `moveProduct` (devolve `[{ lotId, quantity, machineId }]`, que o P07 vai usar para creditar a máquina), `getProductBalance`. FIFO por local.
- **Tarefa 4:** `src/modules/catalog/materials.ts` e `products.ts`: CRUD com desativar no lugar de apagar, `registerPurchase` (custo médio ponderado; filamento é recusado porque entra por rolo), `registerMaterialOut`, `listLowStock`, `getMaterialTotal`. Zod compartilhado em `validation.ts`. SKU repetido → `DuplicateCodeError` ("Já existe um item com este código").
- **Tarefa 5:** `src/modules/inventory/spools.ts`: `createSpools`, `consumeFromSpool(tx, …)` (custo proporcional; **o P04 chama esta função ao concluir uma mesa**), `setRemainingByWeighing`, `setSpoolStatus` (descartar lança "perda" dos gramas restantes), `getSpool`, `getSpoolByCode`, `listSpools`.
- **Tarefa 6 (parte 1):** server actions de admin (`src/modules/catalog/actions.ts`, `src/modules/inventory/actions.ts`), consultas para as telas (`src/modules/inventory/queries.ts`), rótulos e formatação pt-BR (`labels.ts`) e componentes (`src/components/admin/`: `PageHeader`, `DataList`, que vira tabela de 640 px para cima e cards abaixo, `ActionForm` com `useActionState`, e campos).

### P02: o que falta
1. **Tarefa 6 (parte 2): as páginas** em `src/app/admin/`: `produtos/{page,novo,[id]}`, `insumos/{page,novo,[id]}` (abas por tipo via `?tipo=`; compra, baixa e mínimo no detalhe), `rolos/{page,novo,[id]}` (pesar, descartar, histórico), `estoque/page.tsx` (saldos por local + alerta de estoque baixo), `estoque/movimentacoes/page.tsx` (livro filtrável, 50 por página). Acrescentar Produtos, Insumos, Rolos e Estoque em `navItemsFor("admin")` e os ícones em `nav-links.tsx`. Todas as páginas chamam `requireArea("admin")`. Não existe "Excluir", só "Desativar".
   E2E em `e2e/inventory.spec.ts`: criar filamento PLA, adicionar 2 rolos e ver 2000 g; desativar um item com histórico e ele continuar aparecendo nas movimentações; baixa acima do saldo mostrar erro em pt-BR; páginas usáveis em 390 px, sem scroll horizontal.
2. **Tarefa 7: etiqueta de rolo 50×30 mm com QR** (`src/modules/inventory/label.ts` com `spoolLabelData(spool, material)`, onde `url = ${BETTER_AUTH_URL}/admin/rolos/${id}`, o mesmo link que irá na tag NFC; página `src/app/admin/rolos/[id]/etiqueta`, impressão em lote em `/admin/rolos/etiquetas?ids=…`). Teste: subtítulo `"PLA · Branco · Voolt3D"`.
3. Revisão final do branch inteiro, relatório no PR #2 (nomes exportados, decisões, melhorias adiadas), tirar o PR de rascunho e fazer o merge.

### Decisões tomadas no P02 (podem ser revistas)
- O branch saiu de `p01-fundacao`, já mergeado. O PR #2 aponta para `master`.
- A imutabilidade do livro é garantida por **trigger no banco**. Corrigir um registro errado exige um ajuste novo, nunca edição.
- `createdBy` é `text` com FK para `user.id` (no P01 os ids de usuário são texto).
- `getBalancesByLocation` devolve produtos somados entre lotes (`BalanceItem` sem `lotId`).
- `allocateFifo` trava **todos** os lotes do produto, em ordem de id, para evitar corrida e deadlock. Vendas do mesmo produto rodam uma de cada vez, o que é aceitável nessa escala.
- O tipo do insumo não muda depois de criado. SKU é salvo em maiúsculas.
- Pesar um rolo exige o peso do carretel vazio cadastrado no filamento.
- Entrada manual de produto acabado (`addProductStockAction`) cria um lote `manual` em Pronta-entrega, para haver estoque antes do P04.

---

## 5. Pontos de integração para o Nodus Maker

O Nodus Maker vai conversar com a farm. O que já existe e o que precisa ser criado:

| Integração | Onde fica na farm | Estado |
|---|---|---|
| **Pedidos** (Nodus → farm) | P06 (`orders`): pedido com cliente, itens, canal, valor pago e frete separado. Pedido de encomenda gera mesas (P04) com destino = pedido. | Não existe. Precisa de API autenticada por token (sugestão: `POST /api/v1/orders`, chave por integração, idempotência por `externalId`). |
| **Fila de impressão** (farm → Nodus) | P04: mesas com status (aguardando, imprimindo, concluída, falhou) e progresso "3/5 mesas" por pedido. | Não existe. Sugestão: `GET /api/v1/orders/:id/progress` e webhook quando uma mesa muda de status. |
| **Status das máquinas** (farm → Nodus) | P03: o worker mantém WebSocket com cada Moonraker (`:7125`) e a UI recebe por SSE. | Não existe. Sugestão: `GET /api/v1/machines/status`, somente leitura e sem dados sensíveis (máquina, estado, % e ETA). |
| **Produtos e estoque** (farm → Nodus) | P02: `product`, `getProductBalance(productId, LOCATION_READY_STOCK_ID)`. | A lógica existe; falta a rota de API. |
| **Custo de um modelo** | P05 + parser `.3mf` (P04): gramas por filamento e tempo. | Não existe. |

Regras que a API precisa respeitar: investidor e expositor nunca veem custo ou margem; dinheiro em centavos inteiros; quantidades decimais como string; toda baixa de estoque passa por `recordMovement`/`moveProduct` (nunca SQL direto).

Como a farm ainda não está no ar e P03 a P06 não existem, **para o prazo de 2 dias o Nodus Maker deve definir um contrato de API (tipos TS e OpenAPI) e usar um mock**. Quando a farm ganhar as rotas `/api/v1`, troca-se o mock pela URL real.

---

## 6. Plano do Nodus Maker (projeto novo, prazo de 2 dias)

**O que é:** um sistema web público ligado à farm Fenix 3D, onde o cliente cria e encomenda peças impressas.

**Requisitos conhecidos:**
- **Domínio na Cloudflare** (DNS e, no futuro, Cloudflare Tunnel até o servidor da farm).
- **Visual com 3D e animações**, inspirado num **site de referência que o Jó ainda vai mandar**. Não começar o visual final antes de recebê-lo.
- **Modelador 3D de nome e/ou logo:** o cliente digita um nome ou envia um logo e vê o modelo 3D no navegador. Regra fixa: **no máximo 4 cores** (as AD5X têm 4 slots de filamento por máquina). **Há outras regras de impressão ainda a definir** (tamanho mínimo e máximo, espessura mínima de parede e de texto, altura das camadas de cor, material). Deixar essas regras numa configuração central, fácil de mudar.
- **Integração com a farm:** pedidos, fila de impressão e status das máquinas (ver §5).

**Sugestão de stack (a confirmar):** Next.js + TypeScript + Tailwind (o mesmo ecossistema da farm), **three.js / React Three Fiber + drei** para o 3D, `three/examples` `TextGeometry`/`FontLoader` para texto em relevo, SVG → `ExtrudeGeometry` para logos (com redução de cores para 4 por quantização, e o cliente escolhe as cores da paleta de filamentos disponíveis), exportação em **3MF** com um objeto/cor por parte (o fatiador da Flashforge lê 3MF com várias cores), e Framer Motion/GSAP para as animações. Deploy na Vercel ou Cloudflare Pages, com domínio na Cloudflare.

**Ordem sugerida para 2 dias:**
1. Dia 1: estrutura do projeto, contrato da API da farm (tipos + mock), modelador de **nome** em 3D com 4 cores e exportação 3MF, e configuração das regras de impressão.
2. Dia 2: logo (SVG/PNG → camadas por cor, limitado a 4), fluxo de pedido enviando para o mock, visual a partir do site de referência, domínio na Cloudflare e deploy.

**Pendências a perguntar ao Jó/Davi:** o site de referência; as regras de impressão restantes; se o Nodus cobra online (qual meio de pagamento) ou só gera o pedido; o domínio exato; se o Nodus é da Fenix 3D ou um produto separado.

---

## 7. Convenções de trabalho

- Spec primeiro, depois um plano por módulo (`docs/superpowers/plans/AAAA-MM-DD-pNN-nome.md`), execução com TDD (teste falhando → código → teste passando), commits pequenos por tarefa e uma revisão do branch inteiro no final.
- O plano manda nos detalhes, mas onde o código real diverge segue-se o código, e a decisão é anotada no PR.
- Dinheiro em centavos (`integer`); custo unitário em `numeric(14,6)`; quantidade em `numeric(14,3)`; nunca `float`.
- Nada com histórico é apagado (`active = false`). O livro de estoque só recebe inserções.
- Nenhum serviço novo no Compose sem necessidade (Redis entra só quando o P03/P04 precisar de fila e pub/sub).
