import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import type { FacetaDoGlossario } from '../banco/tipos'
import { Icon } from '../ui/Icon'
import { useSanfona } from '../ui/sanfonas'
import { numeroPtBr } from '../ui/numero'
import { arvoreDe, caminhoAte, estaNaArvore, gruposPorFaceta, type Arvore, type NoDaLista } from './facetas'
import './ArvoreDoGlossario.css'

/** Quantas raízes e quantos filhos de cada nó aparecem antes de «e mais N». */
const RAIZES_A_VISTA = 20
const FILHOS_A_VISTA = 10
/** A coluna da seta (16 px do ícone + 10 px de espaço, como nas subfacetas): o nome do termo começa na mesma coluna do nome da subfaceta. */
const LARGURA_DA_SETA = 26

interface Comum {
  /** Os verbetes do nó, pelo id. */
  no: ReadonlyMap<string, NoDaLista>
  /** O verbete aberto à direita (computador). */
  atual: string | undefined
  /** "?tipo=…&ver=…": o que acompanha o endereço do verbete. */
  busca: string
}

/**
 * A vista «Facetas» do Glossário (facetas do glossário, 18/12/2026; telas aprovadas pelo usuário): cada faceta numa sanfona,
 * as subfacetas em sanfonas dentro dela, e em cada uma a árvore dos termos pela relação com o termo mais amplo. A escolha de
 * aberta ou fechada fica lembrada neste aparelho, como nas outras sanfonas.
 */
export function GlossarioPorFacetas({ nos, facetas, atual, busca }: { nos: readonly NoDaLista[]; facetas: readonly FacetaDoGlossario[]; atual?: string; busca: string }) {
  const { grupos, semFaceta } = useMemo(() => gruposPorFaceta(nos, facetas), [nos, facetas])
  const no = useMemo(() => new Map(nos.map((x) => [x.id, x] as const)), [nos])
  const comum = { no, atual, busca }
  const tem = (arvore: Arvore) => atual !== undefined && estaNaArvore(arvore, atual)
  return (
    <div className="arvore-glossario">
      <div className="arvore-cabeca">
        <h2>Faceta</h2>
        <span>termos</span>
      </div>
      {/* só as facetas com termos na lista de agora (o tipo e «a revisar» filtram) */}
      {grupos.filter((g) => g.termos > 0).map((g) => (
        <GrupoSanfona key={g.codigo} id={`glossario:faceta:${g.codigo}`} rotulo={g.rotulo} termos={g.termos} nivel={0} revelar={[g.arvore, ...g.subfacetas.map((sf) => sf.arvore)].some(tem) ? atual : undefined}>
          {g.subfacetas.filter((sf) => sf.arvore.termos > 0).map((sf) => (
            <GrupoSanfona key={sf.codigo} id={`glossario:faceta:${sf.codigo}`} rotulo={sf.rotulo} termos={sf.arvore.termos} nivel={1} revelar={tem(sf.arvore) ? atual : undefined}>
              <ArvoreDeTermos arvore={sf.arvore} nivel={1} {...comum} />
            </GrupoSanfona>
          ))}
          {/* os termos da faceta sem subfaceta: numa sanfona própria quando a faceta tem subfacetas, para não parecerem da última */}
          {g.arvore.termos > 0 &&
            (g.subfacetas.some((sf) => sf.arvore.termos > 0) ? (
              <GrupoSanfona id={`glossario:faceta:${g.codigo}:outros`} rotulo={`outros termos de ${g.rotulo}`} termos={g.arvore.termos} nivel={1} revelar={tem(g.arvore) ? atual : undefined}>
                <ArvoreDeTermos arvore={g.arvore} nivel={1} {...comum} />
              </GrupoSanfona>
            ) : (
              <ArvoreDeTermos arvore={g.arvore} nivel={0} {...comum} />
            ))}
        </GrupoSanfona>
      ))}
      {semFaceta.termos > 0 && (
        <GrupoSanfona id="glossario:faceta:sem" rotulo="Sem faceta (a classificar)" termos={semFaceta.termos} nivel={0} apagado revelar={tem(semFaceta) ? atual : undefined}>
          <ArvoreDeTermos arvore={semFaceta} nivel={0} {...comum} />
        </GrupoSanfona>
      )}
    </div>
  )
}

/** A vista «Hierarquia»: a árvore de todos os termos da lista, sem as facetas. */
export function GlossarioPorHierarquia({ nos, atual, busca }: { nos: readonly NoDaLista[]; atual?: string; busca: string }) {
  const arvore = useMemo(() => arvoreDe(nos), [nos])
  const no = useMemo(() => new Map(nos.map((x) => [x.id, x] as const)), [nos])
  return (
    <div className="arvore-glossario">
      <div className="arvore-cabeca">
        <h2>Termos mais gerais</h2>
        <span>mais específicos</span>
      </div>
      <ArvoreDeTermos arvore={arvore} nivel={0} no={no} atual={atual} busca={busca} />
    </div>
  )
}

