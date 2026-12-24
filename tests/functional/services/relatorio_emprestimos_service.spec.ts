import type { Readable } from 'node:stream'
import { test } from '@japa/runner'
import { DateTime } from 'luxon'
import Aluno from '#models/aluno'
import Bibliotecario from '#models/bibliotecario'
import Emprestimo from '#models/emprestimo'
import Exemplar from '#models/exemplar'
import Livro from '#models/livro'
import RelatorioEmprestimosService, {
  TIPOS_RELATORIO,
  type TipoRelatorio,
} from '#services/relatorio_emprestimos_service'
import { useDatabase } from '#tests/helpers/database'
import { consumirStreamPdf, textoDoPdf } from '#tests/helpers/pdf'

const ANO_ATUAL = DateTime.now().year
const DATA_NO_ANO_ATUAL = DateTime.fromObject({ year: ANO_ATUAL, month: 6, day: 15 })

let sequencia = 0

async function criarBibliotecario() {
  sequencia += 1
  return Bibliotecario.create({
    nome: 'Bibliotecário de Teste',
    matricula: `RL${String(sequencia).padStart(4, '0')}`,
    email: `relatorio${sequencia}@archivum.test`,
    senha: 'senha-secreta-123',
    role: 'bibliotecario',
    ativo: true,
  })
}

async function criarAluno(
  overrides: Partial<{
    nome: string
    matricula: string
    anoEscolar: number
    turma: string
    nivel: string
  }> = {}
) {
  sequencia += 1
  return Aluno.create({
    nome: `Aluno ${sequencia}`,
    matricula: `2026R${String(sequencia).padStart(3, '0')}`,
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
    codigo: `EX-R${String(sequencia).padStart(4, '0')}`,
    situacao: 'disponivel',
  })
}

/**
 * Registra um empréstimo informando a data de retirada como ela aparece na
 * listagem. O banco armazena `data_retirada` um dia à frente dessa data.
 */
