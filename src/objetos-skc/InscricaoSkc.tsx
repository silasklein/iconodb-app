/**
 * A inscrição e os nomes de um objeto SKC na ficha (src/objetos-skc/inscricao.ts): as mesmas linhas dos selos da CSSL
 * (src/cssl/NomesNaFicha.tsx), com a marca «SKC». Os nomes, os títulos e os elementos são verbetes do pacote (lidos do banco)
 * ou verbetes seus (lidos do estado).
 */
import type { ReactNode } from 'react'
import { formasDosVerbetesDosNomes } from '../banco/consultas'
import { useCarregar } from '../ui/useCarregar'
import type { InscricaoCssl, NomeNaInscricao } from '../cssl/consultas'
import { linhasDaInscricao } from '../cssl/NomesNaFicha'
import { eVerbeteSkc } from '../glossario/modelo'
import type { Json } from '../usuario/eventos'
import { useEstado, type Estado } from '../usuario/estado'
import { lerNomes, linguaDaInscricao, paraHebraico, sbl } from './inscricao'

type Forma = { pt: string; he: string | null; pai: { id: string; pt: string } | null }

const texto = (v: Json | undefined): string => (typeof v === 'string' ? v.trim() : '')

/** O nome de agora e o hebraico de um verbete seu (a forma em uso, senão a criada). */
function formaDoUsuario(estado: Estado, id: string): Forma | null {
  const r = estado.registro('verbete', id)
  if (!r || r.excluido) return null
  const pt = texto(r.campos.formaEmUso) || texto(r.campos.forma) || id
  return { pt, he: texto(r.campos.he) || null, pai: null }
}

/** As linhas [rótulo, valor] da inscrição e dos nomes do objeto SKC; [] sem inscrição nem nomes. */
export function useLinhasDaInscricaoSkc(campos: Readonly<Record<string, Json>>): [string, ReactNode][] {
  const nomes = lerNomes(campos)
  const ids = [...new Set(nomes.flatMap((n) => [n.nome, n.elemento, n.divindade, ...n.titulos]).filter((x): x is string => !!x))]
  const doPacote = ids.filter((x) => !eVerbeteSkc(x))
  const carga = useCarregar(() => formasDosVerbetesDosNomes(doPacote), doPacote.join('|'))
  const estado = useEstado((e) => e)
  const translit = sbl(texto(campos.inscricaoTranslit))
  if (!translit && nomes.length === 0) return []
  const formas = carga.fase === 'ok' ? carga.dados : new Map<string, Forma>()
  const forma = (id: string | null): Forma | null => (!id ? null : eVerbeteSkc(id) ? formaDoUsuario(estado, id) : (formas.get(id) ?? null))
  const lingua = linguaDaInscricao(texto(campos.inscricaoLingua), texto(campos.inscricaoWss))
  const he = texto(campos.inscricaoHe) || paraHebraico(translit)
  const i: InscricaoCssl = {
    leituras: translit ? [{ fonte: 'SKC', estado: 'principal', leitura: translit, he, traducao: texto(campos.inscricaoTraducao) || null, autor: null, ref: null }] : [],
    lingua: lingua?.lingua ?? null,
    linguaFonte: lingua?.fonte ?? null,
    nomes: nomes.map((n, k): NomeNaInscricao => {
      const f = forma(n.nome)
      const el = forma(n.elemento)
      const div = n.divindade ? (forma(n.divindade)?.pt ?? el?.pai?.pt ?? n.divindade) : null
      return {
        posicao: k,
        papel: n.papel,
        genero: n.genero,
        glId: n.nome && f ? n.nome : null,
        pt: f?.pt ?? null,
        he: f?.he ?? (n.leitura ? paraHebraico(n.leitura) : null),
        transliteracao: n.leitura || null,
        leitura: n.leitura,
        fragmento: !n.nome,
        titulo: null,
        fontes: ['SKC'],
        outras: [],
        identificacao: null,
        elementos: n.elemento ? [{ glId: n.elemento, forma: el?.pt ?? n.elementoRotulo?.split(' · ')[0] ?? n.elemento, divindade: n.divindade && div ? { id: n.divindade, pt: div } : null, incerto: false }] : [],
        alternativas: [],
        titulos: n.titulos.flatMap((t) => {
          const ft = forma(t)
          return ft ? [{ glId: t, pt: ft.pt }] : []
        }),
      }
    }),
  }
  return linhasDaInscricao(i)
}
