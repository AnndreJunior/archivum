import type { Readable } from 'node:stream'

/**
 * Consome um stream de PDF e devolve o buffer completo.
 */
export async function consumirStreamPdf(stream: Readable): Promise<Buffer> {
  const partes: Buffer[] = []

  for await (const parte of stream) {
    partes.push(Buffer.isBuffer(parte) ? parte : Buffer.from(parte))
  }

  return Buffer.concat(partes)
}

/**
 * Extrai o texto legível de um PDF gerado pelo PDFKit sem compressão.
 *
 * O PDFKit escreve os textos como strings hexadecimais dentro dos streams de
 * conteúdo. Decodificamos cada bloco em Latin-1 (mesma faixa do WinAnsi
 * usado pelas fontes padrão) e concatenamos os fragmentos na ordem.
 */
export function textoDoPdf(pdf: Buffer | string): string {
  const conteudo = Buffer.isBuffer(pdf) ? pdf.toString('latin1') : pdf
  const fragmentos = [...conteudo.matchAll(/<([0-9a-f]+)>/gi)].map(([, hex]) =>
    Buffer.from(hex, 'hex').toString('latin1')
  )

  return fragmentos.join('')
}
