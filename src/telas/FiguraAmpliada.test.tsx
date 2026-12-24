/**
 * A figura do texto que não é peça (o mapa, o esquema, a prancha, a ficha fotografada) abre ampliada, com a legenda, e não numa
 * página como a das peças (pedido do usuário de 24/12/2026). Fechar volta ao texto; aberta direto, vai ao lugar dela no livro.
 * O `TESTEN` faz as vezes de um livro em capítulos (a Abb. 1, `TESTEN-A001`). Tudo inventado (repositório público).
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { abrirBanco, executar, usarMotor } from '../banco/cliente'
import { rotaDoTrecho } from '../banco/leitura'
import { teclasNaoDeclaradas } from '../test/atalhosDeclarados'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { creditoSemALegenda, type FiguraNoVisualizador } from '../imagem/FiguraDoTexto'
import { Imagem } from './Imagem'
import { Item } from './Item'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

const LUGAR = rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.A-txt-1')

function Onde() {
  const { pathname } = useLocation()
  return <output data-testid="onde">{pathname}</output>
}

function abrir(entradas: Parameters<typeof MemoryRouter>[0]['initialEntries']) {
  return render(
    <MemoryRouter initialEntries={entradas}>
      <Onde />
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
        <Route path="/imagem/:id" element={<Imagem />} />
        <Route
          path="*"
          element={
            <>
              <h1>O texto</h1>
              <Link to="/item/TESTEN-A001" state={{ voltar: { rotulo: 'O texto', caminho: LUGAR } }}>
                a figura
              </Link>
              <Link to="/item/TESTEN-A001">do glossário</Link>
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}
const onde = () => decodeURIComponent(screen.getByTestId('onde').textContent!)
const ampliada = () => screen.findByRole('heading', { level: 1, name: 'Figura ampliada: TESTEN Abb. 1' })

describe.each([
  ['celular', 375],
  ['computador', 1280],
])('a figura do texto ampliada (%s)', (_, largura) => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await abrirBanco()
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  beforeEach(() => instalarMatchMedia(largura))
  afterEach(() => instalarMatchMedia(375))

  it('o endereço da figura abre a imagem ampliada, com o nome do livro e a legenda, sem nada de peça', async () => {
    const { container } = abrir(['/item/TESTEN-A001'])
    await ampliada()
    expect(onde()).toMatch(/^\/imagem\//)
    expect(await within(screen.getByRole('group', { name: 'Legenda' })).findByText('Abb. 1: Molde-modelo de uma terracota')).toBeInTheDocument()
    expect(container.querySelector('.vis-titulo')).toHaveTextContent('TESTEN Abb. 1')
    // o id cru do item não aparece (o endereço do teste, à parte)
    expect(container.querySelector('.visualizador')!.textContent).not.toContain('TESTEN-A001')
    await screen.findByRole('toolbar', { name: 'Ferramentas da imagem' })
    for (const nome of ['Marcar região', 'Adicionar à coleção', 'Adicionar imagem', 'Imagem seguinte', 'Imagem anterior']) expect(screen.queryByRole('button', { name: nome })).toBeNull()
    expect(teclasNaoDeclaradas(document.body)).toEqual([])
  })

  it('do texto: fechar volta ao texto, e o ícone «Ler no livro» não aparece', async () => {
    const u = userEvent.setup()
    abrir([LUGAR])
    await u.click(screen.getByRole('link', { name: 'a figura' }))
    await ampliada()
    await screen.findByRole('toolbar')
    expect(screen.queryByRole('link', { name: /^Ler no livro/ })).toBeNull()
    await u.click(screen.getByRole('button', { name: 'Fechar o visualizador' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'O texto' })).toBeInTheDocument()
    expect(onde()).toBe(decodeURIComponent(LUGAR))
  })

  it('de outra tela: «Ler no livro» leva ao lugar da figura; Esc volta', async () => {
    const u = userEvent.setup()
    abrir(['/verbete/GL-1'])
    await u.click(screen.getByRole('link', { name: 'do glossário' }))
    await ampliada()
    expect(await screen.findByRole('link', { name: /^Ler no livro/ })).toHaveAttribute('href', LUGAR)
    await u.keyboard('{Escape}')
    await waitFor(() => expect(onde()).toBe('/verbete/GL-1'))
  })

  it('aberta direto, sem tela anterior: fechar vai ao lugar da figura no livro, e não a um laço', async () => {
    const u = userEvent.setup()
    abrir(['/imagem/IMG-TESTEN-A001-1'])
    await ampliada()
    await screen.findByRole('link', { name: /^Ler no livro/ })
    await u.click(screen.getByRole('button', { name: 'Fechar o visualizador' }))
    await waitFor(() => expect(onde()).toBe(decodeURIComponent(LUGAR)))
  })

  it('L alterna a legenda em português e no original', async () => {
    const u = userEvent.setup()
    abrir(['/item/TESTEN-A001'])
    await ampliada()
    const legenda = await screen.findByRole('group', { name: 'Legenda' })
    await within(legenda).findByText('Abb. 1: Molde-modelo de uma terracota')
    const botao = await screen.findByRole('button', { name: 'Mostrar o original alemão' })
    await u.click(botao)
    expect(legenda.querySelector('.leitura-texto')).toHaveAttribute('lang', 'de')
    await u.keyboard('l')
    expect(legenda.querySelector('.leitura-texto')).toHaveAttribute('lang', 'pt-BR')
  })

  it('a figura em várias imagens: seguinte e anterior, pelos botões e pelas setas, e fechar continua a voltar ao texto', async () => {
    const colunas = (await executar<{ name: string }>('PRAGMA pub_TESTEN.table_info(image)')).map((c) => c.name)
    const outras = colunas.filter((c) => c !== 'id' && c !== 'ordinal').join(', ')
    await executar(`INSERT INTO pub_TESTEN.image (id, ordinal, ${outras}) SELECT id || '-b', 2, ${outras} FROM pub_TESTEN.image WHERE item_id = 'TESTEN-A001' LIMIT 1`)
    try {
      const u = userEvent.setup()
      abrir([LUGAR])
      await u.click(screen.getByRole('link', { name: 'a figura' }))
      expect(await screen.findByText('TESTEN Abb. 1 · 1/2')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Imagem anterior' })).toBeNull()
      await u.click(await screen.findByRole('button', { name: 'Imagem seguinte' }))
      expect(await screen.findByText('TESTEN Abb. 1 · 2/2')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Imagem seguinte' })).toBeNull()
      await u.keyboard('{ArrowLeft}')
      expect(await screen.findByText('TESTEN Abb. 1 · 1/2')).toBeInTheDocument()
      await u.click(screen.getByRole('button', { name: 'Fechar o visualizador' }))
      expect(await screen.findByRole('heading', { level: 1, name: 'O texto' })).toBeInTheDocument()
    } finally {
      await executar("DELETE FROM pub_TESTEN.image WHERE item_id = 'TESTEN-A001' AND ordinal = 2")
    }
  })
})

describe('o crédito sem a legenda', () => {
  const figura = (rotulo: string, original: string, texto: string | null) => ({ rotulo, d: { leituras: [{ original, texto }] } }) as unknown as FiguraNoVisualizador
  it('tira a legenda repetida e fica com a fonte', () => {
    expect(creditoSemALegenda('Pl. I : Modules. — Teste 2002, pl. I', figura('TESTE Pl. I', 'Pl. I : Modules.', 'Pl. I: Módulos.'))).toBe('Teste 2002, pl. I')
  })
  it('só o nome da figura e a legenda: nada a mostrar', () => {
    expect(creditoSemALegenda('TESTE, fig. 1 · Fig. 1 Esquema', figura('TESTE, fig. 1', 'Fig. 1 Esquema', 'Fig. 1 Esquema'))).toBeNull()
    expect(creditoSemALegenda(null, figura('TESTE, fig. 1', 'Fig. 1 Esquema', null))).toBeNull()
  })
  it('o crédito que diz outra coisa fica inteiro', () => {
    expect(creditoSemALegenda('Foto: Teste', figura('TESTE, fig. 1', 'Fig. 1 Esquema', null))).toBe('Foto: Teste')
  })
})
