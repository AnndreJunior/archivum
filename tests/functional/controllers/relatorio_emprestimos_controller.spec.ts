import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Aluno from '#models/aluno'
import Bibliotecario from '#models/bibliotecario'
import Emprestimo from '#models/emprestimo'
import Exemplar from '#models/exemplar'
import Livro from '#models/livro'
import { useDatabase } from '#tests/helpers/database'
import { textoDoPdf } from '#tests/helpers/pdf'

const ANO_ATUAL = DateTime.now().year

let sequencia = 0

async function criarBibliotecario() {
  sequencia += 1
  return Bibliotecario.create({
    nome: 'Bibliotecário de Teste',
    matricula: `RB${String(sequencia).padStart(4, '0')}`,
    email: `relatorio-controller${sequencia}@archivum.test`,
    senha: 'senha-secreta-123',
    role: 'bibliotecario',
    ativo: true,
  })
}

async function criarAluno(
  overrides: Partial<{ nome: string; anoEscolar: number; turma: string; nivel: string }> = {}
) {
  sequencia += 1
  return Aluno.create({
    nome: `Aluno ${sequencia}`,
    matricula: `2026C${String(sequencia).padStart(3, '0')}`,
    anoEscolar: 6,
    turma: 'A',
    nivel: 'fundamental',
    ativo: true,
    ...overrides,
  })
}

async function criarLivro(titulo: string) {
  return Livro.create({
    titulo,
    isbn: null,
    editora: null,
    anoPublicacao: null,
  })
}

async function criarExemplar(livro: Livro) {
  sequencia += 1
  return Exemplar.create({
    livroId: livro.id,
    codigo: `EX-C${String(sequencia).padStart(4, '0')}`,
    situacao: 'disponivel',
  })
}

/**
 * Registra um empréstimo informando a data de retirada exibida na listagem.
 * A coluna `data_retirada` é armazenada um dia à frente dessa data.
 */
async function criarEmprestimo({
  aluno,
  exemplar,
  bibliotecario,
  dataRetiradaExibida,
  status = 'devolvido',
}: {
  aluno: Aluno
  exemplar: Exemplar
  bibliotecario: Bibliotecario
  dataRetiradaExibida: DateTime
  status?: 'ativo' | 'devolvido'
}) {
  const dataRetirada = dataRetiradaExibida.plus({ days: 1 })

  return Emprestimo.create({
    alunoId: aluno.id,
    exemplarId: exemplar.id,
    bibliotecarioRetiradaId: bibliotecario.id,
    dataRetirada,
    dataPrevistaDevolucao: dataRetirada.plus({ days: 20 }),
    dataDevolucao: status === 'devolvido' ? dataRetirada.plus({ days: 10 }) : null,
    renovacoes: 0,
    status,
  })
}

/**
 * Normaliza o corpo da resposta (Buffer ou texto) para inspeção do PDF.
 */
function textoDaResposta(corpo: unknown): string {
  if (Buffer.isBuffer(corpo) || typeof corpo === 'string') {
    return textoDoPdf(corpo)
  }

  return ''
}

/**
 * Verifica o início do arquivo PDF no corpo da resposta.
 */
function inicioDaResposta(corpo: unknown): string {
  if (Buffer.isBuffer(corpo)) {
    return corpo.subarray(0, 5).toString('latin1')
  }

  if (typeof corpo === 'string') {
    return corpo.slice(0, 5)
  }

  return ''
}

test.group('RelatorioEmprestimosController | acesso', (group) => {
  useDatabase(group)

  test('redireciona o visitante não autenticado para o login', async ({ client }) => {
    const response = await client.get('/emprestimos/relatorio').redirects(0)

    response.assertStatus(302)
    response.assertHeader('location', '/auth/login')
  })

  test('exibe o botão e o modal de relatórios na página de empréstimos', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client.get('/emprestimos').loginAs(bibliotecario)

    response.assertStatus(200)
    response.assertTextIncludes('Relatórios PDF')
    response.assertTextIncludes('Gerar relatório PDF')
    response.assertTextIncludes('Livros mais emprestados')
    response.assertTextIncludes('Salas que fizeram mais empréstimos')
    response.assertTextIncludes('Alunos que mais fizeram empréstimos')
    response.assertTextIncludes('com sala e turma')
    response.assertTextIncludes('Apenas empréstimos')
    response.assertTextIncludes('devolvidos entram no ranking')
    response.assertTextIncludes('Gerar PDF')
    response.assertTextIncludes('/emprestimos/relatorio')
    response.assertTextIncludes('name="anoInicio"')
    response.assertTextIncludes('name="anoFim"')
    assert.include(response.text(), `value="${ANO_ATUAL}"`)
  })
})

