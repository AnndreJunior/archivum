import { Exception } from '@adonisjs/core/exceptions'

/**
 * Empréstimo já atingiu o limite de renovações permitidas.
 */
export default class LimiteRenovacoesException extends Exception {
  static status = 400
  static code = 'E_LIMITE_RENOVACOES'
  static message = 'Empréstimo já atingiu o limite de 3 renovações'
}
