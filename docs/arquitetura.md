# Archivum — Arquitetura

> **Fonte de verdade da arquitetura.** Descreve o sistema, a stack, a estrutura de pastas,
> o fluxo de migrations e os comandos de rotina. O fluxo de trabalho está em
> [`../AGENTS.md`](../AGENTS.md), o domínio de dados em
> [`modelo-de-dados.md`](./modelo-de-dados.md) e as regras em
> [`regras-de-negocio.md`](./regras-de-negocio.md).

## 1. Visão geral

O **Archivum** é o sistema interno de gestão de uma biblioteca escolar, construído como
monolito MVC. Bibliotecários autenticam no sistema, cadastram alunos, obras (livros),
autores e exemplares, e registram empréstimos no balcão. Alunos não acessam o sistema.

## 2. Stack detalhada

- **Runtime e linguagem**: **Node.js >= 24** e **npm >= 11**; **TypeScript** (ESM) com
  scripts `dev`, `build`, `test`, `lint`, `format` e `typecheck` em `package.json`.
- **Framework**: **AdonisJS v7** — monolito MVC. Entrypoint `ace.js` (nunca editar; código
  pré-boot fica em `bin/console.ts`), com `bin/server.ts` e `bin/test.ts`.
  Pacotes oficiais: `@adonisjs/core`, `auth`, `lucid`, `mail`, `session`, `shield`,
  `static` e `vite`.
- **Views**: templates **Edge.js** (`edge.js` + `edge-iconify`) com **Tailwind CSS v4**
  compilado via **Vite** (plugin `@tailwindcss/vite` em `vite.config.ts`). Interações de
  interface usam **Alpine.js**.
- **Validação**: **VineJS**, configurado em `start/validator.ts`, com validators em
  `app/validators`.
- **Banco de dados**: **PostgreSQL 16** via **Lucid ORM** (driver `pg` em
  `config/database.ts`). Credenciais vêm das variáveis `DB_*`.
- **E-mails**: `@adonisjs/mail`; em desenvolvimento, o **smtp4dev** recebe as mensagens em
  `localhost:2525` e expõe a caixa em `http://localhost:5000`.
- **Testes**: **Japa** (`@japa/runner`, `@japa/assert`, `@japa/api-client`,
  `@japa/browser-client`), com **Testcontainers** (`@testcontainers/postgresql`) para o
  PostgreSQL dos testes.
- **Qualidade**: **ESLint** (`npm run lint`), **Prettier** (`npm run format`) e `tsc`
  (`npm run typecheck`); a CI também verifica formatação com `prettier --check`.
- **Infraestrutura**: projeto containerizado com **Docker / Docker Compose**; `Dockerfile`
  multi-stage cuja imagem final contém apenas dependências de produção + `build/`.
- **Datas**: **Luxon**.
- **Relatórios em PDF**: **PDFKit** (`pdfkit`), gerando o documento como stream Node
  enviado diretamente na resposta HTTP (`response.stream`).

## 3. Camadas e responsabilidades

- `app/controllers` — camada HTTP (recebe requisições, orquestra services, renderiza views
  ou redireciona);
- `app/services` — regras de negócio e casos de uso;
- `app/models` — modelos Lucid do domínio;
- `app/validators` — validação de entrada com VineJS;
- `app/middleware` — autenticação, autorização e middlewares HTTP;
- `app/exceptions` — exceções de domínio e handler global;
- `app/mails` — notificações por e-mail;
- `start/routes.ts` — definição de rotas;
- `start/kernel.ts` — registro de middlewares e plugins;
- `start/admin.ts` — preload de bootstrap do bibliotecário admin (ambiente `web`);
- `start/env.ts` — validação das variáveis de ambiente;
- `start/validator.ts` — configuração do VineJS;
- `start/view.ts` — configuração de helpers das views;
- `config` — configuração da aplicação (auth, database, session, mail, hash, shield, vite…);
- `database/migrations` — schema do banco;
- `database/seeders` — dados de exemplo;
- `database/schema.ts` — **gerado automaticamente**, nunca editar à mão;
- `database/schema_rules.ts` — regras de geração do schema;
- `resources/views` — templates Edge;
- `resources/css` e `resources/js` — assets compilados pelo Vite;
- `tests` — testes unitários, funcionais, browser e helpers.

