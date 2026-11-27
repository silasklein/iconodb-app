/**
 * A CSSL na página do objeto, sobre o pacote sintético: a seção «CSSL» (o registro, o DOI, a descrição em português, os
 * dados, a ligação a confirmar e o crédito) e a regra das imagens (a primeira é sempre um desenho de traço quando houver).
 */
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Imagem } from '../telas/Imagem'
import { Item } from '../telas/Item'

vi.mock('../pacote/imagens', async (original) => ({ ...(await original<typeof import('../pacote/imagens')>()), urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
        <Route path="/imagem/:id" element={<Imagem />} />
      </Routes>
    </MemoryRouter>,
  )
}
const painel = async () => (await screen.findAllByRole('region', { name: 'Imagem' }))[0]!

beforeAll(async () => {
  usarMotor(await bancoDeTeste())
  Element.prototype.scrollIntoView = vi.fn()
})
afterAll(() => usarMotor(null))
beforeEach(() => instalarMatchMedia(390))

async function abrirSecao() {
  const botao = await screen.findByRole('button', { name: /^CSSL/ })
  await userEvent.click(botao)
  return screen.getByRole('region', { name: 'CSSL' })
}

describe('a CSSL na página do objeto', () => {
  it('o livro tem desenho (PE00005): a imagem do livro continua a primeira; a seção traz o registro em português', async () => {
    abrir('/item/PE00005')
    const img = await within(await painel()).findByRole('img', { name: /^Imagem 1 de PE00005/ })
    expect(img.getAttribute('src')).toContain('imagens/TESTEN/')
    const secao = await abrirSecao()
    const link = within(secao).getByRole('link', { name: 'Teste-CSSL 1' })
    expect(link).toHaveAttribute('href', 'https://doi.org/10.0000/teste-1')
    expect(link).toHaveAttribute('target', '_blank')
    expect(within(secao).getByText(/Um/)).toHaveTextContent('Um leão-de-teste com prova e a deusa (Teste 1).')
    expect(within(secao).getByText('Teste 2005: 1, No. 1')).toBeInTheDocument()
    expect(within(secao).getByText(/Corpus de teste \(inventado\)/)).toHaveTextContent('Dados: CC BY-NC 4.0; imagens: CC BY-NC-ND 4.0')
  })

  it('o livro só tem foto (F200002): o desenho da CSSL é a primeira imagem, invertido como os desenhos, com o crédito', async () => {
    abrir('/item/F200002')
    const img = await within(await painel()).findByRole('img', { name: 'Imagem 1 de F200002, invertida' })
    expect(img.getAttribute('src')).toContain('imagens/CSSL/0000C551-0000-4000-8000-000000000002/screen-1.webp')
    expect(within(await painel()).getByText('© Teste/OBO · CSSL, Teste-CSSL 2 · CC BY-NC-ND 4.0')).toBeInTheDocument()
  })

  it('a ligação a confirmar aparece marcada; a descrição sem tradução mostra o original com o aviso', async () => {
    abrir('/item/PE00006')
    const secao = await abrirSecao()
    expect(within(secao).getByText('ligação a confirmar')).toHaveAttribute('title', 'inventado')
    expect(within(secao).getByText('Sem tradução ainda; o original, em alemão.')).toBeInTheDocument()
    expect(within(secao).getByText('Ein Testlöwe mit Probe und der Göttin (Teste 3).')).toHaveAttribute('lang', 'de')
  })

  it('as remissões viram links: a peça do app abre no app, o registro fora do pacote abre o DOI numa aba nova', async () => {
    abrir('/item/PE00005')
    const secao = await abrirSecao()
    const interno = within(secao).getByRole('link', { name: 'CSSL Teste-CSSL 2' })
    expect(interno).toHaveTextContent('1')
    expect(interno).toHaveAttribute('href', '/item/F200002')
    expect(interno).not.toHaveAttribute('target')
    const externo = within(secao).getByRole('link', { name: 'CSSL Teste-CSSL 9 (abre a CSSL)' })
    expect(externo).toHaveTextContent('4')
    expect(externo).toHaveAttribute('href', 'https://doi.org/10.0000/teste-9')
    expect(externo).toHaveAttribute('target', '_blank')
    expect(within(secao).getByRole('link', { name: 'Obra Teste 2030' })).toHaveAttribute('href', '/obra/BIB-990001')
    expect(externo.closest('dd')).toHaveTextContent('Teste 1997: No. 4.')
  })

  it('objeto sem CSSL: nenhuma seção CSSL', async () => {
    abrir('/item/CA00001')
    await within(await painel()).findByRole('img', { name: /^Imagem 1 de CA00001/ })
    expect(screen.queryByRole('button', { name: /^CSSL/ })).toBeNull()
  })

  it('o visualizador abre a imagem da CSSL', async () => {
    abrir('/imagem/CSSL-0000C551-0000-4000-8000-000000000001-2')
    expect(await screen.findByText('© Teste/OBO · CSSL, Teste-CSSL 1 · CC BY-NC-ND 4.0')).toBeInTheDocument()
  })
})
