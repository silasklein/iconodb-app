/** «Ler em …» na página de uma obra que o app tem (29/12/2026): o livro nas Coleções ou o capítulo; nada nas outras. Tudo TESTE. */
import { rmSync } from 'node:fs'
import { screen } from '@testing-library/react'
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { pacoteComSql } from '../../tests/suporte/pacoteComSql'
import { usarMotor } from '../banco/cliente'
import { obraNoApp } from '../banco/consultas'
import { renderizarRota, usarFoldDoPacoteSintetico } from '../test/renderizarRota'

vi.mock('../pacote/imagens', () => ({ urlImagem: vi.fn(async (c: string) => `blob:${c}`) }))

let raiz: string
beforeAll(async () => {
  raiz = await pacoteComSql({
    comum: `CREATE TABLE obra_no_app (bib_id TEXT, sigla TEXT, volume TEXT, grupo TEXT);
      INSERT INTO obra_no_app VALUES ('BIB-900001', 'TESTE', 'I', NULL), ('BIB-900001', 'TESTE', 'II', 'GR-TESTE-I-01'), ('BIB-900002', 'AUSENTE', '', NULL);`,
  })
  usarMotor(await bancoDeTeste({ raiz }))
  usarFoldDoPacoteSintetico()
})
afterAll(() => {
  usarMotor(null)
  rmSync(raiz, { recursive: true, force: true })
})

it('o capítulo vem antes do livro inteiro; a obra de um livro que não está aberto, e a que não está na tabela, nada', async () => {
  const o = await obraNoApp('BIB-900001')
  expect(o?.capitulo?.id).toBe('GR-TESTE-I-01')
  expect(await obraNoApp('BIB-900002')).toBeNull()
  expect(await obraNoApp('BIB-990001')).toBeNull()
})

it('a página da obra tem o botão, que abre o capítulo', async () => {
  renderizarRota('/obra/BIB-900001')
  const botao = await screen.findByRole('link', { name: /^Ler no app: / }, { timeout: 8000 })
  expect(botao).toHaveAttribute('href', '/grupo/GR-TESTE-I-01')
})