**Models estendem o schema gerado**: cada model importa a classe `*Schema` de
`#database/schema` e adiciona relações e métodos de domínio.

## 4. Estrutura de pastas

```
.
├── ace.js                      # entrypoint CLI (nunca editar)
├── adonisrc.ts                 # registro de providers, preloads e comandos
├── bin/
│   ├── console.ts              # bootstrap do Ace
│   ├── server.ts               # bootstrap do servidor HTTP
│   └── test.ts                 # bootstrap dos testes
├── app/
│   ├── controllers/            # aluno, auth, autor, bibliotecario, emprestimo, exemplar,
│   │                           # livro, recuperacao_senha
│   ├── exceptions/             # exceções de domínio + handler.ts
│   ├── mails/                  # recuperacao_senha_notification.ts
│   ├── middleware/             # admin, auth, guest, silent_auth, container_bindings
│   ├── models/                 # aluno, autor, bibliotecario, emprestimo, exemplar,
│   │                           # livro, recuperacao_senha
│   ├── services/               # admin_bibliotecario, auth, emprestimo,
│   │                           # recuperacao_senha, relatorio_emprestimos,
│   │                           # senha_inicial
│   └── validators/             # aluno, autor, bibliotecario, emprestimo, exemplar,
│                               # livro, mensagens, relatorio
├── config/
│   ├── app.ts
│   ├── auth.ts
│   ├── bodyparser.ts
│   ├── database.ts
│   ├── encryption.ts
│   ├── hash.ts
│   ├── logger.ts
│   ├── mail.ts
│   ├── session.ts
│   ├── shield.ts
│   ├── static.ts
│   └── vite.ts
├── database/
│   ├── migrations/             # create_*_table (inclui recuperacao_senha)
│   ├── seeders/                # 01_aluno … 04_exemplar
│   ├── schema.ts               # gerado automaticamente
│   └── schema_rules.ts
├── docs/
│   ├── arquitetura.md
│   ├── modelo-de-dados.md
│   └── regras-de-negocio.md
├── resources/
│   ├── css/
│   │   └── app.css
│   ├── js/                     # app.js, máscaras e seletores
│   └── views/
│       ├── components/
│       │   ├── alunos/
│       │   ├── bibliotecarios/
│       │   ├── emprestimos/
│       │   ├── exemplares/
│       │   ├── layouts/        # app.edge, auth.edge
│       │   └── livros/
│       ├── emails/
│       └── pages/              # alunos, auth, autores, bibliotecarios, emprestimos,
│                               # errors, exemplares, livros, home.edge
├── start/
│   ├── admin.ts
│   ├── env.ts
│   ├── kernel.ts
│   ├── routes.ts
│   ├── validator.ts
│   └── view.ts
├── tests/
│   ├── bootstrap.ts
│   ├── helpers/                # database.ts, mail.ts
│   ├── unit/                   # models, services
│   └── functional/             # controllers, services, database, helpers
├── Dockerfile
├── docker-compose.yml
├── package.json
├── vite.config.ts
└── tsconfig.json
```

## 5. Fluxo de migrations

1. Cria-se/edita-se um arquivo em `database/migrations`.
2. `node ace migration:run` aplica as migrations e **regenera** `database/schema.ts`
   (comando interno `schema:generate`, habilitado por padrão fora de produção).
3. `database/schema_rules.ts` ajusta a geração (ex.: ocultar a coluna `senha` na
   serialização) e é ligado via `config/database.ts → schemaGeneration.rulesPaths`.
4. Como o arquivo `database/schema.ts` é escrito em formato compacto pelo gerador, rode o
   Prettier (`npm run format`) após gerar, para manter o lint verde.

