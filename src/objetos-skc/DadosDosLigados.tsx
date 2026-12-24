/**
 * Os dados dos objetos SKC ligados a uma peça dos livros (o mesmo objeto físico), para a ficha dela (24/12/2026): a data, o
 * material, as medidas e o acervo, cada valor com a marca «SKC», como a da inscrição;
 * a inscrição com os nomes; e a publicação de origem. O que a pessoa não preencheu não aparece.
 */
import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { ValorDoLivro } from '../cssl/NaPagina'
import type { Json } from '../usuario/eventos'
import { estadoAtual, useEstado } from '../usuario/estado'
import { useLinhasDaInscricaoSkc } from './InscricaoSkc'
import { lerObjeto, textoDaOrigem, textoDasMedidas, type ObjetoSkc } from './modelo'
import { nomeDoPeriodo } from './numeracao'

export type DadoDoLigado = 'data' | 'material' | 'medidas' | 'acervo'

const SEM_CAMPOS: Readonly<Record<string, Json>> = {}

const LER: Record<DadoDoLigado, (o: ObjetoSkc) => string> = {
  data: (o) => [o.periodo ? nomeDoPeriodo(o.periodo) : '', o.datacao.trim()].filter(Boolean).join(', '),
  material: (o) => o.material.trim(),
  medidas: textoDasMedidas,
  acervo: (o) => [o.acervo.trim(), o.inventario.trim()].filter(Boolean).join(', '),
}

export function useDadosDosLigados(ids: readonly string[]): {
  doLigado: (dado: DadoDoLigado) => ValorDoLivro[]
  /** As linhas da inscrição e dos nomes do primeiro objeto ligado. */
  inscricao: [string, ReactNode][]
  origens: ReactNode[]
} {
  const mapa = useEstado((e) => e.registros.get('objeto'))
  const registros = useMemo(() => ids.flatMap((id) => estadoAtual().registro('objeto', id) ?? []), [ids.join('|'), mapa]) // eslint-disable-line react-hooks/exhaustive-deps
  const inscricao = useLinhasDaInscricaoSkc(registros[0]?.campos ?? SEM_CAMPOS)
  const objetos = registros.map(lerObjeto)
  return {
    doLigado: (dado) =>
      objetos.flatMap((o) => {
        const texto = LER[dado](o)
        return texto ? [{ chave: `${o.id}-${dado}`, texto, marca: 'SKC', conteudo: texto }] : []
      }),
    inscricao,
    origens: objetos.flatMap((o) => {
      const texto = textoDaOrigem(o)
      if (!texto || (o.origemTipo === 'publicacao' && !o.obraRotulo.trim())) return []
      const rotulo = o.obraRotulo.trim()
      return [
        o.origemTipo === 'publicacao' && o.obra ? (
          <>
            <Link className="item-ficha-link" to={`/obra/${encodeURIComponent(o.obra)}`}>
              {rotulo}
            </Link>
            {texto.slice(rotulo.length)}
          </>
        ) : (
          texto
        ),
      ]
    }),
  }
}
