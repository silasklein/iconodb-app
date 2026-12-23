/**
 * O itálico das palavras estrangeiras nos textos em português (passo 3a do plano geral, aprovado em 23/12/2026; o costume das
 * normas brasileiras). Só na exibição: o texto guardado não muda, e a busca acha as mesmas palavras. São três coisas:
 * - o original depois da tradução («processo de “cera perdida” (“lost wax”)»): em itálico e sem as aspas, que ficam no texto (as
 *   posições das hipóteses contam com elas) e só não aparecem;
 * - as palavras e expressões da lista do pacote (`italico`, iconodb/italico.py): *naos*, *in situ*, *lamed*;
 * - as transliterações (SBL): *ḫpr*, *Mn-ḫpr-rʿ*, *nfr*. Nomes de lugar e de pessoas em português ficam de pé.
 * Posições em UTF-16.
 */

export interface TrechoEmItalico {
  inicio: number
  fim: number
  /** O original entre aspas: o caractere antes de `inicio` e o de `fim` são as aspas que não aparecem. */
  aspas?: true
  /** A letra que o livro usa neste pedaço (`letra_do_livro`, passo 3b): o negrito; sem ela, itálico. */
  negrito?: true
}

export interface ListaDeItalico {
  palavras: ReadonlySet<string>
  /** As expressões (mais de uma palavra, ou com ponto), das compridas para as curtas. */
  expressoes: readonly string[]
  letras: ReadonlySet<string>
  /** As leituras sem vogal nem sinal próprio («nfr», «lmlk»). */
  transliteracoes: ReadonlySet<string>
  /** O que está entre parênteses e aspas mas é a tradução («“Brandstätte” (“local do incêndio”)»). */
  portugues: ReadonlySet<string>
}

export function listaDeItalico(linhas: readonly { grupo: string; forma: string }[]): ListaDeItalico {
  const de = (g: string) => linhas.filter((l) => l.grupo === g).map((l) => l.forma)
  return {
    palavras: new Set(de('palavra')),
    expressoes: de('expressao').sort((a, b) => b.length - a.length || (a < b ? -1 : 1)),
    letras: new Set(de('letra')),
    transliteracoes: new Set(de('transliteracao')),
    portugues: new Set(de('portugues')),
  }
}

