import { useMemo, useRef, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { LinkComOrigem } from '../app/OrigemDosLinks'
import { termosMaisEspecificos, verbete, type TermoMaisEspecifico, type Verbete as VerbeteCompleto } from '../banco/consultas'
import { AvisoDeDuplicado } from '../glossario/AvisoDeDuplicado'
import { useDuplicadosDoGlossario, useEdicaoDoVerbete, useEdicaoPublicada, useFormasEmUso, useHipotesesDoVerbete, useNomeVivo } from '../glossario/doUsuario'
import { situacaoDoVerbete } from '../glossario/modelo'
import { EditorDaForma } from '../glossario/EditorDaForma'
import { LinhasDeHipoteseSkc } from '../glossario/LinhasDeHipoteseSkc'
import { eVerbeteSkc, outrasInteiras, type CamposCompletos, ROTULO_DO_GENERO, ROTULO_DO_NUMERO, ROTULO_DO_TIPO } from '../glossario/modelo'
import { VerbeteSkc } from '../glossario/VerbeteSkc'
import { useMesclasDoGlossario } from '../glossario/mesclas'
import { AvisosDaMescla, MescladosAqui, useMesclarNaPagina, useVerbetesMesclados } from '../glossario/MesclarVerbete'
import { comMarcasDasBases, MarcaDaBase } from '../cssl/MarcaDaBase'
import { useNomesSkcDoElemento, useObjetosSkcComVerbete } from '../objetos-skc/nomesNosObjetos'
import { nivelDaHipoteseDoLivro, useNiveisDaCamada } from '../hipoteses/niveis'
import { EditarCamposDoVerbete, FormaNaLingua, ListaDeOutras } from '../glossario/CamposDoVerbete'
import { Icon } from '../ui/Icon'
import { formatarLocalizador } from '../banco/referencias'
import { useRedirecionamentos } from '../pacote/redirecionamentos'
import { caminhoDaBusca } from '../busca/url'
import { NotasDoAlvo } from '../notas/NotasDoAlvo'
import { ROTULO_DA_MODALIDADE, ROTULO_DO_NIVEL, nomeDaHipotese } from '../item/rotulos'
import { IconButton } from '../ui/IconButton'
import { useCarregar } from '../ui/useCarregar'
import { AvisoDeCopia, useCopiar } from '../ui/useCopiar'
import { CabecalhoDoDetalhe, ErroNoDetalhe, Linha, MolduraDoDetalhe, NaoEncontrado, SecaoDeObjetos } from './detalhe'
import { Contagem } from '../ui/Contagem'
import { SecaoSanfona } from '../ui/Sanfona'
import { VeioDeVoce } from './VeioDeVoce'
import './Lista.css'
import '../cssl/NomesNaFicha.css'

export const TIPO_DO_VERBETE: Record<VerbeteCompleto['tipo'], string> = ROTULO_DO_TIPO
const GENERO = ROTULO_DO_GENERO
const NUMERO = ROTULO_DO_NUMERO

interface Props {
  id: string
  /** Celular: a página inteira do verbete. Computador: o painel à direita da lista. */
  pagina: boolean
  /** Para onde o Voltar leva (o glossário, com o tipo que estava escolhido). */
  voltarPara: string
  computador: boolean
}

/**
 * O Verbete (Verbete.dc.html no celular, o painel de PC-Glossario.dc.html no computador): a forma em português, que se
 * edita no lugar (a forma em uso, "Voltar à proposta original" e Aprovar; Tarefa 11, src/glossario/EditorDaForma.tsx), o
 * alemão, o inglês, o árabe, o hebraico, as outras línguas (`other_forms`, pacote 10), o pai, Iconclass e SSSL (do livro, só
 * leitura; fix round 1 da Tarefa 12: o verbete que o pacote criou de um verbete seu tem «Editar os dados», e o que a camada
 * escreveu depois vale sobre o pacote, campo a campo, `useEdicaoPublicada`), os objetos e as hipóteses com o termo (as do livro e
 * as SKC). O gênero e "No texto corrido" do desenho ficam como texto: o registro da edição não tem esses campos.
 */
export function Verbete(props: Props) {
  // Um verbete mesclado em outro (04/12/2026) leva ao que ficou, com «Você abriu…».
  const mesclas = useMesclasDoGlossario()
  const { search } = useLocation()
  const destino = mesclas.destino(props.id)
  if (destino !== props.id) return <Navigate replace to={`/verbete/${encodeURIComponent(destino)}${search}`} state={{ mescladoDe: props.id }} />
  // Um verbete do usuário (decisão 41) tem a sua página, lida da camada do usuário; o que o pacote publicou (Tarefa 16) leva
  // ao verbete do livro.
  return eVerbeteSkc(props.id) ? <VerbeteDoUsuario {...props} /> : <VerbeteDoPacote {...props} />
}

/** O endereço de um verbete do usuário que o pacote publicou com um id do livro vai para o do livro (o antigo some do histórico). */
function VerbeteDoUsuario(props: Props) {
  const redirecionamentos = useRedirecionamentos()
  const { search } = useLocation()
  if (redirecionamentos === null) return <div className={props.pagina ? 'detalhe-pagina' : 'detalhe'} aria-busy="true" />
  const para = redirecionamentos.get(props.id)
  if (para) return <Navigate replace to={`/verbete/${encodeURIComponent(para)}${search}`} />
  return <VerbeteSkc {...props} />
}

/** Os campos completos como o pacote os traz, com os nomes do registro do app (para a camada valer por cima, campo a campo). */
function camposDoPacote(v: VerbeteCompleto): CamposCompletos {
  return {
    tipo: v.tipo,
    genero: v.genero,
    numero: v.numeroGramatical,
    de: v.de,
    en: v.en,
    he: v.he,
    ar: v.ar,
    outras: v.outras,
    variantes: v.variantes,
    pai: v.pai?.id ?? null,
    iconclass: v.iconclass.map((i) => i.notacao),
    sssl: v.sssl.map((x) => x.codigo),
  }
}

function VerbeteDoPacote({ id, pagina, voltarPara, computador }: Props) {
  const carga = useCarregar(() => verbete(id), id, { manter: !pagina })
  // Etapa 4 (revisão do branch, I2): o número de um verbete fundido a outro no processamento leva ao que ficou
  const redirecionamentos = useRedirecionamentos()
  const { search, state } = useLocation()
  const nomeRef = useRef<HTMLHeadingElement>(null)
  const { aviso, copiar } = useCopiar(nomeRef)
  const voltar = { href: `#${voltarPara}`, rotulo: 'Voltar ao glossário' }
  // As hipóteses SKC que usam este termo (Tarefa 11): vêm depois das do livro, com a marca SKC.
  const hipotesesSkc = useHipotesesDoVerbete(id)
  // Os seus objetos com este nome, elemento ou título na inscrição (04/12/2026), depois dos do livro.
  const skcDoNome = useObjetosSkcComVerbete(id)
  // O que a pessoa escreveu neste verbete (forma em uso e estado) vale sobre o do pacote.
  const edicao = useEdicaoDoVerbete(id)
  const formas = useFormasEmUso()
  // O nível que vale de cada hipótese do livro (Tarefa 13): o revisto pela pessoa, ou o do pacote.
  const niveis = useNiveisDaCamada()
  const nomeDe = useNomeVivo()
  const parecidos = useDuplicadosDoGlossario().get(id) ?? []
  // As mesclas (04/12/2026): os verbetes dos livros mesclados neste somam objetos, hipóteses e grafias.
  const mesclados = useVerbetesMesclados(id)
  const absorvidos = useMesclasDoGlossario().absorvidos(id)
  const mesclar = useMesclarNaPagina(id)
  // Fix round 1 da Tarefa 12: o verbete que o pacote criou de um verbete seu continua editável («Editar os dados»), e o que a
  // camada escreveu depois vale sobre o pacote, campo a campo.
  const publicada = useEdicaoPublicada(id)
  const [editandoId, setEditandoId] = useState<string | null>(null)
  const editando = publicada !== null && editandoId === id
  // A edição da forma, aberta por «Editar» (G-1); fecha ao trocar de verbete (no computador a tela fica montada).
  const [formaAbertaEm, setFormaAbertaEm] = useState<string | null>(null)
  const formaAberta = formaAbertaEm === id
  const setFormaAberta = (f: (a: boolean) => boolean) => setFormaAbertaEm(f(formaAberta) ? id : null)

  if (carga.fase === 'carregando') return <div className={pagina ? 'detalhe-pagina' : 'detalhe'} aria-busy="true" />
  if (carga.fase === 'erro') return <ErroNoDetalhe pagina={pagina} voltar={voltar} erro={carga.erro} aoTentar={carga.tentarDeNovo} />
  const v = carga.dados
  if (v === null) {
    if (redirecionamentos === null) return <div className={pagina ? 'detalhe-pagina' : 'detalhe'} aria-busy="true" />
    const para = redirecionamentos.get(id)
    if (para) return <Navigate replace to={`/verbete/${encodeURIComponent(para)}${search}`} state={state} />
    return <NaoEncontrado pagina={pagina} voltar={voltar} titulo="Verbete não encontrado" destino="/glossario" rotuloDoDestino="Ver o glossário" />
  }

  const original = v.pt ?? v.de ?? v.id
  const nome = edicao?.formaEmUso ?? original
  const doPacote = camposDoPacote(v)
  const campos: CamposCompletos = publicada ? { ...doPacote, ...publicada.campos } : doPacote
  const outras = outrasInteiras(campos.outras)
  const rotuloDaIconclass = new Map(v.iconclass.map((i) => [i.notacao, i.pt ?? i.en ?? i.de] as const))
  const rotuloDoSssl = new Map(v.sssl.map((x) => [x.codigo, x.rotulo] as const))
  const objetosDaPagina = [...new Map([...v.objetos, ...mesclados.flatMap((m) => m.objetos)].map((o) => [o.numero, o] as const)).values()]
  const hipotesesDoLivro = [...new Map([...v.hipoteses, ...mesclados.flatMap((m) => m.hipoteses)].map((h) => [h.id, h] as const)).values()]
  // As grafias (alemãs) dos mesclados também; o nome em português deles fica em «Mesclado aqui».
  const grafias = [...new Set([...campos.variantes, ...mesclados.flatMap((m) => [m.de, ...m.variantes].filter((x): x is string => !!x))])]
  const { status, aprovacaoDesatualizada } = situacaoDoVerbete(edicao, original, v.status)
  const jaNaPagina = new Set([nome, original, campos.de, campos.en, campos.he, campos.ar].filter((x): x is string => !!x).map((x) => x.trim()))
  const outrasGrafias = grafias.filter((g) => !jaNaPagina.has(g.trim()))
  const acoes = (
    <>
      <IconButton icon="buscar" label="Buscar objetos com este termo" href={`#${caminhoDaBusca(nome, { escopo: 'termo' })}`} />
      <IconButton icon="copiar" label="Copiar referência" onClick={() => void copiar(`${nome} (${v.id})`)} />
    </>
  )

  return (
    <MolduraDoDetalhe pagina={pagina} voltar={voltar} acoes={acoes} origem={`Verbete: ${nome}`}>
      <CabecalhoDoDetalhe
        pagina={pagina}
        etiqueta={`${v.nomePessoal ? 'Nome pessoal' : v.pai && v.nomesComElemento.length > 0 ? 'Elemento teofórico' : TIPO_DO_VERBETE[campos.tipo ?? v.tipo]} · ${status === 'approved' ? 'aprovado' : 'a revisar'}`}
        titulo={nome}
        codigo={v.id}
        acoes={acoes}
        tituloRef={nomeRef}
      />
      <AvisoDeCopia aviso={aviso} />

      <section className="detalhe-bloco" aria-label="Forma em português">
        {/* O verbete abre em modo de leitura (auditoria de UI de 04/12/2026, G-1): a edição (a forma em português, aprovar ou
            voltar a revisar, a explicação) abre no lugar com «Editar»; o estado já está na etiqueta de cima. */}
        <div className="detalhe-fila verbete-acoes">
          <button type="button" className="detalhe-botao-botao" aria-expanded={formaAberta} aria-controls={`editor-${id}`} onClick={() => setFormaAberta((a) => !a)}>
            <Icon name="editarFicha" size={18} />
            {formaAberta ? 'Fechar a edição' : 'Editar'}
          </button>
          {mesclar.botao}
        </div>
        {formaAberta && (
          <div id={`editor-${id}`}>
            <EditorDaForma key={id} id={id} original={original} emUso={nome} status={status} aprovacaoDesatualizada={aprovacaoDesatualizada} statusDoPacote={v.status} doPacote aprovadoPeloPacote={status === 'approved' && v.status === 'approved' && (edicao?.status ?? null) === null} />
          </div>
        )}
        <AvisoDeDuplicado parecidos={parecidos} doUsuario={false} aoMesclar={mesclar.abrirCom} />
        <AvisosDaMescla nome={nome} voltou={mesclar.voltou} />
        {mesclar.caixa}
        <dl className="detalhe-dl detalhe-dl-depois-do-editor">
          <Linha rotulo="Proposta do tradutor" vazio={!v.ptProposta || v.ptProposta === v.pt}>
            {v.ptProposta}
          </Linha>
          <Linha rotulo="No texto corrido" vazio={!v.ptTexto}>
            {v.ptTexto}
          </Linha>
          {!editando && (
            <>
              <Linha rotulo="Gênero" vazio={!campos.genero}>
                {campos.genero ? GENERO[campos.genero] : null}
              </Linha>
              <Linha rotulo="Número" vazio={!campos.numero}>
                {campos.numero ? NUMERO[campos.numero] : null}
              </Linha>
            </>
          )}
        </dl>
      </section>

      {publicada && (
        <div className="detalhe-fila">
          <button type="button" className="detalhe-botao-botao" aria-pressed={editando} onClick={() => setEditandoId(editando ? null : id)}>
            <Icon name="editarFicha" size={18} />
            Editar os dados
          </button>
        </div>
      )}
      <SecaoSanfona id="verbete:dados" rotulo="Dados do verbete" titulo="Dados do verbete" padrao={computador} forcarAberta={editando}>
        {editando && publicada ? (
          <EditarCamposDoVerbete key={publicada.alvo} id={publicada.alvo} campos={campos} criaRegistro={publicada.criaRegistro} excluirDoPai={[id, ...publicada.origens]} />
        ) : (
          <dl className="detalhe-dl">
            <Linha rotulo="Alemão" lang="de" vazio={!campos.de}>
              {campos.de}
            </Linha>
            <Linha rotulo="Inglês" lang="en" vazio={!campos.en}>
              {campos.en}
            </Linha>
            <Linha rotulo="Árabe" lang="ar" vazio={!campos.ar}>
              <FormaNaLingua texto={campos.ar ?? ''} rtl="auto" />
            </Linha>
            <Linha rotulo="Hebraico" lang="he" vazio={!campos.he}>
              <FormaNaLingua texto={campos.he ?? ''} rtl="auto" />
            </Linha>
            {v.nomePessoal && <LinhasDoNomePessoal n={v.nomePessoal} />}
            <Linha rotulo="Outras línguas" vazio={outras.length === 0}>
              <ListaDeOutras outras={outras} />
            </Linha>
            <Linha rotulo="Pai" vazio={!campos.pai}>
              {campos.pai && <Link to={`/verbete/${encodeURIComponent(campos.pai)}`}>{nomeDe(campos.pai, campos.pai === v.pai?.id ? (v.pai.pt ?? campos.pai) : campos.pai)}</Link>}
            </Linha>
            <Linha rotulo="Iconclass" vazio={campos.iconclass.length === 0}>
              <ul>
                {campos.iconclass.map((n) => (
                  <li key={n}>
                    <span className="codigo">{n}</span>
                    {rotuloDaIconclass.get(n) && ` · ${rotuloDaIconclass.get(n)}`}
                  </li>
                ))}
              </ul>
            </Linha>
            <Linha rotulo="SSSL" vazio={campos.sssl.length === 0}>
              <ul>
                {campos.sssl.map((c) => (
                  <li key={c}>
                    <span className="codigo">{c}</span>
                    {rotuloDoSssl.get(c) && ` · ${rotuloDoSssl.get(c)}`}
                  </li>
                ))}
              </ul>
            </Linha>
            <Linha rotulo="Definição" vazio={!v.definicao}>
              {v.definicao}
            </Linha>
            {/* Só as grafias que a página ainda não mostra (G-2, 04/12/2026): sem o título, o alemão, o inglês e o hebraico. */}
            <Linha rotulo="Outras grafias" lang="de" vazio={outrasGrafias.length === 0}>
              {outrasGrafias.join(', ')}
            </Linha>
            <Linha rotulo="Mesclado aqui" vazio={absorvidos.length === 0}>
              <MescladosAqui id={id} aoDesfazer={mesclar.setVoltou} />
            </Linha>
          </dl>
        )}
      </SecaoSanfona>

      <MaisEspecificos id={v.id} nome={nome} />

      <SecaoDeObjetos rotulo="Objetos com este termo" titulo="Objetos" objetos={[...objetosDaPagina, ...skcDoNome]} computador={computador} sanfona={{ id: 'verbete:objetos', padrao: true }} />

      <NomesComElemento id={v.id} doPacote={v.nomesComElemento} />

      <SecaoSanfona
        id="verbete:hipoteses"
        rotulo="Hipóteses com este termo"
        titulo="Hipóteses"
        padrao
        contagem={<Contagem n={hipotesesDoLivro.length + hipotesesSkc.length} um="hipótese" varios="hipóteses" className="codigo" />}
      >
        {hipotesesDoLivro.length + hipotesesSkc.length === 0 && <p className="detalhe-vazio">Nenhuma hipótese com este termo.</p>}
        {hipotesesDoLivro.map((h) => {
          // O locator já traz a obra ("TESTE I, Nr. 1", mostrado "TESTE I: 1"; decisão 39). Um que não se lê fica como veio
          // (revisão 4: sem colar a publicação com vírgula); sem locator, a publicação.
          const fonte = h.locator ? formatarLocalizador(h.locator) : (h.publicacao ?? '')
          const textos = (
            <>
              <span className="codigo">{h.alvo.numero ?? '—'}</span>
              <span className="hipotese-textos">
                {h.citacao ? (
                  <span className="hipotese-citacao" lang={h.linguaDaCitacao ?? 'de'}>{`»${h.citacao}«`}</span>
                ) : (
                  <span className="hipotese-citacao">{nomeDaHipotese(h, formas)}</span>
                )}
                <span className="hipotese-meta">
                  {[ROTULO_DO_NIVEL[nivelDaHipoteseDoLivro(niveis, h).efetivo].toLowerCase(), ROTULO_DA_MODALIDADE[h.modalidade], fonte].filter(Boolean).join(' · ')}
                </span>
              </span>
            </>
          )
          return h.alvo.numero ? (
            <LinkComOrigem key={h.id} className="hipotese-linha" to={`/item/${encodeURIComponent(h.alvo.numero)}?hipotese=${encodeURIComponent(h.id)}`}>
              {textos}
            </LinkComOrigem>
          ) : (
            <div key={h.id} className="hipotese-linha">
              {textos}
            </div>
          )
        })}
        <LinhasDeHipoteseSkc hipoteses={hipotesesSkc} />
      </SecaoSanfona>

      {/* key: no computador a tela fica montada entre um verbete e outro; o estado do bloco é de cada entrada (NB-1). O nome é o
          dos livros (o do pacote), nunca a forma corrigida nem o id: é o que fica guardado para «Excluídos» (m-1) */}
      <VeioDeVoce key={v.id} tipo="verbete" id={v.id} nomeDoLivro={v.pt ?? undefined} />

      <NotasDoAlvo tipo="verbete" ref_={v.id} variante="secao" outros={absorvidos} />
    </MolduraDoDetalhe>
  )
}

/** Quantos termos mais específicos a seção mostra antes de «Mostrar os N». */
const ESPECIFICOS_NA_PAGINA = 10

/**
 * «Mais específicos» (busca hierárquica, 18/12/2026): os termos logo abaixo deste na hierarquia do glossário, cada um com os
 * objetos dele e dos de baixo, e o atalho para a busca que já os inclui. Sem termos abaixo, a seção não aparece.
 */
function MaisEspecificos({ id, nome }: { id: string; nome: string }) {
  const carga = useCarregar(() => termosMaisEspecificos(id), id)
  const [todos, setTodos] = useState(false)
  const termos: TermoMaisEspecifico[] = carga.fase === 'ok' ? carga.dados : []
  if (termos.length === 0) return null
  const visiveis = todos ? termos : termos.slice(0, ESPECIFICOS_NA_PAGINA)
  return (
    <SecaoSanfona id="verbete:mais-especificos" rotulo="Termos mais específicos" titulo="Mais específicos" padrao contagem={<Contagem n={termos.length} um="termo" varios="termos" className="codigo" />}>
      <p className="verbete-especificos">
        {visiveis.map((t, i) => (
          <span key={t.id}>
            {i > 0 && ' · '}
            <Link to={`/verbete/${encodeURIComponent(t.id)}`}>{t.rotulo}</Link> <span className="codigo verbete-especificos-n">{t.objetos.toLocaleString('pt-BR')}</span>
          </span>
        ))}
      </p>
      <div className="detalhe-fila verbete-especificos-acoes">
        {termos.length > visiveis.length && (
          <button type="button" className="verbete-especificos-todos" onClick={() => setTodos(true)}>
            Mostrar os {termos.length.toLocaleString('pt-BR')}
          </button>
        )}
        <Link to={caminhoDaBusca(nome, { escopo: 'termo' })}>Buscar «{nome}» com os mais específicos</Link>
      </div>
    </SecaoSanfona>
  )
}

const POSICAO: Record<string, string> = { prefixo: 'prefixo', sufixo: 'sufixo' }
const FONTE_DO_ELEMENTO: Record<string, string> = { automatico: 'regra automática', usuario: 'usuário' }

/** As linhas do verbete de nome pessoal (camada dos nomes): a transliteração em itálico, as línguas, o elemento, o fora da CSSL. */
function LinhasDoNomePessoal({ n }: { n: NonNullable<VerbeteCompleto['nomePessoal']> }) {
  return (
    <>
      <Linha rotulo="Transliteração" vazio={!n.transliteracao}>
        <i className="nome-translit">{n.transliteracao}</i>
      </Linha>
      <Linha rotulo="Língua" vazio={n.linguas.length === 0}>
        {n.linguas.join(', ')}
      </Linha>
      <Linha rotulo="Elemento teofórico" vazio={n.elementos.length === 0}>
        <ul>
          {n.elementos.map((e) => (
            <li key={e.glId}>
              {e.he && (
                <span className="nome-he" lang="he" dir="rtl">
                  {e.he}
                </span>
              )}{' '}
              <Link to={`/verbete/${encodeURIComponent(e.glId)}`}>{e.forma}</Link>
              {e.incerto ? '?' : ''}, {POSICAO[e.posicao] ?? e.posicao}
              {e.divindade && (
                <>
                  {' → '}
                  <Link to={`/verbete/${encodeURIComponent(e.divindade.id)}`}>{e.divindade.pt}</Link>
                </>
              )}{' '}
              {e.fonte === 'onomasticon' ? <MarcaDaBase sigla="ONOM" /> : <small>({FONTE_DO_ELEMENTO[e.fonte] ?? e.fonte})</small>}
            </li>
          ))}
        </ul>
      </Linha>
      <Linha rotulo="Grafia principal" vazio={!n.lema}>
        {n.lema && <Link to={`/verbete/${encodeURIComponent(n.lema.id)}`}>{n.lema.pt}</Link>}
      </Linha>
      <Linha rotulo="Fora da CSSL" vazio={!n.foraDaCssl}>
        {n.foraDaCssl && comMarcasDasBases(n.foraDaCssl)}
      </Linha>
    </>
  )
}

/**
 * Os nomes pessoais com o elemento (no verbete «-yhw») ou com um elemento da divindade (no verbete «JHWH»): os dos selos da
 * CSSL e os das inscrições dos seus objetos (marca SKC; 04/12/2026, 09:15).
 */
function NomesComElemento({ id, doPacote }: { id: string; doPacote: VerbeteCompleto['nomesComElemento'] }) {
  const listados = useMemo(() => new Set(doPacote.map((x) => x.id)), [doPacote])
  const seus = useNomesSkcDoElemento(id, listados)
  const nomes = [...doPacote.map((x) => ({ ...x, skc: false })), ...seus]
  if (nomes.length === 0) return null
  return (
    <section className="detalhe-secao" aria-label="Nomes pessoais com este elemento">
      <div className="detalhe-secao-topo">
        <h2>Nomes pessoais</h2>
        <Contagem n={nomes.length} um="nome" varios="nomes" className="codigo" />
      </div>
      <ul className="nomes-com-elemento">
        {nomes.map((x) => (
          <li key={x.id}>
            <Link to={`/verbete/${encodeURIComponent(x.id)}`}>
              <span className="nome-pt">{x.pt}</span>{' '}
              {x.he && (
                <span className="nome-he" lang="he" dir="rtl">
                  {x.he}
                </span>
              )}{' '}
              {x.transliteracao && <i className="nome-translit">{x.transliteracao}</i>}
            </Link>{' '}
            <small>{x.elemento}</small> {x.skc && <span className="marca-skc">SKC</span>}
          </li>
        ))}
      </ul>
    </section>
  )
}
