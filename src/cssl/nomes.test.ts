// @vitest-environment node
/**
 * A camada dos nomes (pacote com `inscricao`, `nome_na_inscricao`, `nome_pessoal`, `nome_elemento`): a inscrição e os nomes do
 * registro da CSSL, o verbete de nome pessoal e o de elemento teofórico, e a busca que acha os objetos pelo nome, pelo
 * elemento e pela divindade (pedido do usuário, 03/12 22:42: «yhwh», «Javé», «Yahweh» acham os nomes em -yhw, -yh, -yw).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { AZA, GEMARIAS, JHWH, SERVO, UZA, YHW, pacoteComNomes } from '../../tests/suporte/csslComNomes'
import { RAIZ_DO_PACOTE_SINTETICO } from '../../tests/suporte/fonteDeTeste'
import { reabrirBanco, usarMotor } from '../banco/cliente'
import { verbete } from '../banco/consultas'
import { buscar } from '../busca/consulta'
import { lerTabelaDeFold } from '../busca/fold'
import { csslDosItens } from './consultas'

const tabela = lerTabelaDeFold(JSON.parse(readFileSync(join(RAIZ_DO_PACOTE_SINTETICO, 'nucleo/fold.json'), 'utf8')))
let pacote: { raiz: string; limpar: () => void }
beforeAll(async () => {
  pacote = pacoteComNomes()
  usarMotor(await bancoDeTeste({ raiz: pacote.raiz }))
  await reabrirBanco()
})
afterAll(() => {
  usarMotor(null)
  pacote.limpar()
})

it('o registro traz a inscrição (as leituras por fonte) e os nomes na ordem, com o verbete, o hebraico e o elemento', async () => {
  const [r] = await csslDosItens(['TESTEN-G0013'])
  expect(r!.inscricao!.leituras.map((l) => [l.fonte, l.estado, l.leitura])).toEqual([
    ['CSSL', 'principal', 'lgmryhw / <b>n špn'],
    ['ONOM', 'conferencia', 'gmryhw · špn'],
    ['CSSL', 'anterior', 'lgmryh / bn špn'],
  ])
  expect(r!.inscricao!.leituras[0]).toMatchObject({ he: 'לגמריהו / <ב>ן שפן', traducao: '(Pertencente) a Gemarjahu, o fi(lho) de Shafan' })
  const [dono, pai] = r!.inscricao!.nomes
  expect(dono).toMatchObject({ papel: 'dono', genero: 'm', glId: GEMARIAS, pt: 'Gemarias', he: 'גמריהו', transliteracao: 'gmryhw', fontes: ['CSSL', 'ONOM'] })
  expect(dono!.elementos).toEqual([{ glId: YHW, forma: '-yhw', divindade: { id: JHWH, pt: 'JHWH' }, incerto: false }])
  expect(dono!.identificacao).toMatchObject({ juizo: 'possivel', pessoa: 'Gemarias, filho de Safã (Jr 36,10.12.25)' })
  expect(pai).toMatchObject({ papel: 'genitor', pt: 'Safã' })
})

it('a leitura divergente do PN fica na posição; o fragmento sem verbete; o título', async () => {
  const [r] = await csslDosItens(['TESTEG-0002'])
  const [dono, frag] = r!.inscricao!.nomes
  expect(dono).toMatchObject({ glId: AZA, titulo: 'servo do rei', outras: [{ fonte: 'PN', leitura: 'ʿzʾ', he: 'עזא' }] })
  expect(frag).toMatchObject({ glId: null, fragmento: true, leitura: 'b[' })
  // a leitura alternativa do nome (o verbete dela) e o elemento à vista no fragmento (revisão final, itens 6 e 7)
  expect(dono!.alternativas).toEqual([{ glId: UZA, pt: 'Uza', he: 'עזא' }])
  const avo = r!.inscricao!.nomes[2]!
  expect(avo).toMatchObject({ glId: null, fragmento: true, leitura: '(z)kryw' })
  expect(avo.elementos).toEqual([{ glId: YHW, forma: '-yhw', divindade: { id: JHWH, pt: 'JHWH' }, incerto: false }])
})

it('o nome só de leitura alternativa acha o objeto, no verbete e na busca (revisão final, item 6)', async () => {
  const v = (await verbete(UZA))!
  expect(v.objetos.map((o) => o.numero)).toEqual(['F200002'])
  const r = await buscar('Uza', { escopo: 'tudo', filtros: {}, tabela })
  expect(r.numeros).toContain('F200002')
})

it('o fragmento com o elemento à vista: a busca por «Javé» e por «-yhw» acha o objeto (revisão final, item 7)', async () => {
  for (const q of ['Javé', 'yhw']) expect((await buscar(q, { escopo: 'tudo', filtros: {}, tabela })).numeros).toContain('F200002')
  const e = (await verbete(YHW))!
  expect(e.objetos.map((o) => o.numero)).toEqual(expect.arrayContaining(['PE00005', 'F200002']))
})

it('o registro sem inscrição: sem a linha; o pacote sem as tabelas também', async () => {
  const [r] = await csslDosItens(['TESTEN-G0013a'])
  expect(r!.inscricao).toBeNull()
})

it('o verbete do nome pessoal: as linhas e os objetos onde o nome está', async () => {
  const v = (await verbete(GEMARIAS))!
  expect(v.nomePessoal).toMatchObject({ transliteracao: 'gmryhw', linguas: ['hebraico'], foraDaCssl: '5 óstracos (Arad ×3, Jerusalém, Laquis) · Onomasticon.net' })
  expect(v.nomePessoal!.elementos).toEqual([{ glId: YHW, forma: '-yhw', he: 'יהו', posicao: 'sufixo', divindade: { id: JHWH, pt: 'JHWH' }, fonte: 'onomasticon', incerto: false }])
  expect(v.objetos.map((o) => o.numero)).toEqual(['PE00005'])
})

it('o verbete do elemento e o da divindade: os nomes com ele e os objetos desses nomes', async () => {
  const e = (await verbete(YHW))!
  expect(e.nomesComElemento.map((n) => n.pt)).toEqual(['Gemarias'])
  expect(e.objetos.map((o) => o.numero)).toContain('PE00005')
  const d = (await verbete(JHWH))!
  expect(d.nomesComElemento.map((n) => [n.pt, n.elemento])).toEqual([['Gemarias', '-yhw']])
})

it.each(['Gemarias', 'gmrjhw', 'גמריהו', 'Javé', 'Yahweh', 'yhwh', 'yhw', 'עזא'])('a busca por «%s» acha o objeto pelo nome', async (q) => {
  const r = await buscar(q, { escopo: 'tudo', filtros: {}, tabela })
  expect(r.numeros).toEqual(expect.arrayContaining([q === 'עזא' ? 'F200002' : 'PE00005']))
})

it('os filtros «Nome na inscrição» e «Elemento teofórico»', async () => {
  const r = await buscar('Javé', { escopo: 'tudo', filtros: {}, tabela })
  const papel = r.facetas.find((f) => f.chave === 'papel')!
  expect(papel.rotulo).toBe('Nome na inscrição')
  expect(papel.opcoes.map((o) => [o.rotulo, o.n])).toEqual(expect.arrayContaining([['dono / dona', 2], ['pai / mãe', 2], ['avô / avó', 1]]))
  const el = r.facetas.find((f) => f.chave === 'elemento')!
  expect(el.rotulo).toBe('Elemento teofórico')
  expect(el.opcoes.map((o) => [o.rotulo, o.n])).toEqual([['-yhw · JHWH', 2]])
  const so = await buscar('Javé', { escopo: 'tudo', filtros: { elemento: [YHW] }, tabela })
  expect(so.numeros.sort()).toEqual(['F200002', 'PE00005'])
})

it('o título é um verbete: a ficha liga a ele e a busca por «servo do rei» acha o selo (usuário, 04/12 08:02)', async () => {
  const [r] = await csslDosItens(['TESTEG-0002'])
  expect(r!.inscricao!.nomes[0]!.titulos).toEqual([{ glId: SERVO, pt: 'servo do rei' }])
  expect((await buscar('servo do rei', { escopo: 'tudo', filtros: {}, tabela })).numeros).toContain('F200002')
  expect((await verbete(SERVO))!.objetos.map((o) => o.numero)).toEqual(['F200002'])
})

it('a língua do registro e de onde ela vem', async () => {
  const [r] = await csslDosItens(['TESTEN-G0013'])
  expect(r!.inscricao).toMatchObject({ lingua: 'hebraico', linguaFonte: 'Avigad e Sass 1997, nº 470' })
})
