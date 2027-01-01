import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router'
import { estadoDoGrupo, type EstadoDeOrigem, type EstadoVindoDoGrupo } from '../app/origem'
import { LinkComOrigem, OrigemDosLinks, useAoVoltarParaOrigem } from '../app/OrigemDosLinks'
import { comVoltar, lerVoltar, rotuloDoIconeDeVoltar, voltarDaOrigem } from '../app/voltar'
import { VoltarDaOrigem } from '../item/VoltarDaOrigem'
import { useAtalhos } from '../app/useAtalhos'
import { elementosDoObjeto, fontesDosObjetos, type InscricaoDoLivro, inscricoesDosLivros, item, leituraDoCorpus, type LeituraDoCorpus, PREFIXO_DO_GRUPO_DA_CSSL, PREFIXO_DO_ITEM_DA_CSSL, regioes as regioesDaImagem, sitiosVizinhosDaCssl, vizinhos } from '../banco/consultas'
import { rotaDoTrecho } from '../banco/leitura'
import type { ContextoDeNavegacao, Hipotese, ItemDetalhe, ReferenciaBibliografica, Regiao } from '../banco/tipos'
import { motivosPrincipais } from '../banco/certeza'
import { NIVEIS } from '../banco/tipos'
import { comImagemAberta, lerImagemAberta, semImagemAberta, type EstadoDoVisualizador } from '../imagem/estado'
import { ImagemItem } from '../item/ImagemItem'
import { csslDosItens, metaDaCssl, type RegistroCssl } from '../cssl/consultas'
import { imagensComCssl } from '../cssl/ordem'
// A seção «CSSL» separada (SecaoCssl.tsx) ficou sem uso na fase 1 da integração (decisão 4 do usuário, 29/11: o arquivo fica):
// a descrição é uma voz, os dados vão à cabeça e à ficha, a bibliografia e o crédito à Bibliografia.
import { ancorasDaVoz, VozDaCssl } from '../cssl/VozDaCssl'
import { linhasDosNomes, ROTULOS_DOS_NOMES } from '../cssl/NomesNaFicha'
import { useDadosDosLigados } from '../objetos-skc/DadosDosLigados'
import { CitadasNaDescricao, CsslNaCabeca, FonteUnica, FontesELicencas, LinhaDaCssl, MarcaDaFonte, SitiosDaCssl, ValorComFontes, type ValorDoLivro } from '../cssl/NaPagina'
import { type CampoDaFicha, acervoSemCitacoes, linhasDaBibliografia, obrasSoNosTextos, rotuloDoOriginal, tipoDaCssl, vozesDaCssl } from '../cssl/integracao'
import type { CitacaoDeOutraFonte } from '../item/Secoes'
import { ALTURA_DO_COMECO, Leitura, type Idioma } from '../item/Leitura'
import { gruposDasLeituras } from '../item/gruposDasLeituras'
import { useLinksDasLeituras } from '../item/useLinksDasLeituras'
import { marcasDasObras, PUBLICACOES_SKC, semQuebraNoNumero } from '../leitura/rotulos'
import type { VersaoAntiga } from '../leitura/versaoNova'
import { LerTudo } from '../ui/LerTudo'
import { ProvedorDeCitacoes, useCitacoesDosTrechos, useComCitacoes } from '../item/CitacoesNoTexto'
import { CitadaEm } from '../item/CitadaEm'
import { PainelHipotese, type OrdemNoTexto } from '../item/PainelHipotese'
import { LARGURA_DO_PAINEL_LATERAL } from '../item/CascaDoPainel'
import { LivrosDivergem } from '../item/LivrosDivergem'
import { caminhoNoLivroEmTexto, NoLivro } from '../item/NoLivro'
import { dataDoCapitulo, livroDoDado, medidasDoCapitulo, medidasDosLivros, semPonto, textoDaData } from '../item/ficha'
import { rotuloDoLivro as nomeDoLivro } from '../leitura/rotulos'
import { candidatoAMotivo } from '../item/rotulos'
import { useFormasEmUso } from '../glossario/doUsuario'
import { useResumoDasHipoteses } from '../item/resumoDasHipoteses'
import { camposDoCatalogo, Catalogo, contarHipoteses, contarObras, HipotesesPorNivel, irmasDaHipotese, Relacoes, Secao, TextoComTermos } from '../item/Secoes'
import { abbildungDe, campoDoCredito, CreditoDaFigura, figurasDe, MarcaDoTexto, numeroDaFigura, pecasDoCapituloDe, VozDaFigura, VozDaPecaDoCapitulo } from '../item/Figura'
import { BibliografiaDoObjeto } from '../revisao/BibliografiaDoObjeto'
import { useReferenciasComLigacoes } from '../revisao/referencias'
import { BotaoDoTrecho } from '../hipoteses/BotaoDoTrecho'
import { chaveDoTexto } from '../hipoteses/ConteudoSkc'
import { ancorasDasHipoteses, porNivel as agruparPorNivel, useElementosSkc, useHipotesesSkc } from '../hipoteses/doUsuario'
import { useComNiveisRevistos } from '../hipoteses/niveis'
import { eHipoteseSkc, type AncoraDaHipoteseSkc } from '../hipoteses/modelo'
import { NovaHipotese, type ElementoParaEscolher } from '../hipoteses/NovaHipotese'
import { desfazerRegistro, type Reserva } from '../hipoteses/operacoes'
import { guardarRascunhoDaHipotese, type RascunhoDaHipotese } from '../hipoteses/rascunho'
import type { PontoRelativo } from '../imagem/desenhar'
import { useNovaHipotese } from '../hipoteses/useNovaHipotese'
import { textoGuardado } from '../hipoteses/textosNaTela'
import { rotuloDaFonteNaTela } from '../hipoteses/selecao'
import { verbetesDaAncora } from '../item/trechos'
import { ancorasDe } from '../notas/ancora'
import { FolhaDeColecao } from '../colecoes/FolhaDeColecao'
import { useAdicionarAComparar } from '../comparar/AdicionarAComparar'
import { useSitiosVivos } from '../sitios/doUsuario'
import { TrocarSitio } from '../sitios/TrocarSitio'
import { Italico } from '../texto/Italico'
import { ClasseDaFicha } from '../item/ClasseDaFicha'
import { MarcasDosLivros, useMarcaDoLivro } from '../item/MarcasDosLivros'
import { linhasDasInscricoes } from '../item/InscricaoDosLivros'
import { comAsDosLigados, juntarImagens, useImagensDosLigados, useImagensDoUsuario } from '../imagens-usuario/exibicao'
import { useOrdenarAsImagens } from '../imagens-usuario/OrdemDasImagens'
import { excluirImagem, restaurarImagem } from '../imagens-usuario/operacoes'
import { regioesDoUsuario } from '../imagens-usuario/regioes'
import type { ImagemDoUsuario } from '../imagens-usuario/registro'
import { estadoAtual, useEstado, type Estado } from '../usuario/estado'
import { useSincronizacao } from '../usuario/useSincronizacao'
import { plural } from '../usuario/textosDaSync'
import { caminhoDaNotaNova } from '../notas/formato'
import { NotasDoAlvo } from '../notas/NotasDoAlvo'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { Icon, type IconName } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'
import { Motivos } from '../ui/Motivos'
import { TopoDoCelular } from '../ui/TopoDoCelular'
import { useBreakpoint, useLarguraMinima } from '../ui/useBreakpoint'
import { useCarregar } from '../ui/useCarregar'
import { useTema } from '../ui/useTema'
import { AdicionarImagem, EditarImagem } from './AdicionarImagem'
import { fontesDosLivros, LeiturasDosLivros, ObjetoSKC, useLivrosLigados } from './ObjetoSKC'
import { LeituraSkc } from '../objetos-skc/LeituraSkc'
import { useNumeracao } from '../objetos-skc/atual'
import { useResolucaoDoObjeto } from '../objetos-skc/resolucao'
import { textoDosNumerosNasFontes } from '../objetos-skc/numerosNasFontes'
import { rotuloDaSubcolecao, tituloDoGrupo } from '../ui/tituloDoGrupo'
import { caminhoNoGrupo } from './obras'
import { LINGUA_PADRAO, linguaDaObra } from '../banco/linguas'
import '../imagens-usuario/MarcaSkc.css'
import './Item.css'

/** O estado do roteador, se for um dos que o app passa ao item (Busca ou Grupo). */
function lerEstado(state: unknown): EstadoDeOrigem | null {
  const e = state as Partial<EstadoDeOrigem> | null
  if (!e || typeof e !== 'object' || !e.contexto || !e.origem) return null
  // Sem `imagemAberta` (a imagem do visualizador não vai junto para outro item).
  if (e.contexto.tipo === 'grupo' && typeof e.contexto.id === 'string') {
    // `origem.subcolecao` só vale como `true` (veio de uma subcoleção); qualquer outro valor é o estado de um grupo.
    const { subcolecao, ...origem } = (e as EstadoVindoDoGrupo).origem
    return semImagemAberta({ ...e, origem: subcolecao === true ? { ...origem, subcolecao } : origem }) as EstadoDeOrigem
  }
  if (e.contexto.tipo === 'lista' && Array.isArray(e.contexto.ids)) return semImagemAberta(e) as EstadoDeOrigem
  return null
}

/**
 * O Item (Item.dc.html e Hipotese.dc.html no celular; ItemDesktop.dc.html e PC-ItemHipotese.dc.html
 * no computador). `/item/:numero` aceita o número do objeto ou o id de um item; com o id, troca o
 * endereço (replace) pelo do número. O estado do roteador (Busca ou Grupo) dá o contexto de
 * anterior/próximo e o Voltar; sem estado, vale o primeiro grupo do objeto. A hipótese aberta
 * fica no endereço (`?hipotese=<id>`).
 */
export function Item() {
  useTema('item')
  const { numero = '' } = useParams()
  const { search, state } = useLocation()
  const r = useResolucaoDoObjeto(numero, search)
  const lido = state as { ligadoDe?: unknown; numeroAntigo?: unknown } | null
  const de = typeof lido?.ligadoDe === 'string' ? lido.ligadoDe : null
  const numeroAntigo = typeof lido?.numeroAntigo === 'string' ? lido.numeroAntigo : null
  if (r.tipo === 'esperando') return <div className="item" aria-busy="true" />
  if (r.tipo === 'redirecionar') {
    const { ligadoDe: _l, numeroAntigo: _n, ...anterior } = (state && typeof state === 'object' ? state : {}) as Record<string, unknown>
    void _l
    void _n
    return <Navigate to={r.para} replace state={{ ...anterior, [r.motivo === 'ligado' ? 'ligadoDe' : 'numeroAntigo']: r.de }} />
  }
  if (r.tipo === 'skc') return <ObjetoSKC key={r.id} id={r.id} membros={r.membros} ligadoDe={de} numeroAntigo={numeroAntigo} />
  return <ItemDoLivro key={r.numero} numero={r.numero} ligados={r.ligados} ligadoDe={de} />
}

/**
 * O objeto de livro (o pacote) em `/item/:numero`, com as leituras, as notas e as referências dos outros membros do grupo
 * de ligação (objetos SKC e outros livros; Tarefa 9, revisão 4).
 */
