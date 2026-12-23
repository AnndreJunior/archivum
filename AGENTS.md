# AGENTS.md — Fluxo de Execução

> Este documento define **apenas o workflow de trabalho**.
> As fontes de verdade do projeto ficam centralizadas em:
>
> - **Arquitetura, stack, pastas, migrations e comandos:** [`docs/arquitetura.md`](./docs/arquitetura.md)
> - **Regras de negócio:** [`docs/regras-de-negocio.md`](./docs/regras-de-negocio.md)
> - **Modelo de dados:** [`docs/modelo-de-dados.md`](./docs/modelo-de-dados.md)
>
> Não duplique regras de negócio, especificações de banco ou detalhes de stack neste arquivo.

## 1. Estratégia de testes e implementação

O fluxo depende da camada alterada.

### 1.1 Camada de domínio — TDD obrigatório

Aplica-se a **regras de negócio, services e models**.

1. **Escreva/ajuste o teste primeiro** e execute-o.
2. **Crie o esqueleto do código de produção**: arquivos e assinaturas (classe, método,
   coluna) já devem existir, mas **sem implementação concreta** — cada método lança erro de
   "não implementado". Sem o arquivo, o teste falha por módulo inexistente e não valida a
   asserção.
3. **Valide a falha**: o erro deve ser apenas o "não implementado" (ou outra pendência do
   próprio esqueleto). Qualquer outra falha (teste mal escrito, asserção errada, problema
   de ambiente) deve ser corrigida no próprio teste antes de seguir.
4. **Peça revisão humana dos testes** ao usuário.
5. Somente após aprovação, **commite os testes** (`test: ...`).
6. **Só então implemente o código de produção.**
7. Rode a suíte; **nunca altere um teste para o código de produção passar** — se falhar, o
   código de produção está errado.
8. **Peça revisão humana do código de produção** antes de commitar
   (`feat:`/`fix:`/`refactor:`).

### 1.2 Controllers e views — implementação primeiro, teste de integração depois

Aplica-se a **controllers e views** (e demais peças de interface HTTP, como rotas e
middlewares, seguindo o mesmo princípio).

1. **Implemente primeiro** o código de produção, consultando as regras de negócio e o
   modelo de dados nos documentos de referência.
2. **Gere o teste de integração em seguida**, cobrindo o comportamento HTTP/rendereizado
   relevante (sucesso, erros de validação, autorização, respostas e conteúdo exibido).
3. Execute os testes. Se falhar, corrija o código de produção — **nunca enfraqueça o teste
   para passar**.
4. **Peça revisão humana** antes de qualquer commit.
5. Após aprovação, faça **commits atômicos e separados**: código de produção
   (`feat:`/`fix:`/`refactor:`) e testes (`test:`), nunca no mesmo commit.

Views em Edge seguem esse fluxo; quando aplicável, a validação visual final também é feita
pelo usuário.

## 2. Revisão e commits

- **Nunca faça commit sem revisão humana prévia e explícita.**
- Ao pedir revisão, aguarde aprovação antes de commitar.
- Commits seguem **Conventional Commits** (`feat:`, `fix:`, `test:`, `refactor:`, `docs:`),
  com **assunto e corpo em português**; apenas o prefixo do tipo permanece em inglês
  (ex.: `feat: permite renovar empréstimo no balcão`).
- **Commits atômicos e coesos**:
  - nunca misture testes e código de produção no mesmo commit;
  - separe funcionalidade, testes e documentação em commits próprios;
  - evite mensagens genéricas como "wip", "ajustes" ou "correções".
- Antes de cada commit, verifique o estilo/formatação com `npx prettier --check .`
  (corrija com `npm run format`) e, quando aplicável, rode `npm run lint` e
  `npm run typecheck`.
- Nunca versione segredos, `.env`, `node_modules/` ou artefatos de build.

## 3. Branches e Pull Requests

- **Nunca trabalhe direto na `main`.** Toda entrega começa em uma **branch nova**, criada
  a partir da `main` atualizada:
  `git switch main && git pull && git switch -c <tipo>/<descricao>`.
- Nome da branch em kebab-case, com o tipo como prefixo: `feat/emprestimo-renovacao`,
  `fix/bloqueio-por-atraso`, `refactor/...`, `docs/...`.
- Uma branch = uma entrega. Não misture funcionalidades nem refatorações não relacionadas
  na mesma branch/PR.
- Antes de abrir a PR, garanta a suíte verde (`node ace test`) e, quando aplicável,
  `npm run lint`, `npm run typecheck` e estilo/formatação validados com
  `npx prettier --check .` (corrija com `npm run format`). Não abra PR com testes falhando
  ou verificações pendentes.
- Ao concluir (testes verdes e revisão aprovada), faça push da branch e abra a **Pull
  Request com o GitHub CLI** (`gh pr create --base main`), não pelo navegador. Confirme a
  autenticação antes com `gh auth status`.
- A descrição da PR deve ser **detalhada**, explicando bem o que foi feito:
  - resumo da funcionalidade e motivação;
  - regras de negócio, rotas/controllers, models, tabelas e migrations afetadas;
  - decisões de implementação relevantes e o que ficou de fora;
  - testes adicionados/alterados e comandos executados com o resultado;
  - passos manuais para validar (ex.: `docker compose up -d --build`);
  - `Closes #<issue>` quando houver issue correspondente.
- Para descrições longas, escreva o corpo em um arquivo e use
  `gh pr create --body-file <arquivo>`.
- Ajustes pedidos na revisão vão em **novos commits na mesma branch** (o push atualiza a
  PR automaticamente); não abra outra PR para o mesmo assunto.
- Só faça merge, feche a PR e apague a branch (`git push origin --delete <branch>`) com
  autorização do usuário.

## 4. Onde consultar cada informação

| Assunto                                      | Documento                                                  |
| -------------------------------------------- | ---------------------------------------------------------- |
| Stack, camadas, pastas, migrations, comandos | [`docs/arquitetura.md`](./docs/arquitetura.md)             |
| Regras de negócio                            | [`docs/regras-de-negocio.md`](./docs/regras-de-negocio.md) |
| Tabelas, colunas, relações e enums do banco  | [`docs/modelo-de-dados.md`](./docs/modelo-de-dados.md)     |