## 6. Bootstrap do bibliotecário admin

No startup do servidor HTTP, o preload `start/admin.ts` (registrado em `adonisrc.ts`
apenas no ambiente `web`) garante que exista um bibliotecário com `role = 'admin'`. Se
não houver nenhum, ele é criado por `app/services/admin_bibliotecario_service.ts` usando as
variáveis de ambiente `ADMIN_NOME`, `ADMIN_MATRICULA`, `ADMIN_EMAIL` e `ADMIN_SENHA`
(secreta, com hash aplicado pelo `withAuthFinder`). Como roda só no ambiente `web`, não
interfere nos testes nem em comandos do Ace, e executa depois das migrations.

## 7. Infraestrutura de testes

- Testes usam **Japa**, não Jest/Vitest. `tests/bootstrap.ts` configura plugins e suítes
  (`unit`, `functional`, `browser`).
- Testes funcionais sobem um **servidor HTTP real**; a configuração de teste fica em
  `.env.test`.
- Testes que precisam de banco chamam `useDatabase(group)` (de `#tests/helpers/database`)
  dentro do `test.group`. O helper sobe um container PostgreSQL exclusivo do grupo, roda
  as migrations uma vez e trunca as tabelas a cada teste; o container é derrubado no fim do
  grupo.
- Testes que precisam verificar e-mails chamam `useMail(group)` (de `#tests/helpers/mail`).
  Existe **um único** container smtp4dev compartilhado por toda a suíte (derrubado no
  teardown global); a caixa é limpa a cada teste e as mensagens são inspecionadas pela API
  web do smtp4dev (`getMessages`).
- Testes com banco/Testcontainers exigem o **Docker em execução**; eles sobem um Postgres
  próprio por grupo de teste, independente do `docker compose`.
- Views são **Edge**, não React/Vue/Inertia. Páginas usam o layout
  `resources/views/components/layouts/app.edge` (`@layouts.app()`), que injeta o CSS via
  `@vite(['resources/css/app.css'])`. O Tailwind v4 é compilado pelo plugin
  `@tailwindcss/vite` (configurado em `vite.config.ts`).

## 8. Comandos de rotina

### Aplicação (host com npm)

```sh
npm install
cp .env.example .env
node ace generate:key
docker compose up -d db smtp4dev
node ace migration:run
node ace serve --hmr
```

- Aplicação em `http://localhost:3333`.
- smtp4dev: SMTP em `localhost:2525` e caixa de entrada em `http://localhost:5000`.

### Docker Compose (banco + app)

- Subir tudo (banco + smtp4dev + app): `docker compose up -d --build`
- Só o banco (para rodar a app no host): `docker compose up -d db`
- Banco + smtp4dev (para desenvolvimento no host): `docker compose up -d db smtp4dev`
- Logs da app: `docker compose logs -f app`
- Derrubar: `docker compose down` (use `-v` para apagar também o volume do banco)

O serviço `app` só sobe após o `db` ficar healthy, aguarda o `smtp4dev` e roda
`node ace migration:run --force` antes de iniciar o servidor. Portas e credenciais são
parametrizadas por `DB_*` e `APP_PORT` (defaults em `docker-compose.yml`).

### Build, banco e pacotes

- Build de produção: `node ace build`
- Instalar + configurar pacote: `node ace add <pacote>`
- Migrations: `node ace migration:run` / `node ace migration:rollback`

### Testes

- Todos os testes: `node ace test`
- Uma suíte: `node ace test unit` (suítes: `unit`, `functional`, `browser`)
- Um arquivo: `node ace test --files="users/index"`
- Um teste / grupo: `node ace test --tests="<título>"` / `--groups="<grupo>"`
- Criar teste: `node ace make:test users/list --suite=functional`

### Qualidade

- Lint: `npm run lint`
- Formatação: `npm run format`
- Verificação de estilo/formatação: `npx prettier --check .`
- Checagem de tipos: `npm run typecheck`