function ItemDoLivro({ numero, ligados, ligadoDe }: { numero: string; ligados: readonly string[]; ligadoDe: string | null }) {
  const { search, state } = useLocation()
  const carga = useCarregar(() => item(numero), numero)
  // O nível que vale de cada hipótese do livro (Parte 2C, bloco 3, Tarefa 13): o revisto pela pessoa, nos blocos, nas
  // contagens, no marcador do texto e no painel.
  const comNiveis = useComNiveisRevistos(carga.fase === 'ok' ? carga.dados : null)
  const marcas = useMemo(() => marcasDasObras(comNiveis?.itens ?? []), [comNiveis])

  if (carga.fase === 'carregando') return <div className="item" aria-busy="true" />
  if (carga.fase === 'erro') {
    return (
      <div className="item">
        <TopoDoCelular voltar={{ href: '#/colecoes', rotulo: 'Voltar às coleções' }} />
        <div className="item-aviso">
          <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />
        </div>
      </div>
    )
  }
  const d = comNiveis
  if (d === null) {
    return (
      <div className="item">
        <TopoDoCelular voltar={{ href: '#/colecoes', rotulo: 'Voltar às coleções' }} />
        <div className="item-aviso" role="status">
          <p>Objeto não encontrado.</p>
          <p>
            <Link to="/busca">Buscar</Link> · <Link to="/colecoes">Ver as coleções</Link>
          </p>
        </div>
      </div>
    )
  }
  if (d.numero !== numero) {
    // O id de um item deste objeto: troca pelo número. Senão é a carga anterior (o número acabou de mudar).
    // Também o `CSSL-<uuid>` de uma peça que era só da CSSL e que um livro trouxe depois (`itensDeAgora`).
    if (d.itens.some((i) => i.id === numero) || numero.startsWith(PREFIXO_DO_ITEM_DA_CSSL)) return <Navigate to={`/item/${encodeURIComponent(d.numero)}${search}`} replace state={state} />
    // o número que o usuário uniu a este (CSSL, 30/11/2026): o endereço antigo leva ao que ficou
    if (d.numerosUnidos?.includes(numero)) return <Navigate to={`/item/${encodeURIComponent(d.numero)}${search}`} replace state={state} />
    return <div className="item" aria-busy="true" />
  }
  // A figura do texto que não é peça (o mapa, o esquema, a prancha, a ficha fotografada; pedido do usuário de 24/12/2026): em
  // vez de uma página como a das peças, abre a imagem ampliada com a legenda, trocando a entrada (o Voltar é o texto, no mesmo
  // lugar). Sem imagem no pacote, fica a página com a legenda.
  const figuraDoTexto = abbildungDe(d) ? d.imagens[0] : undefined
  if (figuraDoTexto) return <Navigate to={`/imagem/${encodeURIComponent(figuraDoTexto.id)}`} replace state={state} />
  return (
    <MarcasDosLivros.Provider value={marcas}>
      <ItemCarregado key={d.numero} d={d} ligados={ligados} ligadoDe={ligadoDe} />
    </MarcasDosLivros.Provider>
  )
}

interface Posicao {
  rotulo: string
  caminho: string
  tipo: ContextoDeNavegacao['tipo']
  /** A origem é uma coleção SKC (a lista que o item recebeu é a ordem dela). */
  colecao: boolean
  /** A origem é uma subcoleção (o contexto é ela, não o grupo de cima). */
  subcolecao: boolean
  texto: string | null
  anterior: string | null
  proximo: string | null
  /** Na CSSL lida como livro: no começo ou no fim do sítio, a seta leva ao sítio vizinho, com o contexto dele. */
  anteriorEstado?: unknown
  proximoEstado?: unknown
}

/** R17: a partir desta largura a hipótese abre no painel lateral (terceira coluna); abaixo, na folha de baixo. */
export { LARGURA_DO_PAINEL_LATERAL }

const SEM_CSSL: readonly RegistroCssl[] = []
const SEM_INSCRICOES: readonly InscricaoDoLivro[] = []
/** Os campos do catálogo que a ficha mostra no topo (3 sítio e achado, 4 datação, 5 descrição, 6 medidas, 7 acervo e publicação). */
const CAMPOS_NA_FICHA = new Set([3, 4, 5, 6, 7, 9, 10, 11, 12])
/** As linhas da ficha sempre à vista; as outras começam fechadas em «Mais dados da ficha» (pedido do usuário, 29/11). */
const SEMPRE_A_VISTA = new Set(['Sítio', 'Classe', 'Data', 'Medidas', 'Exemplares'])
/** Os dados que num livro podem ser um texto comprido: começam em seis linhas, com «Ler tudo». */
const RECOLHE_O_LONGO = new Set(['Achado', 'Cunhagem', 'Tipo', 'Material', 'Data', 'Acervo', 'Medidas', 'Exemplares', 'Estado de conservação'])
const ALTURA_DO_DADO = 126

