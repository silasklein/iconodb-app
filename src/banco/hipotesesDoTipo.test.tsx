/**
 * O que um livro diz de um tipo inteiro (Herrmann, 27/12/2026; `hipotese_do_tipo`: a hipótese e a seção do tipo), sobre o pacote sintético com a tabela criada
 * aqui: uma hipótese sobre a seção GR-TESTE-I-01 (três peças), que tem por alvo a primeira. Vale em cada peça, marcada, e conta uma vez. Tudo inventado.
 */
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { buscar } from '../busca/consulta'
import { tabelaDoPacote } from '../busca/fold'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { executar, usarMotor } from './cliente'
import { grupo, item, numerosDosItens, objetosDosTermos, objetosDosVerbetes, verbete } from './consultas'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const PECAS = ['TESTE-0001', 'TESTE-0002', 'TESTE-0003']

async function comTipo(modalidade = 'asserted') {
  usarMotor(await bancoDeTeste({ escrita: true }))
  await executar(`CREATE TABLE pub_TESTE.hipotese_do_tipo (hypothesis_id TEXT PRIMARY KEY, group_id TEXT NOT NULL)`)
  await executar(
    `INSERT INTO pub_TESTE.hypothesis (id, target_type, target_id, level, modality, source, publication, locator, passage_id, quote, quote_start, quote_end, verification)
     SELECT 'HY-900099', 'item', 'TESTE-0001', 'iconological', '${modalidade}', 'publication', 'TESTE', 'TESTE I, § 1', passage_id, quote, quote_start, quote_end, 'recorded' FROM pub_TESTE.hypothesis WHERE id = 'HY-900001'`,
  )
  await executar(`INSERT INTO pub_TESTE.hypothesis_term VALUES ('HY-900099', 'GL-900005', 1)`)
  await executar(`INSERT INTO pub_TESTE.hipotese_do_tipo VALUES ('HY-900099', 'GR-TESTE-I-01')`)
}
const objetosDe = async (itens: string[]) => [...(await numerosDosItens(itens)).values()].sort()

describe('o que o livro diz de um tipo inteiro', () => {
  beforeEach(() => instalarMatchMedia(375))

  it('aparece em cada peça do tipo, com o nome dele e quantas peças tem, e não nas de outro', async () => {
    await comTipo()
    for (const i of PECAS) {
      const d = (await item((await numerosDosItens([i])).get(i)!))!
      const h = d.hipotesesPorNivel.iconological.find((x) => x.id === 'HY-900099')
      expect(h?.doTipo, i).toEqual({ grupo: 'GR-TESTE-I-01', titulo: 'Animais de teste e figuras de prova', pecas: 3 })
    }
    const outra = (await item((await numerosDosItens(['TESTE-0005'])).get('TESTE-0005')!))!
    expect(Object.values(outra.hipotesesPorNivel).flat().map((x) => x.id)).not.toContain('HY-900099')
  })

  it('o verbete e a busca acham todas as peças; a que o livro só questiona não conta', async () => {
    await comTipo()
    const v = (await verbete('GL-900005'))!
    expect(v.hipoteses.filter((h) => h.id === 'HY-900099')).toHaveLength(1)
    const esperados = await objetosDe(PECAS)
    expect(v.objetos.map((o) => o.numero)).toEqual(expect.arrayContaining(esperados))
    expect([...(await objetosDosTermos(['GL-900005'])).get('GL-900005')!].sort()).toEqual(expect.arrayContaining(esperados))
    expect((await objetosDosVerbetes()).get('GL-900005')).toBe(new Set(v.objetos.map((o) => o.numero)).size)
    await comTipo('questioned')
    const semDuvida = (await objetosDosTermos(['GL-900005'], true)).get('GL-900005')
    expect([...(semDuvida ?? [])]).not.toEqual(expect.arrayContaining(esperados))
  })

  it('conta uma vez na seção do tipo, e não na do subtipo da peça que é o alvo', async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    const antes = [(await grupo('GR-TESTE-I-01'))!.hipoteses, (await grupo('GR-TESTE-I-01-01'))!.hipoteses]
    await comTipo()
    expect([(await grupo('GR-TESTE-I-01'))!.hipoteses, (await grupo('GR-TESTE-I-01-01'))!.hipoteses]).toEqual([antes[0]! + 1, antes[1]])
  })

  it('a busca pelo termo traz todas', async () => {
    await comTipo()
    usarFoldDoPacoteSintetico()
    const nome = (await verbete('GL-900005'))!.pt!
    const r = await buscar(nome, { escopo: 'tudo', filtros: {}, tabela: await tabelaDoPacote() })
    expect(r.objetos.map((o) => o.numero)).toEqual(expect.arrayContaining(await objetosDe(PECAS)))
  })

  it('na página da peça a linha diz «sobre o tipo», e o painel leva à seção dele', async () => {
    await comTipo()
    const numero = (await numerosDosItens(['TESTE-0002'])).get('TESTE-0002')!
    renderizarRota(`/item/${numero}`)
    await userEvent.click(await screen.findByRole('button', { name: /Hipóteses por nível/ }))
    const secao = await screen.findByRole('region', { name: 'Hipóteses por nível' })
    const linha = secao.querySelector<HTMLElement>('[data-hipotese-linha="HY-900099"]')!
    expect(linha).toHaveTextContent('sobre o tipo')
    await userEvent.click(linha)
    const link = await screen.findByRole('link', { name: 'Animais de teste e figuras de prova' })
    expect(link.getAttribute('href')).toContain('/grupo/GR-TESTE-I-01')
    expect(link.parentElement).toHaveTextContent('o tipo inteiro: Animais de teste e figuras de prova (3 peças)')
  }, 15000)
})
