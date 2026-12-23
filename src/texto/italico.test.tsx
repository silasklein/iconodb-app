/** O itálico das palavras estrangeiras (passo 3a, 23/12/2026): as regras, e o desenho sem mexer no texto. Frases inventadas. */
import { render, screen } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from '../banco/cliente'
import { trechoDoIntervalo } from '../hipoteses/selecao'
import { Italico, Pedaco, TextoEmItalico } from './Italico'
import { listaDeItalico, trechosEmItalico } from './italico'

const LINHAS = [
  ...['naos', 'Naos', 'favissa', 'uraeus', 'tell', 'topos', 'polos'].map((forma) => ({ grupo: 'palavra', forma })),
  ...['in situ', 'ibid.', 'i.e.', 'i.e. throne name', 'terminus ante quem'].map((forma) => ({ grupo: 'expressao', forma })),
  ...['lamed'].map((forma) => ({ grupo: 'letra', forma })),
  ...['nfr', 'nb', 'mrj', 'Jmn', 'lmlk'].map((forma) => ({ grupo: 'transliteracao', forma })),
  { grupo: 'portugues', forma: 'local do incêndio' },
]
const LISTA = listaDeItalico(LINHAS)
const ver = (t: string) => trechosEmItalico(t, LISTA).map((x) => (x.aspas ? `“${t.slice(x.inicio, x.fim)}”` : t.slice(x.inicio, x.fim)))

describe('trechosEmItalico', () => {
  it('o original depois da tradução perde as aspas; a tradução depois do original, não', () => {
    expect(ver('processo de “cera de teste” (“test wax”) e “peça” [“piece”]')).toEqual(['“test wax”', '“piece”'])
    expect(ver('“Teststätte” (“local do incêndio”), nº (“12”)')).toEqual([])
  })
  it('as palavras e expressões da lista, inteiras; o nome de lugar e a palavra composta ficam de pé', () => {
    expect(ver('Naos com uraeus, in situ no tell; Tell Naosteste, micronaos')).toEqual(['Naos', 'uraeus', 'in situ', 'tell'])
    expect(ver('no tell er-râs de teste')).toEqual([])
    expect(ver('antes do terminus ante quem (ibid. 12)')).toEqual(['terminus ante quem', 'ibid.'])
  })
  it('«topos» e «polos» no plural português não são a palavra grega', () => {
    expect(ver('um topos antigo e um polos alto')).toEqual(['topos', 'polos'])
    expect(ver('nos topos das colinas, os dois polos')).toEqual([])
  })
  it('as transliterações, pelos sinais e pela vizinhança; os nomes em português não', () => {
    expect(ver('Mn-ḫpr-rʿ, nome de trono (i.e. throne name)')).toEqual(['Mn-ḫpr-rʿ', 'i.e. throne name'])
    expect(ver('embaixo, mn (Y5) e nb tꜢwj; o jarro lmlk; 3 cm')).toEqual(['mn', 'nb tꜢwj', 'lmlk'])
    expect(ver('mrj Jmn “amado de Amon” (“beloved of Amun”)')).toEqual(['mrj Jmn', '“beloved of Amun”'])
    expect(ver('Tell el-Farʿa, Baʿal, en-Naṣbeh e Ḥorvat Teste, com um lamed e a maḥtāh')).toEqual(['lamed', 'maḥtāh'])
  })
})

describe('na tela', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar('CREATE TABLE main.italico (grupo TEXT, forma TEXT)')
    for (const l of LINHAS) await executar('INSERT INTO main.italico VALUES ($g, $f)', { $g: l.grupo, $f: l.forma })
  })
  afterAll(() => usarMotor(null))

  it('o texto continua inteiro; as aspas do original ficam escondidas', async () => {
    const { container } = render(<Italico>{'Um naos de “cera” (“wax”)'}</Italico>)
    expect(await screen.findByText('naos')).toHaveProperty('tagName', 'I')
    expect(screen.getByText('wax')).toHaveProperty('tagName', 'I')
    expect(container.textContent).toBe('Um naos de “cera” (“wax”)')
    expect([...container.querySelectorAll('.aspas-do-original')].map((a) => a.textContent)).toEqual(['“', '”'])
  })

  it('em peças: o itálico segue de uma à outra, e a seleção continua a dar as posições do texto guardado', async () => {
    const t = 'No “tanque” (“great naos tank”), um naos.'
    const corte = t.indexOf('naos tank')
    render(
      <p data-trecho-fonte="PA-X" data-trecho-lingua="pt" data-testid="bloco">
        <TextoEmItalico texto={t}>
          <span data-b={0}>
            <Pedaco texto={t.slice(0, corte)} b={0} />
          </span>
          <a href="#x" data-b={corte} data-b-fim={corte + 4}>
            <Pedaco texto="naos" b={corte} mostrado="nao" />
          </a>
          <span data-b={corte + 4}>
            <Pedaco texto={t.slice(corte + 4)} b={corte + 4} />
          </span>
        </TextoEmItalico>
      </p>,
    )
    await screen.findByText('great')
    const bloco = screen.getByTestId('bloco')
    expect([...bloco.querySelectorAll('i')].map((i) => i.textContent)).toEqual(['great ', 'nao', ' tank', 'naos'])
    const r = document.createRange()
    const italicos = bloco.querySelectorAll('i')
    r.setStart(italicos[0]!.firstChild!, 0)
    r.setEnd(italicos[3]!.firstChild!, 4)
    const lido = trechoDoIntervalo(r)!
    expect(t.slice(lido.inicio, lido.fim)).toBe('great naos tank”), um naos')
  })
})