function ItemCarregado({ d, ligados = [], ligadoDe = null }: { d: ItemDetalhe; ligados?: readonly string[]; ligadoDe?: string | null }) {
  const numeracao = useNumeracao()
  // As referências com as ligações do usuário (Parte 2C, bloco 3): a citação ligada abre a obra, no texto e na seção.
  const bibliografia = useReferenciasComLigacoes(d.bibliografia)
  const skcLigados = useMemo(() => ligados.filter((m) => m.startsWith('OB-')), [ligados])
  const livrosLigados = useMemo(() => ligados.filter((m) => !m.startsWith('OB-')), [ligados])
  // Os livros ligados (revisão 3 da Tarefa 10, M13): as leituras, e o rótulo e o texto guardado de cada trecho.
  const itensDosLivros = useLivrosLigados(livrosLigados)
  const dosLivros = useMemo(() => fontesDosLivros(itensDosLivros), [itensDosLivros])
  const location = useLocation()
  const navegar = useNavigate()
  const [params] = useSearchParams()
  const computador = useBreakpoint() === 'computador'
  const lateral = useLarguraMinima(LARGURA_DO_PAINEL_LATERAL) && computador
  const [idioma, setIdioma] = useState<Idioma>('pt')
  const [secoes, setSecoes] = useState<Record<string, boolean>>({})
  // Computador: cada pedido (tecla N, ícone) abre o editor de nota nova na voz "SKC notas".
  const [pedidoDeNota, setPedidoDeNota] = useState(0)
  // "Adicionar à coleção" (Tarefa 7): a folha das coleções SKC e quem a abriu (o foco volta a ele).
  const [folhaDeColecao, setFolhaDeColecao] = useState(false)
  const gatilhoDaFolha = useRef<HTMLElement | null>(null)
  const gatilho = useRef<HTMLElement | null>(null)
  const aberta = params.get('hipotese')
  // "Comparar (n/4)" (Tarefa 14): põe o objeto na bandeja de comparação.
  const comparar = useAdicionarAComparar(d.numero, d.numero)
  // A figura de um livro em parágrafos (Tarefa 24, decisão 91): sem a ficha do catálogo; a voz dela traz «Discutida em». Na
  // peça juntada (o objeto que também está num livro de catálogo), o título e a ficha são os do catálogo (a2).
  const figuras = useMemo(() => figurasDe(d.itens), [d.itens])
  const pecasDoCapitulo = useMemo(() => pecasDoCapituloDe(d.itens), [d.itens])
  const soFigura = figuras.length > 0 && figuras.length === d.itens.length
  const catalogo = useMemo(() => camposDoCatalogo(d), [d])
  // O campo 8 (paralelos) já está em «Paralelos e relações» quando o processamento os separou: não se repete (O-2, 04/12/2026).
  const comParalelos = d.relacoes.paralelos.length > 0
  const catalogoRestante = useMemo(
    () => catalogo.filter((c) => !CAMPOS_NA_FICHA.has(c.categoria) && !(comParalelos && c.categoria === 8)),
    [catalogo, comParalelos],
  )
  // A Abbildung do livro em capítulos (Tarefa 25b da Nunn; decisão 106): não é peça; nenhuma parte de objeto na página.
  const abb = abbildungDe(d)

  // Contexto: o do estado (Busca ou Grupo) ou, sem estado, o primeiro grupo do objeto.
  const estado = lerEstado(location.state)
  const primeiro = d.grupos[0] ?? null
  // O título com o número do livro (decisão 81): o grupo de `noLivro` traz `numero` e `subcolecoes`.
  const tituloDoPrimeiro = primeiro ? tituloDoGrupo(d.noLivro.find((l) => l.grupo.id === primeiro.id)?.grupo ?? { ...primeiro, tituloDe: primeiro.titulo }).texto : ''
  // O livro em capítulos (telas 2 e 3 da Nunn): sem estado, o contexto é o bloco ou a seção do objeto (a subcoleção), não o
  // capítulo inteiro.
  const daSecao = d.noLivro.find((l) => l.emCapitulos && l.subcolecao && !l.subcolecao.soEla)
  const doCapitulo =
    daSecao?.subcolecao &&
    estadoDoGrupo(daSecao.subcolecao.id, rotuloDaSubcolecao(daSecao.subcolecao.numero, daSecao.subcolecao.titulo), caminhoNoGrupo(daSecao.grupo.id, daSecao.subcolecao.id), true)
  const adiante = estado ?? doCapitulo ?? (primeiro ? estadoDoGrupo(primeiro.id, tituloDoPrimeiro, `/grupo/${encodeURIComponent(primeiro.id)}`) : null)
  const contexto = adiante?.contexto ?? null
  const chaveDoContexto = !contexto ? '' : contexto.tipo === 'grupo' ? `g:${contexto.id}` : `l:${contexto.ids.length}:${contexto.ids[0]}:${contexto.ids.at(-1)}`
  const viz = useCarregar(() => (contexto ? vizinhos(d.numero, contexto) : Promise.resolve(null)), `${d.numero}|${chaveDoContexto}`)
  const v = viz.fase === 'ok' ? viz.dados : null
  // A CSSL como livro em capítulos consecutivos (pedido do usuário, 18/12/2026): do fim de um sítio ao começo do seguinte.
  const sitioDaCssl = contexto?.tipo === 'grupo' && contexto.id.startsWith(PREFIXO_DO_GRUPO_DA_CSSL) ? contexto.id : null
  const vizCssl = useCarregar(() => (sitioDaCssl ? sitiosVizinhosDaCssl(sitioDaCssl) : Promise.resolve(null)), sitioDaCssl ?? '')
  const sitios = vizCssl.fase === 'ok' ? vizCssl.dados : null
  const doSitio = (x: { grupoId: string; titulo: string } | null | undefined) =>
    x ? comVoltar(estadoDoGrupo(x.grupoId, x.titulo, `/grupo/${encodeURIComponent(x.grupoId)}`), lerVoltar(location.state)) : undefined
  const passaAoAnterior = v !== null && !v.anterior && sitios?.anterior ? sitios.anterior : null
  const passaAoProximo = v !== null && !v.proximo && sitios?.proximo ? sitios.proximo : null
  const posicao: Posicao | null = adiante && {
    rotulo: adiante.origem.rotulo,
    caminho: adiante.origem.caminho,
    tipo: adiante.contexto.tipo,
    colecao: 'colecao' in adiante.origem && adiante.origem.colecao === true,
    subcolecao: 'subcolecao' in adiante.origem && adiante.origem.subcolecao === true,
    texto: !v ? null : 'inicio' in adiante ? `${adiante.inicio + v.posicao} / ${adiante.total}` : `${v.posicao} / ${v.total}`,
    anterior: v?.anterior ?? passaAoAnterior?.numero ?? null,
    proximo: v?.proximo ?? passaAoProximo?.numero ?? null,
    ...(passaAoAnterior ? { anteriorEstado: doSitio(passaAoAnterior) } : {}),
    ...(passaAoProximo ? { proximoEstado: doSitio(passaAoProximo) } : {}),
  }
  // A origem leve (decisão 85): de um verbete, sítio, obra, da Busca, das notas… O «‹ origem» e o Voltar do topo do celular
  // voltam a ela; o anterior/próximo a levam adiante. Sem ela, o Voltar fica o do grupo (ou «Voltar às coleções»).
  const deOnde = voltarDaOrigem(location.state)
  const aoVoltarParaOrigem = useAoVoltarParaOrigem(deOnde)
  const estadoAdiante = comVoltar(adiante ?? undefined, lerVoltar(location.state))
  const doContexto = !adiante
    ? { href: '#/colecoes', rotulo: 'Voltar às coleções' }
    : {
        href: `#${adiante.origem.caminho}`,
        rotulo: posicao?.colecao
          ? 'Voltar à coleção'
          : adiante.contexto.tipo === 'lista'
            ? 'Voltar à busca'
            : posicao?.subcolecao
              ? 'Voltar à subcoleção'
              : 'Voltar ao grupo',
      }
  // A Busca e as coleções SKC já tinham o nome no Voltar do topo («Voltar à busca», «Voltar à coleção»): ficam.
  const voltar = deOnde
    ? { href: `#${deOnde.caminho}`, rotulo: adiante?.contexto.tipo === 'lista' ? doContexto.rotulo : rotuloDoIconeDeVoltar(deOnde), aoClicar: aoVoltarParaOrigem }
    : doContexto

  // As regiões marcadas de cada imagem (poucas imagens por objeto).
  const cargaDasRegioes = useCarregar(
    async () => Object.fromEntries(await Promise.all(d.imagens.map(async (img) => [img.id, await regioesDaImagem(img.id)] as const))) as Record<string, Regiao[]>,
    d.numero,
  )
  const regioesDoLivro = cargaDasRegioes.fase === 'ok' ? cargaDasRegioes.dados : null

  // As imagens do usuário (decisão 33): depois das do livro. As regiões marcadas pelo usuário valem nas duas.
  const { imagens: doUsuario, principal } = useImagensDoUsuario(d.numero)
  // O objeto SKC ligado é o mesmo objeto físico: as imagens e os dados dele aparecem aqui também (24/12/2026).
  const dosLigados = useImagensDosLigados(skcLigados)
  // A CSSL (o registro do Corpus ligado a um item do objeto): as imagens dela entram pela regra do usuário (a primeira é
  // sempre um desenho de traço quando houver: src/cssl/ordem.ts), e a seção «CSSL» traz o registro.
  const cargaDaCssl = useCarregar(() => csslDosItens(d.itens.map((i) => i.id)), d.numero)
  const daCssl = cargaDaCssl.fase === 'ok' ? cargaDaCssl.dados : SEM_CSSL
  // A inscrição da peça que só os livros têm, com a língua e a escrita que eles dizem (26/12/2026).
  const cargaDasInscricoes = useCarregar(() => inscricoesDosLivros(d.numero), d.numero)
  const inscritas = cargaDasInscricoes.fase === 'ok' ? cargaDasInscricoes.dados : SEM_INSCRICOES
  const cargaDoCorpus = useCarregar(() => leituraDoCorpus(d.numero), d.numero)
  const noCorpus = cargaDoCorpus.fase === 'ok' ? cargaDoCorpus.dados : null
  // Uma fonte só (só a CSSL, ou só um livro): a ficha não repete a marca dela em cada linha (O-8, 04/12/2026).
  const fontes = new Set([...d.itens.map((i) => i.publicacao), ...(daCssl.length > 0 ? ['CSSL'] : [])])
  const fonteUnica = fontes.size === 1 ? [...fontes][0]! : null
  const cargaDaMeta = useCarregar(() => metaDaCssl(), 'cssl')
  // A CSSL integrada (auditoria e plano de 29/11/2026, fase 1): a descrição como voz; a bibliografia do registro em linhas,
  // embaixo da mesma obra do livro ou no fim; a marca da fonte em cada citação quando a peça tem mais de uma fonte.
  const vozes = useMemo(() => vozesDaCssl(daCssl), [daCssl])
  const citacoesDaCssl = useMemo<CitacaoDeOutraFonte[]>(
    () =>
      linhasDaBibliografia(daCssl).map((linha, i) => ({
        chave: `CSSL:${i}:${linha.identificadores.join('|')}`,
        obraId: linha.obraId,
        desenhar: (comChicago: boolean) => <LinhaDaCssl linha={linha} comChicago={comChicago} />,
      })),
    [daCssl],
  )
  // as obras citadas no meio da descrição da CSSL («Baines 1985»), que a bibliografia do registro não traz (23/12/2026)
  const citadasNaDescricao = useMemo(
    () => obrasSoNosTextos(daCssl, new Set([...bibliografia, ...citacoesDaCssl].flatMap((r) => (r.obraId ? [r.obraId] : [])))),
    [daCssl, bibliografia, citacoesDaCssl],
  )
  const variasFontes = daCssl.length > 0 || new Set(d.itens.map((i) => i.publicacao)).size > 1
  const origemDoItem = useMemo(() => new Map(d.itens.map((i) => [i.id, i.origem] as const)), [d.itens])
  const fonteDaCitacao = useCallback(
    (r: ReferenciaBibliografica) => (variasFontes && r.itemId ? (origemDoItem.get(r.itemId) ?? null) : null),
    [variasFontes, origemDoItem],
  )
  const imagensNaOrdemPadrao = useMemo(() => comAsDosLigados(juntarImagens(imagensComCssl(d.imagens, daCssl), doUsuario), dosLigados), [d.imagens, daCssl, doUsuario, dosLigados])
  // A peça de mais de um livro (decisão 91, a2; desenho 6): a legenda de cada imagem diz de que livro ela é. A imagem da
  // CSSL não: o crédito dela já diz o registro e a licença («© Teste/OBO · CSSL, Teste-CSSL 1 · CC BY-NC-ND 4.0»).
  const fonteDaImagem = useMemo(() => {
    if (new Set(d.itens.map((i) => i.publicacao)).size < 2) return undefined
    const origens = new Map(d.itens.map((i) => [i.id, i.origem]))
    // a das publicações do usuário também não: o crédito já começa por «SKC 2026a, fig. 11.5»
    return (itemId: string, imagemId?: string) => (imagemId && /^(?:CSSL|IMG-KLEIN)-/.test(imagemId) ? null : (origens.get(itemId) ?? null))
  }, [d.itens])
  // A ordem escolhida pela pessoa (27/11/2026): com ela, o item abre na primeira (a principal não manda mais).
  const ordemDasImagens = useOrdenarAsImagens({ alvo: d.numero, numero: d.numero, imagens: imagensNaOrdemPadrao, computador, fonteDaImagem })
  const imagensExibidas = ordemDasImagens.imagens
  const mapaDeRegioes = useEstado(useCallback((e: Estado) => e.registros.get('regiao'), []))
  const regioes = useMemo(() => {
    const r: Record<string, Regiao[]> = { ...(regioesDoLivro ?? {}) }
    if (!mapaDeRegioes?.size) return r
    const estado = estadoAtual()
    for (const img of imagensExibidas) {
      const doUsuarioAqui = regioesDoUsuario(estado, img.id)
      if (doUsuarioAqui.length) r[img.id] = [...(r[img.id] ?? []), ...doUsuarioAqui]
    }
    return r
  }, [regioesDoLivro, mapaDeRegioes, imagensExibidas])
  const [adicionando, setAdicionando] = useState<{ arquivos?: File[] } | null>(null)
  const [editando, setEditando] = useState<string | null>(null)
  const [mostrar, setMostrar] = useState<{ id: string; vez: number } | null>(null)
  const [aviso, setAviso] = useState<AvisoDoItem | null>(null)
  const gatilhoDaImagem = useRef<HTMLElement | null>(null)

  // As hipóteses SKC (Tarefa 10) deste objeto e dos ligados a ele: em "Hipóteses por nível" e marcadas nos trechos.
  const refsDoGrupo = useMemo(() => [d.numero, ...ligados], [d.numero, ligados])
  const hipotesesSkc = useHipotesesSkc(refsDoGrupo)
  const skcPorNivel = useMemo(() => agruparPorNivel(hipotesesSkc), [hipotesesSkc])
  // A figura sozinha sem hipótese nenhuma (Tarefa 24, revisão): as hipóteses do GGG vêm num pacote depois (decisão 89), e
  // a seção vazia não aparece, nem o ícone e a tecla H dela. Shift+H continua a registrar uma hipótese SKC, e aí ela aparece.
  const semHipoteses = !!abb || (soFigura && contarHipoteses(d, skcPorNivel) === 0 && d.outrasHipoteses.length === 0)
  // as línguas dos originais dos livros do objeto (o botão «Mostrar o original…»; src/banco/linguas.ts): a das leituras e a das
  // obras dos itens (o francês da MAQ, o inglês da KATZ)
  const linguasDosLivros = useMemo(() => {
    const lidos = new Set(d.leituras.map((l) => l.publicacao))
    const todas = [...d.leituras.map((l) => l.lingua ?? LINGUA_PADRAO), ...d.itens.filter((i) => !lidos.has(i.publicacao)).map((i) => linguaDaObra(i.publicacao))]
    // o artigo do usuário em português já é o original: não há o que mostrar no lugar dele
    return [...new Set(todas)].filter((l) => l !== 'pt')
  }, [d])
  const ancorasSkc = useMemo(
    () => d.leituras.map((l) => ({ pt: l.texto === null ? [] : ancorasDasHipoteses(hipotesesSkc, l.passagemId, 'pt', l.texto), de: ancorasDasHipoteses(hipotesesSkc, l.passagemId, 'de', l.original) })),
    [d, hipotesesSkc],
  )
  const ancorasDaLeitura = useMemo(() => d.leituras.map((l, i) => (ancorasSkc[i]!.pt.length ? [...l.ancoras, ...ancorasSkc[i]!.pt].sort((a, b) => a.inicio - b.inicio) : l.ancoras)), [d, ancorasSkc])

  const todas = useMemo(() => [...NIVEIS.flatMap((n) => d.hipotesesPorNivel[n]), ...d.outrasHipoteses], [d])
  const resumoDaHipotese = useResumoDasHipoteses(todas, hipotesesSkc)
  const hAberta: Hipotese | null = (aberta && todas.find((h) => h.id === aberta)) || null
  const hSkcAberta = aberta && eHipoteseSkc(aberta) ? (hipotesesSkc.find((h) => h.id === aberta) ?? null) : null
  const verbetes = useMemo(() => (aberta ? verbetesDaAncora(d.leituras, aberta) : []), [aberta, d])
  const elementoAceso = hAberta?.alvo.tipo === 'element' ? hAberta.alvo.id : hSkcAberta?.sobre.tipo === 'elemento' ? hSkcAberta.sobre.id : null
  const regiaoAcesa = !!elementoAceso && Object.values(regioes).some((rs) => rs.some((r) => r.elementoId === elementoAceso))

  // Os textos das leituras como guardados (a âncora de uma hipótese SKC é no texto guardado) e o rótulo de cada fonte.
  const textoDe = useCallback(
    (fonte: string, lingua: AncoraDaHipoteseSkc['lingua']): string | null => {
      if (lingua === 'skc') {
        const v = estadoAtual().registro('objeto', fonte)?.campos.leitura
        return typeof v === 'string' ? v : null
      }
      const l = d.leituras.find((x) => x.passagemId === fonte)
      // A leitura de um livro ligado (revisão 1, I4): o texto guardado que ela registrou ao aparecer.
      if (!l) return textoGuardado(fonte, lingua)
      return lingua === 'pt' ? l.texto : l.original
    },
    [d],
  )
  const textos = useMemo(() => {
    const m = new Map<string, string>()
    for (const l of d.leituras) {
      if (l.texto !== null) m.set(chaveDoTexto(l.passagemId, 'pt'), l.texto)
      m.set(chaveDoTexto(l.passagemId, 'de'), l.original)
    }
    for (const id of skcLigados) {
      const t = textoDe(id, 'skc')
      if (t !== null) m.set(chaveDoTexto(id, 'skc'), t)
    }
    for (const [k, t] of dosLivros.textos) if (!m.has(k)) m.set(k, t)
    return m
  }, [d, skcLigados, textoDe, hipotesesSkc, dosLivros])
  const rotulosDasFontes = useMemo(() => new Map([...dosLivros.rotulos, ...d.leituras.map((l) => [l.passagemId, l.fonte] as const)]), [d, dosLivros])

  // A nova hipótese (NovaHipotese.dc.html, PC-ItemNovaHipotese.dc.html): o trecho selecionado numa leitura, ou Shift+H.
  const novaHipotese = useNovaHipotese(d.numero, textoDe, () => document.querySelector('.item-leituras'))
  const nova = novaHipotese.nova
  const cargaDosElementos = useCarregar(() => elementosDoObjeto(d.numero), d.numero)
  const elementosSkc = useElementosSkc(refsDoGrupo)
  const elementos = useMemo<ElementoParaEscolher[]>(
    () => [...(cargaDosElementos.fase === 'ok' ? cargaDosElementos.dados.map((e) => ({ id: e.id, rotulo: e.rotulo })) : []), ...elementosSkc.map((e) => ({ id: e.id, rotulo: e.rotulo }))],
    [cargaDosElementos, elementosSkc],
  )
  const imagemAtual = useRef<string | null>(null)

  // A ordem das hipóteses no texto (âncoras, leitura por leitura, com as SKC), para "[" e "]".
  // As da descrição da CSSL vêm depois das dos livros, como na página (plano 5, 23/12/2026).
  const noTexto = useMemo(
    () => [...new Set([...ancorasDaLeitura, ...(idioma === 'pt' ? vozes.map((v) => ancorasDaVoz(v, todas, aberta)) : [])].flatMap((as) => as.map((a) => a.hipoteseId)))],
    [ancorasDaLeitura, vozes, todas, aberta, idioma],
  )
  const ordem: OrdemNoTexto | null = useMemo(() => {
    const i = aberta ? noTexto.indexOf(aberta) : -1
    if (i < 0) return null
    return { posicao: i + 1, total: noTexto.length, anterior: noTexto[i - 1] ?? null, seguinte: noTexto[i + 1] ?? null }
  }, [aberta, noTexto])

  // Links do texto (R14): citações e números, achados na hora, fora dos trechos de termo e âncora.
  // As citações às peças dos outros livros («Muller 2002, nº 178») vêm do banco (passo 2 do plano geral, 23/12/2026).
  const citacoesDaPagina = useCitacoesDosTrechos([...d.leituras.map((l) => l.passagemId), ...d.catalogo.map((c) => c.unidade)], d.numero)
  const linksPorLeitura = useLinksDasLeituras(d, ancorasDaLeitura, bibliografia, citacoesDaPagina)

  const irPara = useCallback(
    // R20: anterior e próximo trocam a entrada do histórico (replace), com o mesmo estado (janela da busca ou
    // grupo): o Voltar e o botão do navegador voltam ao grupo ou à busca, não ao objeto vizinho.
    (outro: string | null, estado?: unknown) => {
      if (outro) void navegar(`/item/${encodeURIComponent(outro)}`, { replace: true, state: estado ?? estadoAdiante })
    },
    [navegar, estadoAdiante],
  )
  const abrirHipotese = useCallback(
    (id: string) => {
      novaHipotese.fechar()
      void navegar({ pathname: location.pathname, search: `?hipotese=${encodeURIComponent(id)}` }, { replace: true, state: location.state })
    },
    [navegar, location.pathname, location.state, novaHipotese.fechar],
  )
  const fecharHipotese = useCallback(
    () => navegar({ pathname: location.pathname, search: '' }, { replace: true, state: location.state }),
    [navegar, location.pathname, location.state],
  )
  const devolverFoco = useCallback((): HTMLElement | null => {
    const id = aberta
    const seletor = (attr: string) => `[${attr}~="${CSS.escape(id ?? '')}"]`
    const naLeitura = id ? document.querySelector<HTMLElement>(`.item-leituras ${seletor('data-hipoteses')}`) : null
    if (naLeitura) return naLeitura
    if (gatilho.current?.isConnected) return gatilho.current
    return id ? document.querySelector<HTMLElement>(seletor('data-hipotese-linha')) : null
  }, [aberta])
  const lembrarGatilho = useCallback((_: string, el: HTMLElement) => {
    gatilho.current = el
  }, [])

  // Com a folha de baixo (celular e computador abaixo de 1160 px, R17), o trecho da hipótese sobe
  // para ficar inteiro acima dela (scroll-margin-top de 96 px; a folha cobre no máximo ~55% no
  // computador). No painel lateral o trecho já está à vista.
  useEffect(() => {
    if (!aberta || lateral) return
    const seletor = `.item-leituras [data-hipoteses~="${CSS.escape(aberta)}"]`
    document.querySelector<HTMLElement>(seletor)?.scrollIntoView({ block: 'start' })
  }, [aberta, lateral])

  const porNivel = !!secoes.hipoteses
  const alternar = (id: string) => setSecoes((s) => ({ ...s, [id]: !s[id] }))
  // H (ou o ícone) abre a seção e rola até ela; o clique no título da seção só a abre.
  const rolarParaNivel = useRef(false)
  const alternarPorNivel = useCallback(() => {
    setSecoes((s) => {
      rolarParaNivel.current = !s.hipoteses
      return { ...s, hipoteses: !s.hipoteses }
    })
  }, [])
  useEffect(() => {
    if (!porNivel || !rolarParaNivel.current) return
    rolarParaNivel.current = false
    const quadro = requestAnimationFrame(() => document.getElementById('secao-hipoteses')?.scrollIntoView({ block: 'start', behavior: 'smooth' }))
    return () => cancelAnimationFrame(quadro)
  }, [porNivel])
  const alternarIdioma = useCallback(() => setIdioma((i) => (i === 'pt' ? 'de' : 'pt')), [])
  const pedirNota = useCallback(() => {
    if (computador) setPedidoDeNota((n) => n + 1)
    else void navegar(caminhoDaNotaNova('objeto', d.numero))
  }, [computador, navegar, d.numero])
  const abrirFolhaDeColecao = useCallback((de?: HTMLElement | null) => {
    gatilhoDaFolha.current = de ?? (document.activeElement as HTMLElement | null)
    setFolhaDeColecao(true)
  }, [])
  const fecharFolhaDeColecao = useCallback(() => setFolhaDeColecao(false), [])
  const devolverFocoDaFolha = useCallback((): HTMLElement | null => {
    if (gatilhoDaFolha.current?.isConnected && gatilhoDaFolha.current !== document.body) return gatilhoDaFolha.current
    return document.querySelector<HTMLElement>('[aria-label="Adicionar à coleção"][aria-haspopup]')
  }, [])
  const abrirAdicionar = useCallback((de?: HTMLElement | null, arquivos?: File[]) => {
    gatilhoDaImagem.current = de ?? (document.activeElement as HTMLElement | null)
    setEditando(null)
    setAdicionando({ arquivos })
  }, [])
  const devolverFocoDaImagem = useCallback((): HTMLElement | null => {
    if (gatilhoDaImagem.current?.isConnected && gatilhoDaImagem.current !== document.body) return gatilhoDaImagem.current
    return document.querySelector<HTMLElement>('[aria-label="Adicionar imagem"]')
  }, [])
  const mostrarImagem = useCallback((id: string) => setMostrar((m) => ({ id, vez: (m?.vez ?? 0) + 1 })), [])
  const aoAdicionarImagens = useCallback(
    (ids: string[]) => {
      setAdicionando(null)
      const ultima = ids.at(-1)
      if (!ultima) return
      mostrarImagem(ultima)
      setAviso({
        texto: ids.length === 1 ? 'Imagem adicionada' : `${ids.length} imagens adicionadas`,
        porEnviar: true,
        desfazer: async () => {
          for (const id of ids) await excluirImagem(id)
        },
      })
    },
    [mostrarImagem],
  )
  const aoExcluirImagem = useCallback(
    (id: string) => {
      setEditando(null)
      setAviso({
        texto: 'Imagem excluída',
        porEnviar: false,
        desfazer: async () => {
          await restaurarImagem(id)
          mostrarImagem(id)
        },
      })
    },
    [mostrarImagem],
  )
  // Computador: soltar uma imagem sobre o item abre o diálogo já com ela.
  const soltavel = computador
    ? {
        onDragOver: (e: React.DragEvent) => {
          if (!adicionando && [...e.dataTransfer.types].includes('Files')) e.preventDefault()
        },
        onDrop: (e: React.DragEvent) => {
          const arquivos = [...e.dataTransfer.files]
          if (adicionando || arquivos.length === 0) return
          e.preventDefault()
          abrirAdicionar(null, arquivos)
        },
      }
    : {}

  // O sha do texto de cada trecho que descreve o objeto fica na nota, para avisar se a fonte mudar (spec §7.6).
  const ancorar = useCallback(() => ancorasDe(d.leituras.map((l) => ({ id: l.passagemId, texto: l.original }))), [d])

  // Teclas do item (← →, H, L): o registro de atalhos cuida de campos de texto, modificadores, diálogos
  // modais e do "g" + letra. ← e → sem objeto para onde ir não tomam a tecla.
  useAtalhos(
    {
      ArrowLeft: () => (posicao?.anterior ? irPara(posicao.anterior, posicao.anteriorEstado) : false),
      ArrowRight: () => (posicao?.proximo ? irPara(posicao.proximo, posicao.proximoEstado) : false),
      h: () => (semHipoteses ? false : alternarPorNivel()),
      l: alternarIdioma,
      n: pedirNota,
      c: () => (abb ? false : folhaDeColecao ? fecharFolhaDeColecao() : abrirFolhaDeColecao()),
      'Shift+C': () => (abb ? false : comparar.adicionar()),
      a: () => (abb || adicionando ? false : abrirAdicionar()),
      'Shift+H': () => {
        if (abb) return false
        if (nova) return
        if (aberta) fecharHipotese()
        novaHipotese.atalho()
      },
    },
    'item',
  )

  // Abrir o formulário fecha a hipótese aberta (os dois ocupam o mesmo lugar).
  const abrirComTrecho = useCallback(
    (t: Parameters<typeof novaHipotese.abrirComTrecho>[0]) => {
      if (aberta) fecharHipotese()
      void novaHipotese.abrirComTrecho(t)
    },
    [aberta, fecharHipotese, novaHipotese.abrirComTrecho], // eslint-disable-line react-hooks/exhaustive-deps
  )
  // "Marcar uma região nova na imagem": o visualizador desenha e volta (com o polígono no rascunho).
  // No computador (PC-ItemNovaHipotese.dc.html), a região é marcada aqui mesmo, na coluna da imagem.
  const [desenhoNoItem, setDesenhoNoItem] = useState(false)
  const [regiaoDesenhada, setRegiaoDesenhada] = useState<{ imagem: string; pontos: readonly PontoRelativo[] } | null>(null)
  const marcarNoItem = useMemo(
    () =>
      desenhoNoItem && nova
        ? {
            aoConcluir: (imagem: string, pontos: readonly PontoRelativo[]) => {
              setDesenhoNoItem(false)
              setRegiaoDesenhada({ imagem, pontos })
            },
            aoCancelar: () => setDesenhoNoItem(false),
          }
        : null,
    [desenhoNoItem, nova],
  )
  useEffect(() => {
    if (!nova) setDesenhoNoItem(false)
  }, [nova])
  const marcarRegiao = useCallback(
    (r: RascunhoDaHipotese) => {
      if (computador) {
        setDesenhoNoItem(true)
        return
      }
      const img = imagemAtual.current ?? imagensExibidas[0]?.id
      if (!img) return
      guardarRascunhoDaHipotese(r)
      void navegar({ pathname: location.pathname, search: location.search }, { replace: true, state: comImagemAberta(location.state, { imagemId: img, original: false }) })
      setMarcando(img)
    },
    [computador, imagensExibidas, navegar, location.pathname, location.search, location.state],
  )
  const [marcando, setMarcando] = useState<string | null>(null)
  useEffect(() => {
    if (!marcando) return
    const img = marcando
    setMarcando(null)
    void navegar(`/imagem/${encodeURIComponent(img)}`, { state: { ampliada: true, original: false, marcarPara: d.numero } satisfies EstadoDoVisualizador })
  }, [marcando, navegar, d.numero])
  const aoRegistrada = useCallback(
    (r: Reserva) => {
      novaHipotese.fechar()
      setAviso({ texto: 'Hipótese registrada', porEnviar: true, desfazer: () => desfazerRegistro(r) })
    },
    [novaHipotese.fechar], // eslint-disable-line react-hooks/exhaustive-deps
  )

  const acoes = (
    <>
      {!semHipoteses && (
        <IconButton
          icon="niveis"
          label="Ver todas as hipóteses por nível"
          shortcut="H"
          expandido={porNivel}
          onClick={alternarPorNivel}
        />
      )}
      <IconButton icon="traducao" label={rotuloDoOriginal(daCssl, linguasDosLivros)} shortcut="L" pressionado={idioma === 'de'} onClick={alternarIdioma} />
      {computador ? (
        <IconButton icon="escrever" label="Escrever nota" shortcut="N" onClick={pedirNota} />
      ) : (
        <Link className="icon-button" to={caminhoDaNotaNova('objeto', d.numero)} aria-label="Escrever nota" aria-keyshortcuts="N" data-tip="Escrever nota (N)">
          <Icon name="escrever" size={20} />
        </Link>
      )}
      {!abb && (
        <>
          <IconButton
            icon="guardar"
            label="Adicionar à coleção"
            shortcut="C"
            expandido={folhaDeColecao}
            abre="dialog"
            onClick={(e) => (folhaDeColecao ? fecharFolhaDeColecao() : abrirFolhaDeColecao(e.currentTarget))}
          />
          <IconButton icon="comparar" label={comparar.rotulo} shortcut="Shift+C" onClick={comparar.adicionar} />
        </>
      )}
    </>
  )

  // Ampliar: o visualizador recebe o original ligado. Antes de ir, o item guarda no estado da própria
  // entrada do histórico a imagem à vista e o original; ao fechar (voltar no histórico) ele monta de
  // novo, lê isso e reabre na mesma imagem. O contexto (Busca ou Grupo) e `?hipotese=` seguem como estavam.
  const imagemAberta = lerImagemAberta(location.state)
  // Em dois tempos: o replace primeiro; o push do visualizador só depois de a entrada trocada estar na
  // tela. O roteador junta num só os dois navegar() de um mesmo clique, e então a rolagem (useRestaurarRolagem)
  // nunca veria a entrada a que o Voltar do visualizador volta, e o item reabriria no topo.
  const [ampliando, setAmpliando] = useState<{ imagemId: string; original: boolean; chaveAntes: string } | null>(null)
  const ampliarImagem = useCallback(
    (imagemId: string, original: boolean) => {
      void navegar({ pathname: location.pathname, search: location.search }, { replace: true, state: comImagemAberta(location.state, { imagemId, original }) })
      setAmpliando({ imagemId, original, chaveAntes: location.key })
    },
    [navegar, location.pathname, location.search, location.state, location.key],
  )
  useEffect(() => {
    if (!ampliando || location.key === ampliando.chaveAntes) return
    setAmpliando(null)
    void navegar(`/imagem/${encodeURIComponent(ampliando.imagemId)}`, { state: { ampliada: true, original: ampliando.original } satisfies EstadoDoVisualizador })
  }, [ampliando, location.key, navegar])
  // O selo sem figura no livro (tela 2 da Nunn; q2 A): o painel tracejado no lugar da imagem.
  const comFigura = d.itens.find((i) => i.semFigura)
  const semFiguraNoLivro = comFigura && d.imagens.length === 0 ? nomeDoLivro(comFigura.publicacao) : null
  // Quando a CSSL chega com imagens (uma consulta local, rápida), a vista recomeça na primeira da lista, que pode ser o
  // desenho dela; sem CSSL, a vista nunca recomeça (nada muda para os objetos sem CSSL).
  const comImagensDaCssl = daCssl.some((r) => r.imagens.length > 0)
  const imagem = (
    <ImagemItem
      key={comImagensDaCssl ? 'com-cssl' : 'livro'}
      numero={d.numero}
      imagens={imagensExibidas}
      regioes={regioes}
      elementoAceso={elementoAceso}
      comDica={computador}
      aoAmpliar={ampliarImagem}
      inicial={imagemAberta}
      principal={ordemDasImagens.escolhida ? null : (principal?.id ?? null)}
      mostrar={mostrar}
      aoMostrar={(id) => {
        imagemAtual.current = id
      }}
      fonteDaImagem={fonteDaImagem}
      semFiguraNoLivro={semFiguraNoLivro}
      marcar={marcarNoItem}
      aoAdicionar={abb ? undefined : (e) => abrirAdicionar(e.currentTarget)}
      aoOrdenar={abb ? undefined : ordemDasImagens.aoOrdenar}
      aoEditar={(id, e) => {
        gatilhoDaImagem.current = e.currentTarget
        setEditando(id)
      }}
    />
  )
  // a Abbildung não está entre as peças do grupo: sem a posição (Tarefa 25b da Nunn)
  const nav = !abb && posicao && <NavDePosicao posicao={posicao} estado={estadoAdiante} />
  const linkDeVolta = deOnde && <VoltarDaOrigem voltar={deOnde} />
  const painel = nova ? (
    <NovaHipotese
      key={`nova-${lateral ? 'lateral' : 'folha'}`}
      variante={lateral ? 'lateral' : 'folha'}
      inicial={nova}
      elementos={elementos}
      rotuloDaFonte={(a) => (a.lingua === 'skc' ? 'SKC' : (rotulosDasFontes.get(a.fonte) ?? rotuloDaFonteNaTela(a.fonte, a.lingua) ?? a.fonte))}
      podeMarcar={imagensExibidas.length > 0}
      aoMarcarRegiao={marcarRegiao}
      aoFechar={novaHipotese.fechar}
      aoRegistrada={aoRegistrada}
      devolverFoco={novaHipotese.devolverFoco}
      desenhando={desenhoNoItem}
      regiaoDesenhada={regiaoDesenhada}
      aoAbrirHipotese={abrirHipotese}
    />
  ) : (
    aberta && (
      <OrigemDosLinks rotulo={d.itens[0]?.origem ?? d.numero}>
        <PainelHipotese
          key={lateral ? 'lateral' : 'folha'}
          id={aberta}
          variante={lateral ? 'lateral' : 'folha'}
          aoFechar={fecharHipotese}
          devolverFoco={devolverFoco}
          ordem={ordem}
          aoIr={abrirHipotese}
          regiaoAcesa={regiaoAcesa}
          verbetes={verbetes}
          textos={textos}
          rotulosDasFontes={rotulosDasFontes}
          irmas={irmasDaHipotese(d, aberta)}
          numeroDaPagina={d.numero}
        />
      </OrigemDosLinks>
    )
  )
  const comPainel = !!(nova || aberta)
  // O rótulo de cada item do objeto («TESTE I: 3»): a origem que o «Ler no livro» leva à leitura (Tarefa 5 da leitura).
  const origensDosItens = useMemo(() => new Map(d.itens.map((i) => [i.id, i.origem])), [d.itens])
  // O aviso do pé ("Hipótese registrada · Desfazer") some quando um painel abre: ele cobriria o pé do painel.
  useEffect(() => {
    if (comPainel) setAviso(null)
  }, [comPainel, aberta])

  // No celular «Discutida em N» começa fechada (22/12/2026), a não ser que seja tudo o que os livros dizem da peça.
  // A da peça que tem leitura do mesmo livro vai embaixo dela, sem repetir a sigla: na última leitura desse item.
  const juntoDaLeitura = new Map(
    computador
      ? []
      : pecasDoCapitulo.flatMap((p) => {
          const daPeca = d.leituras.filter((l) => l.itemId === p.id)
          return daPeca.length > 0 ? [[daPeca[daPeca.length - 1]!.passagemId, p] as const] : []
        }),
  )
  const discutidaFechada = !computador && d.leituras.length + vozes.length + livrosLigados.length + skcLigados.length > 0

  // «Citada em N lugares» (tela 4 do passo 2, 23/12/2026): embaixo da última leitura dos livros, ou sozinha, na peça sem texto.
  const citadaEm = !abb && <CitadaEm objeto={d.numero} itens={d.itens.map((i) => i.id)} rotulo={d.itens[0]?.origem ?? d.numero} fechada={!computador} junto={d.leituras.length > 0} />

  const conteudo = (
    <ProvedorDeCitacoes value={citacoesDaPagina}>
      {ligadoDe && ligadoDe !== d.numero && (
        <p className="objeto-aviso" role="status">
          {ligadoDe} está ligado a {d.numero}: as leituras aparecem juntas aqui.
        </p>
      )}
      <Cabeca d={d} skcLigados={skcLigados} livrosLigados={livrosLigados} daCssl={daCssl} />
      {/* No celular a imagem vem logo depois do título (22/12/2026): é o que se procura numa peça. */}
      {!computador && (
        <section className="item-imagem" aria-label="Imagem">
          {imagem}
        </section>
      )}
      {!abb && (
        <FonteUnica.Provider value={fonteUnica}>
          <Ficha d={d} doUsuario={dosLigados.length > 0 ? [...doUsuario, ...dosLigados] : doUsuario} bibliografia={bibliografia} daCssl={daCssl} inscritas={inscritas} noCorpus={noCorpus} idioma={idioma} skcLigados={skcLigados} />
        </FonteUnica.Provider>
      )}
      <NoLivro lugares={d.noLivro} idioma={idioma} origens={origensDosItens} compacto={!computador} />
      <section className="item-leituras" aria-label="Leituras">
        {!abb && <LivrosDivergem itens={d.itens.map((i) => i.id)} origens={origensDosItens} rotulo={d.itens[0]?.origem ?? d.numero} />}
        {/* A frase só quando nem a CSSL tem descrição, e só depois de ler a CSSL (auditoria de 29/11/2026, C-1). */}
        {d.leituras.length === 0 && figuras.length === 0 && pecasDoCapitulo.length === 0 && vozes.length === 0 && cargaDaCssl.fase !== 'carregando' && (
          <p className="item-sem-leitura">Nenhuma fonte tem texto sobre este objeto.</p>
        )}
        {gruposDasLeituras(d.leituras).map((grupo) => {
          const umaLeitura = (i: number, junto: boolean, depois: ReactNode) => {
            const l = d.leituras[i]!
            return (
              <Leitura
                key={l.passagemId}
                fonte={l.fonte}
                publicacao={l.publicacao}
                texto={l.texto}
                original={l.original}
                lingua={l.lingua}
                termos={l.termos}
                links={linksPorLeitura[i]}
                idioma={idioma}
                hipoteseAtiva={aberta}
                aoAbrirHipotese={lembrarGatilho}
                ancoras={ancorasDaLeitura[i]!}
                ancorasDoOriginal={ancorasSkc[i]!.de}
                trechoId={l.passagemId}
                resumoDaHipotese={resumoDaHipotese}
                continua={i !== grupo[0]}
                semCorte={junto}
                depois={depois}
              />
            )
          }
          const ultima = grupo[grupo.length - 1]!
          const itemJunto = juntoDaLeitura.get(d.leituras[ultima]!.passagemId)
          const nosArtigos = grupo.flatMap((i) => d.leituras[i]!.noArtigo ?? []).filter((a, i, todos) => todos.findIndex((x) => x.artigo === a.artigo) === i)
          const depois = (
            <>
              {nosArtigos.length > 0 && <NosArtigos versoes={nosArtigos} />}
              {itemJunto && <VozDaPecaDoCapitulo item={itemJunto} fechada junto />}
              {ultima === d.leituras.length - 1 && citadaEm}
            </>
          )
          if (grupo.length === 1) return umaLeitura(ultima, false, depois)
          // vários parágrafos do mesmo texto: uma leitura só, com um «Ler tudo» só (23/12/2026)
          return (
            <div className="leitura-grupo" key={d.leituras[grupo[0]!]!.passagemId}>
              <LerTudo altura={ALTURA_DO_COMECO} ativo={!computador} mostra="[data-hipoteses]" aberto={aberta !== null && grupo.some((i) => [...ancorasDaLeitura[i]!, ...ancorasSkc[i]!.de].some((x) => x.hipoteseId === aberta))}>
                {grupo.map((i) => umaLeitura(i, true, undefined))}
              </LerTudo>
              <div className="leitura leitura-continua">
                <div className="leitura-corpo">{depois}</div>
              </div>
            </div>
          )
        })}
        {figuras.map((f) => {
          const campo = soFigura ? null : campoDoCredito(d.catalogo, f)
          const lugar = d.noLivro.find((l) => l.publicacao === f.publicacao && l.emParagrafos)
          return (
            <VozDaFigura
              key={f.id}
              item={f}
              credito={campo && <CreditoDaFigura campo={campo} item={f} bibliografia={bibliografia} comPrefixo />}
              caminhoDoNoLivro={lugar ? caminhoNoLivroEmTexto(lugar, idioma) : null}
              fechada={discutidaFechada}
            />
          )
        })}
        {/* A peça do catálogo da Nunn: as seções que a discutem (29/11/2026), depois da descrição do catálogo, se houver. */}
        {pecasDoCapitulo.filter((p) => ![...juntoDaLeitura.values()].includes(p)).map((p) => (
          <VozDaPecaDoCapitulo key={p.id} item={p} fechada={discutidaFechada} temLeitura={d.leituras.some((l) => l.itemId === p.id || l.noArtigo?.some((a) => a.itens?.includes(p.id)))} />
        ))}
        {d.leituras.length === 0 && citadaEm}
        <LeiturasDosLivros numeros={livrosLigados} itens={itensDosLivros} idioma={idioma} semAviso hipoteses={hipotesesSkc} hipoteseAtiva={aberta} aoAbrirHipotese={lembrarGatilho} />
        {/* A descrição da CSSL: uma voz como as dos livros, depois delas (auditoria de 29/11/2026, 3.2). */}
        {vozes.map((v) => (
          <VozDaCssl key={v.registros[0]!.uuid} voz={v} idioma={idioma} hipoteses={todas} hipoteseAtiva={aberta} aoAbrirHipotese={lembrarGatilho} resumoDaHipotese={resumoDaHipotese} />
        ))}
        {skcLigados.map((id) => (
          <LeituraSkc key={id} id={id} numero={numeracao.porId.get(id)?.numero ?? 'sem número'} ligada hipoteses={hipotesesSkc} hipoteseAtiva={aberta} aoAbrirHipotese={lembrarGatilho} />
        ))}
        <NotasDoAlvo tipo="objeto" ref_={d.numero} variante="leitura" ancorar={ancorar} pedido={pedidoDeNota} />
        {/* As notas escritas nos outros membros do grupo (revisões 3 e 4), cada uma com o número dele; a nota nova vai ao principal. */}
        {livrosLigados.map((nr) => (
          <NotasDoAlvo key={nr} tipo="objeto" ref_={nr} variante="leitura" membro={nr} />
        ))}
        {skcLigados.map((id) => (
          <NotasDoAlvo key={id} tipo="objeto" ref_={id} variante="leitura" membro={numeracao.porId.get(id)?.numero ?? 'sem número'} />
        ))}
      </section>
      {!abb && (
      <div className="secoes">
        {!semHipoteses && (
          <Secao
            id="hipoteses"
            titulo="Hipóteses por nível"
            contagem={contarHipoteses(d, skcPorNivel)}
            aberta={porNivel}
            aoAlternar={() => alternar('hipoteses')}
          >
            <HipotesesPorNivel
              item={d}
              aoAbrir={lembrarGatilho}
              skc={skcPorNivel}
              acoes={
                <div className="objeto-hipoteses-acoes">
                  <button type="button" className="objeto-botao" aria-keyshortcuts="Shift+H" onClick={() => novaHipotese.atalho()}>
                    <Icon name="registrarHipotese" size={18} />
                    {novaHipotese.emPreparo ? 'Retomar a hipótese em preparo' : 'Registrar hipótese'}
                  </button>
                </div>
              }
            />
          </Secao>
        )}
        {/* Os campos 3–7 do catálogo estão na ficha, no topo, com a marca do livro (pedido do usuário, 29/11, opção A): a seção
            fica só com o que não sobe (0, o aparato, e 8, os paralelos), e some sem eles. A figura não tem ficha (Tarefa 24). */}
        {catalogoRestante.length > 0 && (
          <Secao id="catalogo" titulo="Catálogo" contagem={catalogoRestante.length} aberta={!!secoes.catalogo} aoAlternar={() => alternar('catalogo')}>
            <Catalogo campos={catalogoRestante} idioma={idioma} />
          </Secao>
        )}
        {/* Sem paralelos nem remissões, a seção some, como o Catálogo (O-4, 04/12/2026). */}
        {d.relacoes.paralelos.length + d.relacoes.remissoes.length > 0 && (
          <Secao
            id="relacoes"
            titulo="Paralelos e relações"
            contagem={d.relacoes.paralelos.length + d.relacoes.remissoes.length}
            aberta={!!secoes.relacoes}
            aoAlternar={() => alternar('relacoes')}
          >
            <Relacoes relacoes={d.relacoes} />
          </Secao>
        )}
        <Secao
          id="bibliografia"
          titulo="Bibliografia"
          contagem={contarObras(bibliografia, citacoesDaCssl) + citadasNaDescricao.length || null}
          aberta={!!secoes.bibliografia}
          aoAlternar={() => alternar('bibliografia')}
        >
          <BibliografiaDoObjeto referencias={bibliografia} outras={citacoesDaCssl} fonteDe={fonteDaCitacao} />
          <CitadasNaDescricao obras={citadasNaDescricao} />
          {daCssl.length > 0 && cargaDaMeta.fase === 'ok' && cargaDaMeta.dados && <FontesELicencas meta={cargaDaMeta.dados} />}
        </Secao>
      </div>
      )}
    </ProvedorDeCitacoes>
  )

  const folhaDasColecoes = folhaDeColecao && (
    <FolhaDeColecao objeto={d.numero} variante={computador ? 'painel' : 'folha'} aoFechar={fecharFolhaDeColecao} devolverFoco={devolverFocoDaFolha} />
  )
  const rotuloDoLivro = d.itens[0]?.referencia.obra || undefined
  const folhasDaImagem = (
    <>
      {ordemDasImagens.dialogo}
      {adicionando && (
        <AdicionarImagem
          objeto={d.numero}
          rotuloDoLivro={rotuloDoLivro}
          variante={computador ? 'dialogo' : 'folha'}
          arquivos={adicionando.arquivos}
          aoFechar={() => setAdicionando(null)}
          aoAdicionar={aoAdicionarImagens}
          devolverFoco={devolverFocoDaImagem}
        />
      )}
      {editando && (
        <EditarImagem
          key={editando}
          id={editando}
          rotuloDoLivro={rotuloDoLivro}
          variante={computador ? 'dialogo' : 'folha'}
          aoFechar={() => setEditando(null)}
          aoExcluir={aoExcluirImagem}
          devolverFoco={devolverFocoDaImagem}
        />
      )}
      {/* As duas mensagens do pé (a da imagem e a de Comparar) vivem num só lugar fixo e se empilham: antes cada uma era fixa no mesmo canto e uma cobria a outra (T17-C-8). */}
      <div className="item-avisos-do-pe">
        <AvisoDaImagem aviso={aviso} comPorEnviar={computador} aoFechar={() => setAviso(null)} />
        {comparar.aviso}
      </div>
    </>
  )

  if (!computador) {
    return (
      <div className={`item${comPainel ? ' item-com-folha' : ''}`}>
        <TopoDoCelular voltar={voltar} acoes={acoes} />
        {linkDeVolta}
        {nav}
        <main className="item-conteudo">{conteudo}</main>
        {painel}
        <BotaoDoTrecho selecao={nova || abb ? null : novaHipotese.selecao} aoRegistrar={abrirComTrecho} />
        {folhaDasColecoes}
        {folhasDaImagem}
      </div>
    )
  }
  return (
    <div className={`item item-pc${comPainel ? (lateral ? ' item-pc-com-painel' : ' item-com-folha') : ''}`} {...soltavel}>
      <section className="item-coluna-imagem item-imagem" aria-label="Imagem">
        <div className="item-coluna-imagem-fixa">
          {nav}
          {imagem}
        </div>
      </section>
      <div className="item-coluna-leitura" data-testid="item-leitura-coluna">
        <main className="item-conteudo">
          <div className="item-topo-pc">
            {linkDeVolta}
            <div role="toolbar" aria-label="Ações do item" className="item-acoes">
              {acoes}
            </div>
          </div>
          {conteudo}
        </main>
        {folhaDasColecoes}
      </div>
      {painel}
      {folhasDaImagem}
      <BotaoDoTrecho selecao={nova || abb ? null : novaHipotese.selecao} aoRegistrar={abrirComTrecho} />
    </div>
  )
}

