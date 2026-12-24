import vine from '@vinejs/vine'
import { DateTime } from 'luxon'
import { TIPOS_RELATORIO } from '#services/relatorio_emprestimos_service'

/**
 * Validação dos parâmetros do relatório de empréstimos em PDF.
 *
 * `anoInicio` e `anoFim` filtram pelo ano da data de retirada exibida na
 * listagem; quando omitidos, o controller assume o ano atual.
 */
const ANO_MINIMO = 1900
const ANO_ATUAL = DateTime.now().year

/**
 * Regra cruzada: o ano inicial não pode ser maior que o ano final.
 */
const periodoValido = vine.createRule((value, _options, field) => {
  if (!field.isValid) {
    return
  }

  const anoFim = Number(field.data.anoFim)

  if (Number.isFinite(anoFim) && Number(value) > anoFim) {
    field.report('O ano inicial não pode ser maior que o ano final.', 'periodoInvalido', field)
  }
})

/**
 * Validador usado na geração dos relatórios de empréstimos.
 */
export const relatorioValidator = vine.create({
  tipo: vine.enum(TIPOS_RELATORIO),
  anoInicio: vine.number().withoutDecimals().min(ANO_MINIMO).max(ANO_ATUAL).use(periodoValido()),
  anoFim: vine.number().withoutDecimals().min(ANO_MINIMO).max(ANO_ATUAL),
})
