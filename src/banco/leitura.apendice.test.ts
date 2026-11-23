/**
 * Tarefa 24b da Nunn (tela 4): o trecho do Anhang de um sítio, sobre o pacote sintético. O `TESTEN` faz as vezes da Nunn: o
 * sítio `TESTEN-10` «Tell Musterhügel» (com coordenada) e o `TESTEN-11` «Ḫirbet Musterquelle» (sem) têm cada um a grafia do
 * cabeçalho (`sitio_grafia`, sigla TESTEN), que é o último título do caminho do trecho `ANH.<chave>`. Tudo inventado.
 */
import { bancoDeTeste } from '../../tests/suporte/bancoDeTeste'
import { executar, usarMotor } from './cliente'
import { apendiceDosSitios, rotaDoTrecho } from './leitura'

describe('apendiceDosSitios', () => {
  beforeAll(async () => usarMotor(await bancoDeTeste()))
  afterAll(() => usarMotor(null))

  it('o sítio do Anhang: a seção dele, com as páginas, o texto nas duas línguas, a nota e as peças que cita', async () => {
    const [s, ...resto] = await apendiceDosSitios(['TESTEN-10'])
    expect(resto).toEqual([])
    expect(s).toMatchObject({
      sigla: 'TESTEN',
      localizador: 'ANH.musterhugel',
      titulo: 'Anhang · Tell Musterhügel',
      rotulo: 'apendice',
      paginas: { primeira: 208, ultima: 208 },
      rota: rotaDoTrecho('TESTEN', 'PA-TESTEN-ANH.musterhugel-txt-1'),
    })
    expect(s!.trechos.map((t) => t.id)).toEqual(['PA-TESTEN-ANH.musterhugel-txt-1'])
    expect(s!.trechos[0]!.portugues).toContain('Achados: glíptica Nr. 12, 13a; terracotas Tf. 9,1.')
    expect(s!.trechos[0]!.texto).toContain('Funde: Glyptik Nr. 12, 13a; Terrakotten Tf. 9,1.')
    expect(s!.notas.map((t) => [t.id, t.ordinal])).toEqual([['PA-TESTEN-ANH-nota-1', 1]])
    expect(s!.referencias.map((r) => r.itemId).sort()).toEqual(['TESTEN-G0012', 'TESTEN-G0013a', 'TESTEN-T001'])
  })

  it('o sítio sem coordenada tem o seu trecho também', async () => {
    expect((await apendiceDosSitios(['TESTEN-11'])).map((s) => s.localizador)).toEqual(['ANH.hirbet-musterquelle'])
  })

  it('um sítio sem grafia de livro em capítulos não tem trecho; o do usuário e o id estranho, também não', async () => {
    expect(await apendiceDosSitios(['TESTE-2'])).toEqual([])
    expect(await apendiceDosSitios(['SI-aaaaaaaa-1', 'NADA-9', 'TESTEN-99'])).toEqual([])
    expect(await apendiceDosSitios([])).toEqual([])
  })

  it('o destino e os mesclados nele: os trechos de todos, na ordem do livro, sem repetir', async () => {
    const r = await apendiceDosSitios(['TESTE-2', 'TESTEN-11', 'TESTEN-10', 'TESTEN-10'])
    expect(r.map((s) => s.localizador)).toEqual(['ANH.musterhugel', 'ANH.hirbet-musterquelle'])
  })
})

describe('apendiceDosSitios: dois trechos com o mesmo nome no cabeçalho (um nome repetido no Anhang, três vezes no livro real)', () => {
  beforeAll(async () => {
    usarMotor(await bancoDeTeste({ escrita: true }))
    await executar(`INSERT INTO pub_TESTEN.passage (id, publication, locator, kind, ordinal, language, text, page, translation_pt,
                      translation_state, translation_stale, translation_terms, aligned_passage, heading_path)
                    VALUES ('PA-TESTEN-ANH.musterhugel-2-txt-1', 'TESTEN', 'ANH.musterhugel-2', 'running_text', 1, 'de',
                      'Tell Musterhügel - B5 (Nekropole)\nE. Musterfrau, Mustergräber, 1991.\nGräber am Hang.', 209, NULL, NULL, 0,
                      '{}', NULL, '["TESTEN", "Anhang", "Tell Musterhügel"]')`)
    await executar(`INSERT INTO pub_TESTEN.author_group_passage (group_id, passage_id, ordinal)
                    VALUES ('GR-TESTEN-03', 'PA-TESTEN-ANH.musterhugel-2-txt-1', 4)`)
  })
  afterAll(() => usarMotor(null))

  it('os dois vêm, na ordem da leitura', async () => {
    const r = await apendiceDosSitios(['TESTEN-10'])
    expect(r.map((s) => s.localizador)).toEqual(['ANH.musterhugel', 'ANH.musterhugel-2'])
    expect(r[1]!.trechos[0]!.portugues).toBeNull()
  })
})
