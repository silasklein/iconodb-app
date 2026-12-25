/** As leituras de uma peça na ordem do livro: a legenda dela, e depois os parágrafos, seção por seção (o Keel, 25/12/2026). Tudo TESTE. */
import { rmSync } from 'node:fs'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from './cliente'
import { comAFonte } from '../imagens-usuario/exibicao'
import { item } from './consultas/item'

let raiz: string
const ITEM = 'TESTEN-G0012'
beforeAll(async () => {
  const p = (id: string, loc: string, kind: string, ord: number) =>
    `INSERT INTO passage (id, publication, locator, kind, ordinal, language, text, page, translation_state, translation_stale) VALUES ('${id}', 'TESTEN', '${loc}', '${kind}', ${ord}, 'de', 'Probe ${id}.', 9, NULL, 0);
     INSERT INTO passage_item (passage_id, item_id, role) VALUES ('${id}', '${ITEM}', 'describes');`
  raiz = await pacoteComSql({
    'pub-TESTEN': `DELETE FROM passage_item WHERE item_id = '${ITEM}' AND role = 'describes';
      ${p('PA-TESTEN-Z1-txt-31', 'Z1', 'running_text', 31)} ${p('PA-TESTEN-Z2-txt-1', 'Z2', 'running_text', 1)} ${p('PA-TESTEN-Z2-txt-2', 'Z2', 'running_text', 2)} ${p('PA-TESTEN-z-cap-1', 'z', 'caption', 1)}`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

it('a legenda, a seção 1 (31º parágrafo) e só então a seção 2 (1º e 2º)', async () => {
  const d = await item(ITEM)
  expect(d!.leituras.map((l) => l.passagemId)).toEqual(['PA-TESTEN-z-cap-1', 'PA-TESTEN-Z1-txt-31', 'PA-TESTEN-Z2-txt-1', 'PA-TESTEN-Z2-txt-2'])
})

it('o crédito que já diz o livro não o repete', () => {
  expect(comAFonte('Keel 1972, fig. 4', 'Keel 1972, fig. 4 · desenho de Ana Amostra')).toBe('Keel 1972, fig. 4 · desenho de Ana Amostra')
  expect(comAFonte('Keel 1972, fig. 4', 'Keel 1972, fig. 41 · foto')).toBe('Keel 1972, fig. 4 · Keel 1972, fig. 41 · foto')
  expect(comAFonte('IPIAO I: 4', 'foto')).toBe('IPIAO I: 4 · foto')
  expect(comAFonte(null, 'foto')).toBe('foto')
})
