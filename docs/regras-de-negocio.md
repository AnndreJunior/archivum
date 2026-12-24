# Archivum — Regras de Negócio

> **Fonte de verdade das regras de negócio.** As tabelas e colunas referenciadas aqui estão
> definidas em [`modelo-de-dados.md`](./modelo-de-dados.md).

- **Empréstimos simultâneos**: um aluno não pode ter **mais de 3 empréstimos ativos**
  simultâneos. Validado na aplicação (contagem de `emprestimo` com `status = 'ativo'` do
  aluno); **não** é constraint de banco.
- **Prazo**: cada empréstimo dura até **15 dias úteis**.
  `data_prevista_devolucao = data_retirada + 15 dias úteis` (pula sábados e domingos).
  **Feriados não são considerados** nesta versão.
- **Renovação**: o aluno precisa comparecer à biblioteca. A renovação incrementa
  `renovacoes` e avança `data_prevista_devolucao` em +15 dias úteis. Cada empréstimo pode
  ser renovado no máximo **3 vezes**; a tentativa seguinte é recusada com
  `LimiteRenovacoesException` (`E_LIMITE_RENOVACOES`) e não altera o empréstimo. O
  histórico detalhado de renovações **não** é armazenado nesta versão (decisão registrada).
- **Devolução**: preencher `data_devolucao`, `status = 'devolvido'`,
  `bibliotecario_devolucao_id`, e devolver o exemplar para `disponivel`.
- **Atraso** (derivado, não armazenado): `data_devolucao IS NULL AND
data_prevista_devolucao < hoje`, ou `data_devolucao > data_prevista_devolucao`.
- **Bloqueio por atraso** (derivado, não armazenado): o aluno fica bloqueado para novos
  empréstimos enquanto tiver empréstimo vencido e não devolvido, e — após devolver com
  atraso — pela mesma quantidade de dias de atraso, contados a partir da devolução
  (`data_devolucao + dias_de_atraso`).
- **Conta ativa**: `ativo = false` impede o login (bibliotecário) e novos empréstimos
  (aluno).

## Relatórios de empréstimos (PDF)

- **Tipos disponíveis**: livros mais emprestados (soma os empréstimos de todos os
  exemplares de cada obra), salas que fizeram mais empréstimos (agrupadas por
  `ano_escolar` + `turma` + `nivel`) e alunos que mais fizeram empréstimos (ranking
  global, sem agrupar por sala; cada aluno é exibido com nome, matrícula, ano escolar,
  turma e nível).
- **Recorte do ranking**: considera apenas empréstimos com `status = 'devolvido'`;
  empréstimos ativos (pendentes), mesmo dentro do prazo de devolução, não entram nos
  relatórios. São exibidos os **10 primeiros** de cada tipo, ordenados pelo total de
  empréstimos (decrescente).
- **Período**: por padrão, o **ano atual**. Pode ser filtrado por um intervalo de anos
  (`Ano inicial` ≤ `Ano final`, entre 1900 e o ano atual), sempre pelo **ano da data de
  retirada exibida na listagem** (`data_retirada - 1 dia`).
- **Sem registros**: quando não há empréstimos no período, o PDF é gerado normalmente e
  exibe a mensagem padrão informando que não há registros para aquele ano/intervalo.
- **Download**: clique em "Gerar PDF" dispara uma requisição `GET` simples que devolve o
  PDF como stream (`Content-Type: application/pdf` e `Content-Disposition: attachment`).
- **Validação**: parâmetros inválidos (tipo fora das opções, anos não numéricos, fora da
  faixa permitida ou com ano inicial maior que o final) voltam para a listagem com o
  modal reaberto e a mensagem de erro em vermelho abaixo do campo correspondente.