async function criarEmprestimo({
  aluno,
  exemplar,
  bibliotecario,
  dataRetiradaExibida = DATA_NO_ANO_ATUAL,
  status = 'devolvido',
}: {
  aluno: Aluno
  exemplar: Exemplar
  bibliotecario: Bibliotecario
  dataRetiradaExibida?: DateTime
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

test.group('RelatorioEmprestimosService | dados', (group) => {
  useDatabase(group)

  test('lista os 10 livros mais emprestados somando todos os exemplares', async ({ assert }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()

    const domCasmurro = await criarLivro('Dom Casmurro')
    const primeiroExemplar = await criarExemplar(domCasmurro)
    const segundoExemplar = await criarExemplar(domCasmurro)
    await criarEmprestimo({ aluno, exemplar: primeiroExemplar, bibliotecario })
    await criarEmprestimo({ aluno, exemplar: primeiroExemplar, bibliotecario })
    await criarEmprestimo({ aluno, exemplar: segundoExemplar, bibliotecario })

    const vidasSecas = await criarLivro('Vidas Secas')
    const exemplarVidasSecas = await criarExemplar(vidasSecas)
    await criarEmprestimo({ aluno, exemplar: exemplarVidasSecas, bibliotecario })
    await criarEmprestimo({ aluno, exemplar: exemplarVidasSecas, bibliotecario })

    for (let indice = 0; indice < 9; indice += 1) {
      const livro = await criarLivro(`Outro Livro ${indice}`)
      const exemplar = await criarExemplar(livro)
      await criarEmprestimo({ aluno, exemplar, bibliotecario })
    }

    const service = new RelatorioEmprestimosService()
    const relatorio = await service.gerarDados('livros', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })

    assert.equal(relatorio.titulo, 'Livros mais emprestados')
    assert.equal(relatorio.coluna, 'Livro')
    assert.equal(relatorio.periodo, String(ANO_ATUAL))
    assert.equal(relatorio.linhas.length, 10)
    assert.deepEqual(relatorio.linhas[0], { descricao: 'Dom Casmurro', total: 3 })
    assert.deepEqual(relatorio.linhas[1], { descricao: 'Vidas Secas', total: 2 })
    assert.isTrue(relatorio.linhas.slice(2).every((linha) => linha.total === 1))
  })

  test('agrupa as salas por ano escolar, turma e nível', async ({ assert }) => {
    const bibliotecario = await criarBibliotecario()

    const aluno6A = await criarAluno({ anoEscolar: 6, turma: 'A', nivel: 'fundamental' })
    const outroAluno6A = await criarAluno({ anoEscolar: 6, turma: 'A', nivel: 'fundamental' })
    const exemplar6A = await criarExemplar(await criarLivro('Livro 6A'))
    await criarEmprestimo({ aluno: aluno6A, exemplar: exemplar6A, bibliotecario })
    await criarEmprestimo({ aluno: aluno6A, exemplar: exemplar6A, bibliotecario })
    await criarEmprestimo({ aluno: outroAluno6A, exemplar: exemplar6A, bibliotecario })

    const aluno1AFundamental = await criarAluno({
      anoEscolar: 1,
      turma: 'A',
      nivel: 'fundamental',
    })
    const exemplar1AFundamental = await criarExemplar(await criarLivro('Livro 1A Fundamental'))
    await criarEmprestimo({
      aluno: aluno1AFundamental,
      exemplar: exemplar1AFundamental,
      bibliotecario,
    })
    await criarEmprestimo({
      aluno: aluno1AFundamental,
      exemplar: exemplar1AFundamental,
      bibliotecario,
    })

    const aluno1AMedio = await criarAluno({ anoEscolar: 1, turma: 'A', nivel: 'medio' })
    const exemplar1AMedio = await criarExemplar(await criarLivro('Livro 1A Médio'))
    await criarEmprestimo({ aluno: aluno1AMedio, exemplar: exemplar1AMedio, bibliotecario })
    await criarEmprestimo({ aluno: aluno1AMedio, exemplar: exemplar1AMedio, bibliotecario })

    const service = new RelatorioEmprestimosService()
    const relatorio = await service.gerarDados('salas', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })

    assert.equal(relatorio.titulo, 'Salas com mais empréstimos')
    assert.equal(relatorio.coluna, 'Sala')
    assert.deepEqual(relatorio.linhas[0], {
      descricao: '6º ano · Turma A (Ensino fundamental)',
      total: 3,
    })
    assert.sameMembers(
      relatorio.linhas.map((linha) => linha.descricao),
      [
        '1º ano · Turma A (Ensino fundamental)',
        '1º ano · Turma A (Ensino médio)',
        '6º ano · Turma A (Ensino fundamental)',
      ]
    )
    assert.isTrue(
      relatorio.linhas.every((linha) => linha.total === (linha.descricao.startsWith('6') ? 3 : 2))
    )
  })

  test('lista os alunos com mais empréstimos de forma geral, sem agrupar por sala', async ({
    assert,
  }) => {
    const bibliotecario = await criarBibliotecario()

    const ana = await criarAluno({
      nome: 'Ana Beatriz Souza',
      matricula: '2026A001',
      anoEscolar: 6,
      turma: 'A',
      nivel: 'fundamental',
    })
    const bruna = await criarAluno({
      nome: 'Bruna Lima',
      matricula: '2026A002',
      anoEscolar: 6,
      turma: 'A',
      nivel: 'fundamental',
    })
    const carla = await criarAluno({
      nome: 'Carla Dias',
      matricula: '2026B001',
      anoEscolar: 1,
      turma: 'B',
      nivel: 'medio',
    })

    const exemplar = await criarExemplar(await criarLivro('Livro Mais Lido'))
    for (let indice = 0; indice < 3; indice += 1) {
      await criarEmprestimo({ aluno: ana, exemplar, bibliotecario })
    }
    for (let indice = 0; indice < 2; indice += 1) {
      await criarEmprestimo({ aluno: bruna, exemplar, bibliotecario })
    }
    await criarEmprestimo({ aluno: carla, exemplar, bibliotecario })

    const service = new RelatorioEmprestimosService()
    const relatorio = await service.gerarDados('alunos', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })

    assert.equal(relatorio.titulo, 'Alunos com mais empréstimos')
    assert.equal(relatorio.coluna, 'Aluno')
    assert.deepEqual(relatorio.linhas, [
      {
        descricao: 'Ana Beatriz Souza (2026A001) · 6º ano · Turma A (Ensino fundamental)',
        total: 3,
      },
      {
        descricao: 'Bruna Lima (2026A002) · 6º ano · Turma A (Ensino fundamental)',
        total: 2,
      },
      {
        descricao: 'Carla Dias (2026B001) · 1º ano · Turma B (Ensino médio)',
        total: 1,
      },
    ])
  })

  test('desconsidera empréstimos ativos, mesmo dentro do prazo de devolução', async ({
    assert,
  }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()

    const livroDevolvido = await criarLivro('Já Devolvido')
    await criarEmprestimo({
      aluno,
      exemplar: await criarExemplar(livroDevolvido),
      bibliotecario,
      status: 'devolvido',
    })

    const livroAtivo = await criarLivro('Ainda Pendente')
    await criarEmprestimo({
      aluno,
      exemplar: await criarExemplar(livroAtivo),
      bibliotecario,
      status: 'ativo',
    })

    const service = new RelatorioEmprestimosService()
    const livros = await service.gerarDados('livros', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })
    assert.deepEqual(livros.linhas, [{ descricao: 'Já Devolvido', total: 1 }])

    const alunos = await service.gerarDados('alunos', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })
    assert.equal(alunos.linhas.length, 1)
    assert.equal(alunos.linhas[0].total, 1)
  })

  test('filtra pelo ano da data de retirada exibida na listagem', async ({ assert }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()

    const criarCenario = async (titulo: string, dataRetiradaExibida: string) => {
      const livro = await criarLivro(titulo)
      const exemplar = await criarExemplar(livro)
      await criarEmprestimo({
        aluno,
        exemplar,
        bibliotecario,
        dataRetiradaExibida: DateTime.fromISO(dataRetiradaExibida),
      })
    }

    // Data exibida em 31/12/2022: no banco fica armazenada em 01/01/2023.
    await criarCenario('Fora antes', '2022-12-31')
    await criarCenario('Primeiro dia', '2023-01-01')
    await criarCenario('Meio do intervalo', '2024-07-10')
    // Data exibida em 31/12/2026: no banco fica armazenada em 01/01/2027.
    await criarCenario('Último dia', '2026-12-31')
    await criarCenario('Fora depois', '2027-01-01')

    const service = new RelatorioEmprestimosService()

    const intervalo = await service.gerarDados('livros', { anoInicio: 2023, anoFim: 2026 })
    assert.equal(intervalo.periodo, '2023 - 2026')
    assert.sameMembers(
      intervalo.linhas.map((linha) => linha.descricao),
      ['Primeiro dia', 'Meio do intervalo', 'Último dia']
    )

    const apenas2023 = await service.gerarDados('livros', { anoInicio: 2023, anoFim: 2023 })
    assert.equal(apenas2023.periodo, '2023')
    assert.sameMembers(
      apenas2023.linhas.map((linha) => linha.descricao),
      ['Primeiro dia']
    )

    const apenas2026 = await service.gerarDados('livros', { anoInicio: 2026, anoFim: 2026 })
    assert.sameMembers(
      apenas2026.linhas.map((linha) => linha.descricao),
      ['Último dia']
    )
  })
})