/** O que o artigo do usuário diz do mesmo é o do livro dele, com diferenças: em vez de repetir o texto, o link ao artigo (24/12/2026). */
function NosArtigos({ versoes }: { versoes: readonly VersaoAntiga[] }) {
  return (
    <p className="leitura-nos-artigos">
      Também em{' '}
      {versoes.map((v, i) => (
        <Fragment key={v.artigo}>
          {i > 0 && (i === versoes.length - 1 ? ' e ' : ', ')}
          <LinkComOrigem to={rotaDoTrecho(PUBLICACOES_SKC, v.trecho)}>
            {v.artigo}
          </LinkComOrigem>
        </Fragment>
      ))}
      {versoes.length > 1 ? ', versões anteriores deste texto' : ', a versão anterior deste texto'}
    </p>
  )
}

interface AvisoDoItem {
  texto: string
  /** Computador: diz quantas alterações esperam a sincronização (PC-ItemAdicionarImagem). */
  porEnviar: boolean
  desfazer: () => Promise<void>
}

/**
 * "Imagem adicionada · Desfazer" (ItemAdicionarImagem (c), PC-ItemAdicionarImagem (b)) e "Imagem excluída · Desfazer".
 * A região viva existe sempre (vazia sem aviso), para o leitor de tela anunciar quando o texto chega.
 */
