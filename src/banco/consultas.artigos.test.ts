// @vitest-environment node
/**
 * As peças que os artigos do usuário leem (SKC 3, 24/12/2026), sobre o pacote sintético: o cartão leva o tipo que outro livro ou a
 * CSSL dão à peça, e a peça que só a CSSL tinha continua na coleção do sítio dela quando a ligação passa ao item do artigo. Tudo inventado.
 */
import { rmSync } from 'node:fs'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { citacoesDosTrechos } from './citacoesDePecas'
import { usarMotor } from './cliente'
import { grupo, grupos, item as detalhe, resumosDosItens } from './consultas'

const item = (id: string, n: number) => `INSERT INTO item (id, publication, kind, number, volume, extraction_state) VALUES ('${id}', 'TESTE', 'catalog', ${n}, 'IX', 'complete');`
const U = '0000C551-0000-4000-8000-0000000000BB'
const SO = '0000C551-0000-4000-8000-0000000000CC'
let raiz: string

beforeAll(async () => {
  raiz = await pacoteComSql({
    'pub-TESTE': item('KLEIN-2099a-f1', 901) + item('KLEIN-2099a-f2', 902) + item('KLEIN-2099a-f3', 903) + item('KLEIN-2099a-f4', 904) +
      `INSERT INTO catalog_field (item_id, category, literal, unit_id) VALUES ('KLEIN-2099a-f4', 5, 'Selo de teste.', 'KLEIN-2099a-f4#5');
       PRAGMA ignore_check_constraints = ON;
       INSERT INTO catalog_field (item_id, category, literal, unit_id) VALUES ('KLEIN-2099a-f4', 12, '2 Exemplare', 'KLEIN-2099a-f4#12');`,
    comum: `INSERT INTO object (id, period_code) VALUES ('F200777', 'F2'), ('F200778', 'F2');
      INSERT INTO object_member VALUES ('CA00001', 'KLEIN-2099a-f1', 'TESTE'), ('F200777', 'KLEIN-2099a-f2', 'TESTE'), ('F200778', 'KLEIN-2099a-f3', 'TESTE'), ('BA00001', 'KLEIN-2099a-f4', 'TESTE');
      CREATE TABLE IF NOT EXISTS citacao_de_peca (unidade TEXT, versao TEXT, ordinal INTEGER, de TEXT, para TEXT, antes TEXT, trecho TEXT, itens TEXT);
      INSERT INTO citacao_de_peca VALUES ('KLEIN-2099a-f4#5', 'original', 1000, 'TESTE', 'CSSL', '', 'Selo', '["CSSL-${SO}","CSSL-FORA"]');`,
    cssl: `INSERT INTO cssl_registro (uuid, identificador, sitio, sitio_uuid, objeto) VALUES ('${U}', 'Tell Novo 9', 'Tell Novo', 'S-NOVO', 'Scaraboid, type I (teste).');
      INSERT INTO cssl_ligacao (uuid, item_id, objeto, obras, notas, estado) VALUES ('${U}', 'KLEIN-2099a-f2', 'F200777', '[]', '[]', 'confirmada');
      INSERT INTO cssl_registro (uuid, identificador, sitio, sitio_uuid, objeto) VALUES ('${SO}', 'Tell Só 4', 'Tell Só', 'S-SO', 'Scarab (teste).');
      INSERT INTO cssl_ligacao (uuid, item_id, objeto, obras, notas, estado) VALUES ('${SO}', 'CSSL-${SO}', 'F200779', '[]', '[]', 'confirmada');`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

it('o tipo do cartão: o do próprio item; sem ele, o do outro livro; sem livro, o da CSSL; sem nada, nenhum', async () => {
  const r = await resumosDosItens(['KLEIN-2099a-f1', 'KLEIN-2099a-f2', 'KLEIN-2099a-f3', 'KLEIN-2099a-f4'], 'dada')
  const [outro] = await resumosDosItens(['TESTE-0001'], 'dada')
  expect(outro!.tipo).not.toBeNull()
  expect(r.map((x) => [x.numero, x.tipo])).toEqual([
    ['CA00001', outro!.tipo],
    ['F200777', 'Scaraboid'],
    ['F200778', null],
    ['BA00001', 'Selo de teste'],
  ])
})

it('a peça da CSSL lida num artigo continua no grupo do sítio dela', async () => {
  const g = (await grupos()).find((x) => x.titulo.includes('Novo'))
  expect(g).toMatchObject({ publicacao: 'CSSL', objetos: 1 })
  expect((await grupo(g!.id))!.itens.map((i) => i.numero)).toEqual(['F200777'])
})

it('os exemplares de um tipo de moeda são um campo da ficha (12)', async () => {
  expect((await detalhe('BA00001'))!.catalogo.filter((c) => c.itemId === 'KLEIN-2099a-f4').map((c) => [c.categoria, c.literal])).toEqual([
    [5, 'Selo de teste.'],
    [12, '2 Exemplare'],
  ])
})

it('a citação à peça que só a CSSL tem leva a ela, com o nome do registro; a que o pacote não tem fica de fora', async () => {
  expect((await citacoesDosTrechos(['KLEIN-2099a-f4#5'])).get('KLEIN-2099a-f4#5')).toEqual([{ antes: '', trecho: 'Selo', livro: 'CSSL', pecas: [{ objeto: 'F200779', rotulo: 'Tell Só 4' }] }])
})
