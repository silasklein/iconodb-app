/**
 * A língua do original vem do dado (10/12/2026: a MAQ é em francês, a KATZ em inglês; o app supunha o alemão). Primeiro as
 * peças puras (src/banco/linguas.ts, os nomes das colunas, o botão «Mostrar o original…»); depois o pacote sintético com o
 * `TESTEN` (o livro em capítulos, como a MAQ) em francês e o `TESTE` (o catálogo) em inglês (`pacoteEmOutraLingua`, uma
 * cópia temporária): a língua chega às consultas e às telas, e o `TESTEG` (alemão) fica como antes. Tudo inventado.
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteEmOutraLingua } from '../../tests/suporte/pacoteEmOutraLingua'
import { rotuloDoOriginal } from '../cssl/integracao'
import { esquecerPreferenciasDaMemoria } from '../leitura/preferencias'
import { abaDaColuna, langDaColuna, nomeDaColuna } from '../paragrafo/pecas'
import { tituloDaSecao } from '../leitura/ordemDosCapitulos'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { esquecerAbaDaLeitura, Leitura, ROTA_DA_LEITURA_DA_ENTRADA, ROTA_DA_LEITURA_DO_TRECHO } from '../telas/Leitura'
import { Item } from '../telas/Item'
import { abrirBanco, usarMotor } from './cliente'
import { item, tituloDaLegenda } from './consultas'
import { passoDaLeitura, rotaDoTrecho } from './leitura'
import { comArtigo, LINGUA_PADRAO, linguaDaObra, linguaDoId, nomeDaLingua, nomeDaLinguaMaiusculo, normalizarLingua, registrarLinguasDasObras, siglaDaLingua, siglaDoId } from './linguas'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

describe('as peças puras da língua do original', () => {
  afterEach(() => registrarLinguasDasObras([]))

  it('normaliza o código e cai no alemão quando o dado não diz', () => {
    expect(normalizarLingua('fr')).toBe('fr')
    expect(normalizarLingua('fr-FR')).toBe('fr')
    expect(normalizarLingua(' EN ')).toBe('en')
    expect(normalizarLingua(null)).toBe(LINGUA_PADRAO)
    expect(normalizarLingua('')).toBe('de')
    expect(normalizarLingua('???')).toBe('de')
  })

  it('o nome em português, com artigo, maiúsculo e a sigla da aba', () => {
    expect([nomeDaLingua('de'), nomeDaLingua('fr'), nomeDaLingua('en')]).toEqual(['alemão', 'francês', 'inglês'])
    expect(comArtigo('fr')).toBe('o francês')
    expect(comArtigo('en')).toBe('o inglês')
    expect(nomeDaLinguaMaiusculo('fr')).toBe('Francês')
    expect(siglaDaLingua('fr')).toBe('FR')
    // uma língua fora da lista mostra o código
    expect(nomeDaLingua('cy')).toBe('cy')
  })

  it('a língua de cada obra registrada ao abrir; a sigla de um trecho ou de um item', () => {
    registrarLinguasDasObras([{ sigla: 'MAQ', lingua: 'fr' }, { sigla: 'KATZ', lingua: 'en' }, { sigla: 'GGG', lingua: 'de' }, { sigla: 'IPIAO' }])
    expect(linguaDaObra('MAQ')).toBe('fr')
    expect(linguaDaObra('KATZ')).toBe('en')
    expect(linguaDaObra('IPIAO')).toBe('de')
    expect(linguaDaObra('SKC')).toBe('de')
    expect(linguaDaObra(null)).toBe('de')
    expect(siglaDoId('PA-MAQ-001-cat-1')).toBe('MAQ')
    expect(siglaDoId('KATZ-2.001')).toBe('KATZ')
    expect(siglaDoId('CSSL-1234')).toBeNull()
    expect(linguaDoId('PA-MAQ-PlI-cap-1')).toBe('fr')
    expect(linguaDoId('PA-KATZ-K1-txt-3')).toBe('en')
    expect(linguaDoId('GGG-0002')).toBe('de')
    expect(linguaDoId(undefined)).toBe('de')
  })

  it('as colunas da leitura: a coluna do original leva a língua da obra; o português e a tradução inglesa ficam', () => {
    expect([nomeDaColuna('de', 'fr'), abaDaColuna('de', 'fr'), langDaColuna('de', 'fr')]).toEqual(['Francês', 'FR', 'fr'])
    expect([nomeDaColuna('de', 'en'), abaDaColuna('de', 'en'), langDaColuna('de', 'en')]).toEqual(['Inglês', 'EN', 'en'])
    expect([nomeDaColuna('de'), abaDaColuna('de'), langDaColuna('de')]).toEqual(['Alemão', 'DE', 'de'])
    expect([nomeDaColuna('pt', 'fr'), abaDaColuna('pt', 'fr'), langDaColuna('pt', 'fr')]).toEqual(['Português', 'PT', 'pt-BR'])
    expect(nomeDaColuna('en', 'de')).toBe('Inglês')
  })

  it('o botão do item: a língua dos livros do objeto; sem nenhuma, o alemão de antes', () => {
    expect(rotuloDoOriginal([])).toBe('Mostrar o original alemão')
    expect(rotuloDoOriginal([], ['fr'])).toBe('Mostrar o original francês')
    expect(rotuloDoOriginal([], ['en'])).toBe('Mostrar o original inglês')
    expect(rotuloDoOriginal([], ['de', 'fr'])).toBe('Mostrar os originais (alemão e francês)')
  })

  it('o título da seção do livro em capítulos: «Kap.» na Nunn (alemão), «Cap.» na MAQ e na KATZ', () => {
    expect(tituloDaSecao('K2.B.III.2', [])).toBe('Kap. 2 · B. III. 2')
    expect(tituloDaSecao('K1.A', [], 'fr')).toBe('Cap. 1 · A')
    expect(tituloDaSecao('K1', [], 'en')).toBe('Cap. 1')
  })

  it('o título da legenda sem o rótulo impresso: «Abb.» da Nunn, «Pl.» da MAQ e «Fig.» da KATZ', () => {
    expect(tituloDaLegenda('Abb. 1: Molde de uma terracota')).toBe('Molde de uma terracota')
    expect(tituloDaLegenda('Mapa 11.1 Distribuição de teste')).toBe('Distribuição de teste')
    expect(tituloDaLegenda('Pl. XVIII — Assur, temple d’Ishtar')).toBe('Assur, temple d’Ishtar')
    expect(tituloDaLegenda('Fig. 1.1. Sites where shrine models were found')).toBe('Sites where shrine models were found')
    // a legenda em linhas (passo 4, 23/12/2026): o título, sem as partes nem os créditos; a prancha com fotos numeradas, inteira
    expect(tituloDaLegenda('Fig. 7: Moldes de teste.\na: um molde.\nCréditos: a: Museu de Teste.')).toBe('Moldes de teste.')
    expect(tituloDaLegenda('Prancha 8:\n1. Um suporte.\n2. Outro.')).toBe('Prancha 8:\n1. Um suporte.\n2. Outro.')
  })
})

function abrirLeitura(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path={ROTA_DA_LEITURA_DO_TRECHO} element={<Leitura />} />
        <Route path={ROTA_DA_LEITURA_DA_ENTRADA} element={<Leitura />} />
      </Routes>
    </MemoryRouter>,
  )
}

function abrirItem(numero: string) {
  return render(
    <MemoryRouter initialEntries={[`/item/${numero}`]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}

const SECAO = rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1')

describe('o original em francês (o livro em capítulos, como a MAQ) e em inglês (o catálogo, como a KATZ)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ raiz: await pacoteEmOutraLingua({ TESTEN: 'fr', TESTE: 'en' }) }))
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => {
    usarMotor(null)
    registrarLinguasDasObras([])
  })
  afterEach(() => {
    instalarMatchMedia(375)
    localStorage.clear()
    esquecerPreferenciasDaMemoria()
    esquecerAbaDaLeitura()
  })

  it('o banco abre com a língua de cada obra (`publication.language`); o livro alemão continua alemão', async () => {
    const estado = await abrirBanco()
    expect(estado).toMatchObject({ estado: 'aberto' })
    const linguas = Object.fromEntries((estado.estado === 'aberto' ? estado.publicacoes : []).map((p) => [p.sigla, p.lingua]))
    expect(linguas).toMatchObject({ TESTEN: 'fr', TESTE: 'en', TESTEG: 'de', TESTEGEN: 'en' })
    expect(linguaDaObra('TESTEN')).toBe('fr')
    expect(linguaDaObra('TESTEG')).toBe('de')
  })

  it('as consultas levam a língua: o passo da leitura e as leituras e a ficha do item', async () => {
    const passo = await passoDaLeitura('TESTEN', { trecho: 'PA-TESTEN-K2.B.III.2-txt-1' })
    expect(passo?.lingua).toBe('fr')
    expect(passo?.titulo).toBe('Cap. 2 · B. III. 2')
    const d = await item('PE00004')
    expect(d?.leituras.map((l) => l.lingua)).toEqual(d?.leituras.map(() => 'fr'))
    expect(d?.leituras.length).toBeGreaterThan(0)
    expect(d?.catalogo.every((c) => c.lingua === 'fr')).toBe(true)
    const doCatalogo = await item('CA00001')
    expect(doCatalogo?.leituras[0]?.lingua).toBe('en')
  })

  it('a leitura no computador: a coluna «Francês», com `lang="fr"`, e «Fechar o francês»', async () => {
    instalarMatchMedia(1280)
    abrirLeitura(SECAO)
    const coluna = await screen.findByRole('region', { name: 'Francês' })
    expect(coluna).toHaveAttribute('lang', 'fr')
    expect(screen.queryByRole('region', { name: 'Alemão' })).toBeNull()
    expect(within(coluna).getByRole('button', { name: 'Fechar o francês' })).toBeInTheDocument()
  })

  it('a leitura no celular: as abas PT · FR', async () => {
    instalarMatchMedia(375)
    abrirLeitura(SECAO)
    expect(await screen.findByRole('tab', { name: 'FR' })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: 'DE' })).toBeNull()
  })

  it('o item da obra francesa: «Mostrar o original francês»; o da obra inglesa: «Mostrar o original inglês»', async () => {
    instalarMatchMedia(1280)
    const { unmount } = abrirItem('PE00004')
    expect(await screen.findByRole('button', { name: 'Mostrar o original francês', hidden: true })).toBeInTheDocument()
    unmount()
    abrirItem('CA00001')
    await waitFor(() => expect(screen.getByRole('button', { name: /Mostrar o original inglês|Mostrar os originais/, hidden: true })).toBeInTheDocument())
  })
})
