# P02 — Catálogo e Estoque — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (modo direto) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cadastro de produtos e de todos os insumos (filamentos, embalagens, ferramentas, acessórios, complementares), rolos de filamento individuais com etiqueta QR, locais de estoque e um livro de movimentações imutável com lotes de produto em FIFO — a base que mesas (P04), preço (P05), consignação (P08) e NFC (P09) vão usar.

**Architecture:** Módulos por domínio em `src/modules/catalog` e `src/modules/inventory`. Saldo nunca é um campo editável: é a soma de `stock_movement` (livro imutável; correção = novo movimento de ajuste). Rolos de filamento são itens individuais com gramas restantes próprias. Produtos acabados entram em **lotes** com origem (mesa/máquina/migração), e toda saída de produto é alocada por FIFO, pois o lote decide qual máquina/investidor recebe a venda (spec §5.4, §5.9). Operações que debitam estoque rodam em transação com lock de linha.

**Tech Stack:** o do P01 (Next.js 15, Drizzle, PostgreSQL 16, Better Auth, Zod, Vitest, Playwright, shadcn/ui) + `decimal.js` (aritmética de quantidades/custos) + `qrcode` (etiquetas).

**Spec:** `docs/superpowers/specs/2026-11-18-fenix-farm-gestao-design.md` (§5.1 lotes, §5.4 atribuição, §5.6 estoque e materiais, §5.7 etiquetas, §5.9 FIFO).

**Antes de começar:** leia o código do P01 e confirme os nomes reais de `db`, `requireArea` (em `src/lib/auth/require-area.ts`), `authorize`, `navItemsFor` e do índice de schema. Onde este plano divergir do código, siga o código e anote no PR.

## Global Constraints

- Tudo deste plano é **somente admin**; toda server action e rota chama a checagem de área do P01 (não só a página).
- **Dinheiro em centavos inteiros** (`integer`, BRL) em totais; **custo unitário** em `numeric(14,6)` BRL por unidade base; **quantidades** em `numeric(14,3)`. Nunca `float`/`real`. Aritmética com `decimal.js`.
- Unidades base: filamento em **g**; embalagens/ferramentas/acessórios em **un**; complementares podem ser `g`, `un`, `ml` ou `m`.
- **Saldo nunca negativo.** Nenhum `UPDATE`/`DELETE` em `stock_movement`.
- Cadastros com histórico **não são apagados**: `active = false`.
- Textos da UI em pt-BR; mobile-first (tablet na bancada).
- Sem serviços novos no Compose.

## Review Focus

1. **Consumir mais do que existe** (rolo com 40 g e mesa pede 55 g; vender 5 peças com 3 em estoque) → operação recusada inteira com mensagem clara em pt-BR; nada gravado pela metade. (Tasks 2, 3, 5)
2. **Duas baixas simultâneas no mesmo rolo/produto** (dois toques no tablet, duas abas) → uma passa e a outra é recusada; o saldo nunca fica negativo. (Task 2)
3. **Gramas com casas decimais** (12,37 g × R$ 0,089/g) → somas e custos exatos, sem erro de ponto flutuante; arredondamento só ao converter para centavos (half-up). (Tasks 2, 4)
4. **Apagar/editar insumo ou produto com histórico** → não apaga (desativa); movimentos antigos continuam mostrando o nome. (Task 6)
5. **SKU ou código de rolo repetido** → recusado com "Já existe um item com este código"; código de rolo gerado sem colisão mesmo em criações simultâneas. (Tasks 1, 5)

---

### Task 0: Ajustes pendentes do P01

**Files:**
- Modify: `src/lib/env.ts`, `tests/unit/env.test.ts`, `docs/ops/deploy.md`

