# CEDIMED Estoque — Arquitetura

Documento de referência da arquitetura. Atualize-o sempre que uma decisão estrutural mudar.

## 1. Análise do projeto existente (16/09/2026)

O diretório `CEDIMED` estava **vazio**: não havia código, banco de dados, autenticação,
componentes ou padrões pré-existentes. Não houve nada a reutilizar nem risco de
sobrescrever dados. O projeto foi iniciado do zero.

## 2. Tecnologias

| Camada | Escolha | Motivo |
| --- | --- | --- |
| Framework | Next.js 16 (App Router) + React 19 | Server Components e Server Actions: sem API separada para manter nesta fase |
| Linguagem | TypeScript estrito | Tipagem de ponta a ponta (schema → consultas → UI) |
| Banco | Postgres do Supabase (driver `pg`) | Banco gerenciado, com backup; a Vercel não guarda arquivo entre uma requisição e outra |
| ORM | Drizzle ORM + drizzle-kit | Schema tipado, migrações SQL versionadas e legíveis |
| Banco nos testes | PGlite (`@electric-sql/pglite`) | É o próprio Postgres rodando dentro do processo: o teste exercita o mesmo SQL da produção, sem precisar de servidor |
| Validação | Zod 4 | Mesmas regras no servidor e nos formulários |
| Sessão | JWT assinado (jose) em cookie httpOnly + senha com bcrypt | Simples para 1 usuário, sem prender a um provedor |
| UI | Tailwind CSS 4 com tokens próprios | Identidade visual própria, sem kit genérico |
| Testes | Vitest | Regras de domínio (código de posição, validade, permissões) |

## 3. Estrutura de pastas

```
drizzle/                  migrações SQL geradas (versionadas, nunca editar à mão)
docs/                     documentação
src/
  app/
    login/                tela de entrada
    (app)/                área autenticada (layout com navegação)
      page.tsx            dashboard
      mapa/               mapa do estoque
  components/
    ui/                   primitivos reutilizáveis (botão, campo, selo…)
    shell/                navegação e cabeçalho
    map/                  componentes do mapa
  config/
    warehouse-layout.ts   ESTRUTURA FÍSICA configurável (corredores/andares/posições)
    inventory.ts          regras de negócio parametrizáveis (validade, estoque baixo)
  db/
    schema.ts             todas as tabelas
    client.ts             conexão
    migrate.ts            aplica migrações pendentes (nunca reseta)
    seed.ts               provisiona estrutura + usuário OWNER (idempotente)
  modules/                regras de negócio por domínio
    auth/                 sessão, senha, permissões, DAL
    warehouse/            código de posição, provisionamento, consultas do mapa
    inventory/            validade, status de estoque
    dashboard/            indicadores
  proxy.ts                redirecionamento otimista para /login
```

Regra: páginas e componentes **não** acessam o banco diretamente — chamam funções de
`src/modules/*`. Todo acesso passa pela DAL de autenticação (`requirePermission`).

## 4. Modelo de dados

```
warehouses (ESTOQUE)
  └─ corridors (CORREDOR)          unique(warehouse_id, number)
       └─ levels (ANDAR)           unique(corridor_id, number)
            └─ positions (POSIÇÃO) unique(level_id, number), code único global
                 └─ stock_items ──► batches (LOTE) ──► medications (MEDICAMENTO)
                                    unique(batch_id, position_id)

stock_movements  (livro-razão append-only: ENTRY / EXIT / TRANSFER / ADJUSTMENT)
users            (role: OWNER / ADMIN / MANAGER / EMPLOYEE)
```

### Melhorias em relação ao modelo conceitual proposto

1. **`STOCK` foi dividido em dois conceitos.** "Stock" era ambíguo (o armazém físico ou a
   quantidade guardada?). Ficou:
   - `warehouses` — o estoque físico (raiz da hierarquia). Tem `type`
     (`GENERAL`, `REFRIGERATED`, `CONTROLLED`) e `code_prefix`, preparando áreas
     refrigeradas/controladas sem nova tabela.
   - `stock_items` — *quanto de qual lote está em qual posição*.
2. **`MEDICATION` não guarda quantidade, lote nem posição.** É o cadastro-mestre (catálogo).
   Lote e validade ficam em `batches`; quantidade e localização em `stock_items`. Assim um
   mesmo medicamento pode ter vários lotes, e um lote pode estar dividido em várias posições,
   sem duplicar o cadastro do medicamento.
3. **Mover não duplica.** Alterar a localização é atualizar `stock_items.position_id`
   (ou somar no item existente se o mesmo lote já estiver no destino) e registrar um
   `TRANSFER` em `stock_movements`.
4. **Status separado de alerta.** `stock_items.status` é decisão humana (`AVAILABLE`,
   `QUARANTINE`, `BLOCKED`). "Vencido" e "próximo da validade" são **calculados** a partir de
   `batches.expiry_date` e nunca ficam desatualizados.
5. **Código da posição é gerado, não digitado.** `positions.code` é montado por uma única
   função (`buildPositionCode`) a partir de corredor/andar/posição e salvo com índice único
   para busca, etiquetas e QR Code futuros.
6. **Estrutura física configurável e não destrutiva.** A quantidade de corredores, andares e
   posições vive em `src/modules/warehouse/warehouse-layout.ts`. O provisionamento só **cria o que falta**;
   nunca apaga posições (que podem conter estoque).
7. **Papéis atuais:** OWNER e ADMIN (tudo), MANAGER (estoque + relatórios + aprovação),
   SUPERVISOR (opera o estoque — cadastra, dá saída, exclui — e aprova liberações),
   EMPLOYEE (consulta, saída e pedido de liberação). **Movimentações é visível a todos**: a
   rastreabilidade existe para a equipe inteira ver.
