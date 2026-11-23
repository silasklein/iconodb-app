/** Tarefa 24a da Nunn: a voz da leitura separa o livro e o número também no rótulo impresso («Nunn Gl. 12»). */
import { partesDaFonte } from './rotulos'

describe('partesDaFonte', () => {
  it('a sigla e o resto, como antes; e «Nunn» com o apelido, para a publicação NUNN', () => {
    expect(partesDaFonte('TESTE I: 2', 'TESTE')).toEqual({ sigla: 'TESTE', resto: 'I: 2' })
    expect(partesDaFonte('TESTEN Gl. 13a', 'TESTEN')).toEqual({ sigla: 'TESTEN', resto: 'Gl. 13a' })
    expect(partesDaFonte('Nunn Gl. 12', 'NUNN')).toEqual({ sigla: 'Nunn', resto: 'Gl. 12' })
    expect(partesDaFonte('Nunn Tf. 9,1', 'NUNN')).toEqual({ sigla: 'Nunn', resto: 'Tf. 9,1' })
    expect(partesDaFonte('GGG: 3', 'GGG')).toEqual({ sigla: 'GGG: 3', resto: '' })
  })
})