/** «(“lost wax”)», «[“heirloom”]»: o parêntese ou colchete que é só o original entre aspas. */
const ORIGINAL = /[([]([“"])([^“”"]{1,1200})([”"])(?=[)\]])/gu

const LETRA = String.raw`\p{L}\p{M}ʿʾ˒ᵓᵉᵃᵒ`
/** Uma palavra, com os hífens e os colchetes de restituição de dentro («Mn-ḫpr-rʿ», «wꜢs‹t›»). */
const PALAVRA = new RegExp(`[${LETRA}](?:[${LETRA}]|[-\u2011‹›](?=[${LETRA}‹])|[.](?=[${LETRA}]))*›?`, 'gu')
const VOGAL = /[aeiouæœàáâãäāăèéêëēĕìíîïīĭòóôõöōŏùúûüūŭᵉᵃᵒ]/iu
/** Os sinais das transliterações do egípcio e do semítico. */
const SINAL = /[ʿʾ˒ᵓꜢꜣḥḫẖṯḏṭṣẓśšḪŠḤṬṢḎṮ]/u
/** «el-Farʿa», «as-Salṭ», «Tell el-ʿAjjul»: o artigo árabe ou hebraico de um nome de lugar. */
const ARTIGO = /^(?:[aei][ldnrstzšṣḍḏṭ]|[ae][dst]h|h[ae]|esh|ash)[-\u2011]/u
/** O número do sinal na lista de Gardiner, logo depois da leitura: «mn (Y5)», «jb [F34]». */
const GARDINER = /^\s?[([][A-Z][a-z]?\d{1,3}/u
/** «topos das colunas», «os dois polos»: o plural português, e não a palavra grega. */
const PLURAL_ANTES = /(?:^|[^\p{L}])(?:os|dos|nos|aos|pelos|dois|seus)\s+(?:dois\s+)?$/iu
/** Depois de «tell», um nome («tell er-râs», «tell abū …»): é o nome do lugar. */
const NOME_DEPOIS = /^\s+(?:[aei][ldnrstzšṣ]h?[-\u2011]|abū|[ʿʾ˒(])/u

/** As abreviaturas do português sem vogal: nunca são a leitura vizinha de outra. */
const ABREVIATURA = new Set(['cm', 'mm', 'km', 'kg', 'ml', 'g', 'cf', 'ff', 'ss', 'pp', 'p', 'pl', 'nr', 'vs', 'n.b', 'c'])

/** Antes e depois de uma expressão não vem letra, algarismo nem hífen. */
const COLADA = new RegExp(`[${LETRA}\\p{N}\\-\u2011]`, 'u')

/** A leitura de um sinal ou de uma inscrição: sem vogais e com um sinal próprio, em qualquer caixa («ḫpr», «Nb-mꜢʿt-rʿ»). */
const semVogal = (p: string) => !VOGAL.test(p) && SINAL.test(p) && !/^\p{Lu}$/u.test(p)
/** A palavra semítica com vogais, em minúscula («maḥtāh», «šarrat»); não o nome de lugar nem o de pessoa. */
const semitica = (p: string) => VOGAL.test(p) && SINAL.test(p) && !/\p{Lu}/u.test(p) && !ARTIGO.test(p)

/** Os trechos do texto em português que o app mostra em itálico, em ordem e sem se cruzar. */
export function trechosEmItalico(texto: string, lista: ListaDeItalico): TrechoEmItalico[] {
  const saida: TrechoEmItalico[] = []
  const livre = (a: number, b: number) => saida.every((x) => b <= x.inicio || a >= x.fim)
  for (const m of texto.matchAll(ORIGINAL)) {
    const dentro = m[2]!
    if (lista.portugues.has(dentro.trim()) || !/\p{L}/u.test(dentro)) continue
    const inicio = m.index + 2
    saida.push({ inicio, fim: inicio + dentro.length, aspas: true })
  }
  const originais = saida.length
  for (const e of lista.expressoes)
    for (let i = texto.indexOf(e); i >= 0; i = texto.indexOf(e, i + e.length)) {
      const f = i + e.length
      if (COLADA.test(texto[i - 1] ?? '') || COLADA.test(e.endsWith('.') ? '' : (texto[f] ?? '')) || !livre(i, f)) continue
      saida.push({ inicio: i, fim: f })
    }

  // as leituras que só se reconhecem pela vizinhança («mn» antes de «(Y5)», «nb» ao lado de «tꜢwj»)
  let antes: { fim: number; leitura: boolean } | null = null
  const palavras = [...texto.matchAll(PALAVRA)].map((m) => ({ p: m[0], inicio: m.index, fim: m.index + m[0].length }))
  for (const [k, { p, inicio, fim }] of palavras.entries()) {
    const seguinte = palavras[k + 1]
    const nua = p.replace(/[‹›]/g, '')
    const certa = semVogal(nua) || lista.transliteracoes.has(p) || lista.transliteracoes.has(nua)
    const curta = !VOGAL.test(nua) && !/^\p{Lu}/u.test(nua) && !ABREVIATURA.has(nua)
    const aoLado = (x: { leitura: boolean } | null) => x?.leitura === true
    const leitura: boolean =
      certa ||
      (curta &&
        (GARDINER.test(texto.slice(fim, fim + 8)) ||
          (aoLado(antes) && texto.slice(antes!.fim, inicio) === ' ' && nua.length > 1) ||
          (seguinte !== undefined && nua.length > 1 && texto.slice(fim, seguinte.inicio) === ' ' && semVogal(seguinte.p.replace(/[‹›]/g, '')))))
    antes = { fim, leitura }
    const daLista =
      lista.letras.has(p) ||
      (lista.palavras.has(p) && !((p === 'polos' || p === 'topos') && (PLURAL_ANTES.test(texto.slice(Math.max(0, inicio - 14), inicio)) || /^ d[aeo]s? /.test(texto.slice(fim, fim + 5)))) && !(p === 'tell' && NOME_DEPOIS.test(texto.slice(fim, fim + 8))))
    if ((leitura || daLista || semitica(p)) && livre(inicio, fim)) saida.push({ inicio, fim })
  }

  // duas palavras seguidas são um trecho só («mrj Jmn», «nṯr nfr»)
  const ordem = [...saida.slice(0, originais), ...saida.slice(originais)].sort((a, b) => a.inicio - b.inicio)
  const juntas: TrechoEmItalico[] = []
  for (const x of ordem) {
    const u = juntas[juntas.length - 1]
    if (u && !u.aspas && !x.aspas && texto.slice(u.fim, x.inicio) === ' ') u.fim = x.fim
    else juntas.push({ ...x })
  }
  return juntas
}