8. **Permissões por capacidade, não por papel.** O código verifica `can(role, 'stock:write')`,
   nunca `role === 'OWNER'`. Adicionar GERENTE/FUNCIONÁRIO é editar um mapa em
   `modules/auth/permissions.ts`.

### Saída (separação) de estoque

- **Nada sai do estoque sem pedido** (novembro/2026). O antigo botão "Saída" virou **Separar**, em
  todo o sistema: no mapa, na lista de medicamentos e na Pesquisa (`WithdrawStockButton
  aparencia="botao"`, ao lado de "Ver no mapa"). Permissão `stock:move` ("Montar e separar
  pedidos"). Lote retido, ou quem não tem `stock:move`, vê só "Ver no mapa".
- A janela continua mostrando todas as posições e o saldo; para confirmar, escolhe-se **um pedido
  aberto** (`orderId` é obrigatório no schema e no servidor). Fora da tela do pedido, a lista vem
  de `/api/pedidos/para-separar`: primeiro os pedidos que já pedem o remédio, com quanto falta.
- Separar para um pedido que **ainda não tem o remédio** o coloca no pedido com a quantidade
  separada — desde que não use caixa já reservada a outro pedido aberto (mesma trava
  `pedido-med:<id>` de `adicionarItem`). Se não há disponível, a separação é recusada.
- **Lote vencido nunca vai para cliente**: não aparece na janela e o servidor recusa. (Um tipo de
  pedido "Descarte" para vencidos chegou a ser feito e foi retirado antes de ir para produção, a
  pedido do usuário: o vencido sai pelo Excluir.)
- A tela lista **todas as posições que têm o medicamento** (lote, validade e saldo) e o usuário
  escolhe manualmente de qual retirar — o sistema nunca decide sozinho. É possível retirar de
  várias posições na mesma operação; cada posição é baixada individualmente.
- A baixa é um `UPDATE ... WHERE quantidade >= retirada` por posição, tudo em uma transação:
  duas saídas simultâneas nunca deixam o estoque negativo (a segunda é recusada com o saldo real)
  e, se uma posição falhar, nenhuma outra é alterada. O `CHECK` da tabela é a segunda barreira.
- Cada posição gera um `stock_movements` do tipo **EXIT** com quantidade, `quantity_before`,
  `quantity_after`, posição de origem, usuário, data e observação.
- **Só lote `AVAILABLE` sai.** Quarentena e bloqueado são recusados pelo servidor
  (`UnavailableStockError`) e nem recebem campo de quantidade na tela; se nada estiver liberado,
  o diálogo mostra o aviso no lugar do formulário. Basta uma posição retida para cancelar a
  operação inteira.
- Produto que fica sem estoque em nenhuma posição é desativado (`deactivateMedicationIfEmpty`,
  compartilhado com a exclusão) e reativado na próxima entrada.

### Pedidos e clientes (novembro/2026)

- Tabelas `customers`, `orders`, `order_items`, `order_events` (migração `0012_pedidos`, com RLS
  ligado nas quatro). Pedido nunca é apagado; número sequencial sob `pg_advisory_xact_lock`.
- Cliente é reaproveitado pelo CPF/CNPJ ou, sem documento, pelo nome sem acento e sem caixa. No
  Novo pedido, o campo Cliente só sugere nomes depois que a pessoa começa a digitar.
- **Reserva:** o que um pedido aberto ainda espera não pode ser prometido a outro
  (`disponibilidadeParaPedido` = liberadas dentro da validade − reservadas por outros abertos).
- **Cancelar** existe em todo pedido aberto, mesmo depois de separar: cada EXIT do pedido volta ao
  mesmo lote e posição (recriando o `stock_items` se ele sumiu e reativando o medicamento) e vira
  uma movimentação **RETURN** ("Devolução", com "+" em Movimentações). Pedido concluído não se
  cancela. O que veio de pedido cancelado não conta como "Recebeu" do cliente.
- Ao **colocar item**, o campo de medicamento (`MedicationCombobox paraPedido`) mostra o produto
  sem nada liberado com o motivo (Retido, Vencido, Sem estoque) e não deixa escolhê-lo — não some,
  para ninguém achar que o produto não existe. As sugestões trazem liberadas/retidas/vencidas.
- **PDF do pedido** (`/pedidos/[id]/pdf`, gerado no servidor com jsPDF, `inline`): itens,
  separação lote por lote e espaço para "Entregue por / Recebido por". Exige `stock:read`.
  Pedido cancelado não tem PDF (nem botão). A tela do pedido não repete as separações num quadro
  próprio: elas estão no Histórico, com lote, validade e posição.
- **Clientes** (`/pedidos/clientes`): em ordem alfabética, agrupados pela letra inicial
  (`Intl.Collator` pt-BR), com abertos/concluídos/cancelados e a situação do último pedido. A
  busca aceita o número do lote — responde "quem recebeu este lote?" num recolhimento.

### Setor da posição (etiqueta)

- `positions.sector` é um texto livre escrito pela equipe (ex.: "Analgésicos"), como a etiqueta
  colada na prateleira. Nunca é automático: quem sabe o que está guardado é o pessoal do estoque.
- Aparece como faixa no topo do bloco na visão do corredor, abaixo do código na visão do andar e
  no cabeçalho do detalhe da posição. **A cor do bloco continua sendo a validade** — o setor é texto.
- Edição: botão "Nomear setores" no cabeçalho de cada andar (permissão `stock:write`), que grava
  as posições daquele andar de uma vez; campo vazio remove a etiqueta.
- No cadastro, escolher a posição mostra "Esta posição é a de ANALGÉSICOS" (ou avisa que ainda não
  tem setor), a lista de posições traz "P01 — Analgésicos" e os atalhos "Guardar no mesmo lugar"
  mostram o setor abaixo do código.

### Celular

Listas com muitas colunas (medicamentos, movimentações, lotes da posição e posições da saída)
têm duas versões no mesmo componente: **cartões** até `md` (`md:hidden`) e a **tabela** de `md`
para cima (`hidden md:block`). O celular nunca rola para o lado. No painel, o celular mostra um
corredor por linha também (dois lado a lado viravam tracinhos); do tablet para cima, a versão compacta.

Os operadores usam mais o celular do que o computador, e o celular tem o que é só dele:

- **App instalável.** `app/manifest.ts`, os ícones em `public/icones/` e `app/apple-icon.png`
  fazem o celular instalar o sistema como app ("Instalar app" no Android, "Adicionar à Tela de
  Início" no iPhone): abre em tela cheia, sem barra de endereço. O proxy deixa o manifest e os
  ícones passarem sem login — o celular os busca antes de alguém entrar. Segurar o ícone no
  Android mostra atalhos para Pesquisar, Mapa e Lotes retidos.
- **Barra de baixo** (`components/shell/barra-inferior.tsx`): Pesquisar, Mapa, Retidos e Menu
  ao alcance do polegar, só abaixo de `lg`. O Menu dela abre o mesmo menu do topo (evento
  `ALTERNAR_MENU`), não um segundo. A altura dela mora em `--altura-barra-inferior`
  (globals.css), que o pé do conteúdo e o aviso de versão nova também leem — mude lá.
- **Busca à vista** no topo do Painel; no computador ela continua no menu.
- **Quem está logado, no topo** — entre a marca e o Menu, o nome de tratamento (o de Meu
  perfil). O celular passa de mão em mão no galpão, e dar saída na conta de outra pessoa põe o
  nome errado na movimentação. Até duas linhas; abaixo de 360px o botão do topo vira só ☰ para
  o nome não quebrar no meio da palavra.
- **Borda do aparelho.** `viewportFit: "cover"` (app/layout.tsx) é o que faz o
  `env(safe-area-inset-*)` valer — sem ele a barra ficaria sob o traço do gesto do iPhone.
- **Toque e leitura.** Botões com 44px no celular (`h-11 lg:h-…`), etiquetas-link pequenas com
  área de toque estendida (`ALVO_DE_TOQUE`), letra miúda de 13px pelo token `--text-xs`. Saída,
  Situação e Excluir de cada lote têm 44px de altura no celular (`min-h-11 lg:min-h-0`).
- **Sem zoom ao digitar.** Abaixo de `lg`, todo campo de digitar tem letra de 16px no mínimo (regra
  fora de camada no fim de `globals.css`): o Safari do iPhone amplia a página ao tocar num campo
  menor e não desfaz. Não use `maximum-scale` no viewport para isso — tira o zoom de quem precisa.
- **Cadastro de entrada** (`register-form.tsx`): voltou com erro, a tela vai até o primeiro campo
  errado e o foca — quem salvou está no pé de um formulário comprido. Salvar ocupa a linha toda.
- **Janelas de ação viram gaveta** (`components/ui/janela.ts`): abaixo de `sm` sobem do pé da
  tela, largura toda, botão de confirmar perto do polegar; de `sm` para cima, o cartão no centro.
  Toda janela nova de ação usa `janela(...)`. Os avisos (boas-vindas, recado, corredor removido)
  ficam no centro de propósito.
- **Sem internet** (`components/shell/sem-internet.tsx`, no layout raiz): faixa no topo quando o
  aparelho perde a rede; todo envio de formulário e todo link são barrados antes de sair (escuta
  na captura, na janela, antes do React), e quem tenta vê "Não foi salvo" e sente o celular vibrar.
  A faixa é um popover para ficar **acima das janelas abertas** — `z-index` nenhum passa por cima
  de um `<dialog>` modal. `navigator.onLine` não pega sinal fraco; para esse caso, a tela de erro
  (`app/(app)/error.tsx`) manda conferir antes de repetir, para não registrar duas vezes.
- **Confirmação de "salvo"** (`components/shell/salvo.ts` + `aviso-salvo.tsx`, no layout do app).
  Ação cuja janela fecha sozinha (excluir registro, criar corredor, setores, nome do perfil, ações
  da T.I.) chama `avisarQueSalvou(texto)`: faixa verde no pé, acima da barra de atalhos, e vibração
  curta (40ms; a de erro é 200ms). Ação que já escreve o sucesso na janela (saída, situação do lote,
  liberação, acessos) chama só `vibrarQueSalvou()`. O cadastro de entrada redireciona para
  `/mapa?posicao=…&registrado=…`, e o mapa já confirma por escrito e destaca o lote; ali só vibra. Toda ação nova que fecha a janela no sucesso
  deve chamar `avisarQueSalvou`.
- **Atualizar a tela** (`Atualizar`, em `components/shell/mobile-menu.tsx`): primeiro item do menu
  do celular. Instalado como app, o iPhone não tem recarregar nem puxar-para-atualizar. Usa
  `router.refresh()` — os dados vêm de novo e o que está digitado fica; ao terminar, o menu fecha e
  a faixa diz "Tela atualizada.".

### Situação do lote e liberação com aprovação

- `/lotes-retidos` (permissão `stock:read`, ou seja, **todos**) lista os lotes em quarentena ou
  bloqueados com medicamento, lote, posição, validade, situação e quem pediu a liberação, além dos
  totais de unidades paradas. O menu mostra a contagem como aviso; o painel só traz o número, para
  não poluir. Os selos usam âmbar (quarentena) e vermelho (bloqueado).

- Mudar a situação exige **motivo escrito** e gera uma movimentação do tipo **STATUS**
  ("Em quarentena → Disponível: <motivo>"), com autor e data — aparece em Movimentações.
- **Reter** (quarentena/bloqueio): qualquer um com `status:request` faz na hora.
- **Liberar**: só `status:approve` (gerente, administrador, proprietário). Quem não tem a permissão
  abre um **pedido** (`release_requests`), que fica pendente até a decisão; o lote continua retido
  e sem poder sair.
- `/liberacoes` lista os pedidos aguardando (mais antigos primeiro) e os já decididos. O menu mostra
  a contagem de pendentes como aviso para quem aprova.
- Um pedido por lote de cada vez; mudar a situação por fora cancela o pedido pendente.

### Tela de movimentações

- `/movimentacoes` (permissão `reports:read`) lista o livro-razão com data/hora, medicamento, tipo,
  quantidade, lote, validade, posição, saldo antes/depois e usuário.
- Filtros em formulário GET (ficam na URL): medicamento, período, usuário e tipo, combináveis,
  com **Filtrar** e **Limpar filtros**. Paginação de 25 por página preserva os filtros.
- Movimentações antigas sem saldo registrado aparecem com "—" em vez de quebrar a consulta.
- Índices `(type, created_at)` e `(user_id)` apoiam os filtros.

### Produto único e código automático

- O código do produto é **gerado no primeiro cadastro** (`MED-01`, `MED-02`…; prefixo e dígitos em
  `INVENTORY_RULES.medicationCode`). O usuário nunca digita o código.
- `medications.search_name` guarda o nome sem acento, caixa e espaços extras. Uma nova entrada com nome
  equivalente reaproveita o produto existente — **vale o primeiro cadastrado**.
- No cadastro, o campo de nome sugere produtos já cadastrados (`GET /api/medicamentos/sugestoes`),
  mostrando código, estoque, onde está guardado e lotes conhecidos (que completam a validade).
- Duplicatas antigas: `npm run db:merge-duplicates` mostra o plano; `-- --aplicar` junta cada duplicata
  ao primeiro cadastro, movendo lotes e histórico (faça backup antes).

### Níveis de atenção da validade

Calculados a partir de `batches.expiry_date` (nunca gravados), com limites em
`src/modules/inventory/inventory-rules.ts` → `expiryLevels`:

| Nível | Dias até vencer | Cor |
| --- | --- | --- |
| Atenção | 61 a 120 | amarelo |
| Alerta | 31 a 60 | laranja |
| Crítico | 0 a 30 | vermelho |
| Vencido | validade anterior a hoje | vinho |

Regra em `modules/inventory/expiry.ts`; cores em `components/inventory/expiry-style.ts`.
No mapa, a posição assume o nível do lote mais próximo de vencer.

## 5. Mapa e navegação

Estado do mapa na **URL** (`/mapa?corredor=3&andar=2&posicao=C3-A2-P07`). Isso permite:
voltar/avançar do navegador entre níveis, compartilhar link e o botão "Ver no mapa"
(que é apenas um link para essa URL, com a posição destacada).

```
Mapa geral (4 corredores em elevação de estante)
  → corredor (zoom: 3 andares em escala ampliada)
    → andar (zoom: grade de posições com ocupação)
      → posição (painel lateral: localização + medicamentos em ordem alfabética)
```

## 6. Fases

| Fase | Escopo | Status |
| --- | --- | --- |
| 1 | Arquitetura, banco, autenticação OWNER, dashboard, mapa geral | Concluída (16/09/2026) |
| 2 | Gestão de corredores/andares/posições (visualização e ajuste da estrutura) | Pendente (estrutura já provisionada via config) |
| 3 | Cadastro de medicamento + lote + validade + quantidade + localização | Concluída (16/09/2026) |
| 4 | Zoom corredor → andar → posição e detalhamento | Concluída (16/09/2026) |
| 5 | Pesquisa global + "Ver no mapa" | Concluída (16/09/2026) |
| 6 | Validações, UX, responsividade, testes | — |

## 6b. Tema claro e escuro

A escolha fica num cookie comum (`cedimed_tema`), por aparelho — alguém pode
querer escuro no celular e claro no computador. O **servidor** lê o cookie e
escreve `data-theme` no `<html>`, então a página já nasce na cor certa e nunca
pisca branco antes de escurecer. Sem cookie, o tema é o claro.

Os componentes não sabem que existe tema: só os **valores dos tokens** mudam em
`:root[data-theme="escuro"]`. Por isso quase toda a interface acompanhou sem
precisar de alteração.

Quatro tokens existem justamente para o que **não** pode inverter:

| Token | Para quê |
| --- | --- |
| `rail` / `rail-ink` | O menu lateral, que é escuro nos dois temas |
| `on-ink` | Texto sobre `bg-ink` — o botão principal inverte junto com o fundo |
| `on-signal` | Texto sobre o amarelo, que continua amarelo nos dois temas |
| `on-danger` | Texto sobre o vermelho sólido do botão de excluir |
| `scrim` | Véu atrás dos diálogos, escuro nos dois temas |

**Ao criar um componente, use tokens — nunca `text-white` ou um hex.** Um branco
fixo fica invisível quando o fundo inverte. Os 19 pares de cor do sistema foram
medidos e passam no mínimo de contraste (WCAG AA) nos dois temas; se mexer numa
cor, meça de novo.

## 7. Operação

```bash
npm run db:migrate   # aplica migrações pendentes (seguro, não apaga dados)
npm run db:seed      # cria estrutura física faltante e o usuário OWNER
npm run db:backup    # cópia de segurança à mão, em data/backups
npm run db:ensaio    # prova que a cópia volta, num banco descartável
npm run dev
```

Alterou o schema? `npm run db:generate` gera a nova migração; revise o SQL e rode
`db:migrate`. **Nunca** use `drizzle-kit push` nem apague o banco.

**A migração vem sempre antes do código novo.** Subir uma tela que usa uma tabela
que ainda não existe derruba a página para todo mundo.

## 8. Segurança

| Frente | Como está resolvido |
| --- | --- |
| Autorização | Toda página e toda ação chamam `requirePermission(...)`; o código verifica capacidades, nunca papéis |
| Sessão | JWT assinado (HS256) em cookie httpOnly, `secure` e `sameSite=lax`; a DAL reconfere o usuário e a sessão (`sessions`) no banco a cada requisição, e o Sair encerra a sessão lá |
| Senha | bcrypt com custo 12; ao errar o e-mail, comparamos contra um hash falso para o tempo de resposta não entregar quais contas existem |
| Força bruta | `modules/auth/rate-limit.ts`: 5 erros travam por 15 minutos, contando por e-mail **e** por endereço de origem. O contador fica no banco porque a Vercel roda várias instâncias |
| Injeção de SQL | Drizzle sempre parametriza; não existe SQL montado com texto do usuário |
| Entrada | Zod valida tudo no servidor, mesmo o que o formulário já validou |
| Cabeçalhos | `next.config.ts` (HSTS, nosniff, anti-clickjacking, referrer, permissões) e CSP com nonce por requisição em `src/proxy.ts` |
| API pública do Supabase | Fechada na migração `0002`: RLS ligado em todas as tabelas e permissões dos papéis `anon`/`authenticated` revogadas |
| XSS | O React escapa todo texto na tela, não há `dangerouslySetInnerHTML`, e a CSP com nonce barra script injetado — ver abaixo |

### XSS e CSP: o ataque e a defesa

As duas siglas andam juntas: **XSS** é um ataque, e **CSP** é uma das defesas
contra ele.

**XSS (Cross-Site Scripting)** é quando alguém consegue colocar código
malicioso dentro de uma página do sistema, e esse código roda no navegador de
quem a abre. Um exemplo no CEDIMED: alguém cadastra um medicamento com o nome
`<script>enviar o cookie para fora</script>`. Se o sistema mostrasse esse nome
sem tratar, o código rodaria no navegador de todo mundo que abrisse a lista de
medicamentos — e poderia roubar a sessão, dar saída de estoque em nome de
outra pessoa ou mudar o que aparece na tela.

**CSP (Content Security Policy)** é uma regra que o site envia ao navegador
dizendo de onde é permitido carregar e rodar código. Se um script de fora da
regra aparecer na página, mesmo injetado por um XSS, o navegador se recusa a
rodá-lo.

Contra XSS o sistema tem três camadas, e cada uma segura sozinha:

1. **O React escapa todo texto.** O nome `<script>...` aparece na tela como
   texto e não roda. O código não usa `dangerouslySetInnerHTML`, que é a forma
   de desligar essa proteção — **não use**. Se um dia for preciso mostrar HTML
   vindo do banco, ele tem de passar por um sanitizador antes.
2. **A CSP, em `src/proxy.ts`.** Só roda script do próprio site que traga o
   *nonce*, um código sorteado a cada requisição. Script injetado não tem o
   nonce e é bloqueado. A mesma política impede carregar recursos de outros
   sites (`default-src 'self'`) e embutir o sistema em outra página
   (`frame-ancestors 'none'`).
3. **O cookie de sessão é `httpOnly`.** Mesmo que um script malicioso rodasse,
   ele não conseguiria ler o cookie para levar o login embora.

A única folga é proposital: `style-src` aceita `'unsafe-inline'`, porque o
React escreve estilos direto nos elementos. Isso permite mudar a aparência da
página, não rodar código, e o risco é pequeno.

### A armadilha da API pública do Supabase

O Supabase publica uma API REST na internet e entrega uma chave `anon` que vai
no navegador de qualquer visitante. **Toda tabela criada no schema `public`
nasce com `SELECT, INSERT, UPDATE, DELETE, TRUNCATE` liberados para `anon` e
`authenticated`.** Sem proteção por linha, isso é uma porta dos fundos que
ignora completamente a tela de login: em 19/09/2026 a auditoria confirmou que
era possível ler os hashes das senhas e todo o estoque com um único `curl`.

A migração `0002_fecha_api_publica.sql` liga RLS em todas as tabelas, revoga as
permissões dos papéis públicos e ajusta as permissões padrão para que **tabelas
novas já nasçam fechadas**. O sistema não é afetado porque fala com o banco pelo
papel `postgres`, que ignora RLS.

**Ao criar uma tabela nova, confira depois da migração:**

```sql
select c.relname, c.relrowsecurity from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity;
```

Se a consulta devolver alguma linha, ligue o RLS nela.

## 9. Do SQLite para o Postgres (setembro/2026)

O sistema nasceu em SQLite, que é um arquivo em disco — e a Vercel descarta o
disco a cada requisição. A troca para o Postgres do Supabase exigiu:

- `sqlite-core` → `pg-core`: datas viraram `timestamptz` e os sim/não viraram `boolean`
- busca: `like` do SQLite ignora maiúsculas, o do Postgres não → `ilike`, centralizado em `src/db/sql.ts`
- ordenação: `collate nocase` não existe no Postgres → `lower(...)`
- `group by`: o Postgres exige uma chave por tabela e não aceita ordenar um
  `select distinct` por coluna que não está na lista
- dentro de um `sql` cru o driver não converte `Date`; use a coluna tipada ou texto ISO

Os dados foram copiados por `npm run db:import-sqlite`, que não altera o arquivo
SQLite e se recusa a rodar se o Postgres já tiver dados.

### Por que o driver é o `pg`, e não o `postgres-js`

A primeira versão usava `postgres-js`. Em produção o painel travava e o banco
cancelava até uma busca por chave primária ("canceling statement due to
statement timeout"). O `postgres-js` manda várias consultas simultâneas pela
mesma conexão (*pipelining*); o pooler de transação do Supabase entrega uma
conexão do servidor por transação, então as consultas se atropelam e a conexão
trava. Medido contra o banco real:

| Driver | Cenário | Resultado |
| --- | --- | --- |
| postgres-js | 6 consultas em sequência, 1 conexão | OK |
| postgres-js | 6 consultas simultâneas, 1 conexão | trava |
| postgres-js | pool de 5, 20 simultâneas | trava (pool maior só adia) |
| pg | pool de 5, 60 simultâneas | OK em 655 ms |

O `pg` enfileira: cada conexão carrega uma consulta por vez. **Nunca reduza
`DATABASE_POOL_MAX` para 1** — foi isso que fez o problema aparecer logo no
primeiro acesso.

O certificado do pooler não é assinado por autoridade pública, então a conexão
vai criptografada mas sem conferir o certificado do servidor
(`rejectUnauthorized: false`), que é o arranjo padrão de Supabase com Vercel.

## 10. Cópia de segurança (outubro/2026)

O banco é o sistema. Código perdido se refaz a partir do git; lançamento de
medicamento perdido não se refaz de memória.

### Como funciona

Todo dia, às 6h UTC (3h de Brasília), o agendador da Vercel chama
`GET /api/copia-de-seguranca`. A rota lê o banco inteiro, compacta e guarda o
arquivo no Blob da Vercel, **privado** — a cópia carrega e-mail e hash de senha
de todo mundo, e publicada seria vazamento com outro nome.

O armazenamento fica fora do Supabase de propósito: guardar a cópia no mesmo
lugar que ela existe para socorrer é guardar a chave reserva dentro do carro.

### Por que não há risco de conta

O arquivo tem ~250 KB, ~44 KB compactado. Um ano inteiro ocupa ~16 MB, contra
1 GB incluídos no plano gratuito — 1,6%. E a Vercel, no Hobby, não cobra
excedente: se estourasse, ela bloquearia o Blob até o mês virar. Não existe
caminho para uma fatura inesperada.

### O efeito de lado que vale tanto quanto

O Supabase gratuito suspende projeto com pouca atividade em 7 dias — e o
sistema começa a responder 500. A leitura diária da cópia conta como
atividade, então os 7 dias nunca se completam. A mesma rotina guarda os dados
e mantém o sistema de pé.

### Autorização

A rota não depende de sessão (o agendador não tem cookie) e **não é aberta**:
ela confere `CRON_SECRET` no cabeçalho `Authorization`, com comparação de tempo
constante. O proxy deixa o caminho passar justamente porque a conferência
acontece dentro da rota. Sem o segredo configurado, a rota responde 401 —
falha fechada, nunca aberta.

### Quantas cópias ficam

Toda cópia dos últimos 30 dias, mais uma de cada mês do último ano. A regra
vive em `modules/backup/retencao.ts`, separada do envio, porque apagar a cópia
errada é o tipo de defeito que só aparece quando já não há como voltar atrás.

### A parte que as pessoas esquecem

**Falha silenciosa é pior que não ter backup.** Quem confia numa cópia de três
meses atrás está pior do que quem sabe que não tem nenhuma. Por isso a tela de
Gestão da T.I. mostra a idade da última cópia, em dias, com aviso a partir de
3 dias e alarme a partir de 7 — que é o mesmo prazo em que o banco hiberna.

### Ensaiar a restauração

```bash
npm run db:ensaio          # usa a cópia mais recente de data/backups
npm run db:ensaio -- <arquivo.json|.json.gz>
```

Sobe um Postgres descartável dentro do processo (PGlite), aplica as migrações
do zero, restaura e confere linha por linha. **Não toca no banco de verdade.**

Existe teste de restauração na suíte, mas ele usa dados que inventa. O ensaio
usa o arquivo real — é o que pega uma data que virou texto ou um campo novo
que ninguém pôs em `TABLE_ORDER`.

### Ligar numa conta nova

1. Vercel > Storage > Create > Blob, e **Connect Project** no `cedimed-estoque`
   (isso preenche `BLOB_READ_WRITE_TOKEN` sozinho).
2. Settings > Environment Variables: `CRON_SECRET`, com um valor gerado por
   `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`.
3. Publicar. O cron aparece em Settings > Cron Jobs e pode ser disparado à mão
   para conferir.

## 11. Logins e senhas (outubro/2026)

Tela própria em `/usuarios/logins`, alcançada por um botão no topo da Gestão
da T.I. Responde "quem entra e com qual e-mail" — pergunta diferente da do
livro-razão ao lado, que é "o que mudou e quem mexeu".

### A senha não aparece, porque não existe para aparecer

O banco guarda a marca irreversível da senha (bcrypt), nunca a senha. Não há
de onde lê-la. A coluna "Senha" mostra **quando** a T.I. definiu a
última, lido do livro-razão — não uma coluna nova, que só teria como novidade
a chance de discordar do registro.

O que a T.I. pode é **definir uma senha nova**. Ela aparece **uma vez**, na
resposta da ação, e não é gravada em lugar nenhum — nem no registro, que anota
só que houve troca e se foi sorteada ou escolhida.

### O padrão da casa: `Bruno2026#K7X`

A senha que o sistema cria é `Nome` + `ano` + `#` + três sorteados. A forma
veio da T.I., e a razão dela é o balcão: essa senha é ditada em voz alta ou
escrita num papel para quem esqueceu a sua, e uma senha sorteada do começo ao
fim é segura e impossível de passar adiante sem erro.

O final sorteado não é enfeite, e foi acrescentado ao pedido original
(`Nome+ano+##`, fixo) de propósito. Sem ele o padrão seria inteiro
adivinhável: o nome está nesta mesma tela e em toda movimentação, o ano
qualquer um sabe. Qualquer funcionário entraria como o CEO, e o livro-razão
ao lado pararia de provar quem mexeu — que é a única coisa que ele faz. Pesava
mais quando ninguém trocava a própria senha; hoje a pessoa troca em Meu perfil
(ver "A própria pessoa troca a senha", abaixo), mas a ditada vale até ela trocar.

Três caracteres dão 175.616 combinações. **Pela tela de login isso basta** —
com a trava de 5 tentativas a cada 15 minutos, são ~183 dias de tentativa sem
parar. Dois dariam 3.136, que a mesma trava estica para poucos dias.

### O que este padrão custa, dito sem rodeio

**Com o banco em mãos, o padrão cai.** A trava do login não defende quem já
tem o arquivo: aí se testa offline, contra a marca do bcrypt. E como o
formato é conhecido, não se testa o universo das senhas, só o sorteio do fim.
175.616 tentativas é ~6 horas num núcleo de CPU e **segundos numa placa de
vídeo comum**. Quem levar o banco — ou um arquivo de cópia de segurança do
Blob — sai com a senha de todo mundo.

Com os 12 caracteres sorteados de antes, o mesmo ataque é impossível: são
~10²¹ combinações, e o bcrypt faz a conta não fechar em tempo nenhum.

Então a escolha é essa, e está registrada aqui de propósito: **trocou-se
resistência a vazamento do banco por uma senha que dá para ditar no balcão.**
Enquanto o arquivo de cópia estiver guardado, não muda nada no dia a dia. No
dia em que vazar, muda tudo.

Dois caminhos fecham isso sem perder o balcão: aumentar o sorteio para seis
caracteres (`Bruno2026#K7XM9P` — passa a ser seguro offline, custa três
caracteres a mais para ditar), ou **obrigar a pessoa a trocar a senha no
primeiro acesso**, o que torna a senha ditada descartável. A troca pela
própria pessoa já existe; a obrigação no primeiro acesso, ainda não.

Detalhes que existem pelo balcão, não por estética: o nome vai sem acento e
só com a primeira letra maiúscula (`Conceição` → `Conceicao`), porque cada
acento e cada maiúscula no meio é mais uma coisa para explicar ao ditar; o
sorteio não usa `0 O 1 l I`; e nome curto não vira senha curta — o sorteio
cresce até alcançar o mínimo de `SENHA_MIN` em vez de entregar menos do que a
tela exige de quem digita à mão.

A forma mora em `senha-padrao.ts`, sem nada do Node, porque a tela também
precisa dela para mostrar o começo (`Bruno2026#···`) antes de criar — a senha
só aparece uma vez, e seria tarde para descobrir o formato depois.

### As três portas de cada mudança

1. `requirePermission("audit:read")` — a capacidade da T.I.
2. A **senha de quem está mexendo**, conferida no servidor. É a defesa contra
   o caso mais comum, que não é invasão: o computador do balcão destravado com
   o sistema aberto.
3. `assertCanManageUser` dentro da transação — ninguém mexe no próprio login,
   e só se mexe em quem está abaixo na hierarquia. As mesmas regras do resto
   do acesso, não uma cópia.

A porta nº 2 só vale se for a pessoa quem a abre. O navegador preenchia esse
campo sozinho com a senha guardada — e, por achar que o formulário era de
login, ainda escrevia o e-mail de quem está logado no campo de texto logo
acima, que ora era o motivo (entrava no registro como motivo de verdade, por
passar no mínimo de caracteres), ora era a senha nova da outra pessoa.

Três ajustes fecham isso, e todos foram conferidos no navegador, não
deduzidos: os campos de senha declaram `autocomplete="new-password"` (único
valor que o Chrome respeita como "não preencha"; com `off` ele preenche assim
mesmo), e o motivo virou `textarea`, que a heurística não considera campo de
usuário. Sem um campo de senha de login no formulário, o navegador para de
procurar o usuário salvo nos campos de cima.

### O corte de sessão

`users.sessions_valid_from` guarda a data a partir da qual uma sessão vale. Ao
definir senha nova, o corte avança para agora, e a DAL recusa todo cartão
assinado antes dele (`sessaoVencida`, comparando com o `iat` do JWT).

Sem isso, trocar a senha não tiraria o acesso: a aba que a pessoa deixou
aberta seguiria trabalhando até vencer sozinha, dez horas depois. Cartão sem
`iat` — de antes deste campo existir — é tratado como vencido, que é o lado
seguro.

### O Sair encerra a sessão no banco

Cada login grava uma linha em `sessions`, e o cookie carrega o `id` dela. A
DAL só aceita o cookie se a linha existir, for da mesma conta, não tiver
`revoked_at` e estiver no prazo — na mesma consulta que já buscava o usuário.

O Sair marca `revoked_at`. Antes, ele só apagava o cookie do navegador: quem
tivesse copiado o cookie continuava dentro até ele vencer, dez horas depois.
Agora a cópia morre junto com o original.

É por sessão, e não por conta: sair no computador do balcão não derruba o
celular da mesma pessoa. Derrubar todas continua sendo o corte acima. Cookie
sem `sessionId` — de antes da tabela — é recusado, e cada login apaga as
sessões vencidas de quem está entrando.

Não há regra de ausência: sair da tela não pede a senha de novo, e a sessão
vale as dez horas inteiras ou até o Sair. A regra de cinco minutos fora da
tela chegou a ser publicada e foi retirada por decisão da empresa; a coluna
`sessions.last_seen_at`, que a sustentava, ficou sem uso.

### Meu perfil: o nome completo e o apelido

São dois campos, nesta ordem, e a ordem é a resposta: primeiro **o nome
completo**, que é o que assina cada movimentação ao lado do e-mail; depois
**o apelido**, que é preferência. Preferência vem depois do que identifica.

O nome do cadastro passou a ser editável pela própria pessoa. Antes era só a
T.I., e a razão era boa — mas ninguém além da própria pessoa sabe o sobrenome
dela, e exigir a T.I. para isso deixava o sistema inteiro com primeiro nome
só. O que segurava a regra continua de pé: toda troca vai para o livro-razão
com antes, depois e autor; em Movimentações o nome aparece ao lado do e-mail,
que é quem de fato identifica a conta; e a T.I. continua podendo corrigir.

O e-mail segue fora de alcance nesta tela, e é o único campo assim. É a chave
do login e não existe "esqueci minha senha" aqui: quem errasse o próprio
e-mail ficaria trancado para fora até a T.I. abrir o banco.

A regra do que é um nome válido mora em `auth/account-name.ts`, e não dentro
de uma das telas, porque duas escrevem ali — a pessoa e a T.I. Regra
duplicada é regra que um dia diverge.

**Dois cadastros não podem ter o mesmo nome** (`nome-em-uso.ts`), e isto é
consequência direta de abrir o campo. Em Liberações, em Lotes retidos e no
painel do mapa o pedido aparece como "Pedido por Francivando" — **só o nome,
sem e-mail ao lado** — e é por ele que quem aprova decide. Enquanto só a T.I.
escrevia nomes, nome avulso bastava; depois de aberto, bastaria alguém se
registrar com o nome de um colega para o pedido de liberação parecer de outra
pessoa.

A comparação ignora caixa e espaço sobrando, a conta desativada continua
contando (o histórico dela não some, e herdar o nome de quem saiu confundiria
o rastro igual), e a conferência roda **dentro da transação** que grava —
fora dela sobraria a fresta em que dois escolhem o mesmo nome ao mesmo tempo
e os dois passam. Vale para a T.I. também: se ela pudesse criar o nome
repetido, a garantia cairia pelo outro lado.

### Tirar o acesso de quem saiu da empresa

A chave é a mesma de sempre — `users.active`, no bloco "Situação do acesso"
da gestão de acesso da pessoa. Desligar corta na mesma hora: a DAL confere
`active` a cada requisição, então a aba que a pessoa deixou aberta para de
valer na tela seguinte. Nada é apagado, e o histórico de movimentações
continua apontando para ela.

Não existe um segundo caminho a partir desta tela, de propósito. Aquele bloco
confere a hierarquia, exige o e-mail da pessoa digitado por inteiro, impede
desligar o último que administra o sistema e grava o motivo no livro-razão.
Repetir isso aqui seria repetir quatro defesas que um dia divergem — e é
assim que nasce a porta que ninguém sabia que estava aberta.

O que faltava não era a chave, era chegar nela: ela fica no rodapé de uma
página de permissões, e quem vem tirar um login não vem ajustar permissão.
A coluna "Ações" leva direto ao bloco, pela âncora de `ancoras.ts`.

### O que a pessoa fica sabendo

Toda troca gera um recado em `user_notices`, mostrado na próxima tela que ela
abrir: o e-mail novo, ou que a senha foi trocada e que procure a T.I. se não
foi ela quem pediu. Mesma regra do cancelamento de apelido — a T.I. não mexe
na conta de ninguém em silêncio.

### A própria pessoa troca a senha

Em **Meu perfil → Trocar minha senha** (`modules/auth/trocar-senha.ts` e a
ação `trocarMinhaSenhaAction`). Pede a senha atual — o celular destravado
esquecido no balcão já está logado, e sem ela qualquer um trocaria a senha do
dono e o deixaria para fora. A senha atual conta erros na mesma trava do login.

A troca avança `sessions_valid_from`, como a da T.I.: as sessões abertas em
outros aparelhos caem. Este aparelho continua dentro, porque a ação encerra a
sessão dele e abre outra já depois do corte. Fica no livro-razão como
`PASSWORD_CHANGED`, sem a senha.

### O que ainda falta

**Quem esqueceu a senha** continua dependendo de alguém acima na hierarquia —
e, no caso da T.I., do banco: trocar a própria senha exige saber a atual.
**Obrigar a troca no primeiro acesso** depois de uma senha ditada também não
existe ainda.