- [ ] **Step 1: Teste falhando:** `parseEnv({...base, TRUSTED_ORIGINS: "https://fenix.tail1.ts.net/"}).TRUSTED_ORIGINS` → `["https://fenix.tail1.ts.net"]` (barra final removida); o mesmo para `BETTER_AUTH_URL`.
- [ ] **Step 2: Rodar, ver falhar, implementar a normalização, ver passar.**
- [ ] **Step 3: `deploy.md`:** aviso de que `POSTGRES_PASSWORD` só vale na criação do volume (trocar depois exige `ALTER USER` dentro do banco) e como trocar a senha do admin esquecida (`seed-admin` com `--reset-password`, se existir; senão documentar `docker compose exec` + comando do Better Auth).
- [ ] **Step 4: Commit** `fix: normalize trailing slash in origins; deploy notes`

---

### Task 1: Schema de catálogo e estoque

**Files:**
- Create: `src/modules/catalog/schema.ts`, `src/modules/inventory/schema.ts`, migração em `drizzle/`
- Modify: índice de schema do P01 (exportar as tabelas novas)
- Create: `src/modules/inventory/seed-locations.ts` (chamado pela migração/entrypoint, idempotente)
- Test: `tests/integration/inventory-schema.test.ts`

**Interfaces:**
- Produces (tabelas e enums Drizzle):
  - `product`: `id uuid`, `sku text unique`, `name`, `description`, `category`, `active bool default true`, `standardUnitCost numeric(14,6) null` (preenchido pelo P04/P05), `createdAt`, `updatedAt`.
  - `material`: `id`, `sku unique`, `name`, `kind: "filament" | "packaging" | "tool" | "accessory" | "print_supply" | "other"`, `unit: "g" | "un" | "ml" | "m"`, `avgUnitCost numeric(14,6) default 0`, `minQuantity numeric(14,3) null`, `active`; colunas só de filamento (null para os outros): `filamentType text` (PLA, ABS, PETG…), `colorName`, `colorHex char(7)`, `brand`, `diameterMm numeric(4,2) default 1.75`, `spoolNetGrams numeric(14,3)`, `emptySpoolGrams numeric(14,3)`. Check: `kind = 'filament'` ⇒ `unit = 'g'` e `spoolNetGrams` não nulo.
  - `stock_location`: `id`, `kind: "warehouse" | "ready_stock" | "consignment" | "machine_slot"`, `name`, `refId uuid null` (expositor no P08, máquina no P03), `slot smallint null`, `active`. Seed idempotente: `Fenix — Insumos` (warehouse) e `Pronta-entrega` (ready_stock), com ids estáveis expostos como `LOCATION_WAREHOUSE_ID` e `LOCATION_READY_STOCK_ID`.
  - `spool`: `id`, `code text unique` (formato `R-0001`), `materialId`, `initialGrams numeric(14,3)`, `remainingGrams numeric(14,3)` (check ≥ 0), `costCents integer`, `status: "sealed" | "open" | "loaded" | "empty" | "discarded"`, `locationId`, `openedAt null`, `createdAt`.
  - `product_lot`: `id`, `productId`, `source: "production" | "migration" | "manual"`, `plateId uuid null`, `machineId uuid null` (FKs adicionadas no P03/P04), `quantityProduced numeric(14,3)`, `unitCost numeric(14,6)`, `producedAt timestamptz`.
  - `stock_movement`: `id`, `itemType: "material" | "product" | "spool"`, `materialId null`, `productId null`, `lotId null`, `spoolId null`, `fromLocationId null`, `toLocationId null`, `quantity numeric(14,3)` (check > 0), `unitCost numeric(14,6) null`, `reason: "purchase" | "consumption" | "production" | "sale" | "consignment_out" | "consignment_return" | "adjustment_in" | "adjustment_out" | "loss" | "transfer"`, `refType text null`, `refId uuid null`, `note text null`, `createdBy` (user id), `createdAt`. Checks: exatamente um de material/product/spool conforme `itemType`; `productId` ⇒ `lotId` não nulo; pelo menos um de from/to.
  - Índices: `stock_movement(materialId, …)`, `(lotId, …)`, `(spoolId, …)`, `(toLocationId)`, `(fromLocationId)`; `product_lot(productId, producedAt)`.

- [ ] **Step 1: Testes falhando**

