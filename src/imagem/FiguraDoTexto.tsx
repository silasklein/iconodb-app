import { useMemo } from 'react'
import { lerVoltar } from '../app/voltar'
import { lugarNoLivroEmCapitulos } from '../banco/leitura'
import { linguaDaObra, nomeDaLingua } from '../banco/linguas'
import type { Ancora, ItemDetalhe } from '../banco/tipos'
import { useCitacoesDosTrechos } from '../item/CitacoesNoTexto'
import { abbildungDe } from '../item/Figura'
import { Leitura, type Idioma } from '../item/Leitura'
import { useLinksDasLeituras } from '../item/useLinksDasLeituras'
import { rotuloDoLivro } from '../leitura/rotulos'
import { useReferenciasComLigacoes } from '../revisao/referencias'
import { useCarregar } from '../ui/useCarregar'

/**
 * A figura do texto que não é peça (o mapa, o gráfico, o esquema, a prancha, a fotografia de uma ficha; `abbildungDe`), no
 * visualizador: tocar nela abre só a imagem ampliada, com a legenda, sem a página das peças (pedido do usuário de 24/12/2026,
 * aprovado às 22:27). Fechar volta ao texto, no mesmo lugar.
 */
export interface FiguraNoVisualizador {
  d: ItemDetalhe
  /** Como o livro a chama: «YAV I Fig. 1.1». */
  rotulo: string
  /** As imagens da figura, na ordem do livro (uma só, quase sempre). */
  imagens: readonly string[]
  /** A língua do original da legenda, quando há tradução dela; senão null (a legenda dos artigos em português). */
  original: string | null
}

export function figuraNoVisualizador(d: ItemDetalhe | null): FiguraNoVisualizador | null {
  const abb = d && abbildungDe(d)
  if (!d || !abb) return null
  const traduzida = d.leituras.find((l) => l.texto !== null && l.texto !== l.original)
  const lingua = traduzida ? (traduzida.lingua ?? linguaDaObra(traduzida.publicacao)) : 'pt'
  return { d, rotulo: abb.referencia.rotulo ?? abb.origem, imagens: d.imagens.map((i) => i.id), original: lingua === 'pt' ? null : nomeDaLingua(lingua) }
}

/**
 * Onde a figura está no livro: `rota`, para o fechar de quem abriu o endereço direto; `mostrar`, se cabe o ícone «Ler no livro»
 * (vinda do próprio texto, fechar já leva a ele).
 */
export function useLugarDaFigura(figura: FiguraNoVisualizador | null, state: unknown): { rota: string | null; mostrar: boolean; livro: string } {
  const itemId = figura?.d.itens[0]?.id ?? ''
  const carga = useCarregar(() => (itemId ? lugarNoLivroEmCapitulos(itemId) : Promise.resolve(null)), itemId)
  const lugar = carga.fase === 'ok' ? carga.dados : null
  return { rota: lugar?.rota ?? null, mostrar: !!lugar && !lerVoltar(state)?.caminho.startsWith('/ler/'), livro: rotuloDoLivro(figura?.d.itens[0]?.publicacao ?? '') }
}

const SEM_ANCORAS: readonly (readonly Ancora[])[] = []
const NENHUMA: readonly Ancora[] = []

/**
 * O crédito sem o que a legenda já diz: em alguns livros ele repete a legenda inteira («<legenda> — Autor 2002, pl. I») ou só o
 * nome da figura. null quando não sobra nada.
 */
export function creditoSemALegenda(credito: string | null, figura: FiguraNoVisualizador): string | null {
  if (!credito) return null
  let resto = credito
  for (const l of figura.d.leituras) for (const t of [l.original, l.texto]) if (t && t.trim()) resto = resto.replace(t.trim(), '')
  resto = resto.replace(/^[\s·—–.-]+|[\s·—–-]+$/g, '')
  return resto === '' || resto === figura.rotulo ? null : resto
}

/** A legenda da figura, como no texto do livro: em português ou no original, com os links dela; embaixo, o crédito. */
export function LegendaDaFigura({ figura, idioma, credito }: { figura: FiguraNoVisualizador; idioma: Idioma; credito: string | null }) {
  const { d } = figura
  const bibliografia = useReferenciasComLigacoes(d.bibliografia)
  const citacoes = useCitacoesDosTrechos(useMemo(() => d.leituras.map((l) => l.passagemId), [d]), d.numero)
  const links = useLinksDasLeituras(d, SEM_ANCORAS, bibliografia, citacoes)
  const doCredito = creditoSemALegenda(credito, figura)
  if (d.leituras.length === 0 && !doCredito) return null
  return (
    <div className="vis-legenda" role="group" aria-label="Legenda" tabIndex={0}>
      {d.leituras.map((l, i) => (
        <Leitura
          key={l.passagemId}
          fonte={l.fonte}
          publicacao={l.publicacao}
          texto={l.texto}
          original={l.original}
          lingua={l.lingua}
          termos={l.termos}
          ancoras={NENHUMA}
          links={links[i]}
          idioma={idioma}
          trechoId={l.passagemId}
          continua
          semCorte
        />
      ))}
      {doCredito && <p className="vis-legenda-credito">{doCredito}</p>}
    </div>
  )
}
