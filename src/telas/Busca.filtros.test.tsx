/**
 * A busca avançada na tela (26/12/2026), sobre o pacote sintético: no celular, a lista de filtros, o grupo e o resultado, e o Voltar de cada
 * um; no computador, a coluna. Tudo TESTE.
 */
import { rmSync } from 'node:fs'
import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { buscasGuardadas, excluirBusca } from '../busca/guardadas'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { irPara, renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { esquecerSanfonas } from '../ui/sanfonas'
import { estadoAtual, receberEventos } from '../usuario/estado'
import { A, ev, T0 } from '../../tests/suporte/eventosDeTeste'
import { lerAno } from './FiltrosDaBusca'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let raiz: string
beforeAll(async () => {
  raiz = await pacoteComSql({
    comum: `CREATE TABLE objeto_filtro (chave TEXT, valor TEXT, objeto TEXT); CREATE TABLE filtro_valor (chave TEXT, valor TEXT, rotulo TEXT, ordem INTEGER);
      CREATE TABLE objeto_anos (objeto TEXT, de INTEGER, ate INTEGER); INSERT INTO objeto_anos VALUES ('CA00001', -900, -800), ('F200001', -720, -600);
      INSERT INTO filtro_valor VALUES ('material', 'argila', 'Argila de teste', 0), ('lingua', 'hebraico', 'hebraico', 0), ('lingua', 'amonita', 'amonita', 1);
      INSERT INTO objeto_filtro VALUES ('material', 'argila', 'CA00001'), ('inscricao', 'lida', 'CA00001'), ('lingua', 'hebraico', 'CA00001'), ('lingua', 'hebraico', 'F200001'), ('lingua', 'amonita', 'F200001');
      CREATE TABLE forma (codigo TEXT, pai TEXT, rotulo TEXT, completo TEXT, resto INTEGER); CREATE TABLE forma_do_objeto (objeto TEXT, forma TEXT, publicacao TEXT);
      INSERT INTO forma VALUES ('escaraboide', 'selo-estampar', 'Escaraboide', 'Escaraboide', 0), ('escaraboide.II', 'escaraboide', 'Tipo II', 'Escaraboide, tipo II', 0), ('selo-estampar.sem', 'selo-estampar', 'Forma não indicada', 'Selo de estampar sem forma indicada', 2);
      INSERT INTO forma_do_objeto VALUES ('F200002', 'escaraboide.II', 'TESTE');
      UPDATE glossary_entry SET facet = 'seres.animais' WHERE id IN ('GL-900001', 'GL-900007'); UPDATE glossary_entry SET facet = 'cenas' WHERE id = 'GL-900002';`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})
beforeEach(() => {
  instalarMatchMedia(375)
  esquecerSanfonas()
})

const endereco = () => screen.getByTestId('endereco').textContent
const botao = (name: string | RegExp) => screen.findByRole('button', { name })
const voltar = () => act(async () => irPara(-1))

describe('no celular', () => {
  it('a língua da inscrição fica atrás da seta «Língua», em ordem alfabética', async () => {
    renderizarRota('/busca?q=&filtrar=inscricao')
    expect(await screen.findByRole('checkbox', { name: /^com a inscrição lida/ })).toBeInTheDocument()
    const seta = await botao(/^Língua/)
    expect(seta).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('checkbox', { name: /^hebraico/ })).toBeNull()
    await userEvent.click(seta)
    expect(screen.getAllByRole('checkbox', { name: /^(hebraico|amonita)/ }).map((c) => c.closest('label')!.textContent)).toEqual(['amonita1', 'hebraico2'])
    await userEvent.click(screen.getByRole('checkbox', { name: /^amonita/ }))
    expect(endereco()).toBe('/busca?q=&lingua=amonita&filtrar=inscricao')
    // fechada, diz o que está escolhido
    await userEvent.click(await botao(/^Língua/))
    expect(await botao(/^Língua amonita/)).toBeInTheDocument()
  })

  it('o objeto abre por níveis, cada um com a sua seta; marcado um tipo, os de cima ficam meio marcados e a etiqueta diz o nome inteiro', async () => {
    renderizarRota('/busca?q=&filtrar=objeto')
    await userEvent.click(await botao(/^Selo: /))
    await userEvent.click(await botao(/^Selo de estampar: /))
    expect(screen.queryByRole('checkbox', { name: /^Tipo II/ })).toBeNull()
    await userEvent.click(await botao(/^Escaraboide: /))
    await userEvent.click(screen.getByRole('checkbox', { name: /^Tipo II/ }))
    expect(endereco()).toBe('/busca?q=&classe=escaraboide.II&filtrar=objeto')
    for (const nome of [/^Selo\s?\d/, /^Selo de estampar/, /^Escaraboide/]) expect((screen.getByRole('checkbox', { name: nome }) as HTMLInputElement).indeterminate).toBe(true)
    await userEvent.click(await botao('Voltar aos filtros'))
    expect(await botao(/^Objeto Escaraboide, tipo II/)).toBeInTheDocument()
  })

  it('dos filtros ao resultado, e o Voltar fecha uma camada de cada vez, com os filtros de agora', async () => {
    renderizarRota('/')
    await act(async () => irPara('/busca?q=&filtrar=lista')) // o ícone do campo, no Início
    expect(endereco()).toBe('/busca?q=&filtrar=lista')
    await userEvent.click(await botao('Período'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Calcolítico/ }))
    await userEvent.click(await botao('Voltar aos filtros'))
    // a lista de baixo recebeu o filtro escolhido no grupo
    expect(await botao(/^Período Calcolítico/)).toBeInTheDocument()
    expect(endereco()).toBe('/busca?q=&periodo=CA&filtrar=lista')
    expect(screen.getByText(/^4 de \d+$/)).toBeInTheDocument()
    await userEvent.click(await botao('Ver 4 objetos'))
    expect(await screen.findByRole('link', { name: /CA00001/ })).toBeInTheDocument()
    expect(endereco()).toBe('/busca?q=&periodo=CA')
    // tirar o filtro no resultado: o Voltar cai na lista já sem ele
    await userEvent.click(await botao('Tirar o filtro Período: Calcolítico'))
    await voltar()
    expect(endereco()).toBe('/busca?q=&filtrar=lista')
    await voltar()
    expect(endereco()).toBe('/')
  })

  it('do resultado aos filtros e de volta: o histórico não cresce', async () => {
    renderizarRota('/')
    await act(async () => irPara('/busca?q=mahtes'))
    await screen.findByRole('link', { name: /CA00002/ })
    await userEvent.click(await botao('Filtrar os objetos'))
    await userEvent.click(await botao('Material'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Argila de teste/ }))
    await userEvent.click(await botao('Ver 1 objeto'))
    expect(await screen.findByRole('link', { name: /CA00001/ })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /CA00002/ })).toBeNull()
    expect(endereco()).toBe('/busca?q=mahtes&material=argila')
    await voltar()
    expect(endereco()).toBe('/')
  })

  it('o mesmo, saindo pela lista', async () => {
    renderizarRota('/')
    await act(async () => irPara('/busca?q=mahtes'))
    await userEvent.click(await botao('Filtrar os objetos'))
    await userEvent.click(await botao('Material'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Argila de teste/ }))
    await userEvent.click(await botao('Voltar aos filtros'))
    await userEvent.click(await botao('Ver 1 objeto'))
    await waitFor(() => expect(endereco()).toBe('/busca?q=mahtes&material=argila'))
    await voltar()
    expect(endereco()).toBe('/')
  })

  it('a Busca aberta sem nada mostra os filtros; do grupo volta-se a eles, não ao resultado', async () => {
    renderizarRota('/busca')
    await userEvent.click(await botao('Período'))
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Persa/ }))
    await voltar()
    expect(await botao(/^Período Persa/)).toBeInTheDocument()
    expect(endereco()).toBe('/busca?q=&periodo=PE&filtrar=lista')
  })

  it('escrever uma palavra mostra o resultado sem perder o campo (o teclado não fecha)', async () => {
    renderizarRota('/busca?q=&filtrar=lista')
    const campo = await screen.findByRole('combobox', { name: 'Buscar' })
    await userEvent.type(campo, 'mahtes')
    expect(await screen.findByRole('link', { name: /CA00001/ })).toBeInTheDocument()
    expect(campo).toBeInTheDocument()
    expect(campo).toHaveFocus()
    expect(endereco()).toBe('/busca?q=mahtes')
  })

  it('os motivos: + pede, − exclui, e o que se pede deixa de estar excluído', async () => {
    renderizarRota('/busca?q=&filtrar=motivos')
    await userEvent.click(await botao('Animais'))
    expect(await screen.findByText('leão-de-teste')).toBeInTheDocument()
    await userEvent.click(await botao('Com leão-de-teste'))
    expect(await botao('Ver 3 objetos')).toBeInTheDocument()
    expect(await botao('Com leão-de-teste')).toHaveAttribute('aria-pressed', 'true')
    await userEvent.type(screen.getByRole('searchbox', { name: 'Procurar um motivo' }), 'dente')
    await userEvent.click(await botao('Sem figura denteada'))
    expect(await botao('Ver 2 objetos')).toBeInTheDocument()
    expect(endereco()).toBe('/busca?q=&motivo=GL-900001&semMotivo=GL-900002&filtrar=motivos')
    await userEvent.click(await botao('Deixar de excluir figura denteada'))
    await userEvent.click(await botao('Com figura denteada'))
    expect(await botao('Ver 1 objeto')).toBeInTheDocument()
    await userEvent.click(await botao('Qualquer um'))
    expect(await botao('Ver 3 objetos')).toBeInTheDocument()
    expect(endereco()).toContain('motivos=qualquer')
  })

  it('os anos: de um ano a outro, em aEC; vazios, o filtro sai', async () => {
    renderizarRota('/busca?q=&filtrar=periodo')
    const de = await screen.findByRole('textbox', { name: 'de' })
    await userEvent.type(de, '1000')
    await userEvent.type(screen.getByRole('textbox', { name: 'a' }), '750')
    expect(await botao('Ver 1 objeto')).toBeInTheDocument()
    expect(endereco()).toBe('/busca?q=&anos=-1000..-750&filtrar=periodo')
    await userEvent.clear(de)
    await userEvent.clear(screen.getByRole('textbox', { name: 'a' }))
    await waitFor(() => expect(endereco()).toBe('/busca?q=&filtrar=periodo'))
    expect([lerAno('1000'), lerAno(' 700 aEC '), lerAno('50 dC'), lerAno('700 a.C.'), lerAno('x'), lerAno('')]).toEqual([-1000, -700, 50, -700, null, null])
  })
})

