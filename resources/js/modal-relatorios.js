/**
 * Modal de geração de relatórios PDF da página de empréstimos.
 *
 * O download em si é feito pelo próprio formulário GET do modal; aqui só
 * controlamos a abertura/fechamento e o tipo de relatório selecionado.
 */
export function modalRelatorios({ tipoInicial = 'livros', abertoInicial = false } = {}) {
  return {
    aberto: abertoInicial,
    tipo: tipoInicial,

    abrir() {
      this.aberto = true
    },

    fechar() {
      this.aberto = false
    },
  }
}