function AvisoDaImagem({ aviso, comPorEnviar, aoFechar }: { aviso: AvisoDoItem | null; comPorEnviar: boolean; aoFechar: () => void }) {
  const { porEnviar } = useSincronizacao()
  const [falhou, setFalhou] = useState(false)
  useEffect(() => setFalhou(false), [aviso])
  const desfazer = async () => {
    if (!aviso) return
    try {
      await aviso.desfazer()
      aoFechar()
    } catch {
      setFalhou(true)
    }
  }
  const extra = aviso?.porEnviar && comPorEnviar && porEnviar > 0 ? ` · ${plural(porEnviar, 'alteração por enviar', 'alterações por enviar')}` : ''
  return (
    <div className={`item-aviso-imagem${aviso ? ' item-aviso-imagem-visivel' : ''}`} role="status" aria-label="Aviso">
      {aviso && (
        <>
          <span>{falhou ? 'Não foi possível desfazer; tente de novo.' : `${aviso.texto}${extra}`}</span>
          <button type="button" className="item-aviso-imagem-desfazer" onClick={() => void desfazer()}>
            Desfazer
          </button>
        </>
      )}
    </div>
  )
}

/**
 * O número e, ao lado, os "números nas fontes" (decisões 38 e 39): as referências de todos os itens do objeto e dos outros
 * livros ligados, na ordem das fontes ("TESTE I: 1, 3, Abb. 2"), e o SKC, Nr. de cada objeto SKC ligado ("SKC: 12").
 * Com outro livro no grupo, a linha espera as referências dele (para não mudar de tamanho duas vezes).
 */