describe('as buscas guardadas', () => {
  it('guarda com o nome proposto, abre pela lista, muda de nome e exclui', async () => {
    renderizarRota('/busca?q=&motivo=GL-900001&periodo=CA')
    await userEvent.click(await botao('Guardar esta busca'))
    const nome = screen.getByRole('textbox', { name: 'Nome da busca' })
    expect(nome).toHaveValue('leão-de-teste · Calcolítico')
    await userEvent.clear(nome)
    await userEvent.type(nome, 'Leões de prova{Enter}')
    expect(await botao('Busca guardada: Leões de prova')).toHaveAttribute('aria-pressed', 'true')

    await act(async () => irPara('/busca'))
    const lista = await screen.findByRole('region', { name: 'Buscas guardadas' })
    expect(within(lista).getByText('leão-de-teste · Calcolítico')).toBeInTheDocument()
    await userEvent.click(within(lista).getByRole('link', { name: /Leões de prova/ }))
    expect(endereco()).toBe('/busca?q=&motivo=GL-900001&periodo=CA')

    await userEvent.click(await botao('Busca guardada: Leões de prova'))
    await userEvent.click(await botao('Excluir'))
    expect(await botao('Guardar esta busca')).toHaveAttribute('aria-pressed', 'false')
    expect(buscasGuardadas(estadoAtual())).toEqual([])
  })

  it('sem nome, avisa e não grava', async () => {
    for (const b of buscasGuardadas(estadoAtual())) await excluirBusca(b.id)
    renderizarRota('/busca?q=&periodo=CA')
    await userEvent.click(await botao('Guardar esta busca'))
    await userEvent.clear(screen.getByRole('textbox', { name: 'Nome da busca' }))
    await userEvent.click(await botao('Guardar'))
    expect(await screen.findByRole('alert')).toHaveTextContent('Escreva um nome')
    expect(buscasGuardadas(estadoAtual())).toEqual([])
  })
})