```ts
test("seed creates warehouse and ready stock once", async () => {
  await seedLocations(); await seedLocations();
  expect(await countLocations()).toBe(2);
});
test("duplicate material sku rejected", async () => {
  await insertMaterial({ sku: "PLA-BR" }); await expect(insertMaterial({ sku: "PLA-BR" })).rejects.toThrow();
});
test("filament requires grams unit and spoolNetGrams", async () => {
  await expect(insertMaterial({ kind: "filament", unit: "un" })).rejects.toThrow();
});
test("movement with zero quantity rejected", async () => {
  await expect(insertMovement({ quantity: "0" })).rejects.toThrow();
});
test("product movement without lot rejected", async () => {
  await expect(insertMovement({ itemType: "product", productId, lotId: null })).rejects.toThrow();
});
```

- [ ] **Step 2: Rodar e ver falhar. Step 3: Escrever schema + migração + seed. Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `feat(inventory): catalog and stock ledger schema`

---

### Task 2: Livro de movimentações (saldo, sem negativo, com lock)

**Files:**
- Create: `src/modules/inventory/ledger.ts`, `src/modules/inventory/errors.ts`, `src/lib/decimal.ts`
- Test: `tests/integration/ledger.test.ts`

**Interfaces:**
- Consumes: schema (Task 1), `db`.
- Produces:
  - `type ItemRef = { type: "material"; materialId: string } | { type: "product"; productId: string; lotId: string } | { type: "spool"; spoolId: string }`
  - `recordMovement(tx: Tx, m: { item: ItemRef; from?: string; to?: string; quantity: Decimal.Value; reason: MovementReason; unitCost?: Decimal.Value; ref?: { type: string; id: string }; note?: string; userId: string }): Promise<{ id: string }>` — se houver `from`, trava (`SELECT … FOR UPDATE` na linha do material/lote/rolo) e confere saldo no local de origem; insuficiente → `InsufficientStockError` (`message` em pt-BR: "Estoque insuficiente: disponível {x} {unidade}, solicitado {y}").
  - `getBalance(item: ItemRef, locationId: string): Promise<Decimal>`; `getBalancesByLocation(locationId: string): Promise<Array<{ item: ItemRef; name: string; quantity: Decimal; unit: string }>>`
  - `withTx<T>(fn: (tx: Tx) => Promise<T>): Promise<T>` (transação `read committed` + locks).
  - `toCents(value: Decimal.Value): number` (half-up) em `src/lib/decimal.ts`.

- [ ] **Step 1: Testes falhando**

```ts
test("balance is sum of in minus out at a location", async () => { /* purchase 1000 g, consumption 12.37 g → 987.63 */ 
  expect((await getBalance(mat, WH)).toString()).toBe("987.63");
});
test("out beyond balance throws and writes nothing", async () => {
  await expect(withTx(tx => recordMovement(tx, { item: mat, from: WH, quantity: "2000", reason: "consumption", userId }))).rejects.toBeInstanceOf(InsufficientStockError);
  expect(await countMovements()).toBe(1);
});
test("two concurrent outs cannot overdraw", async () => { // saldo 100, duas saídas de 70 em paralelo
  const r = await Promise.allSettled([out(70), out(70)]);
  expect(r.filter(x => x.status === "fulfilled")).toHaveLength(1);
  expect((await getBalance(mat, WH)).toString()).toBe("30");
});
test("decimal math is exact", () => {
  expect(toCents(new Decimal("12.37").mul("0.089"))).toBe(110); // 1.10093 BRL → 110 centavos
});
test("transfer moves balance between locations", async () => { /* WH -100 / READY +100 */ });
```

- [ ] **Step 2: Rodar e ver falhar. Step 3: Implementar. Step 4: Rodar e ver passar.**
- [ ] **Step 5: Commit** `feat(inventory): immutable ledger with locking and no negative stock`

---

### Task 3: Lotes de produto e alocação FIFO

**Files:**
- Create: `src/modules/inventory/lots.ts`
- Test: `tests/integration/lots.test.ts`

