/**
 * Os filtros da busca (busca avançada, aprovada em 25/12/2026, 23:58): dez grupos, cada um com o seu ícone. No celular, uma lista com
 * o que está escolhido em cada um, e o grupo abre numa tela; no computador, a coluna da esquerda, em que cada grupo abre e fecha.
 */
import { Fragment, useEffect, useId, useMemo, useState, type ReactNode } from 'react'
import type { Faceta, OpcaoDeFaceta, ResultadoDaBusca } from '../busca/consulta'
import { alternarNaArvore } from '../busca/arvores'
import { alternarFiltro, escreverAnos, GRUPOS, lerAnos, textoDosAnos, type ChaveDeFiltro, type Filtros, type GrupoDeFiltros } from '../busca/filtros'
import { CampoDeFiltro } from '../ui/CampoDeFiltro'
import { Icon, type IconName } from '../ui/Icon'
import { useSanfona } from '../ui/sanfonas'
import { EscolhaDeMotivos } from './EscolhaDeMotivos'
import './FiltrosDaBusca.css'

export interface PropsDosFiltros {
  /** null enquanto os livros abrem. */
  resultado: ResultadoDaBusca | null
  filtros: Filtros
  aoMudar: (filtros: Filtros) => void
}

export interface FiltroPorExtenso {
  chave: ChaveDeFiltro
  valor: string
  rotulo: string
}

/** Cada valor escolhido com o nome dele (o das listas, que sempre trazem os escolhidos). */
export function porExtenso(filtros: Filtros, resultado: ResultadoDaBusca | null, chaves: readonly ChaveDeFiltro[] = GRUPOS.flatMap((g) => g.chaves)): FiltroPorExtenso[] {
  return chaves.flatMap((chave) =>
    (filtros[chave] ?? []).map((valor) => {
      const anos = chave === 'anos' ? lerAnos(valor) : null
      const rotulo = anos ? textoDosAnos(anos) : (resultado?.motivos?.[valor] ?? resultado?.facetas.find((f) => f.chave === chave)?.opcoes.find((o) => o.valor === valor)?.rotulo ?? valor)
      return { chave, valor, rotulo }
    }),
  )
}

const PLURAL: Partial<Record<GrupoDeFiltros, string>> = { objeto: 'tipos', periodo: 'períodos', sitio: 'lugares', livro: 'livros', material: 'materiais', biblia: 'livros' }

/** O que está escolhido num grupo: «deusa + leão», «Bronze Tardio, Ferro I», «3 períodos». */
export function escolhidoNo(grupo: GrupoDeFiltros, filtros: Filtros, resultado: ResultadoDaBusca | null): string {
  const escolhidos = porExtenso(filtros, resultado, GRUPOS.find((g) => g.id === grupo)!.chaves)
  if (grupo === 'motivos') {
    const com = escolhidos.filter((e) => e.chave === 'motivo').map((e) => e.rotulo)
    const sem = escolhidos.filter((e) => e.chave === 'semMotivo').map((e) => `sem ${e.rotulo}`)
    return [com.join(filtros.qualquerMotivo ? ' ou ' : ' + '), ...sem].filter(Boolean).join(', ')
  }
  if (escolhidos.length <= 2) return escolhidos.map((e) => e.rotulo).join(', ')
  return `${escolhidos.length} ${PLURAL[grupo] ?? 'escolhidos'}`
}

/** A busca inteira por extenso, para a lista das guardadas: «“leão” · deusa · Bronze Tardio, Ferro I, Ferro II». */
export function resumoDaBusca(q: string, filtros: Filtros, resultado: ResultadoDaBusca | null): string {
  const grupos = GRUPOS.map((g) => (g.id === 'motivos' ? escolhidoNo('motivos', filtros, resultado) : porExtenso(filtros, resultado, g.chaves).map((e) => e.rotulo).join(', ')))
  return [q.trim() === '' ? '' : `“${q.trim()}”`, ...grupos].filter(Boolean).join(' · ')
}

/** O grupo tem o que escolher, com o que já está escolhido nos outros? */
const temOpcoes = (resultado: ResultadoDaBusca | null, g: (typeof GRUPOS)[number]) =>
  resultado === null || g.id === 'motivos' || g.id === 'periodo' || resultado.facetas.some((f) => g.chaves.includes(f.chave))