describe('as listas com setas e o mapa (26/12/2026)', () => {
  it('a região traz os sítios atrás da seta; marcá-la vale por todos, e a etiqueta diz «Região»', async () => {
    renderizarRota('/busca?q=&filtrar=sitio')
    const regiao = await screen.findByRole('checkbox', { name: /^Levante Sul/ })
    expect(screen.queryByRole('checkbox', { name: /^Tell Probe Teste/ })).toBeNull()
    const seta = screen.getByRole('button', { name: /^Levante Sul: / })
    expect(seta).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(seta)
    await userEvent.click(await screen.findByRole('checkbox', { name: /^Tell Probe Teste/ }))
    expect(endereco()).toBe('/busca?q=&sitio=TESTE-2&filtrar=sitio')
    expect(regiao).toBePartiallyChecked()
    await userEvent.click(screen.getByRole('checkbox', { name: /^Levante Sul/ }))
    expect(endereco()).toBe('/busca?q=&sitio=levante-sul&filtrar=sitio')
    await userEvent.click(await botao(/^Ver \d+ objetos$/))
    expect(await botao('Tirar o filtro Região: Levante Sul')).toBeInTheDocument()
  })

  it('o resultado no mapa: um ponto por lugar; o cartão dele abre a lista do lugar; os de fora do mapa também têm lista', async () => {
    renderizarRota('/busca?q=&periodo=CA&vista=mapa')
    expect(await botao('Ver a lista')).toHaveAttribute('aria-pressed', 'true')
    const pontos = () => [...document.querySelectorAll<HTMLElement>('.mapa-resultado [data-ponto]')]
    await waitFor(() => expect(pontos().length).toBeGreaterThan(0))
    const total = Number((await screen.findByRole('heading', { name: /^\d+ objetos$/ })).textContent!.match(/\d+/)![0])
    const conta = document.querySelector('.mapa-resultado-conta')!.textContent!
    const [noMapa] = conta.match(/\d+/)!.map(Number)
    const fora = Number(/(\d+) fora do mapa/.exec(conta)?.[1] ?? 0)
    expect(noMapa! + fora).toBe(total)
    // o cartão de um ponto: só os objetos desta busca, e a lista deles
    await userEvent.click(pontos()[0]!)
    const cartao = await screen.findByRole('dialog', { name: /^Lugar selecionado/ })
    const n = within(cartao).getAllByRole('link', { name: /^Abrir / }).length
    expect(within(cartao).getByRole('button', { name: n === 1 ? 'Ver este objeto' : `Ver estes ${n} objetos` })).toBeInTheDocument()
    await userEvent.click(await botao('Ver a lista'))
    expect(endereco()).toBe('/busca?q=&periodo=CA')
    await userEvent.click(await botao('Ver no mapa'))
    expect(endereco()).toBe('/busca?q=&periodo=CA&vista=mapa')
  })

  it('«fora do mapa» leva à lista só dos que faltam no mapa, com ou sem um sítio já escolhido', async () => {
    // TESTE-1 posto em Roma: tem coordenada, mas a oeste do mapa desenhado
    await receberEventos([ev({ ap: A, seq: 1, ms: T0, tipo: 'sitio', reg: 'TESTE-1', op: 'alterar', campos: { lat: 41.9, lon: 12.5 } })])
    for (const [filtro, quantos] of [['&periodo=PE&periodo=CA', 7], ['&sitio=~sem&sitio=levante-sul', 5], ['&sitio=fora', 3]] as const) {
      const { unmount } = renderizarRota(`/busca?q=${filtro}&vista=mapa`)
      const b = await botao(/^\d+ fora do mapa$/)
      expect(b).toHaveTextContent(new RegExp(`^${quantos} `))
      await userEvent.click(b)
      expect(await screen.findByRole('heading', { name: `${quantos} objetos` })).toBeInTheDocument()
      expect(endereco()).not.toContain('vista=mapa')
      unmount()
    }
  })
})

describe('no computador', () => {
  beforeEach(() => instalarMatchMedia(1280))
  afterEach(() => instalarMatchMedia(375))

  it('os filtros ficam na coluna, ao lado do resultado; sem nada escolhido, a tela diz por onde começar', async () => {
    renderizarRota('/busca')
    expect(await screen.findByText(/Escolha um filtro, ou escreva/)).toBeInTheDocument()
    const coluna = screen.getByRole('complementary', { name: 'Filtros' })
    await userEvent.click(await within(coluna).findByRole('checkbox', { name: /^Calcolítico/ }))
    expect(await screen.findByRole('heading', { name: '4 objetos' })).toBeInTheDocument()
    await userEvent.type(within(coluna).getByRole('searchbox', { name: 'Procurar um motivo' }), 'leao')
    await userEvent.click(await within(coluna).findByRole('button', { name: 'Com leão-de-teste' }))
    expect(await screen.findByRole('heading', { name: '2 objetos' })).toBeInTheDocument()
    await userEvent.click(within(coluna).getByRole('button', { name: 'Limpar' }))
    expect(await screen.findByText(/Escolha um filtro, ou escreva/)).toBeInTheDocument()
  })
})