test.group('RelatorioEmprestimosController | download', (group) => {
  useDatabase(group)

  test('baixa o PDF de livros do ano atual por padrão, sem sair da página', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()

    const livroAtual = await criarLivro('Dom Casmurro')
    await criarEmprestimo({
      aluno,
      exemplar: await criarExemplar(livroAtual),
      bibliotecario,
      dataRetiradaExibida: DateTime.fromObject({ year: ANO_ATUAL, month: 6, day: 15 }),
    })

    const livroAnterior = await criarLivro('Livro do Ano Anterior')
    await criarEmprestimo({
      aluno,
      exemplar: await criarExemplar(livroAnterior),
      bibliotecario,
      dataRetiradaExibida: DateTime.fromObject({ year: ANO_ATUAL - 1, month: 6, day: 15 }),
    })

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros' })
      .loginAs(bibliotecario)

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/pdf')
    response.assertHeader(
      'content-disposition',
      `attachment; filename="relatorio-livros-${ANO_ATUAL}-${ANO_ATUAL}.pdf"`
    )
    assert.equal(inicioDaResposta(response.body()), '%PDF-')

    const texto = textoDaResposta(response.body())
    assert.include(texto, 'Livros mais emprestados')
    assert.include(texto, `Período: ${ANO_ATUAL}`)
    assert.include(texto, 'Dom Casmurro')
    assert.notInclude(texto, 'Livro do Ano Anterior')
  })

  test('gera o PDF para cada tipo de relatório', async ({ assert, client }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno({ anoEscolar: 6, turma: 'A', nivel: 'fundamental' })
    const livro = await criarLivro('Dom Casmurro')
    await criarEmprestimo({
      aluno,
      exemplar: await criarExemplar(livro),
      bibliotecario,
      dataRetiradaExibida: DateTime.fromObject({ year: ANO_ATUAL, month: 6, day: 15 }),
    })

    const cenarios = [
      { tipo: 'livros', titulo: 'Livros mais emprestados', conteudo: 'Dom Casmurro' },
      {
        tipo: 'salas',
        titulo: 'Salas com mais empréstimos',
        conteudo: '6º ano · Turma A (Ensino fundamental)',
      },
      {
        tipo: 'alunos',
        titulo: 'Alunos com mais empréstimos',
        conteudo: aluno.nome,
      },
      {
        tipo: 'alunos',
        titulo: 'Alunos com mais empréstimos',
        conteudo: '6º ano · Turma A (Ensino fundamental)',
      },
    ]

    for (const cenario of cenarios) {
      const response = await client
        .get('/emprestimos/relatorio')
        .qs({ tipo: cenario.tipo })
        .loginAs(bibliotecario)

      response.assertStatus(200)
      response.assertHeader('content-type', 'application/pdf')
      response.assertHeader(
        'content-disposition',
        `attachment; filename="relatorio-${cenario.tipo}-${ANO_ATUAL}-${ANO_ATUAL}.pdf"`
      )
      assert.equal(inicioDaResposta(response.body()), '%PDF-')

      const texto = textoDaResposta(response.body())
      assert.include(texto, cenario.titulo)
      assert.include(texto, 'Empréstimos')
      assert.include(texto, cenario.conteudo)
    }
  })

  test('filtra pelo intervalo de anos informado', async ({ assert, client }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()

    const criarCenario = async (titulo: string, dataRetiradaExibida: string) => {
      await criarEmprestimo({
        aluno,
        exemplar: await criarExemplar(await criarLivro(titulo)),
        bibliotecario,
        dataRetiradaExibida: DateTime.fromISO(dataRetiradaExibida),
      })
    }

    await criarCenario('Fora antes', '2022-12-31')
    await criarCenario('Início do intervalo', '2023-01-01')
    await criarCenario('Fim do intervalo', '2026-12-31')
    await criarCenario('Fora depois', '2027-01-01')

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros', anoInicio: 2023, anoFim: 2026 })
      .loginAs(bibliotecario)

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/pdf')
    response.assertHeader(
      'content-disposition',
      'attachment; filename="relatorio-livros-2023-2026.pdf"'
    )

    const texto = textoDaResposta(response.body())
    assert.include(texto, 'Período: 2023 - 2026')
    assert.include(texto, 'Início do intervalo')
    assert.include(texto, 'Fim do intervalo')
    assert.notInclude(texto, 'Fora antes')
    assert.notInclude(texto, 'Fora depois')
  })

  test('inclui mensagem padrão quando não há empréstimos no intervalo', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'salas', anoInicio: 2020, anoFim: 2021 })
      .loginAs(bibliotecario)

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/pdf')
    assert.equal(inicioDaResposta(response.body()), '%PDF-')
    assert.include(
      textoDaResposta(response.body()),
      'Nenhum registro de empréstimo encontrado para o intervalo de 2020 a 2021.'
    )
  })

  test('usa livros no ano atual quando os parâmetros são omitidos', async ({ assert, client }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client.get('/emprestimos/relatorio').loginAs(bibliotecario)

    response.assertStatus(200)
    response.assertHeader('content-type', 'application/pdf')
    response.assertHeader(
      'content-disposition',
      `attachment; filename="relatorio-livros-${ANO_ATUAL}-${ANO_ATUAL}.pdf"`
    )
    assert.include(textoDaResposta(response.body()), 'Livros mais emprestados')
  })

  test('devolve para a listagem com erro no campo quando o tipo de relatório é inválido', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'invalido' })
      .redirects(0)
      .loginAs(bibliotecario)

    response.assertStatus(302)
    response.assertHeader('location', '/emprestimos')
    const erros = response.flashMessage('inputErrorsBag') as Record<string, string[]>
    assert.include(erros.tipo, 'Selecione uma opção válida para Relatório.')
  })

  test('devolve para a listagem com erro no campo quando o ano inicial é maior que o final', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros', anoInicio: 2026, anoFim: 2023 })
      .redirects(0)
      .loginAs(bibliotecario)

    response.assertStatus(302)
    response.assertHeader('location', '/emprestimos')
    const erros = response.flashMessage('inputErrorsBag') as Record<string, string[]>
    assert.include(erros.anoInicio, 'O ano inicial não pode ser maior que o ano final.')
  })

  test('devolve para a listagem com erro no campo quando o ano está fora da faixa permitida', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros', anoInicio: ANO_ATUAL + 1, anoFim: ANO_ATUAL + 1 })
      .redirects(0)
      .loginAs(bibliotecario)

    response.assertStatus(302)
    response.assertHeader('location', '/emprestimos')
    const erros = response.flashMessage('inputErrorsBag') as Record<string, string[]>
    assert.include(erros.anoInicio, `Ano inicial deve ser no máximo ${ANO_ATUAL}.`)
    assert.include(erros.anoFim, `Ano final deve ser no máximo ${ANO_ATUAL}.`)
  })

  test('devolve para a listagem com erro no campo quando o ano não é numérico', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros', anoInicio: 'abc', anoFim: 'def' })
      .redirects(0)
      .loginAs(bibliotecario)

    response.assertStatus(302)
    response.assertHeader('location', '/emprestimos')
    const erros = response.flashMessage('inputErrorsBag') as Record<string, string[]>
    assert.include(erros.anoInicio, 'Ano inicial deve ser um número.')
    assert.include(erros.anoFim, 'Ano final deve ser um número.')
  })

  test('exibe os erros de validação em vermelho abaixo dos campos e reabre o modal', async ({
    assert,
    client,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const response = await client
      .get('/emprestimos/relatorio')
      .qs({ tipo: 'livros', anoInicio: 2026, anoFim: 2023 })
      .loginAs(bibliotecario)

    response.assertStatus(200)
    const html = response.text()
    assert.include(html, '<p class="mt-1 text-sm text-red-600">')
    assert.include(html, 'O ano inicial não pode ser maior que o ano final.')
    assert.include(html, 'abertoInicial: true')
    assert.include(html, 'value="2026"')
    assert.include(html, 'value="2023"')
  })
})