test.group('RelatorioEmprestimosService | PDF', (group) => {
  useDatabase(group)

  test('gera o PDF com título, período e dados do relatório', async ({ assert }) => {
    const bibliotecario = await criarBibliotecario()
    const aluno = await criarAluno()
    const livro = await criarLivro('Dom Casmurro')
    const exemplar = await criarExemplar(livro)
    await criarEmprestimo({ aluno, exemplar, bibliotecario })

    const service = new RelatorioEmprestimosService()
    const stream = await service.gerarPdfStream('livros', {
      anoInicio: ANO_ATUAL,
      anoFim: ANO_ATUAL,
    })
    const pdf = await consumirStreamPdf(stream as Readable)

    assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-')

    const texto = textoDoPdf(pdf)
    assert.include(texto, 'Archivum')
    assert.include(texto, 'Livros mais emprestados')
    assert.include(texto, `Período: ${ANO_ATUAL}`)
    assert.include(texto, 'Dom Casmurro')
    assert.include(texto, 'Empréstimos')
  })

  for (const tipo of TIPOS_RELATORIO) {
    test(`inclui a mensagem padrão quando não há empréstimos no período (${tipo})`, async ({
      assert,
    }) => {
      const service = new RelatorioEmprestimosService()
      const stream = await service.gerarPdfStream(tipo as TipoRelatorio, {
        anoInicio: 2020,
        anoFim: 2021,
      })
      const pdf = await consumirStreamPdf(stream as Readable)

      assert.equal(pdf.subarray(0, 5).toString('latin1'), '%PDF-')
      assert.include(
        textoDoPdf(pdf),
        'Nenhum registro de empréstimo encontrado para o intervalo de 2020 a 2021.'
      )
    })
  }

  test('usa a mensagem padrão no singular quando o período é um único ano', async ({ assert }) => {
    const service = new RelatorioEmprestimosService()
    const stream = await service.gerarPdfStream('alunos', { anoInicio: 2020, anoFim: 2020 })
    const pdf = await consumirStreamPdf(stream as Readable)

    assert.include(textoDoPdf(pdf), 'Nenhum registro de empréstimo encontrado para o ano de 2020.')
  })
})
