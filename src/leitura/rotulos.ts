/**
 * As etiquetas do tipo do passo da leitura de uma obra de catálogo (plano «O IPIAO lido no formato do §»): junto do título e
 * no pé da página de leitura (Tarefa 4) e na linha da página de introdução achada pela busca (Tarefa 5, desenho 3).
 */
import type { TipoDeTexto } from './ordem'

export const ROTULO_DO_TIPO: Record<TipoDeTexto | 'entrada' | 'nota', string> = {
  'introducao-geral': 'Introdução geral',
  panorama: 'Panorama do período',
  grupo: 'Introdução do grupo',
  subcolecao: 'Introdução da subcoleção',
  capitulo: 'Capítulo',
  secao: 'Seção',
  apendice: 'Apêndice',
  entrada: 'Entrada do catálogo',
  nota: 'Nota',
}

/** O nome de cada campo do catálogo, pela categoria dele. */
export const ROTULO_DO_CAMPO: Record<number, string> = {
  0: 'Aparato',
  3: 'Sítio e achado',
  4: 'Datação',
  5: 'Descrição',
  6: 'Medidas',
  7: 'Acervo e publicação',
  8: 'Paralelos',
  9: 'Peso',
  10: 'Estado de conservação',
  11: 'Material',
}

/**
 * O nome do livro onde uma pessoa o lê (Tarefa 23 da Nunn): os títulos, a trilha e as linhas da fonte da leitura. A Nunn é
 * «Nunn», como nas telas aprovadas, não a sigla `NUNN`; o MAQ II (Muller 2016) é «MAQ II», com espaço (pedido do usuário,
 * 17/12/2026), não a sigla `MAQII`; os outros livros são a sigla (no pacote sintético, o `TESTEN` faz as
 * vezes da Nunn e fica `TESTEN`).
 */
const NOME_DO_LIVRO: Record<string, string> = { NUNN: 'Nunn', MAQII: 'MAQ II', KLEIN: 'SKC' }

/** As publicações do próprio usuário no pacote (cada uma é um capítulo): aparecem como «SKC» (pedido dele, 23/12/2026), na aba SKC. */
export const PUBLICACOES_SKC = 'KLEIN'

export const rotuloDoLivro = (sigla: string): string => NOME_DO_LIVRO[sigla] ?? sigla
