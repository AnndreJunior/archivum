import type { Readable } from 'node:stream'
import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import PDFDocument from 'pdfkit'

/**
 * Tipos de relatório de empréstimos disponíveis para geração em PDF.
 */
export const TIPOS_RELATORIO = ['livros', 'salas', 'alunos'] as const

export type TipoRelatorio = (typeof TIPOS_RELATORIO)[number]

/**
 * Intervalo de anos (inclusivo) usado para filtrar os empréstimos pelo ano
 * da data de retirada exibida na listagem.
 */
export type PeriodoRelatorio = {
  anoInicio: number
  anoFim: number
}

/**
 * Linha de um ranking de empréstimos.
 */
export type LinhaRelatorio = {
  descricao: string
  total: number
}

/**
 * Dados consolidados de um relatório de empréstimos.
 */
export type DadosRelatorio = {
  titulo: string
  coluna: string
  periodo: string
  linhas: LinhaRelatorio[]
}

/**
 * Configuração de apresentação de cada tipo de relatório.
 */
const DEFINICOES: Record<TipoRelatorio, { titulo: string; coluna: string }> = {
  livros: { titulo: 'Livros mais emprestados', coluna: 'Livro' },
  salas: { titulo: 'Salas com mais empréstimos', coluna: 'Sala' },
  alunos: { titulo: 'Alunos com mais empréstimos', coluna: 'Aluno' },
}

/**
 * Quantidade máxima de posições exibidas em cada ranking.
 */
const LIMITE_RANKING = 10

const MARGEM = 50
const COR_TEXTO = '#111827'
const COR_SUAVE = '#6b7280'
const COR_LINHA = '#e5e7eb'
const COR_CABECALHO = '#f3f4f6'
const COR_MARCA = '#00314d'

type RegistroComTotal = {
  total: string | number
}

/**
 * Nome de exibição do nível escolar.
 */
function rotuloNivel(nivel: string): string {
  return nivel === 'medio' ? 'Ensino médio' : 'Ensino fundamental'
}

/**
 * Relatórios de empréstimos: consolidações e geração de PDF em stream.
 *
 * O recorte de período usa a data de retirada exibida na listagem. Como a
 * listagem mostra `data_retirada - 1 dia` (a coluna é armazenada um dia à
 * frente), o intervalo filtrado no banco é deslocado em um dia.
 */
export default class RelatorioEmprestimosService {
  constructor(readonly agora: () => DateTime = () => DateTime.now()) {}

  /**
   * Consolida o ranking de empréstimos do período para o tipo informado.
   */
  async gerarDados(tipo: TipoRelatorio, periodo: PeriodoRelatorio): Promise<DadosRelatorio> {
    let linhas: LinhaRelatorio[]

    switch (tipo) {
      case 'livros':
        linhas = await this.rankingLivros(periodo)
        break
      case 'salas':
        linhas = await this.rankingSalas(periodo)
        break
      case 'alunos':
        linhas = await this.rankingAlunos(periodo)
        break
    }

    return {
      titulo: DEFINICOES[tipo].titulo,
      coluna: DEFINICOES[tipo].coluna,
      periodo: this.descricaoPeriodo(periodo),
      linhas,
    }
  }

  /**
   * Gera o PDF do relatório como um stream pronto para ser enviado na resposta.
   */
  async gerarPdfStream(tipo: TipoRelatorio, periodo: PeriodoRelatorio): Promise<Readable> {
    const dados = await this.gerarDados(tipo, periodo)
    return this.montarPdf(dados, periodo)
  }

  /**
   * Ranking dos livros (obras) por total de empréstimos, somando todos os
   * exemplares de cada livro.
   */
  private async rankingLivros(periodo: PeriodoRelatorio): Promise<LinhaRelatorio[]> {
    const registros = (await this.consultaBase(periodo)
      .join('exemplar', 'exemplar.id', 'emprestimo.exemplar_id')
      .join('livro', 'livro.id', 'exemplar.livro_id')
      .select('livro.titulo')
      .count('emprestimo.id as total')
      .groupBy('livro.id', 'livro.titulo')
      .orderBy('total', 'desc')
      .orderBy('livro.titulo', 'asc')
      .limit(LIMITE_RANKING)) as Array<RegistroComTotal & { titulo: string }>

    return registros.map((registro) => ({
      descricao: registro.titulo,
      total: Number(registro.total),
    }))
  }