function Cabeca({ d, skcLigados, livrosLigados, daCssl = [] }: { d: ItemDetalhe; skcLigados: readonly string[]; livrosLigados: readonly string[]; daCssl?: readonly RegistroCssl[] }) {
  const numeracao = useNumeracao()
  const formas = useFormasEmUso()
  const outros = useCarregar(() => fontesDosObjetos(livrosLigados), livrosLigados.join('|'))
  const esperando = livrosLigados.length > 0 && outros.fase === 'carregando'
  // A figura sozinha (Tarefa 24, decisão 91 a1): o título é o rótulo dela («GGG: 3b», decisão 39), e o rótulo de cima diz
  // «figura do GGG» em vez de repetir o número. Com outros membros ligados, o rótulo de cima continua a lista das fontes.
  const figuras = figurasDe(d.itens)
  const soFigura = figuras.length > 0 && figuras.length === d.itens.length
  const semLigados = skcLigados.length === 0 && livrosLigados.length === 0
  // A figura do livro em capítulos (tela 3 da Nunn): o título é o rótulo como o livro imprime («Nunn Tf. 9,1»), «figura da
  // Nunn» em cima, e o tipo (campo 5) vai à ficha.
  const daNunn = soFigura && figuras.every((f) => f.emCapitulos)
  // A Abbildung (Tarefa 25b da Nunn; decisão 106): o título é o rótulo impresso («Nunn Abb. 5»), «Abbildung da Nunn» em cima e
  // nenhum número de objeto (o id do item nunca aparece).
  const abb = abbildungDe(d)
  if (abb) {
    return (
      <div className="item-cabeca" data-testid="item-cabeca">
        <p className="item-rotulo">
          <span className="item-origem" data-testid="numeros-nas-fontes">
            {linguaDaObra(abb.publicacao) === 'de' ? <span lang="de">Abbildung</span> : 'Figura'} da {nomeDoLivro(abb.publicacao)}
          </span>
        </p>
        <h1>{abb.referencia.rotulo ?? abb.origem}</h1>
      </div>
    )
  }
  const fontes = esperando
    ? ''
    : soFigura && semLigados
      ? daNunn
        ? `figura da ${nomeDoLivro(figuras[0]!.publicacao)}`
        : `figura do ${figuras[0]!.referencia.obra || figuras[0]!.publicacao}`
      : // a peça só da CSSL: o identificador vem uma vez, pelo `CsslNaCabeca` (com o DOI)
        textoDosNumerosNasFontes([...d.itens.filter((i) => i.publicacao !== 'CSSL').map((i) => i.referencia), ...(outros.fase === 'ok' ? outros.dados : [])], skcLigados, numeracao)
  const rotuloDaFigura = soFigura ? textoDosNumerosNasFontes(figuras.map((f) => f.referencia), [], numeracao) : d.numero
  const titulo = daNunn ? rotuloDaFigura : (d.titulo ?? d.descricao ?? d.tipo ?? tipoDaCssl(daCssl) ?? rotuloDaFigura)
  // A peça só da CSSL tem por título só o tipo («Escaraboide»): embaixo, o motivo principal, a cena que a fonte nomeia
  // (28/12/2026) ou a 1ª hipótese iconográfica (auditoria de UI de 04/12/2026, O-6), com o sinal da dúvida (22/12/2026). Sem hipótese iconográfica, nada.
  // também quando a peça da CSSL está num artigo do usuário (SKC 3, 24/12/2026): o artigo não lhe dá outro título
  const soCssl = d.itens.every((i) => i.publicacao === 'CSSL' || i.publicacao === PUBLICACOES_SKC) && daCssl.length > 0
  const motivos = soCssl ? motivosPrincipais(d.hipotesesPorNivel.iconographic.map((h) => candidatoAMotivo(h, formas))) : []
  return (
    <div className="item-cabeca" data-testid="item-cabeca">
      <p className="item-rotulo">
        <span className="item-numero codigo">{d.numero}</span>
        <span className="item-origem" data-testid="numeros-nas-fontes">
          {semQuebraNoNumero(fontes)}
          {!esperando && <CsslNaCabeca registros={daCssl} separador={fontes !== ''} />}
        </span>
      </p>
      <h1>{daNunn ? titulo : <Italico>{titulo}</Italico>}</h1>
      {motivos.length > 0 && (
        <p className="item-motivo" data-testid="item-motivo">
          <Motivos motivos={motivos} />
        </p>
      )}
    </div>
  )
}