**Interfaces:**
- Consumes: `recordMovement`, `withTx` (Task 2).
- Produces:
  - `createLot(tx, input: { productId: string; quantity: Decimal.Value; unitCost: Decimal.Value; source: "production" | "migration" | "manual"; plateId?: string; machineId?: string; producedAt?: Date; toLocationId: string; userId: string }): Promise<{ lotId: string }>` — cria o lote e o movimento `production` (ou `adjustment_in` para manual/migration) para `toLocationId`.
  - `allocateFifo(tx, productId: string, locationId: string, quantity: Decimal.Value): Promise<Array<{ lotId: string; quantity: Decimal }>>` — lotes com saldo no local, ordenados por `producedAt` e depois `id`; trava os lotes; insuficiente → `InsufficientStockError`.
  - `moveProduct(tx, input: { productId: string; from: string; to?: string; quantity: Decimal.Value; reason: MovementReason; ref?: {type: string; id: string}; userId: string }): Promise<Array<{ lotId: string; quantity: Decimal }>>` — aloca FIFO e grava um movimento por lote; retorna a alocação (o P07 usa para creditar a máquina de cada lote).
  - `getProductBalance(productId, locationId): Promise<Decimal>`.

- [ ] **Step 1: Testes falhando**

```ts
test("sale takes oldest lot first and spills into next", async () => {
  // lote A (01/12, máquina M1) 3 un; lote B (02/12, máquina M2) 5 un, ambos em Pronta-entrega
  const alloc = await withTx(tx => moveProduct(tx, { productId, from: READY, quantity: 4, reason: "sale", userId }));
  expect(alloc.map(a => [a.lotId, a.quantity.toString()])).toEqual([[lotA, "3"], [lotB, "1"]]);
});
test("FIFO is per location", async () => { /* lote antigo em consignação não é usado numa venda de Pronta-entrega */ });
test("insufficient total rejects whole sale", async () => { /* 9 > 8 → erro, nenhum movimento novo */ });
test("same producedAt is ordered deterministically by id", async () => {});
```

- [ ] **Step 2–4: falhar → implementar → passar. Step 5: Commit** `feat(inventory): product lots with FIFO allocation`

---

### Task 4: Insumos, compras e estoque baixo

**Files:**
- Create: `src/modules/catalog/materials.ts`, `src/modules/catalog/products.ts`, `src/modules/catalog/validation.ts` (schemas Zod compartilhados com os formulários)
- Test: `tests/integration/materials.test.ts`

**Interfaces:**
- Consumes: `recordMovement`, `withTx`, `toCents`.
- Produces:
  - `createMaterial(input: MaterialInput): Promise<{ id: string }>`, `updateMaterial(id, input)`, `deactivateMaterial(id)`; `createProduct(input: ProductInput)`, `updateProduct`, `deactivateProduct`. Código repetido → `DuplicateCodeError` ("Já existe um item com este código").
  - `registerPurchase(input: { materialId: string; quantity: Decimal.Value; totalCents: number; locationId?: string; supplier?: string; userId: string }): Promise<void>` — movimento `purchase` (padrão: depósito) e **custo médio ponderado**: `novoMédio = (saldoAtual × médioAtual + totalCents/100) / (saldoAtual + quantidade)`. **Filamento não usa esta função** (o custo vive em cada rolo, Task 5) → erro se `kind = 'filament'`.
  - `listLowStock(): Promise<Array<{ materialId: string; name: string; quantity: Decimal; minQuantity: Decimal; unit: string }>>` — material ativo com `minQuantity` e saldo total (soma dos locais, ou gramas restantes dos rolos não vazios, no caso de filamento) ≤ mínimo.

- [ ] **Step 1: Testes falhando**

