# CEDIMED Estoque

Sistema de estoque de medicamentos com mapa físico interativo
(Estoque → Corredor → Andar → Posição).

## Primeiros passos

```bash
npm install
cp .env.example .env.local   # preencha SESSION_SECRET e OWNER_PASSWORD
npm run db:setup             # aplica migrações e cria estrutura + usuário proprietário
npm run dev
```

Acesse http://localhost:3000 e entre com `OWNER_EMAIL` / `OWNER_PASSWORD`.

## Scripts

| Script | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run typecheck` | Verificação de tipos |
| `npm test` | Testes das regras de domínio |
| `npm run db:generate` | Gera migração a partir de `src/db/schema.ts` |
| `npm run db:migrate` | Aplica migrações pendentes (nunca apaga dados) |
| `npm run db:seed` | Cria o que falta da estrutura física e o usuário proprietário |

A estrutura física (corredores, andares, posições) é configurada em
`src/modules/warehouse/warehouse-layout.ts`.

Arquitetura, modelo de dados e fases: [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
