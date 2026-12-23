/**
 * Tarefa 24a da Nunn (tela 5 e 5b aprovadas; decisão 110, q5 A): o livro em capítulos nas Coleções, sobre o pacote sintético. O
 * `TESTEN` (o modelo da Nunn) tem o capítulo 2 (figuras; seções A e B), o capítulo 3 (a seção A e os blocos do catálogo «A.I.1»,
 * abaixo de «C. Catálogo-modelo», e «AI», abaixo de «D. Catálogo da cerâmica-modelo"; o G 13a sem figura) e o Apêndice de dois
 * sítios. A aba lista os capítulos com «Ler o livro»; o capítulo tem «Ler o capítulo»; o bloco aberto, «Ler o bloco». Tudo
 * inventado (repositório público).
 */
import { render, screen, within, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Colecoes } from './Colecoes'
import { Grupo } from './Grupo'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function Onde() {
  const { pathname, search } = useLocation()
  return <span data-testid="onde">{`${pathname}${search}`}</span>
}

function abrir(endereco: string) {
  return render(
    <MemoryRouter initialEntries={[endereco]}>
      <Routes>
        <Route path="/colecoes" element={<Colecoes />} />
        <Route
          path="/grupo/:id"
          element={
            <>
              <Grupo />
              <Onde />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

describe('o livro em capítulos nas Coleções (Tarefa 24a da Nunn)', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))
  afterEach(() => instalarMatchMedia(375))

  describe.each([
    ['celular', 375],
    ['computador', 1280],
  ])('%s', (nome, largura) => {
    beforeEach(() => instalarMatchMedia(largura))

    it('a aba (tela 5): os capítulos sem período, com a linha de cada um, e «Ler o livro»', async () => {
      abrir('/colecoes?obra=TESTEN')
      const cap3 = await screen.findByRole('link', { name: /3\. A glíptica-modelo/ })
      expect(cap3).toHaveAttribute('href', '/grupo/GR-TESTEN-02')
      expect(await within(cap3).findByText(/^4 peças · 3 seções · catálogo Gl\. 12–13a$/)).toBeInTheDocument()
      const cap2 = screen.getByRole('link', { name: /2\. As terracotas-modelo/ })
      // a Abb. 1 não é peça (Tarefa 25b): só as figuras T 1 e T 2
      expect(within(cap2).getByText(/^2 figuras · 2 seções · pp\. 40–49$/)).toBeInTheDocument()
      const anhang = screen.getByRole('link', { name: /Apêndice: sítios-modelo/ })
      expect(within(anhang).getByText(/^2 sítios · pp\. 208–209$/)).toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 2, name: /Período persa/ })).toBeNull()
      expect(await screen.findByRole('link', { name: 'Ler o livro' })).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2-txt-1'))
      if (nome === 'computador') {
        expect(screen.getByText('TESTEN · capítulos do livro, com as seções dentro')).toBeInTheDocument()
        expect(screen.getByText('3 partes · 3 figuras · 3 peças do catálogo')).toBeInTheDocument()
        // o Apêndice não tem figura: «§» no lugar da miniatura
        expect(anhang.querySelector('.colecoes-sem-figura')).toHaveTextContent('§')
      }
    })

    it('o capítulo (tela 5b): «TESTEN · Capítulo 3», a linha, «Ler o capítulo», as seções e, abaixo do cabeçalho do catálogo, os blocos', async () => {
      abrir('/grupo/GR-TESTEN-02')
      expect(await screen.findByRole('heading', { level: 1, name: '3. A glíptica-modelo' })).toBeInTheDocument()
      expect(screen.getByText('TESTEN · Capítulo 3')).toBeInTheDocument()
      const ler = await screen.findByRole('link', { name: /Ler o capítulo/ })
      expect(ler).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K3-txt-1'))
      expect(ler).toHaveTextContent('Ler o capítulo pp. 110–120, em sequência')
      expect(await screen.findByText('C. Catálogo-modelo')).toBeInTheDocument()
      expect(screen.getByText('D. Catálogo da cerâmica-modelo')).toBeInTheDocument()
      const bloco = screen.getByRole('link', { name: 'A. I. 1. O primeiro grupo-modelo, 3 peças' })
      expect(bloco).toHaveTextContent('A. I. 1.')
      expect(within(bloco).getByText('Gl. 12–13a · 1 sem figura')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'A. Os carimbos-modelo, 0 peças' })).toHaveTextContent('p. 111')
      // o selo sem figura no livro, na grade das peças
      expect(await screen.findByText('sem figura no livro', { selector: '.sem-figura-cartao' })).toBeInTheDocument()
      if (nome === 'computador') {
        // o cartão grande: o rótulo impresso na linha da origem
        expect(screen.getByText('TESTEN Gl. 12', { exact: false, selector: '.cartao-fonte' })).toBeInTheDocument()
        expect(screen.getByText('4 peças · 3 seções · catálogo Gl. 12–13a', { selector: '.grupo-dividido-contagem' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Todas as peças do capítulo, 4 peças' })).toHaveAttribute('aria-current', 'true')
      }
    })

    it('o capítulo sem seções (o Apêndice; revisão, I1): a página do capítulo nos dois tamanhos, não a do grupo do catálogo', async () => {
      abrir('/grupo/GR-TESTEN-03')
      expect(await screen.findByRole('heading', { level: 1, name: 'Apêndice: sítios-modelo' })).toBeInTheDocument()
      expect(screen.getByText('TESTEN', { selector: '.grupo-etiqueta' })).toBeInTheDocument()
      expect(screen.queryByText(/Grupo 3/)).toBeNull()
      expect(screen.queryByText('Imagens', { selector: 'dt' })).toBeNull()
      const contagens = screen.getByRole('group', { name: 'O que há no capítulo' })
      expect(await within(contagens).findByText('Sítios', { selector: 'dt' })).toBeInTheDocument()
      expect(within(contagens).getByText('pp. 208–209')).toBeInTheDocument()
      const ler = await screen.findByRole('link', { name: /Ler o capítulo/ })
      expect(ler).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-ANH.musterhugel-txt-1'))
      expect(ler).toHaveTextContent('Ler o capítulo pp. 208–209, em sequência')
      expect(screen.queryByRole('region', { name: 'Peças do capítulo' })).toBeNull()
    })

    it('o bloco aberto: o caminho, o título, a linha, «Ler o bloco» e «Peças do bloco»', async () => {
      abrir(nome === 'computador' ? '/grupo/GR-TESTEN-02?sub=GR-TESTEN-02-03' : '/grupo/GR-TESTEN-02-03')
      if (nome === 'computador') expect(await screen.findByText('TESTEN · Kap. 3 · C. Catálogo-modelo')).toBeInTheDocument()
      // no celular, o caminho numa linha só (23/12/2026)
      else await waitFor(() => expect(document.querySelector('.subcolecao-caminho')).toHaveTextContent('TESTEN › 3. A glíptica-modelo › C. Catálogo-modelo'))
      expect(screen.getByText('A. I. 1. O primeiro grupo-modelo', { selector: 'h1, h2' })).toBeInTheDocument()
      expect(screen.getByText('3 peças · Gl. 12–13a · 1 sem figura no livro')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Ler o bloco' })).toHaveAttribute('href', rotaDaEntrada('TESTEN', 'G12'))
      expect(await screen.findByRole('heading', { level: 2, name: /Peças do bloco/ })).toBeInTheDocument()
      expect(screen.queryByRole('heading', { level: 2, name: /Abbildungen/ })).toBeNull()
    })

    // Tarefa 25b (decisão 106): as Abbildungen não são peças; o bloco «Abbildungen» do capítulo e da seção, com o rótulo impresso
    // e o título da legenda, abre a página da figura
    const abbildungen = async () => {
      const titulo = await screen.findByRole('heading', { level: 2, name: /^Abbildungen/ })
      const bloco = titulo.closest('section')!
      expect(titulo).toHaveTextContent(/^Abbildungen 1$/)
      // só a palavra é alemã: o leitor de tela lê a contagem em português (revisão do branch, M2)
      expect(titulo).not.toHaveAttribute('lang')
      expect(within(titulo).getByText('Abbildungen')).toHaveAttribute('lang', 'de')
      const links = within(bloco).getAllByRole('link')
      expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['TESTEN Abb. 1Molde-modelo de uma terracota', '/item/TESTEN-A001']])
      expect(within(links[0]!).getByText('TESTEN Abb. 1')).toHaveClass('codigo')
      return bloco
    }

    it('o capítulo com Abb. (Tarefa 25b): as peças sem a Abb., e o bloco «Abbildungen» à parte', async () => {
      const { container } = abrir('/grupo/GR-TESTEN-01')
      expect(await screen.findByRole('heading', { level: 1, name: '2. As terracotas-modelo' })).toBeInTheDocument()
      const pecas = await screen.findByRole('region', { name: 'Peças do capítulo' })
      expect(await within(pecas).findByRole('heading', { level: 2, name: /Todas as peças/ })).toHaveTextContent(/^Todas as peças 2$/)
      await within(pecas).findAllByRole('link')
      expect(within(pecas).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['/item/PE00001', '/item/PE00002'])
      expect(container.querySelector('a[href="/item/TESTEN-A001"]')?.closest('section')).not.toBe(pecas)
      await abbildungen()
      // a seção A só tem a Abb.: 0 peças na lista
      if (nome === 'computador') {
        expect(screen.getByRole('link', { name: 'A. A fabricação-modelo, 0 peças' })).toBeInTheDocument()
        expect(screen.getByRole('link', { name: 'Todas as peças do capítulo, 2 peças' })).toBeInTheDocument()
        expect(screen.getByText('2 figuras · 2 seções · pp. 40–49', { selector: '.grupo-dividido-contagem' })).toBeInTheDocument()
      } else {
        expect(screen.getByRole('link', { name: 'A. A fabricação-modelo, 0 peças' })).toBeInTheDocument()
        expect(within(screen.getByRole('group', { name: 'O que há no capítulo' })).getByText('Figuras', { selector: 'dt' }).nextElementSibling).toHaveTextContent('2')
      }
    })

    it('a seção só com a Abb. (Tarefa 25b): sem a grade vazia das peças, com o bloco «Abbildungen»', async () => {
      abrir(nome === 'computador' ? '/grupo/GR-TESTEN-01?sub=GR-TESTEN-01-01' : '/grupo/GR-TESTEN-01-01')
      expect(await screen.findByText('A. A fabricação-modelo', { selector: 'h1, h2' })).toBeInTheDocument()
      await abbildungen()
      expect(screen.queryByRole('region', { name: 'Peças da seção' })).toBeNull()
      expect(await screen.findByText(/^0 peças · p\. 41$/)).toBeInTheDocument()
    })
  })
})
