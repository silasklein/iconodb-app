import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useOrigemDosLinks } from '../app/OrigemDosLinks'
import { comVoltar } from '../app/voltar'
import type { Modalidade, ObjetoResumo } from '../banco/tipos'
import { MiniaturaDoObjeto } from '../imagens-usuario/MiniaturaDoObjeto'
import { textoDoNrSkc } from '../objetos-skc/numeracao'
import { useSitiosVivos } from '../sitios/doUsuario'
import { Italico } from '../texto/Italico'
import { Motivos } from './Motivos'
import { SinalDeCerteza } from './SinalDeCerteza'
import './CartaoDeObjeto.css'

interface Props {
  objeto: ObjetoResumo
  /** Estado do roteador para a tela do item (por exemplo a lista do resultado, para anterior/próximo). */
  state?: unknown
  /** Cartão grande das telas de computador (mostra também a origem). */
  grande?: boolean
  /** O sítio de onde o objeto vem, quando a grade é a de outro (uma parte do sítio da página): a linha do sítio diz «em …». */
  em?: string
  /**
   * Embaixo do cartão, fora do link (que não pode ter outro link dentro): a marca do achado «do texto» com o link ao § (Tarefa 26).
   */
  rodape?: ReactNode
  /** Num verbete: a certeza com que a fonte liga a peça ao termo; a dúvida ganha o sinal ao lado do número. */
  certeza?: Modalidade | null
}

/** A fonte do cartão pequeno: o livro do número na fonte («IPIAO II: 423» → «IPIAO», «CSSL Jericho 419» → «CSSL»). */
const fonteCurta = (origem: string): string => /^[^\s:]+/.exec(origem)?.[0] ?? origem

/** Um objeto na grade: miniatura (a principal do usuário, se houver), número (o identificador principal), tipo e sítio. Leva a /item/<número>. */
export function CartaoDeObjeto({ objeto, state, grande = false, em, rodape, certeza }: Props) {
  // O sítio de agora (Tarefa 12): o nome corrigido, o sítio que a pessoa escolheu para o objeto; excluído, com a marca.
  const s = useSitiosVivos(false).doResumo(objeto)
  // Numa tela de origem (verbete, sítio, obra, Busca…; decisão 85) o cartão leva também o «‹ …» de volta a ela.
  const origem = useOrigemDosLinks()
  const sitio = em !== undefined ? `em ${em}` : [s.nome, s.marca].filter(Boolean).join(' · ')
  // A figura do livro em parágrafos sem tipo (fix 1 da Tarefa 26; desenhos 3, 5 e 7): o rótulo dela na linha do tipo, e
  // «sem sítio» embaixo; a origem não se repete no cartão grande.
  const figura = objeto.tipo === null ? (objeto.figura ?? null) : null
  const cartao = (
    <Link className={`cartao-objeto${grande ? ' cartao-grande' : ''}`} to={`/item/${encodeURIComponent(objeto.numero)}`} state={comVoltar(state, origem)}>
      <span className="cartao-imagem">
        {/* As imagens de um objeto SKC são do id dele (o número provisório pode mudar). */}
        <MiniaturaDoObjeto numero={objeto.skc ? objeto.itemId : objeto.numero} caminho={objeto.miniatura} alt={objeto.tipo ?? `Objeto ${objeto.numero}`} semFigura={!!objeto.semFigura} />
      </span>
      <span className="cartao-texto">
        <span className="cartao-numero codigo">
          {objeto.semNumero ? 'Sem número' : objeto.numero}
          {objeto.skc && <span className="cartao-skc"> · SKC{objeto.provisorio ? ' · provisório' : objeto.semNumero ? ' · rascunho' : ''}</span>}
          {/* Num verbete (22/12/2026): a dúvida da fonte sobre este termo nesta peça. */}
          {certeza && certeza !== 'asserted' && (
            <>
              {' '}
              <SinalDeCerteza certeza={certeza} tamanho={16} />
            </>
          )}
        </span>
        {/* O SKC, Nr. (decisão 38), pequeno, sob o número: "SKC: 12" (decisão 39). */}
        {objeto.nrSkc !== undefined && <span className="cartao-nr-skc">{textoDoNrSkc(objeto.nrSkc)}</span>}
        {/* Um formato só para todas as fontes (B-4, 04/12/2026): o título (com o motivo da peça só da CSSL, O-6), e o sítio do
            cadastro com a fonte («Jerusalém · CSSL»; no cartão grande, o número na fonte inteiro). */}
        <span className={`cartao-tipo${objeto.nomeada ? ' cartao-nome' : ''}`}>
          {objeto.tipo ? <Italico>{objeto.tipo}</Italico> : (figura ?? '—')}
          {objeto.motivos && objeto.motivos.length > 0 && (
            <>
              {' · '}
              <Motivos motivos={objeto.motivos} tamanho={16} separador=" · " />
            </>
          )}
        </span>
        <span className="cartao-sitio">
          <span className="cartao-sitio-nome">{sitio || 'sem sítio'}</span>
          {!figura && objeto.origem && <span className="cartao-fonte"> · {grande ? objeto.origem : fonteCurta(objeto.origem)}</span>}
        </span>
      </span>
    </Link>
  )
  if (!rodape) return cartao
  return (
    <div className="cartao-objeto-com-rodape">
      {cartao}
      <div className="cartao-objeto-rodape">{rodape}</div>
    </div>
  )
}