/** Os grupos ficam todos no lugar, também o que agora não tem nada («Termo» só há com uma palavra); nenhum numa busca sem objetos. */
const gruposNaTela = (resultado: ResultadoDaBusca | null) =>
  resultado?.totalSemFiltros === 0 ? [] : GRUPOS.filter((g) => g.id !== 'termo' || (resultado !== null && temOpcoes(resultado, g)))
const NADA_AQUI = 'Nada para filtrar aqui com o que está escolhido.'

/** A lista do celular: um grupo por linha, com o que está escolhido nele. */
export function ListaDeFiltros({ resultado, filtros, aoAbrir }: Omit<PropsDosFiltros, 'aoMudar'> & { aoAbrir: (grupo: GrupoDeFiltros) => void }) {
  const grupos = gruposNaTela(resultado)
  if (grupos.length === 0) return <p className="filtros-espera">Não há o que filtrar nesta busca.</p>
  return (
    <ul className="filtros-lista">
      {grupos.map((g) => {
        const escolhido = escolhidoNo(g.id, filtros, resultado)
        return (
          <li key={g.id}>
            <button type="button" className={temOpcoes(resultado, g) ? 'filtros-linha' : 'filtros-linha filtros-zero'} onClick={() => aoAbrir(g.id)}>
              <Icon name={g.icone} size={22} />
              <span className="filtros-nome">{g.rotulo}</span> <span className="filtros-escolhido">{escolhido}</span>
              <Icon name="detalhe" size={16} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}

/** A coluna do computador: cada grupo abre e fecha; «Motivos», «Período» e o que tem algo escolhido começam abertos. */
export function ColunaDeFiltros(props: PropsDosFiltros) {
  const grupos = gruposNaTela(props.resultado)
  if (grupos.length === 0) return <p className="filtros-espera">Não há o que filtrar nesta busca.</p>
  return (
    <>
      {grupos.map((g) => (
        <GrupoNaColuna key={g.id} grupo={g} {...props} />
      ))}
    </>
  )
}

const ABERTOS: readonly GrupoDeFiltros[] = ['termo', 'motivos', 'periodo', 'objeto']

function GrupoNaColuna({ grupo: g, ...props }: PropsDosFiltros & { grupo: (typeof GRUPOS)[number] }) {
  const escolhido = escolhidoNo(g.id, props.filtros, props.resultado)
  const [aberto, alternar] = useSanfona(`busca:${g.id}`, ABERTOS.includes(g.id) || escolhido !== '')
  const corpo = useId()
  return (
    <section className="filtros-grupo" aria-label={g.rotulo}>
      <h3>
        <button type="button" className="filtros-grupo-topo" aria-expanded={aberto} aria-controls={corpo} onClick={alternar}>
          <Icon name={g.icone} size={20} />
          <span className="filtros-nome">{g.rotulo}</span>{' '}
          {/* Fechado, o grupo diz o que está escolhido nele (o filtro continua valendo). */}
          {!aberto && <span className="filtros-escolhido">{escolhido}</span>}
          <Icon name={aberto ? 'recolher' : 'expandir'} size={16} />
        </button>
      </h3>
      <div id={corpo} className="filtros-grupo-corpo" hidden={!aberto}>
        {aberto && <OpcoesDoGrupo grupo={g.id} naColuna {...props} />}
      </div>
    </section>
  )
}

/** As opções de um grupo, para marcar. */
export function OpcoesDoGrupo({ grupo, resultado, filtros, aoMudar, naColuna = false }: PropsDosFiltros & { grupo: GrupoDeFiltros; naColuna?: boolean }) {
  const g = GRUPOS.find((x) => x.id === grupo)!
  if (grupo === 'motivos') return <EscolhaDeMotivos resultado={resultado} filtros={filtros} aoMudar={aoMudar} naColuna={naColuna} />
  if (!resultado) return <p className="filtros-espera">Abrindo os livros…</p>
  // a caixa marca-se logo ao toque; as contagens vêm com o resultado novo
  const facetas = resultado.facetas.filter((f) => g.chaves.includes(f.chave)).map((f) => ({ ...f, opcoes: f.opcoes.map((o) => ({ ...o, ativa: filtros[f.chave]?.includes(o.valor) ?? false })) }))
  // a primeira lista é a do grupo, sem nome; as outras têm o nome delas e, se tudo junto não cabe na tela, ficam atrás de uma seta
  const cabe = facetas.reduce((n, f) => n + f.opcoes.length, 0) <= CABEM_NA_TELA
  return (
    <>
      {!temOpcoes(resultado, g) && <p className="filtros-espera">{NADA_AQUI}</p>}
      {facetas.map((f) => {
        const daLista = f.chave === g.chaves[0] && f.chave !== 'nivel'
        // a língua e a escrita da inscrição ficam sempre atrás da seta delas (pedidos de 26/12/2026, 21:19, e de 27/12, 08:05)
        const aberta = daLista || (cabe && f.chave !== 'lingua' && f.chave !== 'escrita')
        const lista = (
          <ListaDeOpcoes
            faceta={f}
            titulo={!daLista && aberta ? f.rotulo : null}
            visiveis={naColuna ? 8 : 20}
            aoAlternar={(valor) => aoMudar(f.opcoes.some((o) => o.pai) ? alternarNaArvore(filtros, f.chave, valor, (v) => f.opcoes.find((o) => o.valor === v)?.pai) : alternarFiltro(filtros, f.chave, valor))}
          />
        )
        if (aberta) return <Fragment key={f.chave}>{lista}</Fragment>
        return (
          <SecaoDeOpcoes key={f.chave} faceta={f}>
            {lista}
          </SecaoDeOpcoes>
        )
      })}
      {grupo === 'periodo' && <CamposDeAnos valor={filtros.anos?.[0]} aoMudar={(anos) => aoMudar({ ...semAnos(filtros), ...(anos ? { anos: [anos] } : {}) })} />}
    </>
  )
}
/** Até aqui, duas listas de um grupo ficam abertas uma debaixo da outra («Leitura»). */
const CABEM_NA_TELA = 9

/** Uma lista de dentro do grupo atrás de uma seta, como as facetas dos motivos; fechada, diz o que está escolhido nela. */
function SecaoDeOpcoes({ faceta: f, children }: { faceta: Faceta; children: ReactNode }) {
  const escolhidas = f.opcoes.filter((o) => o.ativa).map((o) => o.rotulo)
  const [aberta, alternar] = useSanfona(`busca:lista:${f.chave}`, escolhidas.length > 0)
  const corpo = useId()
  return (
    <section className="filtros-secao" aria-label={f.rotulo}>
      <button type="button" className="filtros-secao-topo" aria-expanded={aberta} aria-controls={corpo} onClick={alternar}>
        <span>{f.rotulo}</span> <span className="filtros-escolhido">{aberta ? '' : escolhidas.length > 2 ? `${escolhidas.length} escolhidos` : escolhidas.join(', ')}</span>
        <Icon name={aberta ? 'recolher' : 'expandir'} size={18} />
      </button>
      <div id={corpo} hidden={!aberta}>
        {aberta && children}
      </div>
    </section>
  )
}

/** O ícone da segunda lista de um grupo. */
const ICONE_DA_LISTA: Partial<Record<Faceta['chave'], IconName>> = { certeza: 'sitioIncerto', elemento: 'teoforico', modalidade: 'modalidade' }
const semAnos = ({ anos: _, ...resto }: Filtros): Filtros => resto

/** Acima disto, a lista tem um campo para procurar nela. */
const LISTA_COMPRIDA = 25
const semMarcas = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

function ListaDeOpcoes({ faceta: f, titulo, visiveis, aoAlternar }: { faceta: Faceta; titulo: string | null; visiveis: number; aoAlternar: (valor: string) => void }) {
  const [todas, setTodas] = useState(false)
  const [procura, setProcura] = useState('')
  const comprida = f.opcoes.length > LISTA_COMPRIDA && f.chave !== 'biblia'
  const achadas = useMemo(() => {
    const p = semMarcas(procura.trim())
    return p === '' ? f.opcoes : f.opcoes.filter((o) => semMarcas(o.rotulo).includes(p))
  }, [f.opcoes, procura])
  const porPai = useMemo(() => {
    const m = new Map<string, OpcaoDeFaceta[]>()
    for (const o of f.opcoes) if (o.pai) (m.get(o.pai) ?? m.set(o.pai, []).get(o.pai)!).push(o)
    return m
  }, [f.opcoes])
  // com níveis: o de cima com uma seta, e os de dentro atrás dela; ao procurar, uma lista só, com o nome do de cima ao lado
  if (porPai.size > 0 && procura.trim() === '')
    return (
      <fieldset className="filtros-opcoes">
        <legend className={titulo ? 'filtros-subtitulo' : 'so-leitor'}>{titulo ?? f.rotulo}</legend>
        {comprida && <CampoDeFiltro rotulo={`Procurar em ${f.rotulo}`} placeholder={f.chave === 'sitio' ? 'procurar um sítio…' : 'procurar na lista…'} valor={procura} aoMudar={setProcura} />}
        {f.opcoes
          .filter((o) => !o.pai)
          .map((o) =>
            porPai.has(o.valor) ? (
              <GrupoDaArvore key={o.valor} chave={f.chave} opcao={o} porPai={porPai} visiveis={visiveis} aoAlternar={aoAlternar} />
            ) : (
              <Opcao key={o.valor} opcao={o} aoAlternar={() => aoAlternar(o.valor)} recuo />
            ),
          )}
      </fieldset>
    )
  const nomeDoPai = new Map(f.opcoes.map((o) => [o.valor, o.rotulo] as const))
  // «Mais 1» ocuparia o lugar da própria opção
  const limite = todas ? 400 : achadas.length <= visiveis + 3 ? achadas.length : visiveis
  const mostradas = achadas.filter((o, i) => i < limite || o.ativa)
  const escondidas = achadas.length - mostradas.length
  return (
    <fieldset className="filtros-opcoes">
      <legend className={titulo ? 'filtros-subtitulo' : 'so-leitor'}>
        {titulo && ICONE_DA_LISTA[f.chave] && <Icon name={ICONE_DA_LISTA[f.chave]!} size={18} />}
        {titulo ?? f.rotulo}
      </legend>
      {comprida && <CampoDeFiltro rotulo={`Procurar em ${f.rotulo}`} placeholder="procurar na lista…" valor={procura} aoMudar={setProcura} />}
      {mostradas.map((o) => (
        <Opcao key={o.valor} opcao={o} aoAlternar={() => aoAlternar(o.valor)} em={o.pai && !o.curto ? nomeDoPai.get(o.pai) : undefined} inteiro />
      ))}
      {achadas.length === 0 && <p className="filtros-espera">Nada com esse nome.</p>}
      {(escondidas > 0 || todas) && (
        <button type="button" className="filtros-mais" aria-expanded={todas} onClick={() => setTodas((t) => !t)}>
          {todas ? 'Mostrar menos' : `Mais ${escondidas.toLocaleString('pt-BR')}`}
        </button>
      )}
    </fieldset>
  )
}

/** Uma opção com outras dentro: a caixa vale por todas; a seta mostra-as. Os subtipos têm mais de um nível («Escaraboide», «Tipo II»). */
function GrupoDaArvore({ chave, opcao: o, porPai, visiveis, aoAlternar }: { chave: string; opcao: OpcaoDeFaceta; porPai: ReadonlyMap<string, OpcaoDeFaceta[]>; visiveis: number; aoAlternar: (valor: string) => void }) {
  const dentro = porPai.get(o.valor)!
  const temEscolhida = (lista: readonly OpcaoDeFaceta[]): boolean => lista.some((d) => d.ativa || temEscolhida(porPai.get(d.valor) ?? []))
  const escolhida = temEscolhida(dentro)
  const [aberta, alternar] = useSanfona(`busca:${chave}:${o.valor}`, escolhida)
  const [todas, setTodas] = useState(false)
  const corpo = useId()
  const limite = todas ? 400 : dentro.length <= visiveis + 3 ? dentro.length : visiveis
  const mostradas = dentro.filter((d, i) => i < limite || d.ativa || temEscolhida(porPai.get(d.valor) ?? []))
  const comNiveis = dentro.some((d) => porPai.has(d.valor))
  return (
    <div className="filtros-arvore">
      <div className="filtros-arvore-topo">
        <Opcao opcao={o} aoAlternar={() => aoAlternar(o.valor)} parcial={!o.ativa && escolhida} />
        <button type="button" className="filtros-arvore-seta" aria-expanded={aberta} aria-controls={corpo} aria-label={`${o.rotulo}: ${dentro.length}`} onClick={alternar}>
          <Icon name={aberta ? 'recolher' : 'expandir'} size={18} />
        </button>
      </div>
      <div id={corpo} className={comNiveis ? 'filtros-arvore-dentro filtros-arvore-niveis' : 'filtros-arvore-dentro'} hidden={!aberta}>
        {aberta &&
          mostradas.map((d) =>
            porPai.has(d.valor) ? (
              <GrupoDaArvore key={d.valor} chave={chave} opcao={d} porPai={porPai} visiveis={visiveis} aoAlternar={aoAlternar} />
            ) : (
              <Opcao key={d.valor} opcao={d} aoAlternar={() => aoAlternar(d.valor)} recuo={comNiveis} />
            ),
          )}
        {aberta && (dentro.length > mostradas.length || todas) && (
          <button type="button" className="filtros-mais" aria-expanded={todas} onClick={() => setTodas((t) => !t)}>
            {todas ? 'Mostrar menos' : `Mais ${(dentro.length - mostradas.length).toLocaleString('pt-BR')}`}
          </button>
        )}
      </div>
    </div>
  )
}

function Opcao({ opcao: o, aoAlternar, parcial = false, em, recuo = false, inteiro = false }: { opcao: OpcaoDeFaceta; aoAlternar: () => void; parcial?: boolean; em?: string; recuo?: boolean; inteiro?: boolean }) {
  return (
    <label className={`filtros-opcao${o.n === 0 && !o.ativa ? ' filtros-zero' : ''}${recuo ? ' filtros-opcao-recuo' : ''}`}>
      <input
        type="checkbox"
        checked={o.ativa}
        ref={(e) => {
          if (e) e.indeterminate = parcial
        }}
        onChange={aoAlternar}
      />
      <span>
        {inteiro ? o.rotulo : (o.curto ?? o.rotulo)}
        {em && <span className="filtros-em"> {em}</span>}
      </span>
      <span className="filtros-n">{o.n.toLocaleString('pt-BR')}</span>
    </label>
  )
}

/** «1000» e «1000 aEC» → −1000; «50 dC» → 50; o resto não é um ano. */
export function lerAno(texto: string): number | null {
  const m = /^\s*(\d{1,5})\s*(aec|a\.?\s?c\.?|dc|d\.?\s?c\.?|ec)?\s*$/i.exec(texto)
  if (!m) return null
  return /^(d|ec)/i.test(m[2] ?? '') ? Number(m[1]) : -Number(m[1])
}
const anoEscrito = (a: number | null) => (a === null ? '' : a < 0 ? String(-a) : `${a} dC`)
const ESPERA_DO_ANO_MS = 600

/** O período por anos (pedido de 25/12/2026, 23:58): «de 1000 a 700 aEC»; um lado pode ficar vazio. */
function CamposDeAnos({ valor, aoMudar }: { valor: string | undefined; aoMudar: (anos: string | null) => void }) {
  const lido = lerAnos(valor)
  const [de, setDe] = useState(anoEscrito(lido?.de ?? null))
  const [ate, setAte] = useState(anoEscrito(lido?.ate ?? null))
  // o endereço mudou por fora (limpar, voltar): os campos acompanham
  useEffect(() => {
    const novo = lerAnos(valor)
    setDe(anoEscrito(novo?.de ?? null))
    setAte(anoEscrito(novo?.ate ?? null))
  }, [valor])
  const escrito = escreverAnos({ de: lerAno(de), ate: lerAno(ate) })
  const emOrdem = lerAnos(escrito ?? undefined)
  const novo = emOrdem ? escreverAnos(emOrdem) : null
  useEffect(() => {
    if (novo === (valor ?? null)) return
    // um campo com letras soltas não apaga o filtro: espera um ano
    if ((de.trim() !== '' && lerAno(de) === null) || (ate.trim() !== '' && lerAno(ate) === null)) return
    const espera = setTimeout(() => aoMudar(novo), ESPERA_DO_ANO_MS)
    return () => clearTimeout(espera)
  }, [novo, valor, de, ate]) // eslint-disable-line react-hooks/exhaustive-deps
  const id = useId()
  return (
    <fieldset className="filtros-anos">
      <legend className="filtros-subtitulo">Anos</legend>
      <div className="filtros-anos-campos">
        <label htmlFor={`${id}-de`}>de</label>
        <input id={`${id}-de`} inputMode="numeric" autoComplete="off" value={de} placeholder="1000" onChange={(e) => setDe(e.target.value)} />
        <label htmlFor={`${id}-ate`}>a</label>
        <input id={`${id}-ate`} inputMode="numeric" autoComplete="off" value={ate} placeholder="700" onChange={(e) => setAte(e.target.value)} />
        <span>aEC</span>
      </div>
    </fieldset>
  )
}
