/**
 * Tarefa 25a da Nunn (conferência com o pacote real): onde uma pessoa lê o nome do livro, a Nunn é «Nunn», nunca a sigla
 * `NUNN` (`rotuloDoLivro`). No pacote sintético o `TESTEN` fica `TESTEN`, e por isso o pacote real mostrava a sigla na aba e
 * nos cabeçalhos das Coleções (`rotuloDaObra`), no cartão do ponto do mapa («10 do texto do NUNN»), nas «Outras grafias» do
 * sítio («NUNN, p. 209») e no filtro «Publicação» da Busca. Os outros livros continuam com a sigla e o volume.
 */
import { rotuloDaPublicacaoNaFaceta } from '../busca/consulta'
import { textoDoTexto } from '../sitios/CartaoDoPonto'
import { textoDosLivros } from '../sitios/Grafias'
import { chaveDaObra, rotuloDaObra } from '../telas/obras'

describe('o nome do livro nas telas fora da leitura', () => {
  it('a obra das Coleções e da trilha do grupo: «Nunn»; a chave fica a sigla; o IPIAO e o TESTEN como antes', () => {
    expect(rotuloDaObra('NUNN', '')).toBe('Nunn')
    expect(chaveDaObra('NUNN', '')).toBe('NUNN')
    expect(rotuloDaObra('IPIAO', 'II')).toBe('IPIAO II')
    expect(rotuloDaObra('TESTEN', '')).toBe('TESTEN')
  })

  it('o cartão do ponto do mapa: «10 do texto da obra» com o nome do livro', () => {
    expect(textoDoTexto({ n: 10, livros: ['NUNN'] })).toBe(', 10 do texto do Nunn')
    expect(textoDoTexto({ n: 2, livros: ['TESTEG'] })).toBe(', 2 do texto do TESTEG')
    expect(textoDoTexto({ n: 3, livros: ['NUNN', 'TESTEG'] })).toBe(', 3 do texto')
    expect(textoDoTexto({ n: 0, livros: [] })).toBe('')
  })

  it('as «Outras grafias» do sítio: «IPIAO, p. 270; Nunn, p. 209»', () => {
    expect(textoDosLivros([{ sigla: 'IPIAO', pagina: '270' }, { sigla: 'NUNN', pagina: '209' }, { sigla: 'NUNN', pagina: null }])).toBe(
      'IPIAO, p. 270; Nunn, p. 209; Nunn',
    )
  })

  it('o filtro «Publicação» da Busca', () => {
    expect(rotuloDaPublicacaoNaFaceta('NUNN', 'NUNN')).toBe('Nunn')
    expect(rotuloDaPublicacaoNaFaceta('NUNN')).toBe('Nunn')
    expect(rotuloDaPublicacaoNaFaceta('IPIAO', 'IPIAO')).toBe('IPIAO')
    expect(rotuloDaPublicacaoNaFaceta('SKC', 'SKC')).toBe('SKC')
  })
})