```ts
test("weighted average cost after two purchases", async () => {
  await registerPurchase({ materialId: box, quantity: 100, totalCents: 5000, userId }); // R$0,50/un
  await registerPurchase({ materialId: box, quantity: 50, totalCents: 4000, userId });  // R$0,80/un
  expect((await getMaterial(box)).avgUnitCost).toBe("0.600000");
});
test("filament purchase must go through spools", async () => {
  await expect(registerPurchase({ materialId: pla, quantity: 1000, totalCents: 9000, userId })).rejects.toThrow(/rolo/);
});
test("low stock lists box below minimum and filament by remaining spool grams", async () => {});
test("duplicate sku gives friendly error", async () => {
  await expect(createMaterial({ ...box, sku: "CX-P" })).rejects.toThrow("Já existe um item com este código");
});
```

- [ ] **Step 2–4: falhar → implementar → passar. Step 5: Commit** `feat(catalog): materials, products, purchases with weighted average cost`

---

### Task 5: Rolos de filamento

**Files:**
- Create: `src/modules/inventory/spools.ts`
- Test: `tests/integration/spools.test.ts`

**Interfaces:**
- Consumes: `recordMovement`, `withTx`, `material` (filamento).
- Produces:
  - `createSpools(input: { materialId: string; count: number; costCentsEach: number; locationId?: string; userId: string }): Promise<Array<{ id: string; code: string }>>` — códigos sequenciais `R-0001`, `R-0002`… a partir de uma `sequence` do Postgres (sem colisão concorrente); `initialGrams = remainingGrams = material.spoolNetGrams`; status `sealed`; movimento `purchase` com `item: spool`.
  - `consumeFromSpool(tx, input: { spoolId: string; grams: Decimal.Value; ref?: {type: string; id: string}; userId: string }): Promise<{ remainingGrams: Decimal; costCents: number }>` — trava o rolo; insuficiente → `InsufficientStockError`; custo = `grams × costCents / initialGrams`; `status` vira `open` se estava `sealed`, `empty` se chegou a 0. (O P04 chama isto ao concluir mesa.)
  - `setRemainingByWeighing(input: { spoolId: string; grossGrams: Decimal.Value; userId: string }): Promise<{ remainingGrams: Decimal; adjustment: Decimal }>` — restante = `bruto − material.emptySpoolGrams` (mínimo 0); diferença grava `adjustment_in`/`adjustment_out`.
  - `setSpoolStatus(spoolId, status: "discarded" | "open")`, `getSpoolByCode(code)`, `listSpools(filter?: { materialId?: string; status?: SpoolStatus[] })`.
  - A movimentação para `loaded`/`machine_slot` fica para o P03/P09.

- [ ] **Step 1: Testes falhando**

```ts
test("creates sequential codes", async () => {
  expect((await createSpools({ materialId: pla, count: 2, costCentsEach: 8990, userId })).map(s => s.code)).toEqual(["R-0001", "R-0002"]);
});
test("parallel creation never collides", async () => {
  const r = (await Promise.all([1,2,3,4].map(() => createSpools({ materialId: pla, count: 3, costCentsEach: 8990, userId })))).flat();
  expect(new Set(r.map(s => s.code)).size).toBe(12);
});
test("consumption cost is proportional", async () => { // 1000 g por R$89,90; 55,5 g
  expect((await consume(spool, "55.5")).costCents).toBe(499); // 4.98945 → 499
});
test("consuming more than remaining fails and keeps grams", async () => {});
test("reaching zero marks spool empty", async () => {});
test("weighing 412 g gross with 180 g empty spool sets 232 g", async () => {});
```

- [ ] **Step 2–4: falhar → implementar → passar. Step 5: Commit** `feat(inventory): filament spools with proportional cost and weighing`

---

### Task 6: Telas de admin (catálogo, insumos, rolos, estoque, movimentações)

**Files:**
- Create (rotas App Router, todas chamando a checagem de área de admin, e server actions também):
  - `src/app/admin/produtos/{page.tsx,novo/page.tsx,[id]/page.tsx}`
  - `src/app/admin/insumos/{page.tsx,novo/page.tsx,[id]/page.tsx}` (abas por `kind`; compra e mínimo no detalhe)
  - `src/app/admin/rolos/{page.tsx,novo/page.tsx,[id]/page.tsx}` (pesar, descartar, histórico)
  - `src/app/admin/estoque/page.tsx` (saldos por local + alerta de estoque baixo)
  - `src/app/admin/estoque/movimentacoes/page.tsx` (livro filtrável, paginado)
  - `src/modules/catalog/actions.ts`, `src/modules/inventory/actions.ts`
