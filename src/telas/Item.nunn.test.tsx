/**
 * Tarefa 24a da Nunn: a peça sem figura (tela 2) e a figura (tela 3) do livro em capítulos, sobre o pacote sintético, nos dois
 * tamanhos. O `TESTEN` faz as vezes da Nunn: `PE00006` é o selo G 13a, sem figura no livro; `PE00004` o G 12 (medidas com a
 * escala da prancha); `PE00001` a figura T 1 («Tf. 9,1»), citada na seção `K2.B.III.2` e no sítio `ANH.musterhugel`. Tudo
 * inventado (repositório público).
 */
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { usarMotor } from '../banco/cliente'
import { rotaDaEntrada, rotaDoTrecho } from '../banco/leitura'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { Item } from './Item'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

function abrir(caminho: string) {
  return render(
    <MemoryRouter initialEntries={[caminho]}>
      <Routes>
        <Route path="/item/:numero" element={<Item />} />
      </Routes>
    </MemoryRouter>,
  )
}
const titulo = () => screen.findByRole('heading', { level: 1 })
/** As linhas da ficha: as sempre à vista (Sítio, Data, Medidas) e depois as de «Mais dados da ficha», mesmo fechadas (29/11). */
const fichas = () => [...document.querySelectorAll<HTMLElement>('.item-ficha')]
const linhasDaFicha = () => fichas().flatMap((f) => [...f.querySelectorAll('dt')].map((t) => t.textContent))
const valorDaFicha = (rotulo: string) => fichas().flatMap((f) => [...f.querySelectorAll('dt')]).find((t) => t.textContent === rotulo)!.nextElementSibling as HTMLElement