  /**
   * Ranking das salas (ano escolar + turma + nível) por total de empréstimos.
   */
  private async rankingSalas(periodo: PeriodoRelatorio): Promise<LinhaRelatorio[]> {
    const registros = (await this.consultaBase(periodo)
      .join('aluno', 'aluno.id', 'emprestimo.aluno_id')
      .select('aluno.ano_escolar', 'aluno.turma', 'aluno.nivel')
      .count('emprestimo.id as total')
      .groupBy('aluno.ano_escolar', 'aluno.turma', 'aluno.nivel')
      .orderBy('total', 'desc')
      .orderBy('aluno.ano_escolar', 'asc')
      .orderBy('aluno.turma', 'asc')
      .orderBy('aluno.nivel', 'asc')
      .limit(LIMITE_RANKING)) as Array<
      RegistroComTotal & { ano_escolar: number; turma: string; nivel: string }
    >

    return registros.map((registro) => ({
      descricao: `${registro.ano_escolar}º ano · Turma ${registro.turma} (${rotuloNivel(registro.nivel)})`,
      total: Number(registro.total),
    }))
  }

  /**
   * Ranking global dos alunos por total de empréstimos, sem agrupar por sala.
   * Cada linha exibe nome, matrícula, ano escolar, turma e nível do aluno.
   */
  private async rankingAlunos(periodo: PeriodoRelatorio): Promise<LinhaRelatorio[]> {
    const registros = (await this.consultaBase(periodo)
      .join('aluno', 'aluno.id', 'emprestimo.aluno_id')
      .select('aluno.nome', 'aluno.matricula', 'aluno.ano_escolar', 'aluno.turma', 'aluno.nivel')
      .count('emprestimo.id as total')
      .groupBy(
        'aluno.id',
        'aluno.nome',
        'aluno.matricula',
        'aluno.ano_escolar',
        'aluno.turma',
        'aluno.nivel'
      )
      .orderBy('total', 'desc')
      .orderBy('aluno.nome', 'asc')
      .limit(LIMITE_RANKING)) as Array<
      RegistroComTotal & {
        nome: string
        matricula: string
        ano_escolar: number
        turma: string
        nivel: string
      }
    >

    return registros.map((registro) => ({
      descricao: `${registro.nome} (${registro.matricula}) · ${registro.ano_escolar}º ano · Turma ${registro.turma} (${rotuloNivel(registro.nivel)})`,
      total: Number(registro.total),
    }))
  }

  /**
   * Consulta de empréstimos filtrada pelo período informado.
   *
   * Apenas empréstimos devolvidos entram nos relatórios; empréstimos ativos
   * (pendentes), mesmo dentro do prazo de devolução, não são contabilizados.
   *
   * O intervalo usa a data de retirada exibida na listagem, que é a coluna
   * `data_retirada` menos um dia. Assim, o primeiro dia exibido do período
   * (`anoInicio-01-01`) corresponde a `anoInicio-01-02` no banco, e o último
   * dia exibido (`anoFim-12-31`) corresponde a `(anoFim+1)-01-01`.
   */
  private consultaBase(periodo: PeriodoRelatorio) {
    return db
      .from('emprestimo')
      .where('emprestimo.status', 'devolvido')
      .whereBetween('emprestimo.data_retirada', [
        `${periodo.anoInicio}-01-02`,
        `${periodo.anoFim + 1}-01-01`,
      ])
  }

  /**
   * Texto do período exibido no PDF: apenas o ano ou o intervalo "AAAA - AAAA".
   */
  private descricaoPeriodo(periodo: PeriodoRelatorio): string {
    if (periodo.anoInicio === periodo.anoFim) {
      return String(periodo.anoInicio)
    }

    return `${periodo.anoInicio} - ${periodo.anoFim}`
  }

  /**
   * Monta o documento PDF e encerra a escrita para liberar o stream.
   */
  private montarPdf(dados: DadosRelatorio, periodo: PeriodoRelatorio): PDFKit.PDFDocument {
    const documento = new PDFDocument({
      size: 'A4',
      margins: { top: MARGEM, bottom: MARGEM, left: MARGEM, right: MARGEM },
      compress: false,
      info: {
        Title: `Archivum — ${dados.titulo}`,
        Author: 'Archivum',
      },
    })

    this.escreverCabecalho(documento, dados)

    if (dados.linhas.length === 0) {
      this.escreverMensagemVazia(documento, periodo)
    } else {
      this.escreverTabela(documento, dados)
    }

    documento.end()
    return documento
  }

