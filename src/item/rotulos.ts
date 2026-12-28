import type { CandidatoAMotivo } from '../banco/certeza'
import type { Autor, Hipotese, Modalidade, Nivel, TermoDaHipotese } from '../banco/tipos'
import { partesDaObra, rotuloDoLivro } from '../leitura/rotulos'

export const ROTULO_DO_NIVEL: Record<Nivel, string> = {
  pre_iconographic: 'Pré-iconográfico',
  iconographic: 'Iconográfico',
  iconological: 'Iconológico',
}

/** A linha que explica cada nível (decisão 35). */
export const LINHA_DO_NIVEL: Record<Nivel, string> = {
  pre_iconographic: 'O que se vê',
  iconographic: 'O que significa',
  iconological: 'O que revela da cultura',
}

/** A legenda curta do celular (uma linha): «■□□ vê · ■■□ significa · ■■■ cultura». */
export const LEGENDA_CURTA: Record<Nivel, string> = {
  pre_iconographic: 'vê',
  iconographic: 'significa',
  iconological: 'cultura',
}

/** O que a prévia do trecho diz da hipótese: o termo (a forma em uso de agora) e do que ela fala. */
export interface ResumoDaHipotese {
  termo: string | null
  /** «o objeto inteiro» ou o nome da região. */
  sobre: string
}

export const ROTULO_DA_MODALIDADE: Record<Modalidade, string> = {
  asserted: 'afirmada',
  probable: 'provável',
  possible: 'possível',
  questioned: 'questionada',
}

export const ROTULO_DA_VERIFICACAO: Record<Hipotese['verificacao'], string> = {
  recorded: 'registrada, não conferida na fonte',
  source_checked: 'conferida na fonte',
  passage_checked: 'conferida no trecho',
}

export const ROTULO_DA_RELIGIOSIDADE: Record<NonNullable<Hipotese['religiosidade']>, string> = {
  attributed: 'atribuída',
  rejected: 'rejeitada',
  open: 'em aberto',
  not_treated: 'não tratada',
}

export const autores = (lista: readonly Autor[]): string =>
  lista.map((a) => (a.papel === 'reported' ? `${a.nome} (opinião relatada)` : a.papel === 'reporter' ? `${a.nome} (relata)` : a.nome)).join('; ')

/**
 * "TESTE I: 2" com publicação "TESTE" → { sigla: "TESTE", resto: "I: 2" }. O rótulo impresso da Nunn (Tarefa 24a), «Nunn Gl. 12»
 * com publicação «NUNN» → { sigla: "Nunn", resto: "Gl. 12" }.
 */
export function partesDaFonte(fonte: string, publicacao: string): { sigla: string; resto: string } {
  if (fonte.startsWith(`${publicacao} `)) return { sigla: publicacao, resto: fonte.slice(publicacao.length + 1) }
  const daObra = partesDaObra(fonte, publicacao)
  if (daObra) return daObra
  const livro = rotuloDoLivro(publicacao)
  if (livro !== publicacao && fonte.startsWith(`${livro} `)) return { sigla: livro, resto: fonte.slice(livro.length + 1) }
  // o livro de uma obra só, sem o ano: «RRY, cap. 9, fig. 28» (27/12/2026)
  if (livro !== publicacao && fonte.startsWith(`${livro}, `)) return { sigla: livro, resto: fonte.slice(livro.length + 2) }
  return { sigla: fonte, resto: '' }
}

/**
 * O nome curto de uma hipótese: o termo em português, senão o recorte citado. Com `formas` (as formas em uso do
 * glossário, Tarefa 11), o termo aparece com a forma em uso de agora.
 */
export const nomeDaHipotese = (h: Pick<Hipotese, 'termos' | 'citacao' | 'id'> & Partial<Pick<Hipotese, 'nivel'>>, formas?: ReadonlyMap<string, string>): string => {
  const forma = (t: TermoDaHipotese | null | undefined) => (t && formas?.get(t.glId)) ?? t?.pt ?? t?.de
  const nome = forma(h.termos[0]) ?? h.citacao ?? h.id
  const complemento = forma(complementoDaHipotese(h))
  return complemento ? `${nome}: ${complemento}` : nome
}

/** O que a hipótese dá para o motivo da peça: a cena, se um dos termos dela é uma cena («abate dos inimigos»); senão o nome dela. */
export const candidatoAMotivo = (h: Pick<Hipotese, 'termos' | 'citacao' | 'id' | 'modalidade'>, formas?: ReadonlyMap<string, string>): CandidatoAMotivo => {
  const cena = h.termos.find((t) => t.cena)
  return { texto: nomeDaHipotese(cena ? { ...h, termos: [cena] } : h, formas), certeza: h.modalidade, cena: !!cena }
}

/**
 * No nível iconológico o nome de um deus ou de uma figura, sozinho, não diz a hipótese (28/12/2026): três frases diferentes do livro saíam como «Bes», «Bes», «Bes».
 * A linha leva então o que se diz da figura, o primeiro termo que não é outra figura (senão o segundo): «Bes: ritual régio», «leão: apreço dos samarianos pelo leão».
 */
export const complementoDaHipotese = (h: Pick<Hipotese, 'termos'> & Partial<Pick<Hipotese, 'nivel'>>): TermoDaHipotese | null => {
  if (h.nivel !== 'iconological' || !h.termos[0]?.figura) return null
  const outros = h.termos.slice(1)
  return outros.find((t) => !t.figura) ?? outros[0] ?? null
}

/** Do que a hipótese fala: o elemento, o tipo inteiro a que a peça pertence, ou o objeto inteiro. */
export const sobreDaHipotese = (h: Pick<Hipotese, 'alvo' | 'doTipo'>): string => h.alvo.rotulo ?? (h.doTipo ? 'sobre o tipo' : 'objeto inteiro')

/** A frase que diz a hipótese, para saber se duas vêm do mesmo trecho: a do português (senão a da fonte); sem nenhuma, a própria hipótese. */
export const trechoDaHipotese = (h: Pick<Hipotese, 'id' | 'publicacao'> & Partial<Pick<Hipotese, 'citacao' | 'citacaoPt'>>): string =>
  h.citacaoPt || h.citacao ? `${h.publicacao ?? ''}|${(h.citacaoPt ?? h.citacao)!.trim()}` : h.id

/** A hipótese tem trecho marcado no texto português (âncora por termo)? */
export const temAncora = (h: Pick<Hipotese, 'ancora'>): boolean =>
  h.ancora !== null && (h.ancora.metodo === 'termo' || h.ancora.metodo === 'frase') && h.ancora.inicio !== null && h.ancora.fim !== null