describe.each([
  ['celular', 375],
  ['computador', 1280],
])('o livro em capítulos no objeto (%s)', (_, largura) => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    Element.prototype.scrollIntoView = vi.fn()
  })
  afterAll(() => usarMotor(null))
  beforeEach(() => instalarMatchMedia(largura))
  afterEach(() => instalarMatchMedia(375))

  it('a peça sem figura (tela 2): «TESTEN Gl. 13a», o painel tracejado no lugar da imagem, «Adicionar imagem» continua', async () => {
    const { container } = abrir('/item/PE00006')
    expect(await titulo()).toHaveTextContent('Cone-modelo. Material?')
    expect(screen.getByTestId('numeros-nas-fontes')).toHaveTextContent(/^TESTEN Gl\. 13a$/)
    const painel = await within(screen.getByRole('region', { name: 'Imagem' })).findByText('Sem figura no livro')
    expect(painel.closest('.imagem-item')).toHaveClass('imagem-item-sem-figura')
    expect(screen.getByText('O catálogo da TESTEN descreve este selo só em texto.')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Imagem' })).getByRole('button', { name: 'Adicionar imagem' })).toBeInTheDocument()
    expect(container.querySelector('.miniatura-aviso, .imagem-item-aviso:not(.sem-figura-aviso)')).toBeNull()
  })

  it('a ficha da peça: o sítio, a data do capítulo (com a marca do livro) e as medidas; «No livro» pelos títulos do livro, com «Ler no livro»', async () => {
    abrir('/item/PE00006')
    await titulo()
    // os campos 3, 5 e 7 do catálogo subiram à ficha e a CSSL entrou (29/11); no celular, Achado e Tipo atrás de «Mais dados»
    await waitFor(() => expect(linhasDaFicha()).toEqual(['Sítio', 'Classe', 'Data', 'Medidas', 'Achado', 'Tipo', 'Acervo']))
    expect(valorDaFicha('Data')).toHaveTextContent(/^Período persa \(séc\. 6–4 aEC\) TESTEN \(do texto do capítulo\)/)
    // a marca diz o livro (o objeto pode ser aberto de outro lugar que não a leitura do livro); a dica, que veio do capítulo
    const marca = within(valorDaFicha('Data')).getByTestId('marca-do-capitulo')
    expect(marca).toHaveTextContent('TESTEN')
    expect(marca.querySelector('[data-tip]')).toHaveAttribute('data-tip', 'do texto do capítulo')
    const noLivro = screen.getByRole('region', { name: 'No livro' })
    expect(await within(noLivro).findByRole('link', { name: /^Ler no livro/ })).toHaveAttribute('href', rotaDaEntrada('TESTEN', 'G13a'))
    if (largura === 375) {
      // no celular, uma linha: a sigla e o grupo mais fundo (22/12/2026)
      expect(noLivro.querySelector('.no-livro-linha')).toHaveTextContent(/^TESTEN\S/)
      expect(noLivro.querySelector('.no-livro-grupo')).toHaveAttribute('href', expect.stringContaining('GR-TESTEN-02'))
    } else {
      expect(within(noLivro).getByText(/^TESTEN/).closest('p')).toHaveTextContent('TESTEN · 3. A glíptica-modelo › C. Catálogo-modelo › A. I. 1. O primeiro grupo-modelo')
      expect(within(noLivro).getByRole('link', { name: '3. A glíptica-modelo' })).toHaveAttribute('href', '/grupo/GR-TESTEN-02')
      expect(within(noLivro).getByRole('link', { name: 'C. Catálogo-modelo' })).toHaveAttribute('href', '/grupo/GR-TESTEN-02?sub=GR-TESTEN-02-03')
    }
    // a voz do livro: «TESTEN» e «Gl. 13a»
    const fonte = within(screen.getByRole('region', { name: 'Leituras' })).getAllByTestId('leitura-fonte')[0]!
    expect(fonte).toHaveTextContent(/^TESTENGl\. 13a$/)
    // a posição: o bloco do catálogo, não o capítulo inteiro
    const posicao = screen.getByRole('navigation', { name: 'Posição na subcoleção' })
    expect(within(posicao).getByRole('link', { name: 'A. I. 1. O primeiro grupo-modelo' })).toHaveAttribute('href', '/grupo/GR-TESTEN-02?sub=GR-TESTEN-02-03')
    expect(await within(posicao).findByText('3 / 3')).toBeInTheDocument()
  })

  it('as medidas do selo com a escala da prancha em cinza, em português e em centímetros', async () => {
    abrir('/item/PE00004')
    await titulo()
    expect(screen.getByTestId('numeros-nas-fontes')).toHaveTextContent(/^TESTEN Gl\. 12$/)
    // uma fonte só: a marca «TESTEN» não se repete na ficha (O-8, 04/12/2026)
    expect(valorDaFicha('Medidas')).toHaveTextContent(/^1,9 × 1,4 × 0,6 cm \(prancha 2:1\)$/)
    expect(within(valorDaFicha('Medidas')).getByText('(prancha 2:1)')).toHaveClass('medida-escala')
  })

  it('a figura (tela 3): o título «TESTEN Tf. 9,1», «figura da TESTEN», o tipo, a data, as medidas e o crédito', async () => {
    abrir('/item/PE00001')
    expect(await titulo()).toHaveTextContent(/^TESTEN Tf\. 9,1$/)
    expect(screen.getByTestId('numeros-nas-fontes')).toHaveTextContent(/^figura da TESTEN$/)
    expect(linhasDaFicha()).toEqual(['Classe', 'Data', 'Medidas', 'Tipo', 'Crédito'])
    expect(valorDaFicha('Tipo')).toHaveTextContent('rosa Musterton')
    const noLivro = screen.getByRole('region', { name: 'No livro' })
    expect(await within(noLivro).findByRole('link', { name: /^Ler no livro/ })).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'))
    if (largura === 1280) expect(within(noLivro).getByText(/^TESTEN/).closest('p')).toHaveTextContent('TESTEN · 2. As terracotas-modelo › B. Os tipos-modelo › III. Figuras-modelo sentadas')
  })

  it('«Discutida em 2 seções» (q3 A): o lugar numa linha acima da frase, a menção destacada, o caminho embaixo e o link', async () => {
    abrir('/item/PE00001')
    await titulo()
    const voz = screen.getByRole('group', { name: 'TESTEN Tf. 9,1' })
    expect(within(voz).getByTestId('leitura-fonte')).toHaveTextContent(/^TESTENTf\. 9,1$/)
    expect(await within(voz).findByText('Discutida em 2 seções')).toBeInTheDocument()
    const itens = within(voz).getAllByRole('listitem')
    expect(itens).toHaveLength(2)
    const [secao, anhang] = itens as [HTMLElement, HTMLElement]
    expect(secao.querySelector('.discutida-paragrafo')).toHaveTextContent('Kap. 2 · B. III. 2')
    expect(secao.querySelector('.discutida-fig')).toHaveTextContent('(Tf. 9,1-2)')
    expect(secao.querySelector('.discutida-onde')).toHaveTextContent('2. As terracotas-modelo › B. Os tipos-modelo › III. Figuras-modelo sentadas › 2. Figuras-modelo com criança')
    expect(within(secao).getByRole('link')).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'))
    expect(anhang.querySelector('.discutida-paragrafo')).toHaveTextContent('Anhang · Tell Musterhügel')
    expect(anhang.querySelector('.discutida-onde')).toHaveTextContent('Apêndice: sítios-modelo')
    expect(anhang.querySelector('.discutida-frase')).toHaveTextContent(/^Achados: glíptica Nr\. 12, 13a; terracotas Tf\. 9,1\.$/)
    expect(voz.querySelector('ul')).toHaveClass('discutida-secoes')
  })

  it('a peça do catálogo (pedido do usuário, 29/11): a voz «TESTEN Gl. 12» com as seções que a discutem, a menção destacada e o link', async () => {
    abrir('/item/PE00004')
    await titulo()
    const voz = await screen.findByRole('group', { name: 'TESTEN Gl. 12: discutida no texto' })
    // no celular, dentro da leitura do mesmo livro (22/12/2026), que já tem a sigla e o número
    expect((largura === 375 ? voz.closest<HTMLElement>('.leitura')! : voz).querySelector('.leitura-fonte')).toHaveTextContent(/^TESTENGl\. 12$/)
    const discutida = await within(voz).findByText('Discutida em 2 seções')
    if (largura === 375) await userEvent.click(discutida)
    const [secao, anhang] = within(voz).getAllByRole('listitem') as [HTMLElement, HTMLElement]
    expect(secao.querySelector('.discutida-paragrafo')).toHaveTextContent('Kap. 2 · B. III. 2')
    expect(within(secao).getByRole('link')).toHaveAttribute('href', rotaDoTrecho('TESTEN', 'PA-TESTEN-K2.B.III.2-txt-1'))
    expect(secao.querySelector('.discutida-fig')).toHaveTextContent(/Nr\. 12/)
    expect(anhang.querySelector('.discutida-paragrafo')).toHaveTextContent('Anhang · Tell Musterhügel')
    expect(screen.queryByText('Nenhuma fonte tem texto sobre este objeto.')).not.toBeInTheDocument()
  })

  it('a peça sem figura também tem a voz: a nota que a cita conta na seção que a chama', async () => {
    abrir('/item/PE00006')
    await titulo()
    const voz = await screen.findByRole('group', { name: 'TESTEN Gl. 13a: discutida no texto' })
    const discutida = await within(voz).findByText(/^Discutida em \d seç(ão|ões)$/)
    if (largura === 375) await userEvent.click(discutida)
    expect(within(voz).getAllByRole('link').length).toBeGreaterThan(0)
  })
})