  /**
   * Cabeçalho do PDF com a marca, o título do relatório, o período e a data
   * de geração.
   */
  private escreverCabecalho(documento: PDFKit.PDFDocument, dados: DadosRelatorio) {
    const geradoEm = this.agora().toFormat('dd/MM/yyyy')

    documento.fillColor(COR_MARCA).font('Helvetica-Bold').fontSize(11).text('Archivum')
    documento.moveDown(0.4)
    documento.fillColor(COR_TEXTO).font('Helvetica-Bold').fontSize(20).text(dados.titulo)
    documento.moveDown(0.3)
    documento
      .fillColor(COR_SUAVE)
      .font('Helvetica')
      .fontSize(10)
      .text(`Período: ${dados.periodo} · Gerado em ${geradoEm}`)
    documento.moveDown(0.8)

    const y = documento.y
    documento
      .moveTo(MARGEM, y)
      .lineTo(documento.page.width - MARGEM, y)
      .lineWidth(1)
      .strokeColor(COR_LINHA)
      .stroke()
    documento.moveDown(1)
  }

  /**
   * Mensagem exibida quando o período não possui empréstimos registrados.
   */
  private escreverMensagemVazia(documento: PDFKit.PDFDocument, periodo: PeriodoRelatorio) {
    const mensagem =
      periodo.anoInicio === periodo.anoFim
        ? `Nenhum registro de empréstimo encontrado para o ano de ${periodo.anoInicio}.`
        : `Nenhum registro de empréstimo encontrado para o intervalo de ${periodo.anoInicio} a ${periodo.anoFim}.`

    documento
      .fillColor(COR_TEXTO)
      .font('Helvetica')
      .fontSize(11)
      .text(mensagem, { width: this.larguraConteudo(documento) })
  }

  /**
   * Tabela do ranking com posição, descrição e total de empréstimos,
   * redimensionando linhas longas e repetindo o cabeçalho em novas páginas.
   */
  private escreverTabela(documento: PDFKit.PDFDocument, dados: DadosRelatorio) {
    const larguraConteudo = this.larguraConteudo(documento)
    const larguraPosicao = 30
    const larguraTotal = 90
    const espacamento = 10
    const larguraDescricao = larguraConteudo - larguraPosicao - larguraTotal - espacamento * 2
    const xPosicao = MARGEM
    const xDescricao = MARGEM + larguraPosicao + espacamento
    const xTotal = MARGEM + larguraConteudo - larguraTotal
    const limiteInferior = documento.page.height - documento.page.margins.bottom

    const desenharCabecalho = () => {
      const y = documento.y
      const altura = 24

      documento.rect(MARGEM, y, larguraConteudo, altura).fillColor(COR_CABECALHO).fill()
      documento
        .fillColor(COR_SUAVE)
        .font('Helvetica-Bold')
        .fontSize(9)
        .text('#', xPosicao + 6, y + 7, { width: larguraPosicao - 6 })
        .text(dados.coluna, xDescricao, y + 7, { width: larguraDescricao })
        .text('Empréstimos', xTotal, y + 7, { width: larguraTotal - 6, align: 'right' })
      documento.y = y + altura
      documento.moveDown(0.2)
    }

    desenharCabecalho()

    dados.linhas.forEach((linha, indice) => {
      documento.font('Helvetica').fontSize(10)
      const alturaDescricao = documento.heightOfString(linha.descricao, { width: larguraDescricao })
      const alturaLinha = Math.max(alturaDescricao, 12) + 12

      if (documento.y + alturaLinha > limiteInferior) {
        documento.addPage()
        desenharCabecalho()
      }

      const y = documento.y
      documento
        .fillColor(COR_TEXTO)
        .font('Helvetica')
        .fontSize(10)
        .text(String(indice + 1), xPosicao + 6, y + 6, { width: larguraPosicao - 6 })
        .text(linha.descricao, xDescricao, y + 6, { width: larguraDescricao })
        .font('Helvetica-Bold')
        .text(String(linha.total), xTotal, y + 6, { width: larguraTotal - 6, align: 'right' })

      const yLinha = y + alturaLinha
      documento
        .moveTo(MARGEM, yLinha)
        .lineTo(MARGEM + larguraConteudo, yLinha)
        .lineWidth(0.5)
        .strokeColor(COR_LINHA)
        .stroke()
      documento.y = yLinha
    })
  }

  /**
   * Largura útil da página descontadas as margens laterais.
   */
  private larguraConteudo(documento: PDFKit.PDFDocument): number {
    return documento.page.width - MARGEM * 2
  }
}