/** "2 · 1 do livro; 1 SKC (Museu de Teste)" (PC-ItemAdicionarImagem (b)). */
function textoDasImagens(livro: number, doUsuario: readonly ImagemDoUsuario[]): string {
  const creditos = [...new Set(doUsuario.map((i) => i.credito.trim()).filter(Boolean))]
  const skc = `${doUsuario.length} SKC${creditos.length ? ` (${creditos.join('; ')})` : ''}`
  return `${livro + doUsuario.length} · ${livro ? `${livro} do livro; ` : ''}${skc}`
}

/** De quem é o sítio: as publicações do usuário (KLEIN) nomeiam a peça pelo registro da CSSL, e o achado dela é o da CSSL; sem registro, é delas. */
const fonteDoSitio = (publicacao: string, daCssl: boolean, marcaDe: (sigla: string) => string): string => (publicacao === PUBLICACOES_SKC && daCssl ? 'CSSL' : marcaDe(publicacao))

/**
 * O sítio na ficha (Tarefa 12): o nome de agora (corrigido, ou o do sítio que a pessoa escolheu para o objeto), com "no livro:
 * …" quando ela trocou, a marca "excluído" se o sítio escolhido foi excluído, e o botão que abre "Sítio deste objeto".
 */
function SitioDaFicha({ d, figura = null, daCssl = [] }: { d: ItemDetalhe; figura?: ItemDetalhe['itens'][number] | null; daCssl?: readonly RegistroCssl[] }) {
  const marcaDoLivro = useMarcaDoLivro()
  const vivos = useSitiosVivos()
  const computador = useBreakpoint() === 'computador'
  const location = useLocation()
  // «Escolher o sítio» da Revisão chega com `?corrigir=sitio`: a folha já abre, e o parâmetro sai do endereço (voltar não a reabre).
  const [params, setParams] = useSearchParams()
  const [trocando, setTrocando] = useState(() => params.get('corrigir') === 'sitio')
  useEffect(() => {
    if (params.get('corrigir') === 'sitio')
      setParams(
        (atual) => {
          const p = new URLSearchParams(atual)
          p.delete('corrigir')
          return p
        },
        // o estado do roteador fica (a origem «‹ Revisão», decisão 85): sem ele, setParams navegaria sem estado
        { replace: true, state: location.state },
      )
    // só ao montar
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const gatilho = useRef<HTMLElement | null>(null)
  const s = vivos.doObjetoDoPacote(d.numero, { id: d.sitio?.id ?? null, nome: d.sitio?.nome ?? null })
  return (
    <span className="item-ficha-sitio">
      <span className="item-ficha-sitio-nome">
        {s.id ? (
          <Link className="item-ficha-link" to={`/sitio/${encodeURIComponent(s.id)}`}>
            {s.nome ?? s.id}
          </Link>
        ) : daCssl.some((r) => r.sitio) ? (
          // O objeto sem sítio que a CSSL localiza (decisão 2 do usuário, 29/11): o nome da CSSL, com a marca; só exibição.
          <SitiosDaCssl registros={daCssl} />
        ) : (
          <span>sem sítio</span>
        )}
        {s.marca && <span className="marca-excluido">{s.marca}</span>}
        {s.trocado && <small className="item-ficha-no-livro">no livro: {d.sitio?.nome ?? 'sem sítio'}</small>}
        {/* A fonte do sítio (pedido do usuário, 29/11): o livro do item que deu o sítio; o sítio escolhido pela pessoa, não. */}
        {d.sitio && s.id && !s.trocado && <MarcaDaFonte texto={fonteDoSitio(d.itens.find((i) => i.id === d.sitio!.itemId)?.publicacao ?? d.itens[0]?.publicacao ?? '', daCssl.length > 0, marcaDoLivro)} />}
        {/* a moeda: o livro diz onde foi cunhada, e não onde foi achada (26/12/2026) */}
        {d.sitio?.casaDaMoeda && !s.trocado && <small className="item-ficha-no-livro">casa da moeda</small>}
        {/* O achado «do texto» (decisão 90.1) é do sítio do livro: com o sítio trocado pela pessoa, a marca sai. */}
        {d.sitio && !s.trocado && <MarcaDoTexto sitio={d.sitio} figura={figura} />}
      </span>
      <IconButton
        icon="editarFicha"
        label="Escolher ou trocar o sítio"
        abre="dialog"
        expandido={trocando}
        tipPosition="start"
        onClick={(e) => {
          gatilho.current = e.currentTarget
          setTrocando(true)
        }}
      />
      {trocando && (
        <TrocarSitio
          numero={d.numero}
          doLivro={{ id: d.sitio?.id ?? null, nome: d.sitio?.nome ?? null, origem: d.itens[0]?.origem ?? null }}
          variante={computador ? 'dialogo' : 'folha'}
          aoFechar={() => setTrocando(false)}
          devolverFoco={() => (gatilho.current?.isConnected ? gatilho.current : null)}
        />
      )}
    </span>
  )
}

/**
 * A ficha curta. Na figura sozinha (Tarefa 24, tela 1), só o sítio e o crédito, e as linhas vazias não aparecem: a figura sem
 * sítio (nem do livro nem escolhido pela pessoa) fica sem a linha Sítio, salvo quando a Revisão pede para escolher
 * (`?corrigir=sitio`).
 */
function Ficha({
  d,
  doUsuario = [],
  bibliografia = d.bibliografia,
  daCssl = [],
  inscritas = SEM_INSCRICOES,
  noCorpus = null,
  idioma = 'pt',
  skcLigados = [],
}: {
  d: ItemDetalhe
  doUsuario?: readonly ImagemDoUsuario[]
  bibliografia?: readonly ReferenciaBibliografica[]
  /** Os registros da CSSL do objeto: os dados deles entram na ficha com a marca «CSSL» (auditoria de 29/11/2026, 3.1). */
  daCssl?: readonly RegistroCssl[]
  /** A inscrição que os livros dizem, da peça que o CSSL não tem. */
  inscritas?: readonly InscricaoDoLivro[]
  /** A leitura de Avigad e Sass da peça que a CSSL não tem. */
  noCorpus?: LeituraDoCorpus | null
  idioma?: Idioma
  /** Os objetos SKC ligados à peça (OB-…): os dados deles entram na ficha com a marca «SKC» (24/12/2026). */
  skcLigados?: readonly string[]
}) {
  const marcaDoLivro = useMarcaDoLivro()
  const comCitacoes = useComCitacoes()
  const { doLigado, inscricao, origens } = useDadosDosLigados(skcLigados)
  const vivos = useSitiosVivos()
  const [params] = useSearchParams()
  // guardado ao montar: a linha do sítio tira o `?corrigir=sitio` do endereço logo depois, e a folha dela não pode sumir
  const [pedidoDeSitio] = useState(() => params.get('corrigir') === 'sitio')
  const [maisAberto, setMaisAberto] = useState(false)
  const idDoMais = useId()
  const figuras = figurasDe(d.itens)
  const soFigura = figuras.length > 0 && figuras.length === d.itens.length
  const temSitio = !!vivos.doObjetoDoPacote(d.numero, { id: d.sitio?.id ?? null, nome: d.sitio?.nome ?? null }).id
  const data = textoDaData(d)
  // [rótulo, valor, recolhível]: no celular, Achado e Tipo (textos longos) ficam atrás de «Mais dados da ficha»
  const linhas: [string, ReactNode, boolean][] = []
  // a figura cujo achado deu o sítio (a peça com duas figuras pode ter o lugar tirado da segunda; revisão do branch, M3)
  const figuraDoAchado = (d.sitio && figuras.find((f) => f.id === d.sitio!.itemId)) ?? figuras[0] ?? null
  // O livro em capítulos (telas 2 e 3 da Nunn): o tipo da figura, a data «do capítulo», as medidas com a escala da prancha, e o
  // crédito por último.
  const capitulos = d.itens.length > 0 && d.itens.every((i) => i.emCapitulos)
  const creditos: [string, ReactNode, boolean][] = []
  if (soFigura) {
    for (const f of figuras) {
      const campo = campoDoCredito(d.catalogo, f)
      if (campo) creditos.push([figuras.length > 1 ? `Crédito ${numeroDaFigura(f)}` : 'Crédito', <CreditoDaFigura campo={campo} item={f} bibliografia={bibliografia} />, false])
    }
  }
  // As fontes de cada dado (pedidos do usuário, 29/11): os campos 3–7 do catálogo sobem à ficha, cada valor com a marca do
  // livro no fim («NUNN»), e a CSSL ao lado, na mesma linha, com a marca «CSSL»; o valor igual não se repete. O sítio da CSSL
  // aparece quando o objeto está «sem sítio» (decisão 2). Sem valor nenhum, a linha não aparece.
  const doCatalogo = camposDoCatalogo(d)
  const siglas = new Map(d.itens.map((i) => [i.id, i.publicacao] as const))
  const repetida = (sigla: string) => doCatalogo.filter((c) => siglas.get(c.itemId) === sigla).length > new Set(doCatalogo.filter((c) => siglas.get(c.itemId) === sigla).map((c) => c.categoria)).size
  const marcaDoItem = (itemId: string) => {
    const sigla = siglas.get(itemId) ?? ''
    // dois itens do mesmo livro no objeto: a marca diz qual («IPIAO II: 423»)
    return repetida(sigla) ? (d.itens.find((i) => i.id === itemId)?.origem ?? sigla) : marcaDoLivro(sigla)
  }
  const siglaPrincipal = marcaDoLivro(livroDoDado(d, undefined))
  const siglaDaData = marcaDoLivro(livroDoDado(d, d.datacoes[0]?.itemId))
  const siglaDasMedidas = marcaDoLivro(livroDoDado(d, d.catalogo.find((c) => c.categoria === 6)?.itemId))
  const doCampo = (categoria: number): ValorDoLivro[] =>
    doCatalogo
      .filter((c) => c.categoria === categoria)
      .map((c) => {
        const pt = idioma === 'pt' && c.texto !== null
        const texto = pt ? c.texto! : c.literal
        return {
          chave: c.unidade,
          texto,
          marca: marcaDoItem(c.itemId),
          conteudo: <span lang={pt ? 'pt-BR' : (c.lingua ?? LINGUA_PADRAO)}>{pt && !(categoria === 6 && c.termos.length === 0) ? <TextoComTermos texto={c.texto!} termos={c.termos} links={comCitacoes(c.unidade, c.texto!, [])} portugues /> : pt ? <Italico>{semPonto(texto)}</Italico> : semPonto(texto)}</span>,
          fonte: { texto, termos: pt ? c.termos : [], lang: pt ? 'pt-BR' : (c.lingua ?? LINGUA_PADRAO) },
        }
      })
  const linha = (doLivro: ValorDoLivro[], campo: CampoDaFicha | null): ReactNode | null =>
    doLivro.length === 0 && !(campo && daCssl.some((r) => r[campo])) ? null : <ValorComFontes doLivro={doLivro} registros={daCssl} campo={campo} idioma={idioma} />
  const sitioDaCssl = daCssl.some((r) => r.sitio)
  if (!soFigura || temSitio || pedidoDeSitio || sitioDaCssl) linhas.push(['Sítio', <SitioDaFicha d={d} figura={figuraDoAchado} daCssl={daCssl} />, false])
  // a classe do artefato (04/12/2026): a que vale nos filtros, com a fonte e o lápis que a troca; também na figura sozinha (as
  // figuras do GGG sem tipo são as que mais pedem a classe)
  linhas.push(['Classe', <ClasseDaFicha numero={d.numero} />, false])
  // a moeda: onde foi cunhada (e, depois, o local do achado)
  const achado = linha(doCampo(3), 'contexto')
  const daCunhagem = doCampo(3).some((v) => /\((?:casa da moeda|Münzstätte|mint)\)/.test(v.texto ?? ''))
  if (achado) linhas.push([daCunhagem ? 'Cunhagem' : 'Achado', achado, true])
  // o tipo: o campo 5; na figura do livro em capítulos (sem catálogo), o tipo da figura
  const tipoDaFigura: ValorDoLivro[] = capitulos && soFigura && d.descricao ? [{ chave: 'tipo', texto: d.descricao, marca: siglaPrincipal, conteudo: semPonto(d.descricao) }] : []
  const tipo = linha([...doCampo(5), ...tipoDaFigura], 'objeto')
  if (tipo) linhas.push(['Tipo', tipo, !(capitulos && soFigura)])
  // o material (05/12/2026): o campo 11 do livro e o da CSSL, tirado do objeto
  const material = linha([...doCampo(11), ...doLigado('material')], 'material')
  if (material) linhas.push(['Material', material, true])
  if (!capitulos) linhas.push(...creditos)
  // a data: a do capítulo (a marca diz o livro; a dica, que veio do texto do capítulo) ou o campo 4, senão a das afirmações
  const doCapitulo = capitulos ? dataDoCapitulo(d) : null
  const dataDoLivro: ValorDoLivro[] = doCapitulo
    ? [{ chave: 'capitulo', texto: doCapitulo, marca: siglaDaData, dica: 'do texto do capítulo', testId: 'marca-do-capitulo', conteudo: doCapitulo }]
    : doCampo(4).length > 0
      ? doCampo(4)
      : data
        ? [{ chave: 'data', texto: data, marca: siglaDaData, conteudo: data }]
        : []
  const dataNaFicha = linha([...dataDoLivro, ...doLigado('data')], 'datacao')
  if (dataNaFicha) linhas.push(['Data', dataNaFicha, false])
  // o acervo: o campo 7 («acervo e publicação») sem as citações, que já estão na Bibliografia (pedido do usuário, 29/11); senão
  // o das afirmações, também sem elas
  const citacoesDoItem = (itemId: string | null) => d.bibliografia.filter((r) => r.categoria === 7 && (itemId === null || r.itemId === itemId)).map((r) => r.bruto)
  const doAcervo: ValorDoLivro[] = doCatalogo
    .filter((c) => c.categoria === 7)
    .flatMap((c) => {
      const pt = idioma === 'pt' && c.texto !== null
      const bruto = pt ? c.texto! : c.literal
      const sem = acervoSemCitacoes(bruto, citacoesDoItem(c.itemId))
      if (!sem) return []
      const termos = pt && sem.prefixo ? c.termos.filter((t) => t.fim <= sem.texto.length) : []
      return [
        {
          chave: c.unidade,
          texto: sem.texto,
          marca: marcaDoItem(c.itemId),
          conteudo: <span lang={pt ? 'pt-BR' : (c.lingua ?? LINGUA_PADRAO)}>{termos.length ? <TextoComTermos texto={sem.texto} termos={termos} portugues /> : semPonto(sem.texto)}</span>,
          fonte: { texto: sem.texto, termos, lang: pt ? 'pt-BR' : (c.lingua ?? LINGUA_PADRAO) },
        },
      ]
    })
  const acervoDasAfirmacoes = d.acervo ? acervoSemCitacoes(d.acervo, citacoesDoItem(null)) : null
  const acervoDoLivro: ValorDoLivro[] = doCatalogo.some((c) => c.categoria === 7)
    ? doAcervo
    : acervoDasAfirmacoes
      ? [{ chave: 'acervo', texto: acervoDasAfirmacoes.texto, marca: siglaPrincipal, conteudo: semPonto(acervoDasAfirmacoes.texto) }]
      : []
  const acervo = linha([...acervoDoLivro, ...doLigado('acervo')], 'acervo')
  if (acervo) linhas.push(['Acervo', acervo, false])
  // as medidas: no livro em capítulos, com a escala da prancha; senão o campo 6, ou as das afirmações
  const dosLivros = capitulos ? medidasDosLivros(doCatalogo, idioma === 'pt') : []
  const medidas: ValorDoLivro[] =
    dosLivros.length > 1
      ? dosLivros.map(({ campo, texto, original }) => ({
          chave: campo.unidade,
          texto,
          marca: marcaDoItem(campo.itemId),
          medida: true,
          conteudo: <MedidasDoCapitulo texto={original} emCentimetros={d.itens.some((i) => i.id === campo.itemId && i.tipo === 'catalog')} />,
        }))
      : capitulos && d.medidas?.texto
      ? [{ chave: 'medidas', texto: null, marca: siglaDasMedidas, conteudo: <MedidasDoCapitulo texto={(idioma === 'pt' ? d.medidas.portugues : null) ?? d.medidas.texto} emCentimetros={d.itens.some((i) => i.tipo === 'catalog')} /> }]
      : doCampo(6).length > 0
        ? doCampo(6).map((v) => ({ ...v, medida: true }))
        : d.medidas?.texto
          ? [{ chave: 'medidas', texto: null, marca: siglaDasMedidas, conteudo: semPonto(d.medidas.texto) }]
          : []
  const medidasNaFicha = linha([...medidas, ...doLigado('medidas')], null)
  if (medidasNaFicha) linhas.push(['Medidas', medidasNaFicha, false])
  // o peso e o estado de conservação (05/12/2026): os campos 9 e 10 do livro e os da CSSL, tirados do objeto
  const peso = linha(doCampo(9), 'peso')
  if (peso) linhas.push(['Peso', peso, false])
  // os exemplares de um tipo de moeda, um por linha, e as outras bulas do mesmo selo (26/12/2026)
  const exemplares = linha(doCampo(12), null)
  if (exemplares) linhas.push(['Exemplares', exemplares, false])
  const conservacao = linha(doCampo(10), 'conservacao')
  if (conservacao) linhas.push(['Estado de conservação', conservacao, false])
  // a inscrição e os nomes pessoais dela (camada dos nomes), sempre à vista
  const dosNomes = linhasDosNomes(daCssl)
  linhas.push(...(dosNomes.length > 0 ? dosNomes : inscricao.length > 0 ? inscricao : linhasDasInscricoes(inscritas, noCorpus)).map(([r, v]): [string, ReactNode, boolean] => [r, v, false]))
  linhas.push(...origens.map((o): [string, ReactNode, boolean] => ['Origem', o, false]))
  if (capitulos) linhas.push(...creditos)
  if (doUsuario.length > 0) linhas.push(['Imagens', textoDasImagens(d.imagens.length, doUsuario), false])
  if (linhas.length === 0) return null
  // Sempre à vista: Sítio, Data e Medidas; o resto começa fechado em «Mais dados da ficha», no celular e no computador
  // (pedido do usuário, 29/11).
  const aVistaSempre = (rotulo: string) => SEMPRE_A_VISTA.has(rotulo) || ROTULOS_DOS_NOMES.has(rotulo)
  const atras = linhas.filter(([rotulo]) => !aVistaSempre(rotulo))
  const aVista = linhas.filter(([rotulo]) => aVistaSempre(rotulo))
  const desenhar = (ls: typeof linhas) =>
    ls.map(([rotulo, valor], k) => (
      <div key={`${rotulo}-${k}`}>
        <dt>{rotulo}</dt>
        {/* um dado que no livro é um texto (a «Época» e a «Classe morfológica» de Muller, até 9.000 caracteres) começa em seis linhas */}
        <dd className={rotulo === 'Exemplares' ? 'item-ficha-exemplares' : undefined}>{RECOLHE_O_LONGO.has(rotulo) ? <LerTudo altura={ALTURA_DO_DADO}>{valor}</LerTudo> : valor}</dd>
      </div>
    ))
  return (
    <>
      {aVista.length > 0 && (
        <dl className="item-ficha" role="group" aria-label="Ficha">
          {desenhar(aVista)}
        </dl>
      )}
      {atras.length > 0 && (
        <>
          <p className="ficha-mais">
            {/* uma linha fina com a seta à direita, como a dos acordeões (04/12/2026; a seta, 22/12/2026); o nome acessível
                e a dica dizem o que ele abre */}
            <button
              type="button"
              className="ficha-mais-botao tip-start"
              aria-expanded={maisAberto}
              aria-controls={idDoMais}
              aria-label={maisAberto ? 'Menos dados da ficha' : `Mais dados da ficha (${atras.length})`}
              data-tip={maisAberto ? 'Menos dados da ficha' : `Mais dados da ficha (${atras.length})`}
              onClick={() => setMaisAberto((a) => !a)}
            >
              <Icon name={maisAberto ? 'recolher' : 'expandir'} size={18} />
            </button>
          </p>
          <dl className="item-ficha ficha-mais-lista" id={idDoMais} role="group" aria-label="Mais dados" hidden={!maisAberto}>
            {desenhar(atras)}
          </dl>
        </>
      )}
    </>
  )
}

/** As medidas do livro em capítulos (telas 2 e 3 da Nunn): a tradução delas, se houver, e a escala da prancha em cinza. */
function MedidasDoCapitulo({ texto, emCentimetros }: { texto: string; emCentimetros: boolean }) {
  const { medida, escala } = medidasDoCapitulo(texto, emCentimetros)
  return (
    <>
      {medida}
      {escala && (
        <>
          {' '}
          <span className="medida-escala">{escala}</span>
        </>
      )}
    </>
  )
}

function NavDePosicao({ posicao, estado }: { posicao: Posicao; estado: unknown }) {
  const nome = posicao.colecao ? 'Posição na coleção' : posicao.tipo === 'lista' ? 'Posição na busca' : posicao.subcolecao ? 'Posição na subcoleção' : 'Posição no grupo'
  return (
    <nav aria-label={nome} className="item-posicao">
      <span className="item-posicao-origem">
        <Link to={posicao.caminho} className="item-posicao-rotulo">
          {posicao.rotulo}
        </Link>
        {posicao.texto && (
          <>
            <span aria-hidden="true"> · </span>
            <span className="item-posicao-n codigo">{posicao.texto}</span>
          </>
        )}
      </span>
      <span className="item-posicao-setas">
        <LinkIcone icon="anterior" destino={posicao.anterior} rotulo="Anterior" atalho="ArrowLeft" dica="←" estado={posicao.anteriorEstado ?? estado} inicio />
        <LinkIcone icon="proximo" destino={posicao.proximo} rotulo="Próximo" atalho="ArrowRight" dica="→" estado={posicao.proximoEstado ?? estado} />
      </span>
    </nav>
  )
}

/** Um ícone que é link do roteador (leva o estado do contexto adiante). Sem destino, fica apagado. */
function LinkIcone({
  icon,
  destino,
  rotulo,
  atalho,
  dica,
  estado,
  inicio = false,
}: {
  icon: IconName
  destino: string | null
  rotulo: string
  atalho: string
  dica: string
  /** O estado do contexto (grupo ou lista), com a origem leve se houver. */
  estado: unknown
  inicio?: boolean
}) {
  if (!destino) {
    return (
      <span className="icon-button item-posicao-apagado" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
    )
  }
  return (
    <Link
      className={`icon-button${inicio ? ' tip-start' : ''}`}
      to={`/item/${encodeURIComponent(destino)}`}
      replace
      state={estado}
      aria-label={`${rotulo}: ${destino}`}
      aria-keyshortcuts={atalho}
      data-tip={`${rotulo} (${dica})`}
    >
      <Icon name={icon} size={20} />
    </Link>
  )
}