/** `revelar`: o verbete aberto à direita, quando está neste grupo. O grupo dele abre-se sem mudar a escolha guardada; fechado à mão, fica fechado. */
function GrupoSanfona({ id, rotulo, termos, nivel, apagado, revelar, children }: { id: string; rotulo: string; termos: number; nivel: number; apagado?: boolean; revelar?: string; children: React.ReactNode }) {
  const [guardada, alternarGuardada] = useSanfona(id, false)
  const [fechadoEm, setFechadoEm] = useState<string | null>(null)
  const revelada = revelar !== undefined && fechadoEm !== revelar
  const aberta = guardada || revelada
  const alternar = () => {
    if (aberta && revelada) setFechadoEm(revelar)
    if (guardada || !aberta) alternarGuardada()
  }
  const corpo = `${id}:corpo`
  return (
    <section className="arvore-grupo" data-nivel={nivel} aria-label={rotulo}>
      <h3 className="arvore-grupo-topo">
        <button type="button" className="arvore-grupo-botao" aria-expanded={aberta} aria-controls={corpo} onClick={alternar} data-apagado={apagado ? '' : undefined}>
          <Icon name={aberta ? 'recolher' : 'expandir'} size={16} />
          <span className="arvore-grupo-rotulo">{rotulo}</span>
          <span className="codigo arvore-n">{numeroPtBr(termos)}</span>
        </button>
      </h3>
      <div id={corpo} hidden={!aberta}>
        {aberta && children}
      </div>
    </section>
  )
}

/** Uma árvore de termos: cada nó com a seta (quando tem termos abaixo), o link para o verbete e quantos termos há logo abaixo. */
function ArvoreDeTermos({ arvore, nivel, no, atual, busca }: { arvore: Arvore; nivel: number } & Comum) {
  // O caminho até o verbete aberto começa aberto (no computador, quem abriu um verbete o vê na árvore).
  const [abertos, setAbertos] = useState<ReadonlySet<string>>(() => new Set(atual ? caminhoAte(arvore, atual) : []))
  useEffect(() => {
    if (!atual) return
    const caminho = caminhoAte(arvore, atual)
    if (caminho.some((x) => !abertos.has(x))) setAbertos((a) => new Set([...a, ...caminho]))
    // só quando o verbete aberto muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atual, arvore])
  const alternar = (id: string) =>
    setAbertos((a) => {
      const novo = new Set(a)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  if (arvore.raizes.length === 0) return <p className="arvore-vazia">Nenhum termo.</p>
  return <Nivel ids={arvore.raizes} limite={RAIZES_A_VISTA} profundidade={nivel} arvore={arvore} abertos={abertos} alternar={alternar} no={no} atual={atual} busca={busca} mais="termos" />
}

interface PropsDoNivel extends Comum {
  ids: readonly string[]
  limite: number
  profundidade: number
  arvore: Arvore
  abertos: ReadonlySet<string>
  alternar: (id: string) => void
  /** «e mais N termos» nas raízes; «e mais N» nos filhos. */
  mais: 'termos' | ''
}

function Nivel({ ids, limite, profundidade, arvore, abertos, alternar, no, atual, busca, mais }: PropsDoNivel) {
  const [todos, setTodos] = useState(false)
  // o verbete aberto nunca fica escondido em «e mais N»
  const posicaoDoAtual = atual ? ids.indexOf(atual) : -1
  const corte = todos ? ids.length : Math.max(limite, posicaoDoAtual + 1)
  const visiveis = ids.slice(0, corte)
  return (
    <ul className="arvore-nivel">
      {visiveis.map((id) => {
        const x = no.get(id)!
        const filhos = arvore.filhos.get(id) ?? []
        const aberto = abertos.has(id)
        return (
          <li key={id}>
            <div className="arvore-linha" style={{ paddingLeft: `${profundidade * 22}px` }} data-atual={id === atual ? '' : undefined}>
              {filhos.length > 0 ? (
                <button type="button" className="arvore-seta" aria-expanded={aberto} aria-label={`${aberto ? 'Fechar' : 'Abrir'} ${x.rotulo}`} onClick={() => alternar(id)}>
                  <Icon name={aberto ? 'recolher' : 'expandir'} size={16} />
                </button>
              ) : (
                <span className="arvore-seta" aria-hidden="true" />
              )}
              <Link className="arvore-termo" to={{ pathname: `/verbete/${encodeURIComponent(id)}`, search: busca }} aria-current={id === atual ? 'page' : undefined} data-verbete={id}>
                {x.rotulo}
              </Link>
              {filhos.length > 0 && (
                <span className="codigo arvore-n" title={`${filhos.length} ${filhos.length === 1 ? 'termo mais específico' : 'termos mais específicos'}`}>
                  {numeroPtBr(filhos.length)}
                </span>
              )}
            </div>
            {aberto && filhos.length > 0 && (
              <Nivel ids={filhos} limite={FILHOS_A_VISTA} profundidade={profundidade + 1} arvore={arvore} abertos={abertos} alternar={alternar} no={no} atual={atual} busca={busca} mais="" />
            )}
          </li>
        )
      })}
      {ids.length > visiveis.length && (
        <li>
          <button type="button" className="arvore-mais" style={{ marginLeft: `${profundidade * 22 + LARGURA_DA_SETA}px` }} onClick={() => setTodos(true)}>
            e mais {numeroPtBr(ids.length - visiveis.length)}
            {mais ? ` ${mais}` : ''}
          </button>
        </li>
      )}
    </ul>
  )
}
