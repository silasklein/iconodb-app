/**
 * Tarefa 25b da Nunn: as consultas repetidas da página do sítio. Na conferência com o pacote real (Tarefa 25a), a primeira página
 * de sítio fazia ~800 consultas: para cada árvore de sítios (o destino com os mesclados e as partes; ~85 no pacote real) a
 * contagem «sem repetir» pedia `objetosDosSitios` à parte (a consulta do achado, a do resumo, os apelidos e os números), e cada
 * resumo olhava de novo no `sqlite_master` se a tabela dos apelidos existe. Agora as árvores vão juntas (uma consulta por
 * publicação e uma pelos números), e o que o esquema do pacote responde fica guardado enquanto ele está aberto. O resultado não
 * muda. O pacote sintético tem uma árvore (TESTE-2); a pessoa mescla mais três aqui. Tudo inventado (repositório público).
 */
import { screen, waitFor, within } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { reabrirBanco, usarMotor } from '../banco/cliente'
import { numerosDosObjetosNasArvores, objetosDosSitios } from '../banco/consultas'
import { estadoAtual, registrar } from '../usuario/estado'
import { instalarMatchMedia } from '../test/larguraDeTela'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'
import { arvoreDoSitio } from './contagem'
import { objetosDoPacoteSemRepetir, resolucaoDeSitios } from './useResolucao'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))
vi.mock('../usuario/useSincronizacao', async () => (await import('../../tests/suporte/syncSimulada')).modulo)

beforeAll(usarFoldDoPacoteSintetico)
afterEach(() => {
  instalarMatchMedia(375)
  usarMotor(null)
})

/** O banco de escrita com as consultas anotadas (o SQL e os parâmetros) e três árvores a mais, mescladas pela pessoa. */
async function bancoComArvores() {
  const motor = await bancoDeTeste({ escrita: true })
  const consultas: { sql: string; params: string }[] = []
  const executar = motor.executar.bind(motor)
  motor.executar = (sql, p) => {
    consultas.push({ sql: sql.replace(/\s+/g, ' ').trim(), params: JSON.stringify(p ?? {}) })
    return executar(sql, p)
  }
  usarMotor(motor)
  await registrar('sitio', 'TESTEN-10', 'alterar', { mescladoEm: 'TESTE-1' })
  await registrar('sitio', 'TESTEN-11', 'alterar', { mescladoEm: 'TESTE-7' })
  await registrar('sitio', 'TESTEG-9', 'alterar', { mescladoEm: 'TESTE-8' })
  consultas.length = 0
  return consultas
}

const doEsquema = (sql: string) => /sqlite_master|pragma_table_info/.test(sql)
const doAchado = (sql: string) => /^SELECT DISTINCT (a\.)?subject_id AS item_id, (a\.)?site_id FROM pub_\w+\.assertion/.test(sql)
const doResumo = (sql: string) => sql.startsWith('SELECT i.id, i.publication, i.kind, i.number, i.suffix, coalesce(i.volume, p.volume) AS volume, coalesce(r.texto')

describe.each([
  ['celular', 375],
  ['computador', 1280],
])('a página do sítio (%s)', (_, largura) => {
  it('não repete consulta: o esquema uma vez, e as árvores juntas', async () => {
    instalarMatchMedia(largura)
    Element.prototype.scrollIntoView = vi.fn()
    const consultas = await bancoComArvores()
    renderizarRota('/sitio/TESTE-1')
    const secao = await screen.findByRole('region', { name: 'Objetos deste sítio' })
    await within(secao).findByRole('link', { name: /PE00004/ })
    // espera a página assentar (as contagens das árvores chegam depois)
    let antes = -1
    await waitFor(
      () => {
        const agora = consultas.length
        const parado = agora === antes
        antes = agora
        expect(parado).toBe(true)
      },
      { interval: 150, timeout: 3000 },
    )
    // o esquema do pacote não muda enquanto ele está aberto: cada pergunta, uma vez
    const esquema = consultas.filter((c) => doEsquema(c.sql)).map((c) => `${c.sql} ${c.params}`)
    expect(esquema.filter((x, i) => esquema.indexOf(x) !== i)).toEqual([])
    // os achados: a árvore da página e, numa só vez, todas as árvores com mesclados ou partes (não uma por árvore)
    const porEsquema = new Map<string, number>()
    for (const c of consultas.filter((x) => doAchado(x.sql))) {
      const esq = /FROM (pub_\w+)\.assertion/.exec(c.sql)![1]!
      porEsquema.set(esq, (porEsquema.get(esq) ?? 0) + 1)
    }
    expect(Math.max(...porEsquema.values())).toBeLessThanOrEqual(2)
    // os resumos: só os dos objetos que a página mostra (os do sítio, os dos mesclados nele e as peças do texto do Anhang), cada
    // conjunto uma vez; nenhum por árvore
    const resumos = consultas.filter((c) => doResumo(c.sql)).map((c) => c.params)
    expect(resumos.filter((x, i) => resumos.indexOf(x) !== i)).toEqual([])
    expect(resumos.length).toBeLessThanOrEqual(3)
  })
})

describe('o resultado não muda', () => {
  it('numerosDosObjetosNasArvores dá, para cada árvore, os números que `objetosDosSitios` dava', async () => {
    await bancoComArvores()
    const r = await resolucaoDeSitios(estadoAtual())
    const arvores = r.sitios.filter((k) => r.destino(k) === k).map((d) => arvoreDoSitio(r, d))
    expect(arvores.filter((a) => a.length > 1).length).toBeGreaterThanOrEqual(4)
    const juntas = await numerosDosObjetosNasArvores(arvores)
    for (const [i, arvore] of arvores.entries()) {
      const umaPorUma = new Set([...(await objetosDosSitios(arvore)).values()].flatMap((os) => os.map((o) => o.numero)))
      expect([...juntas[i]!].sort()).toEqual([...umaPorUma].sort())
    }
    // e as contagens por árvore
    const contagens = await objetosDoPacoteSemRepetir(r)
    expect(contagens.get('TESTE-1')).toBe(juntas[arvores.findIndex((a) => a[0] === 'TESTE-1')]!.size)
    expect(contagens.get('TESTE-2')).toBeGreaterThan(0)
  })
})

describe('a contagem «sem repetir» depois de atualizar os livros na sessão (revisão do branch, I4)', () => {
  it('a leitura guardada das árvores vale até a reabertura do banco; depois, lê de novo', async () => {
    const consultas = await bancoComArvores()
    const r = await resolucaoDeSitios(estadoAtual())
    const lidas = () => consultas.filter((c) => doAchado(c.sql)).length
    await objetosDoPacoteSemRepetir(r)
    const primeira = lidas()
    expect(primeira).toBeGreaterThan(0)
    await objetosDoPacoteSemRepetir(r)
    expect(lidas()).toBe(primeira)
    // «versão nova» → Preparando → reabrirBanco: o pacote pode ter mudado, mesmo com os mesmos sítios nas árvores
    await reabrirBanco()
    await objetosDoPacoteSemRepetir(r)
    expect(lidas()).toBeGreaterThan(primeira)
  })
})
