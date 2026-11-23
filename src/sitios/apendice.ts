/**
 * O texto de um sítio do Anhang do livro em capítulos (a Nunn; Tarefa 24b da Nunn, tela 4), em linhas, para a página do sítio.
 * O livro imprime cada sítio assim, uma parte por linha:
 * - o cabeçalho, «Tell X - B5 (Gräber)» (o nome e a grade; a página do sítio já tem os dois e não o repete);
 * - o bloco impresso: a bibliografia e a linha «= outro nome», que o tradutor deixa como impressas;
 * - as partes «a - Lage: …», «b - Chronologie: …» (no português, «a - Localização: …»), com a etiqueta «a · Lage»;
 * - as linhas dos achados, «Funde: …», «Weitere Funde: …» («Achados: …», «Outros achados …: …»), com o rótulo impresso
 *   como etiqueta;
 * - e o texto corrido de um sítio sem partes.
 * PURA: as posições são em UTF-16 do texto inteiro; `trechoDaLinha` recorta um trecho na linha, com os termos (code points) e
 * as correções de leitura (UTF-16) deslocados, para o desenho do § (`TextoNaLingua`) servir a cada linha.
 */
import type { TrechoDoParagrafo } from '../banco/tipos'

export interface LinhaDoSitio {
  tipo: 'cabecalho' | 'impresso' | 'parte' | 'texto'
  /** «a · Localização», «Achados»: só na parte. */
  etiqueta: string | null
  /** O texto mostrado (na parte, sem a etiqueta). */
  texto: string
  /** Onde `texto` começa no texto inteiro (UTF-16). */
  inicio: number
}

/** «a - Lage: …»: uma letra, « - », o nome da parte (curto, sem «:»), «:». */
const PARTE = /^([a-z]) - ([^:\n]{1,60}?):[ \t]*/u
/**
 * A linha dos achados: um rótulo curto, sem «.», com a palavra «Funde» ou «achados», e «:» («Funde:», «Weitere Funde:»,
 * «Ohne genaue Fundortangabe publizierte Funde:», «Achados publicados sem indicação precisa do local:»). «Fundort» não conta.
 */
const ACHADOS = /^([^:.\n]{0,60}?(?<![\p{L}\p{N}])(?:Funde|[Aa]chados)(?![\p{L}\p{N}])[^:.\n]{0,60}?):[ \t]*/u
/**
 * Uma citação, como a bibliografia impressa começa: iniciais («A.», «M.V.», «C.-L.», «J. C.»), o sobrenome e um ano de quatro
 * algarismos na linha. A linha de outros nomes («phönizisch …», «Antiker Name: …») e a prosa («3 km nördlich von …») não são.
 */
const CITACAO = /^\p{Lu}\.(?:\s?-?\p{Lu}\.)*\s+\S/u
const ANO = /\d{4}/u
const pareceCitacao = (linha: string) => CITACAO.test(linha) && ANO.test(linha)

/**
 * As linhas de `texto` (o português ou o alemão do sítio). `outro`: o texto na outra língua, ou null sem ele. O bloco impresso
 * são as linhas antes da primeira parte que começam com «=», que parecem uma citação (`pareceCitacao`) ou que são iguais nas duas
 * línguas (o tradutor as deixa como impressas). Sem tradução, só as duas primeiras regras valem: a linha logo abaixo do
 * cabeçalho pode ser outro nome ou já a prosa, e fica como texto (conferido no Anhang do livro real: as linhas impressas de
 * todos os sítios, nenhuma linha de prosa).
 */
export function linhasDoSitio(texto: string, outro: string | null): LinhaDoSitio[] {
  const linhasDoOutro = outro === null ? null : outro.split('\n')
  const saida: LinhaDoSitio[] = []
  let inicio = 0
  let antesDaPrimeiraParte = true
  texto.split('\n').forEach((linha, i) => {
    const comeco = inicio
    inicio += linha.length + 1
    if (i === 0) {
      saida.push({ tipo: 'cabecalho', etiqueta: null, texto: linha, inicio: comeco })
      return
    }
    const parte = PARTE.exec(linha)
    const achados = parte ? null : ACHADOS.exec(linha)
    if (parte || achados) {
      antesDaPrimeiraParte = false
      const m = (parte ?? achados)!
      const etiqueta = parte ? `${parte[1]} · ${parte[2]!.trim()}` : achados![1]!
      saida.push({ tipo: 'parte', etiqueta, texto: linha.slice(m[0].length), inicio: comeco + m[0].length })
      return
    }
    const impresso =
      antesDaPrimeiraParte && (linha.startsWith('=') || pareceCitacao(linha) || (linhasDoOutro !== null && linhasDoOutro[i] === linha))
    saida.push({ tipo: impresso ? 'impresso' : 'texto', etiqueta: null, texto: linha, inicio: comeco })
  })
  return saida.filter((l) => l.tipo === 'cabecalho' || l.texto.trim() !== '')
}

/** A posição em code points de uma posição em UTF-16 de `texto`. */
const emCodePoints = (texto: string, utf16: number) => [...texto.slice(0, utf16)].length

/**
 * O trecho da linha `i` (de `linhasDoSitio` sobre o texto de `lingua`), para desenhar com `TextoNaLingua`: o id leva `#i`;
 * no português, `portugues` é a linha e os termos dentro dela vêm deslocados (code points); no alemão, `texto` é a linha e as
 * correções de leitura dentro dela vêm deslocadas (UTF-16). O que cruza a borda da linha sai.
 */
export function trechoDaLinha(t: TrechoDoParagrafo, lingua: 'pt' | 'de', linha: LinhaDoSitio, i: number): TrechoDoParagrafo {
  const fim = linha.inicio + linha.texto.length
  if (lingua === 'pt' && t.portugues !== null) {
    const a = emCodePoints(t.portugues, linha.inicio)
    const b = emCodePoints(t.portugues, fim)
    return {
      ...t,
      id: `${t.id}#${i}`,
      portugues: linha.texto,
      termos: t.termos.filter((x) => x.inicio >= a && x.fim <= b).map((x) => ({ ...x, inicio: x.inicio - a, fim: x.fim - a })),
      correcoes: [],
    }
  }
  return {
    ...t,
    id: `${t.id}#${i}`,
    texto: linha.texto,
    portugues: null,
    termos: [],
    correcoes: t.correcoes.filter((x) => x.inicio >= linha.inicio && x.fim <= fim).map((x) => ({ ...x, inicio: x.inicio - linha.inicio, fim: x.fim - linha.inicio })),
  }
}