- Modify: `navItemsFor("admin")` → acrescentar `Produtos`, `Insumos`, `Rolos`, `Estoque`.
- Test: `tests/integration/inventory-actions.test.ts`, `e2e/inventory.spec.ts`

**Interfaces:**
- Consumes: Tasks 1–5.
- Produces: rotas acima; actions retornam `{ ok: true } | { ok: false; error: string }` com mensagens em pt-BR dos erros de domínio.

- [ ] **Step 1: Testes falhando**

```ts
// integration: actions chamadas com sessão de expositor
test("non-admin cannot call inventory actions", async () => {
  const r = await asUser("expositor", () => registerPurchaseAction(form));
  expect(r).toEqual({ ok: false, error: "Acesso negado" });
  expect(await countMovements()).toBe(0);
});
```
```ts
// e2e/inventory.spec.ts (admin)
test("create PLA filament, add 2 spools, see 2000 g in stock", async ({ page }) => {});
test("deactivate material with history keeps it in movement list", async ({ page }) => {});
test("consuming beyond balance shows pt-BR error and nothing changes", async ({ page }) => {});
test("pages are usable at 390px width (iPhone)", async ({ page }) => { /* sem scroll horizontal */ });
```

- [ ] **Step 2: Rodar e ver falhar. Step 3: Implementar** com shadcn (Form + Zod de `validation.ts`, Table que vira lista de cards abaixo de 640 px). "Excluir" não existe: botão "Desativar". Formulário de filamento pede: tipo, cor (nome + seletor hex), marca, gramas líquidas do rolo (padrão 1000), peso do carretel vazio, mínimo em gramas.
- [ ] **Step 4: Rodar** `pnpm vitest run && pnpm playwright test` → PASS.
- [ ] **Step 5: Commit** `feat(admin): catalog, materials, spools and stock screens`

---

### Task 7: Etiqueta de rolo com QR

**Files:**
- Create: `src/app/admin/rolos/[id]/etiqueta/page.tsx`, `src/modules/inventory/label.ts`
- Test: `tests/unit/label.test.ts`, `e2e/spool-label.spec.ts`

**Interfaces:**
- Consumes: `getSpoolByCode`, `env.BETTER_AUTH_URL`.
- Produces: `spoolLabelData(spool, material): { code: string; title: string; subtitle: string; url: string }` — `url = ${BETTER_AUTH_URL}/admin/rolos/${id}` (o mesmo link irá na tag NFC no P09); página de impressão **50 × 30 mm** (`@page { size: 50mm 30mm; margin: 0 }`) com QR, código grande (`R-0001`), `PLA · Branco · Marca`, faixa com a cor do filamento; botão "Imprimir"; opção de imprimir vários rolos de uma vez em `/admin/rolos/etiquetas?ids=…`.

- [ ] **Step 1: Teste falhando:** `spoolLabelData(...)` com URL base `https://fenix.tail1.ts.net` → `url === "https://fenix.tail1.ts.net/admin/rolos/<id>"` e `subtitle === "PLA · Branco · Voolt3D"`.
- [ ] **Step 2–4: falhar → implementar → passar** (e2e: página de etiqueta renderiza um `<svg>` de QR e o código).
- [ ] **Step 5: Commit** `feat(inventory): printable spool labels with QR`

---

## Fecho do plano

- [ ] `pnpm vitest run && pnpm playwright test` verdes; revisão final do branch (superpowers:requesting-code-review); PR `p02-catalogo-estoque`.
- [ ] No relatório final: nomes reais das funções/arquivos exportados (o P03 e o P04 vão consumi-los), decisões tomadas e melhorias adiadas, no mesmo formato do relatório do P01.
