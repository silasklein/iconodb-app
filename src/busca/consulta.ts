/**
 * A busca. `montarConsulta` transforma o que o usuário digitou numa consulta FTS5 segura;
 * `buscar` a roda no índice (`busca.fts` / `busca.doc`, o busca.sqlite anexado ao banco),
 * agrupa o que achou por objeto, aplica o escopo e os filtros e devolve os objetos, o
 * verbete em destaque, as contagens por escopo e as facetas.
 *
 * Este e o `consultas.ts` são os únicos lugares com SQL; as telas só chamam funções.
 */
import { ESQUEMA_DA_CSSL } from '../banco/arquivos'
import { normalizarLingua } from '../banco/linguas'
import { aoReabrir, consultarUsuario, executar, geracaoDoBanco, publicacoesAbertas, type PublicacaoAberta } from '../banco/cliente'
import { mesclasDoGlossario } from '../glossario/mesclas'
import { formasDoPacote, nomeVivo } from '../glossario/formasDoPacote'
import { formaDoTipoEmPortugues, type Formas, formasDoObjeto, ordemDoTipo } from '../banco/formas'
import { formasDosObjetos } from '../banco/consultas/formas'
import { CLASSES, classeDoTipoEmPortugues, classeValida, rotuloDaClasse, type Classe } from '../banco/classes'
import { tesauroDoUsuario } from '../glossario/tesauroDoUsuario'
import { abaixoNaHierarquia, classesDosObjetos, esquemasComTipo, SQL_PECAS_DO_TIPO, type Extras, extrasDosObjetos, type ExtrasDoObjeto, itensDosNomes, todosOsNumeros, objetosDosTermos, temElementosNosFragmentos, temNomesNoPacote, livrosEmCapitulos, obrasDoPacote, resumosDosItens, tabelaDosObjetos, temHipotesesDaCssl, temNivelAutomatico, temTabelaDaCssl, trilhasDosParagrafos, verbete, type Modalidade, type Nivel, type ObjetoResumo, type Verbete } from '../banco/consultas'
import type { Tipo } from '../usuario/eventos'
import { estadoAtual, type Estado } from '../usuario/estado'
import { comAsClassesDaCamada, type ClassesDaCamada } from '../item/classe'
import type { Registro } from '../usuario/fusao'
import { garantirIndiceDoUsuario, numeroDeObjeto, SIGLA_SKC } from '../usuario/indice'
import { chaveDaFonte, lerReferenciaDigitada } from '../banco/referencias'
import { caminhoDoParagrafo, numeroDoParagrafo, rotuloDoParagrafo } from '../banco/paragrafos'
import { haObraDeLeitura, rotaDoTrecho, trechosNaLeitura } from '../banco/leitura'
import type { TipoDeTexto } from '../leitura/ordem'
import { rotuloDoLivro, siglaEscrita } from '../leitura/rotulos'
import { nomeDoLivroBiblico, ordemDoLivroBiblico } from '../banco/passagensBiblicas'
import { indiceDeNotas } from '../notas/indiceDeNotas'
import { numeracaoDe, numeroDoObjeto, objetosComNumero } from '../objetos-skc/atual'
import { garantirOsDonosDosTrechos } from '../hipoteses/garantirDonos'
import { lerAncora, objetoDaHipotese } from '../hipoteses/modelo'
import { nivelDaHipoteseDoLivro, type NiveisDaCamada } from '../hipoteses/niveis'
import { lerFicha, textoDaOrigem, tipoCurtoDe } from '../objetos-skc/modelo'
import { lerNomes, linguaDaInscricao, linguasDoFiltro, nomeDaLingua } from '../objetos-skc/inscricao'
import { edicoesDosVerbetes, formasEmUso } from '../glossario/doUsuario'
import { eVerbeteSkc, formasDeOutrasLinguas, situacaoDoVerbete, type EdicaoDoVerbete, type StatusDoVerbete } from '../glossario/modelo'
import { numerosNoTexto, PERIODOS as CODIGOS_DE_PERIODO } from '../objetos-skc/numeracao'
import { nomeComMarcaDoSitio, nomeDeAgoraDoSitio, nomesQueAchamODestino, sitioDoObjetoDoPacote } from '../sitios/doUsuario'
import type { Resolucao } from '../sitios/resolucao'
import { destinosDosSitios, pacoteDeSitiosOuVazio, resolucaoDeSitios } from '../sitios/useResolucao'
import { eSitioSkc } from '../sitios/modelo'
import { destinoDe, redirecionamentosOuNenhum, type Redirecionamentos } from '../pacote/redirecionamentos'
import { sitiosDoPacote, type SitiosDoPacote } from '../sitios/pacote'
import { lugaresDosSitios, type Lugar } from '../sitios/lugares'
import { CHAVE_FORA, CHAVE_SEM_COORDENADA, eRegiao, nomeDaRegiao } from '../sitios/regioes'
import { nomeDoGrupo, ordemDaParte, paiDoValor } from './arvores'
import type { Trecho } from './destaque'
import { CHAVES_DE_FACETA, CHAVES_DE_FILTRO, lerAnos, nosAnos, ROTULO_DA_CHAVE, type ChaveDeFaceta, type ChaveDeFiltro, type Filtros } from './filtros'
import { fold, tabelaDoPacote, textoIndexado, type FoldTabela } from './fold'
import { motivosDeAgora } from './motivos'
import { recorteDoTrecho } from './recorte'

// ---------------------------------------------------------------------------
// Tipos
// ---------------------------------------------------------------------------

export const ESCOPOS = ['tudo', 'texto', 'termo', 'local', 'bibliografia', 'colecao'] as const
/**
 * O que cada escopo procura. Os do pacote (índice `busca`) e os do usuário (índice em memória, src/usuario/indice.ts,
 * com a marca SKC) valem juntos:
 * - tudo: o texto dos itens (campo 5, sítio, catálogo e trechos) e todos os outros escopos; do usuário, tudo o que
 *   ele escreveu (notas, objetos SKC com número, ficha e leitura, coleções, sítios, hipóteses);
 * - texto (Tarefa 26, decisão 91 a6): só os §§ do livro em parágrafos (`paragrafos`), sem objetos; a contagem da aba é a dos §§;
 * - termo: verbetes do glossário que casam, e os objetos com hipótese nesse termo ou achados no sítio de mesmo nome;
 *   do usuário, as hipóteses SKC (termos e justificativa) e as notas sobre verbetes;
 * - local: sítios cujo nome casa, e os objetos achados neles; do usuário, os sítios SKC (nome e variantes), os
 *   objetos SKC achados neles e as notas sobre sítios;
 * - bibliografia: obras que casam (referência Chicago), e os objetos que as citam; do usuário, as notas sobre obras;
 * - colecao (R3 encerrada na 2B): grupos da obra (`author_group`) cujo título casa, e os objetos do grupo; do
 *   usuário, as coleções SKC cujo nome casa (a coleção e os objetos dela) e as notas sobre grupos.
 *
 * Os acertos do usuário contam para o objeto a que pertencem (uma nota num objeto, a leitura ou a hipótese dele); o
 * que não é de nenhum objeto (nota sobre verbete, coleção, sítio, hipótese solta, rascunho) vem em `usuario`.
 */
export type Escopo = (typeof ESCOPOS)[number]

export const ROTULO_DO_ESCOPO: Record<Escopo, string> = {
  tudo: 'Tudo',
  texto: 'Texto',
  termo: 'Termo',
  local: 'Local',
  bibliografia: 'Bibliografia',
  colecao: 'Coleção',
}

export { CHAVES_DE_FILTRO, ROTULO_DA_CHAVE, type ChaveDeFaceta, type ChaveDeFiltro, type Filtros } from './filtros'

/** Valor de filtro para "não tem" (sem sítio, sem tipo). */
export const SEM_VALOR = '~sem'

export interface OpcaoDeFaceta {
  valor: string
  rotulo: string
  /** Objetos do escopo com este valor, contados com os demais filtros aplicados. */
  n: number
  ativa: boolean
  /** O valor de cima, na lista com níveis (a região do sítio, «Selo» do selo de estampar). */
  pai?: string
  /** O nome na lista, debaixo do de cima («Tipo II»); `rotulo` diz-se sozinho («Escaraboide, tipo II»). */
  curto?: string
}

export interface Faceta {
  chave: ChaveDeFaceta
  rotulo: string
  opcoes: OpcaoDeFaceta[]
}

/** Um sítio do resultado, com os objetos dele. */
export interface LugarDoResultado extends Lugar {
  id: string
  nome: string
  numeros: string[]
}

/** Um acerto da camada do usuário que não pertence a um objeto: aparece num grupo à parte, com a marca SKC. */
export interface AcertoDoUsuario {
  tipo: Tipo
  /** O id do registro (NT-…, CO-…, SI-…, HY-…, OB-…). */
  ref: string
  rotulo: string
  skc: true
  /** O objeto a que o acerto se refere, quando não é resolvido (objeto excluído ou inexistente); senão, null. */
  objeto: string | null
}

/**
 * Um § do livro em parágrafos achado pela busca (decisão 91, a6: o bloco «Nos §§» e a aba «Texto», Tarefa 26): o texto
 * corrido, as notas ou a tradução inglesa dele casam. Um § não é objeto: não entra em `objetos`, nas contagens nem nas facetas.
 *
 * Na mesma lista, a página de introdução de uma obra de catálogo (plano «O IPIAO lido no formato do §», Tarefa 5): o trecho
 * `<vol>.S.<p>` que casou, um achado por passo da leitura, com o rótulo «TESTE I, p. 10» e a rota da leitura rolada até ele.
 */
export interface ParagrafoAchado {
  /**
   * 'pagina': a página de introdução da obra de catálogo. O § do livro em parágrafos não leva o campo (é o achado de sempre,
   * igual ao de antes da leitura): vale 'paragrafo'.
   */
  tipo?: 'paragrafo' | 'pagina'
  /** Na página: o tipo do passo («Introdução do grupo»…), a etiqueta da linha; no livro em capítulos, também a nota e a entrada. */
  rotuloDoTipo?: TipoDeTexto | 'entrada' | 'nota'
  /** A publicação da página do §: o livro; um trecho da tradução (o GGIG, `publication.translation_of`) abre o § do original. */
  sigla: string
  /** O número do §; na página, a página impressa. */
  numero: number
  /** «GGG § 29»; na página, «TESTE I, p. 10». */
  rotulo: string
  /** A rota da página do § (`/paragrafo/:sigla/:numero`); na página, a da leitura (`/ler/:sigla/trecho/:id`, o 1º que casou). */
  caminho: string
  /** Os trechos que casaram (texto, notas e inglês), na ordem do índice. */
  trechos: string[]
  /** As publicações cujo texto casou («GGG», «GGIG»), na ordem do índice. */
  publicacoes: string[]
  /**
   * O trecho que a tela mostra (Tarefa 26): o primeiro que casou, na língua em que casou (o português, senão o original, ou o
   * inglês da tradução); `nota` é o número da nota quando é uma nota.
   */
  /** `lingua`: 'pt-BR', ou a do original (`passage.language` normalizada: 'de', 'en', 'fr'…; src/banco/linguas.ts). */
  trecho: { id: string; nota: number | null; texto: string; lingua: string; recorte: Trecho[] }
  /** O caminho do § em português, sem o livro («I. …», «1. …»). */
  trilha: string[]
}

export interface OpcoesDaBusca {
  escopo: Escopo
  filtros: Filtros
  /** Quantos objetos devolver em `objetos` (o total e `numeros` não se limitam). Padrão: 120. */
  limite?: number
  /** A tabela de dobra; sem ela, a do pacote aberto (nucleo/fold.json). */
  tabela?: FoldTabela
  /** Sem palavra escrita, filtra todos os objetos (a busca avançada, 26/12/2026) em vez de devolver o resultado vazio. */
  semPalavra?: boolean
}

export interface ResultadoDaBusca {
  /** Não havia o que buscar (nada além de espaços, aspas, `*`…, ou curto demais): a tela mostra o estado vazio. */
  vazia: boolean
  /** A consulta tem letras mas menos de MINIMO_DE_CARACTERES: a tela pede mais letras. */
  curta: boolean
  verbeteDestaque?: Verbete
  /**
   * Dos objetos da aba «Termo» (com os filtros), quantos são do verbete em destaque (B-1, 04/12/2026): o cartão diz «N pelo
   * verbete · M pelos termos ligados», e a soma é a aba. Ausente sem destaque.
   */
  termoPeloDestaque?: number
  /**
   * Dos objetos da aba «Termo» (com os filtros), quantos só vêm dos termos mais específicos (busca hierárquica, 18/12/2026): o
   * cartão diz «N pelo verbete · M pelos termos ligados · K pelos termos mais específicos». Ausente sem destaque.
   */
  termoPelosEspecificos?: number
  /** Outros verbetes que casam ("ver também"), sem o destaque. */
  verbetesRelacionados: { id: string; rotulo: string }[]
  /**
   * Os termos abaixo dos verbetes achados na hierarquia do glossário que não casam com a consulta (busca hierárquica,
   * 18/12/2026): «Mais específicos». Do que traz mais objetos ao que traz menos.
   */
  termosMaisEspecificos?: { id: string; rotulo: string; objetos: number }[]
  /** Os primeiros `limite` objetos do escopo, já filtrados, por número. */
  objetos: ObjetoResumo[]
  /** Os números de todos os objetos do escopo, filtrados, na mesma ordem (para vizinhos(), "lista"). */
  numeros: string[]
  /** Nada do que foi escrito dá para procurar (ou nada foi escrito): só os filtros valeram, sobre todos os objetos. */
  semPalavra?: boolean
  /** Quantos objetos o escopo tem com os filtros. */
  total: number
  /** Os objetos em que se contam os motivos a escolher: os do resultado, ou, com «Qualquer um», os que cumprem os outros filtros. */
  paraMotivos?: ReadonlySet<string>
  /** Os motivos pedidos e os excluídos, com o nome de agora. */
  motivos?: Readonly<Record<string, string>>
  /** Quantos teria sem os filtros. */
  totalSemFiltros: number
  /** Os objetos do resultado por sítio, para o mapa; os sem sítio ficam de fora. */
  lugares?: readonly LugarDoResultado[]
  /** Objetos de cada escopo, com os filtros (as abas). */
  contagens: Record<Escopo, number>
  facetas: Faceta[]
  /**
   * Acertos do usuário (SKC) do escopo escolhido que não são de um objeto, por rótulo. Filtros de objeto (período,
   * tipo, sítio…) os escondem, porque eles não têm esses valores; só "Publicação: SKC" os mantém.
   */
  usuario: AcertoDoUsuario[]
  /** Quantos `usuario` cada escopo teria (com os filtros), ao lado de `contagens`. */
  contagensDoUsuario: Record<Escopo, number>
  /**
   * Os §§ achados (`ParagrafoAchado`), na ordem das publicações e dos §§: só no «Tudo»; um filtro de objeto (período, sítio…)
   * os esconde, e o de publicação os deixa quando é a do § ou a de um texto que casou.
   */
  paragrafos: ParagrafoAchado[]
  /**
   * Quantos dos achados da aba «Texto» são páginas de introdução (Tarefa 5 da leitura), em toda aba: com alguma, a tela diz
   * «No texto» e «N trechos» no lugar de «Nos §§» e «N §§». Sem o campo, nenhuma.
   */
  paginasNoTexto?: number
  /**
   * Há obra de leitura aberta no pacote (fix final, m4): a aba «Texto» também busca as introduções do catálogo, e a tela vazia
   * diz «Nada encontrado no texto». Sem o campo (ou false), só o livro em parágrafos: «Nada encontrado nos §§».
   */
  comLeitura?: boolean
}

const LIMITE_PADRAO = 120
/** Menos letras e números (já dobrados) que isto casariam com quase tudo: nem se busca. */
export const MINIMO_DE_CARACTERES = 2

// ---------------------------------------------------------------------------
// Montar a consulta
// ---------------------------------------------------------------------------

/** As palavras da consulta: dobradas, só letras e números. */
export function palavrasDaConsulta(digitado: string, tabela: FoldTabela): string[] {
  return fold(digitado, tabela)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p !== '')
}

/**
 * A consulta FTS5 para o que foi digitado: cada palavra dobrada, entre aspas (então nada
 * digitado vira sintaxe do FTS5), com `*` (prefixo) na última. `null` se não sobra nada.
 * A forma colada não entra aqui (só no texto indexado): "marduks" acha o que "marduk's" acha
 * porque o índice guarda "marduk s marduks".
 */
export function montarConsulta(digitado: string, tabela: FoldTabela): string | null {
  const palavras = palavrasDaConsulta(digitado, tabela)
  if (palavras.length === 0) return null
  return palavras.map((p, i) => `"${p.replaceAll('"', '""')}"${i === palavras.length - 1 ? '*' : ''}`).join(' ')
}

/** O texto (dobrado, com a forma colada) tem todas as palavras, a última como prefixo? É o que o FTS5 faz. */
export function casa(palavras: readonly string[], texto: string, tabela: FoldTabela): boolean {
  const doTexto = textoIndexado(texto, tabela)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((p) => p !== '')
  const ultima = palavras.length - 1
  return palavras.every((p, i) => doTexto.some((t) => (i === ultima ? t.startsWith(p) : t === p)))
}

// ---------------------------------------------------------------------------
// SQL
// ---------------------------------------------------------------------------

type L = Record<string, unknown>
const s = (v: unknown): string | null => (typeof v === 'string' ? v : v == null ? null : String(v))
const n = (v: unknown): number | null => (typeof v === 'number' ? v : typeof v === 'bigint' ? Number(v) : null)
const EM_IDS = '(SELECT value FROM json_each($ids))'
const lista = (itens: readonly (string | number)[]) => JSON.stringify(itens)

async function porPublicacao(pubs: readonly PublicacaoAberta[], montar: (esq: string, sigla: string) => string, parametros: Record<string, string>): Promise<L[]> {
  if (pubs.length === 0) return []
  return executar<L>(pubs.map((p) => montar(p.esquema, p.sigla)).join('\nUNION ALL\n'), parametros)
}

/** O objeto de cada item (o próprio id do item se ele ainda não tem número). */
async function numerosDosItens(itens: readonly string[]): Promise<string[]> {
  if (itens.length === 0) return []
  const linhas = await executar<L>(`SELECT item_id, object_id FROM main.object_member WHERE item_id IN ${EM_IDS}`, { $ids: lista(itens) })
  const mapa = new Map(linhas.map((l) => [s(l.item_id)!, s(l.object_id)!]))
  // a peça só da CSSL (`CSSL-<uuid>`): o número da ligação
  const daCssl = itens.filter((i) => i.startsWith('CSSL-') && !mapa.has(i))
  if (daCssl.length > 0 && (await tabelaDosObjetos()) !== 'main.object') {
    const ls = await executar<L>(`SELECT item_id, objeto FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id IN ${EM_IDS} AND objeto IS NOT NULL`, {
      $ids: lista(daCssl),
    })
    for (const l of ls) mapa.set(s(l.item_id)!, s(l.objeto)!)
  }
  return itens.map((i) => mapa.get(i) ?? i)
}

/** Os itens de cada objeto (um número que não é de objeto é um item solto). */
async function itensDosNumeros(numeros: readonly string[]): Promise<Map<string, string[]>> {
  const mapa = new Map<string, string[]>()
  if (numeros.length === 0) return mapa
  const linhas = await executar<L>(
    `SELECT object_id, item_id FROM main.object_member WHERE object_id IN ${EM_IDS} ORDER BY object_id, item_id`,
    { $ids: lista(numeros) },
  )
  for (const l of linhas) {
    const o = s(l.object_id)!
    mapa.set(o, [...(mapa.get(o) ?? []), s(l.item_id)!])
  }
  // as peças só da CSSL: o item `CSSL-<uuid>` da ligação
  const faltam = numeros.filter((nr) => !mapa.has(nr))
  if (faltam.length > 0 && (await tabelaDosObjetos()) !== 'main.object') {
    const daCssl = await executar<L>(
      `SELECT objeto, item_id FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao WHERE item_id LIKE 'CSSL-%' AND objeto IN ${EM_IDS}`,
      { $ids: lista(faltam) },
    )
    for (const l of daCssl) mapa.set(s(l.objeto)!, [s(l.item_id)!])
  }
  for (const nr of numeros) if (!mapa.has(nr)) mapa.set(nr, [nr])
  return mapa
}

/** O item de uma hipótese: o próprio alvo, ou o item do elemento que ela anota. */
const ITEM_DA_HIPOTESE = `CASE WHEN h.target_type = 'item' THEN h.target_id WHEN h.target_type = 'element' AND e.target_type = 'item' THEN e.target_id END`
const JUNTA_ELEMENTO = (esq: string) => `LEFT JOIN ${esq}.element e ON h.target_type = 'element' AND e.id = h.target_id`

/** O id, só de uma hipótese cujo nível a pessoa reviu (`$revistas`); null nas outras. */
const SO_AS_REVISTAS = (id: string) => `CASE WHEN ${id} IN (SELECT value FROM json_each($revistas)) THEN ${id} END`

interface Documento {
  tipo: string
  ref: string
  objeto: string | null
  rotulo: string
}

async function documentos(consulta: string): Promise<Documento[]> {
  const linhas = await executar<L>(
    `SELECT d.tipo, d.ref, d.objeto, d.rotulo FROM busca.fts AS f JOIN busca.doc AS d ON d.rowid = f.rowid WHERE f.fts MATCH $q ORDER BY d.rowid`,
    { $q: consulta },
  )
  return linhas.map((l) => ({ tipo: s(l.tipo)!, ref: s(l.ref)!, objeto: s(l.objeto), rotulo: s(l.rotulo) ?? '' }))
}

const unicos = <T>(itens: Iterable<T>): T[] => [...new Set(itens)]

/** Itens com hipótese num dos termos, ou achados num sítio cujo nome é um deles. */
async function itensDosTermos(pubs: readonly PublicacaoAberta[], glIds: readonly string[]): Promise<string[]> {
  if (glIds.length === 0) return []
  const comTipo = await esquemasComTipo()
  const linhas = await porPublicacao(
    pubs,
    (esq) => `
      SELECT DISTINCT item_id FROM (
        SELECT ${ITEM_DA_HIPOTESE} AS item_id FROM ${esq}.hypothesis_term ht
          JOIN ${esq}.hypothesis h ON h.id = ht.hypothesis_id ${JUNTA_ELEMENTO(esq)}
          WHERE ht.glossary_id IN ${EM_IDS}${comTipo.has(esq) ? ` UNION SELECT pecas.item_id FROM (${SQL_PECAS_DO_TIPO(esq)}) pecas JOIN ${esq}.hypothesis_term ht ON ht.hypothesis_id = pecas.hypothesis_id WHERE ht.glossary_id IN ${EM_IDS}` : ''}
        UNION
        SELECT a.subject_id FROM ${esq}.assertion a JOIN ${esq}.site st ON st.id = a.site_id
          WHERE a.subject_type = 'item' AND a.field = 'findspot' AND st.name_entry_id IN ${EM_IDS}
      ) WHERE item_id IS NOT NULL`,
    { $ids: lista(glIds) },
  )
  // as hipóteses da CSSL (segunda passada da CSSL): o item do registro pela ligação
  const daCssl = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id FROM ${ESQUEMA_DA_CSSL}.hypothesis_term ht
           JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.id = ht.hypothesis_id
           JOIN ${ESQUEMA_DA_CSSL}.cssl_ligacao l ON l.uuid = h.uuid WHERE ht.glossary_id IN ${EM_IDS}`,
        { $ids: lista(glIds) },
      )
    : []
  // os nomes pessoais das inscrições da CSSL (camada dos nomes): o nome, o elemento («-yhw») e a divindade («JHWH»)
  const dosNomes = await itensDosNomes(glIds)
  return [...[...linhas, ...daCssl].flatMap((l) => (s(l.item_id) ? [s(l.item_id)!] : [])), ...dosNomes]
}

async function itensDasObras(pubs: readonly PublicacaoAberta[], bibIds: readonly string[]): Promise<string[]> {
  if (bibIds.length === 0) return []
  const linhas = await porPublicacao(
    pubs,
    (esq) => `SELECT DISTINCT item_id FROM ${esq}.bib_ref WHERE bib_entry_id IN ${EM_IDS} AND item_id IS NOT NULL`,
    { $ids: lista(bibIds) },
  )
  return linhas.map((l) => s(l.item_id)!)
}

/**
 * Parte 2C, bloco 2: o que a busca sabe dos sítios mesclados: a resolução, os destinos (os `SI-…` publicados e os absorvidos →
 * o destino) e os nomes a mais que acham cada destino (as grafias da pessoa, os nomes dos absorvidos, as grafias dos livros).
 */
interface SitiosDaBusca {
  resolucao: Resolucao
  destinos: Redirecionamentos
  nomesAMais: (id: string) => readonly string[]
}

/** O sítio e os absorvidos nele (um sítio mesclado é um só com o destino). */
const doGrupo = (b: SitiosDaBusca | null, id: string): string[] => (b ? [b.resolucao.destino(id), ...b.resolucao.absorvidos(id)] : [id])

/** `<SIGLA>-<n>` desta publicação → n; os outros ids, nada. */
const numerosDaPublicacao = (pub: PublicacaoAberta, ids: Iterable<string>): number[] =>
  [...ids].flatMap((id) => {
    const partes = /^(.+)-(\d+)$/.exec(id)
    return partes && partes[1] === pub.sigla ? [Number(partes[2])] : []
  })

/**
 * Itens achados num sítio cujo nome (impresso ou do glossário) casa com a consulta. Com `sitios` (Parte 2C, bloco 2): também o
 * destino achado pelos nomes a mais (o de um absorvido, uma grafia da pessoa ou de um livro), e um sítio achado vale pelo
 * destino dele, com os itens do destino e de todos os absorvidos.
 */
async function itensDosSitios(pubs: readonly PublicacaoAberta[], palavras: readonly string[], tabela: FoldTabela, sitios: SitiosDaBusca | null = null): Promise<string[]> {
  const achados = new Set<string>()
  for (const pub of pubs) {
    const linhas = await executar<L>(
      `SELECT st.id, st.literal_name, g.pt, g.pt_text, g.de, g.variants
       FROM ${pub.esquema}.site st LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id`,
    )
    for (const l of linhas) {
      const id = `${pub.sigla}-${n(l.id)}`
      if (casa(palavras, [l.literal_name, l.pt, l.pt_text, l.de, l.variants].map(s).filter(Boolean).join(' '), tabela)) achados.add(id)
    }
  }
  if (sitios) {
    for (const k of sitios.resolucao.sitios) {
      const mais = sitios.nomesAMais(k)
      if (mais.length > 0 && casa(palavras, mais.join(' '), tabela)) achados.add(k)
    }
  }
  const ids = new Set([...achados].flatMap((id) => doGrupo(sitios, id)))
  const itens: string[] = []
  for (const pub of pubs) {
    const numeros = numerosDaPublicacao(pub, ids)
    if (numeros.length === 0) continue
    const doPub = await executar<L>(
      `SELECT DISTINCT subject_id FROM ${pub.esquema}.assertion
       WHERE subject_type = 'item' AND field = 'findspot' AND site_id IN (SELECT value FROM json_each($ids))`,
      { $ids: lista(numeros) },
    )
    itens.push(...doPub.map((l) => s(l.subject_id)!))
  }
  return itens
}

/**
 * Itens dos grupos da obra (author_group) cujo título casa com a consulta. No livro em capítulos, sem as Abbildungen: não são
 * peças (decisão 106; revisão do branch da Nunn, I1), nem cartão, nem total, nem faceta.
 */
async function itensDosGrupos(pubs: readonly PublicacaoAberta[], palavras: readonly string[], tabela: FoldTabela): Promise<string[]> {
  const itens: string[] = []
  const capitulos = await livrosEmCapitulos()
  for (const pub of pubs) {
    const grupos = await executar<L>(`SELECT id, title_de, title_pt, period_pt FROM ${pub.esquema}.author_group`)
    const ids = grupos.filter((l) => casa(palavras, [l.title_de, l.title_pt, l.period_pt].map(s).filter(Boolean).join(' '), tabela)).map((l) => s(l.id)!)
    if (ids.length === 0) continue
    const semAbb = capitulos.has(pub.sigla)
      ? ` AND NOT EXISTS (SELECT 1 FROM ${pub.esquema}.item ab WHERE ab.id = gi.item_id AND ab.kind = 'intro_figure')`
      : ''
    const achados = await executar<L>(
      `SELECT DISTINCT gi.item_id FROM ${pub.esquema}.author_group_item gi WHERE gi.group_id IN (SELECT value FROM json_each($ids))${semAbb}`,
      { $ids: lista(ids) },
    )
    itens.push(...achados.map((l) => s(l.item_id)!))
  }
  return itens
}

/**
 * Os objetos dos sítios que a camada do usuário achou (Tarefa 12): num sítio do LIVRO corrigido, os itens que o livro acha
 * lá; num sítio qualquer, os objetos do livro que a pessoa ligou a ele (`item-sitio`). Os objetos SKC dele saem do estado.
 * A busca é aditiva: o nome do livro continua achando o objeto que o livro diz estar lá, mesmo trocado de sítio.
 */
async function objetosDosSitiosAchados(pubs: readonly PublicacaoAberta[], refs: readonly string[], estado: Estado, sitios: SitiosDaBusca | null = null): Promise<Map<string, string[]>> {
  const saida = new Map<string, string[]>()
  for (const ref of new Set(refs)) {
    // Parte 2C, bloco 2: o sítio vale pelo destino, com os absorvidos (os objetos trocados para qualquer um deles e os do livro).
    const grupo = new Set(doGrupo(sitios, ref))
    const doSitio = (v: unknown) => typeof v === 'string' && (v === ref || grupo.has(sitios ? destinoDe(sitios.destinos, v) : v))
    const numeros: string[] = []
    for (const r of estado.registros.get('item-sitio')?.values() ?? []) if (doSitio(r.campos.sitio)) numeros.push(r.id)
    for (const pub of pubs) {
      const ids = numerosDaPublicacao(pub, [...grupo].filter((x) => !eSitioSkc(x)))
      if (ids.length === 0) continue
      const itens = await executar<L>(
        `SELECT DISTINCT subject_id AS item_id FROM ${pub.esquema}.assertion WHERE site_id IN (SELECT value FROM json_each($ids)) AND subject_type = 'item' AND field = 'findspot'`,
        { $ids: lista(ids) },
      )
      numeros.push(...(await numerosDosItens(itens.map((l) => s(l.item_id)!))))
    }
    saida.set(ref, unicos(numeros))
  }
  return saida
}

/** Números de objeto escritos na busca ("CA00001") que existem. */
async function objetosCitados(digitado: string): Promise<string[]> {
  const candidatos = numerosNoTexto(digitado)
  if (candidatos.length === 0) return []
  const linhas = await executar<L>(`SELECT id FROM ${await tabelaDosObjetos()} WHERE id IN ${EM_IDS}`, { $ids: lista(candidatos) })
  return linhas.map((l) => s(l.id)!)
}

/**
 * Uma referência de fonte digitada (decisões 38 e 39; `lerReferenciaDigitada`) responde EXATAMENTE, em `buscar` e em
 * `sugerir`: os números dos objetos que ela aponta, e nada mais (nem prefixo, nem página, nem medida, nem nota que a
 * cite). null quando o digitado não é uma referência de uma fonte conhecida: então é uma busca comum.
 * - "SKC 12", "SKC: 12", "SKC, Nr. 12", "skc nr 12": o objeto SKC com esse SKC, Nr. (`porNrSkc`), se existe e não está
 *   excluído; senão, nenhum.
 * - "IPIAO I: 60", "IPIAO I, Nr. 60", "IPIAO 60", "IPIAO I: 95a", "IPIAO I: Abb. 1": se a sigla é de uma obra aberta,
 *   o objeto de cada item com esse número (e volume, se dado; sem volume, todos os volumes da sigla); senão, null.
 *   A figura do livro em parágrafos («GGG: 3b», pacote 11) se acha sem «Abb.», como um número do catálogo (decisão 39), e
 *   também com ele («GGG: Abb. 3b», como o livro a cita). O número sem a letra («GGG 36») acha todas as partes da figura (36a–d),
 *   como o livro, que cita «Abb. 36» por todas (revisão do branch, M1); no catálogo, o número continua exato.
 * O "skc" sozinho NÃO é uma referência: é uma palavra comum, e acha os objetos SKC com Nr. pelo termo indexado
 * `skcnr<n>` (como "TESTE" acha os objetos do livro; veja src/usuario/indice.ts).
 */
export async function objetosDaReferencia(digitado: string, pubs: readonly PublicacaoAberta[], estado: Estado): Promise<string[] | null> {
  // o livro em capítulos (a Nunn; revisão do branch, I2): a forma impressa («Nunn Gl. 12», «Nunn Tf. 9,1») acha a peça pelo apelido
  const impressa = await objetosDaFormaImpressa(digitado, pubs)
  if (impressa) return impressa
  const ref = lerReferenciaDigitada(digitado)
  if (!ref) return null
  if (ref.sigla === SIGLA_SKC) {
    const numeracao = numeracaoDe(estado)
    const id = numeracao.porNrSkc.get(ref.numero)
    const numero = id ? (numeracao.porId.get(id)?.numero ?? null) : null
    return numero && objetosSkc(estado).has(numero) ? [numero] : []
  }
  const daSigla = pubs.filter((p) => p.sigla.toUpperCase() === ref.sigla)
  if (daSigla.length === 0) return null
  // O livro em capítulos (revisão do branch, I2): o número sem série é o da entrada do catálogo («Nunn 5» = Gl. 5), exato; o
  // `number` de uma figura é o da série dela (T 5, K 5), que o livro não imprime sozinho; a Abb. não é peça e não dá objeto.
  const capitulos = await livrosEmCapitulos()
  if (daSigla.every((p) => capitulos.has(p.sigla))) {
    if (ref.abb) return []
    const doCatalogo = await porPublicacao(
      daSigla,
      (esq) => `SELECT i.id FROM ${esq}.item i WHERE upper(i.publication) = $sigla AND i.kind = 'catalog'
        AND i.number = CAST($numero AS INTEGER) AND lower(i.suffix) = $sufixo AND ($volume = '' OR upper(coalesce(i.volume, '')) = $volume)`,
      { $sigla: ref.sigla, $numero: String(ref.numero + (BASE_DA_FIGURA[ref.sigla] ?? 0)), $sufixo: ref.sufixo, $volume: ref.volume ?? '' },
    )
    return unicos(await numerosDosItens(doCatalogo.map((l) => s(l.id)!)))
  }
  const linhas = await porPublicacao(
    daSigla,
    (esq) => `
      SELECT i.id FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
      WHERE upper(i.publication) = $sigla AND (i.kind = $tipo OR i.kind = 'figura') AND i.number = CAST($numero AS INTEGER)
        AND (lower(i.suffix) = $sufixo OR ($sufixo = '' AND i.kind = 'figura'))
        AND ($volume = '' OR upper(coalesce(i.volume, p.volume, '')) = $volume)`,
    { $sigla: ref.sigla, $tipo: ref.abb ? 'intro_figure' : 'catalog', $numero: String(ref.numero), $sufixo: ref.sufixo, $volume: ref.volume ?? '' },
  )
  return unicos(await numerosDosItens(linhas.map((l) => s(l.id)!)))
}

/** O livro em que as peças são as figuras, guardadas acima de 5000: «AHP 12» e «Figueras 12» são a figura 12 (28/12/2026). */
const BASE_DA_FIGURA: Record<string, number> = { ERLICH: 5000, FIGUERAS: 5000 }

/** A chave de um apelido impresso para comparar o digitado: sem espaços nem pontos, em minúsculas («Tf. 9,1» → «tf9,1»). */
const chaveDoApelido = (texto: string) => texto.toLowerCase().replace(/[\s.]+/g, '')

/**
 * A forma impressa de uma peça do livro em capítulos (revisão do branch da Nunn, I2): a sigla (ou o nome do livro, «Nunn») e um
 * apelido que o livro imprime, com a série antes do número: «Nunn Gl. 12», «Nunn Tf. 9,1», «Nunn AI/Nr. 907», «AOBP, fig. 9». Acha a peça pelo
 * `item_alias` (sem diferença de espaços, pontos e caixa); um apelido que não existe não acha nada. null quando o digitado não tem
 * essa forma, ou a sigla não é de um livro em capítulos aberto.
 */
async function objetosDaFormaImpressa(digitado: string, pubs: readonly PublicacaoAberta[]): Promise<string[] | null> {
  const m = /^\s*([^\s,:]+)[\s,:]+(?:(\d{4}),?\s+)?((?:gl|tf|figs?|[a-z]+\/nr)\.?\s*\d.*?)\s*$/iu.exec(digitado)
  if (!m) return null
  const capitulos = await livrosEmCapitulos()
  const sigla = siglaEscrita(m[1]!.toUpperCase())
  const daSigla = pubs.filter((p) => capitulos.has(p.sigla) && (p.sigla.toUpperCase() === sigla || rotuloDoLivro(p.sigla).toUpperCase() === sigla))
  if (daSigla.length === 0) return null
  const linhas = await porPublicacao(
    daSigla,
    // o apelido de uma obra entre as do autor traz o ano («2009, fig. 9»): vale com ele e sem ele («Keel 1972, fig. 9», «AHP, fig. 9»; 28/12/2026)
    (esq) => `SELECT item_id FROM (SELECT item_id, lower(replace(replace(alias, ' ', ''), '.', '')) AS chave FROM ${esq}.item_alias)
      WHERE chave = $chave OR (chave GLOB '[12][0-9][0-9][0-9],*' AND substr(chave, 6) = $chave AND ($ano = '' OR substr(chave, 1, 4) = $ano))`,
    { $chave: chaveDoApelido(m[3]!), $ano: m[2] ?? '' },
  )
  return unicos(await numerosDosItens(linhas.map((l) => s(l.item_id)!)))
}

/**
 * Decisão 40: as notas que CITAM a referência digitada ("TESTE I: 1-3" é achada por "TESTE I: 2"), pelo índice dos
 * links reversos (indiceDeNotas, chave da fonte), sem passar pelo FTS. Vão ao grupo da camada ("Na sua camada"), sem
 * objeto e sem escopo (só na aba Tudo): os objetos da resposta continuam só os da referência. Sem volume ("TESTE 2"),
 * vale cada volume aberto da sigla. O rótulo é o do índice da camada (o título ou a primeira linha da nota).
 */
async function notasQueCitam(digitado: string, estado: Estado): Promise<AcertoBruto[]> {
  const ref = lerReferenciaDigitada(digitado)
  if (!ref) return []
  const obras =
    ref.sigla === SIGLA_SKC
      ? [SIGLA_SKC]
      : (await obrasDoPacote()).filter((o) => (ref.volume ? o === `${ref.sigla} ${ref.volume}` : o === ref.sigla || o.startsWith(`${ref.sigla} `)))
  const indice = indiceDeNotas(estado)
  const ids = unicos(obras.flatMap((o) => indice.ligadasA('fonte', chaveDaFonte(o, ref.numero, ref.sufixo, ref.abb)).map((l) => l.nota.id)))
  if (ids.length === 0) return []
  const linhas = await consultarUsuario<L>(`SELECT ref, rotulo FROM doc WHERE tipo = 'nota' AND ref IN (SELECT value FROM json_each($ids))`, { $ids: lista(ids) })
  const rotulos = new Map(linhas.map((l) => [s(l.ref)!, s(l.rotulo) ?? '']))
  return ids.map((id) => ({ tipo: 'nota', ref: id, objeto: null, objetos: [], rotulo: rotulos.get(id) || id, escopo: null }))
}

// ---------------------------------------------------------------------------
// O que cada objeto tem, para os filtros e as facetas
// ---------------------------------------------------------------------------

const PERIODOS: Record<string, string> = Object.fromEntries(CODIGOS_DE_PERIODO.map((x) => [x.codigo, x.nome]))
const ORDEM_DOS_PERIODOS = Object.keys(PERIODOS)

const ROTULO_DO_NIVEL: Record<Nivel, string> = {
  pre_iconographic: 'pré-iconográfico',
  iconographic: 'iconográfico',
  iconological: 'iconológico',
}
const ROTULO_DA_MODALIDADE: Record<Modalidade, string> = {
  asserted: 'afirmada',
  probable: 'provável',
  possible: 'possível',
  questioned: 'questionada',
}
/** «do texto» (Tarefa 26): o achado tirado do § ou do crédito (decisão 90.1) é um valor à parte da certeza. */
export const CERTEZA_DO_TEXTO = 'do_texto'
const ROTULO_DA_CERTEZA: Record<string, string> = { certain: 'certo', doubtful: 'duvidoso', unknown: 'desconhecido', [CERTEZA_DO_TEXTO]: 'do texto' }

interface Candidato {
  numero: string
  resumo: ObjetoResumo
  /** sigla → "TESTE I" */
  publicacoes: Map<string, string>
  periodo: string | null
  sitio: { id: string; nome: string } | null
  /** Onde fica o sítio (a coordenada, a região de agora). */
  lugar?: Lugar
  certeza: string | null
  niveis: Set<string>
  modalidades: Set<string>
  /** Os papéis dos nomes das inscrições da CSSL do objeto (dono, genitor…). */
  papeis: Set<string>
  /** A língua da inscrição de um objeto SKC (a dos livros vem em `extras`). */
  linguas?: readonly string[]
  /** Os elementos teofóricos dos nomes: o verbete do elemento → o rótulo («-yhw · JHWH»). */
  elementos: Map<string, string>
  /** A classe do artefato (04/12/2026): «sem» para o objeto sem classe (e o SKC). */
  classe: Classe
  /** Os subtipos (28/12/2026), do mais preciso ao primeiro debaixo da classe: [«escaraboide.II», «escaraboide»]. */
  formas?: readonly string[]
  /** A forma que o tipo escrito na ficha de um objeto SKC diz. */
  formaEscrita?: string
  /** O material, os anos, as passagens bíblicas… (`objeto_filtro` do pacote); ausente num objeto SKC. */
  extras?: ExtrasDoObjeto
  /** Dos motivos pedidos ou excluídos, os que o objeto tem. */
  motivos?: ReadonlySet<string>
  /**
   * Por que o objeto está na aba «Termo» (busca hierárquica, 18/12/2026): o verbete em destaque, os termos ligados (os outros
   * verbetes que casam) ou só os termos mais específicos. Um valor por objeto; vazio fora da aba.
   */
  termo?: OrigemNoTermo
}

/** A origem de um objeto na aba «Termo» (o filtro «Termo»). */
export type OrigemNoTermo = 'verbete' | 'ligados' | 'especificos'
const ORDEM_DAS_ORIGENS: readonly OrigemNoTermo[] = ['verbete', 'ligados', 'especificos']
export const ROTULO_DA_ORIGEM: Record<OrigemNoTermo, string> = {
  verbete: 'o próprio verbete',
  ligados: 'termos ligados',
  especificos: 'termos mais específicos',
}
const ORDEM_DAS_CLASSES: readonly string[] = CLASSES.map((c) => c.codigo)

const ROTULO_DA_INSCRICAO: Record<string, string> = { lida: 'com a inscrição lida' }
const ROTULO_DA_IMAGEM: Record<string, string> = { desenho: 'com desenho', foto: 'só fotografia' }

/** Os papéis do filtro «Nome na inscrição», na ordem dele. */
const ROTULO_DO_PAPEL: Record<string, string> = {
  dono: 'dono / dona',
  genitor: 'pai / mãe',
  conjuge: 'marido / mulher',
  senhor: 'senhor («servo de»)',
  avo: 'avô / avó',
  indeterminado: 'nome',
}
const ORDEM_DOS_PAPEIS = Object.keys(ROTULO_DO_PAPEL)

/** O(s) valor(es) de um candidato para cada chave com lista. */
function valoresDe(c: Candidato, chave: ChaveDeFaceta): readonly string[] {
  switch (chave) {
    case 'termo':
      return c.termo ? [c.termo] : []
    case 'publicacao':
      return [...c.publicacoes.keys()]
    case 'periodo':
      return [c.periodo ?? SEM_VALOR]
    case 'sitio':
      // a região vale pelos sítios dela: «sitio=levante-sul»
      return c.sitio ? (c.lugar ? [c.sitio.id, c.lugar.regiao] : [c.sitio.id]) : [SEM_VALOR]
    case 'classe': {
      // a subclasse vale também pela classe de cima: «Selo» acha os de estampar e os cilíndricos
      const pai = CLASSES.find((x) => x.codigo === c.classe)?.pai
      return [...(c.formas ?? []), c.classe, ...(pai ? [pai] : [])]
    }
    case 'nivel':
      return [...c.niveis]
    case 'modalidade':
      return [...c.modalidades]
    case 'lingua':
      return c.linguas ?? c.extras?.lingua ?? []
    case 'papel':
      return [...c.papeis]
    case 'elemento':
      return [...c.elementos.keys()]
    case 'certeza':
      return c.certeza ? [c.certeza] : []
    case 'material':
    case 'escrita':
    case 'biblia': {
      const valores = c.extras?.[chave] ?? []
      return [...new Set([...valores, ...valores.flatMap((v) => paiDoValor(chave, v) ?? [])])]
    }
    case 'inscricao':
    case 'imagem':
      return c.extras?.[chave] ?? []
  }
}

/** O candidato cumpre o filtro desta chave? */
function cumpre(c: Candidato, filtros: Filtros, chave: ChaveDeFiltro): boolean {
  const pedido = filtros[chave]
  if (!pedido || pedido.length === 0) return true
  switch (chave) {
    case 'motivo': {
      const tem = (m: string) => c.motivos?.has(m) ?? false
      return filtros.qualquerMotivo ? pedido.some(tem) : pedido.every(tem)
    }
    case 'semMotivo':
      return !pedido.some((m) => c.motivos?.has(m) ?? false)
    case 'anos': {
      const anos = lerAnos(pedido[0])
      return anos === null || nosAnos(c.extras?.anos ?? [], anos)
    }
    default:
      return valoresDe(c, chave).some((v) => pedido.includes(v))
  }
}

const ativas = (filtros: Filtros) => CHAVES_DE_FILTRO.filter((chave) => (filtros[chave]?.length ?? 0) > 0)
const passa = (c: Candidato, filtros: Filtros): boolean => CHAVES_DE_FILTRO.every((chave) => cumpre(c, filtros, chave))

/** Põe em cada candidato o que só se lê com os filtros: os extras do pacote e, dos motivos pedidos, os que ele tem. Devolve os nomes dos motivos. */
async function comExtrasEMotivos(todos: ReadonlyMap<string, Candidato>, filtros: Filtros, estado: Estado): Promise<{ extras: Extras; formas: Formas; motivos: Record<string, string> }> {
  const [extras, formas] = await Promise.all([extrasDosObjetos(), formasDosObjetos()])
  for (const c of todos.values()) {
    c.extras = extras.porObjeto.get(c.numero)
    c.formas = formasDoObjeto(formas, c.formaEscrita ?? formas.doObjeto.get(c.numero)?.forma, c.classe)
  }
  const pedidos = [...new Set([...(filtros.motivo ?? []), ...(filtros.semMotivo ?? [])])]
  if (pedidos.length === 0) return { extras, formas, motivos: {} }
  const m = await motivosDeAgora(estado)
  const conjuntos = pedidos.map((id) => [id, m.objetos(id)] as const)
  for (const c of todos.values()) c.motivos = new Set(conjuntos.flatMap(([id, objetos]) => (objetos.has(c.numero) ? [id] : [])))
  return { extras, formas, motivos: Object.fromEntries(pedidos.map((id) => [id, m.nome(id)])) }
}

/** Os objetos em que se contam os motivos a escolher (`ResultadoDaBusca.paraMotivos`). */
const paraMotivos = (candidatos: readonly Candidato[], filtros: Filtros): Set<string> => {
  const outros: Filtros = filtros.qualquerMotivo ? { ...filtros, motivo: [] } : filtros
  return new Set(candidatos.filter((c) => passa(c, outros)).map((c) => c.numero))
}

/**
 * Os níveis e as certezas das hipóteses de cada peça dos livros, guardados (28/12/2026: a mesma leitura de todas as hipóteses era feita a cada busca, e
 * levava 2 s). Um objeto tem dezenas de hipóteses e só três níveis: vem uma vez cada nível e certeza. O id só interessa nas que a pessoa reviu; quando a
 * lista delas muda, lê de novo.
 */
let niveisGuardados: { motor: number; revistas: string; pedido: Promise<ReadonlyMap<string, L[]>> } | null = null
aoReabrir(() => {
  niveisGuardados = null
})
function niveisDosItens(pubs: readonly PublicacaoAberta[], revistas: readonly string[]): Promise<ReadonlyMap<string, L[]>> {
  const motor = geracaoDoBanco()
  const chave = JSON.stringify([...revistas].sort())
  if (niveisGuardados?.motor === motor && niveisGuardados.revistas === chave) return niveisGuardados.pedido
  const pedido = (async () => {
    const nivelAuto = await temNivelAutomatico()
    const comTipo = await esquemasComTipo()
    const linhas = await porPublicacao(
      pubs,
      (esq) => `
        SELECT DISTINCT item_id, id, level, level_auto, modality FROM (
          SELECT ${ITEM_DA_HIPOTESE} AS item_id, ${SO_AS_REVISTAS('h.id')} AS id, h.level, ${nivelAuto ? 'h.level_auto' : 'NULL'} AS level_auto, h.modality
          FROM ${esq}.hypothesis h ${JUNTA_ELEMENTO(esq)}${
            comTipo.has(esq)
              ? `
          UNION ALL SELECT pecas.item_id, ${SO_AS_REVISTAS('h.id')} AS id, h.level, ${nivelAuto ? 'h.level_auto' : 'NULL'} AS level_auto, h.modality
          FROM (${SQL_PECAS_DO_TIPO(esq)}) pecas JOIN ${esq}.hypothesis h ON h.id = pecas.hypothesis_id`
              : ''
          }
        ) WHERE item_id IS NOT NULL`,
      { $revistas: chave },
    )
    const porItem = new Map<string, L[]>()
    for (const l of linhas) {
      const item = s(l.item_id)!
      const dele = porItem.get(item)
      if (dele) dele.push(l)
      else porItem.set(item, [l])
    }
    return porItem
  })()
  const entrada = { motor, revistas: chave, pedido }
  niveisGuardados = entrada
  pedido.catch(() => {
    if (niveisGuardados === entrada) niveisGuardados = null
  })
  return pedido
}

/** `niveis`: os níveis revistos da camada; a faceta Nível conta o nível que vale de cada hipótese do livro (Tarefa 13). */
async function candidatos(pubs: readonly PublicacaoAberta[], numeros: readonly string[], niveis: NiveisDaCamada, classesDaCamada: ClassesDaCamada): Promise<Map<string, Candidato>> {
  const itensPorNumero = await itensDosNumeros(numeros)
  const todosOsItens = unicos([...itensPorNumero.values()].flat())
  const [resumosDaLista, classesDoPacote] = await Promise.all([resumosDosItens(todosOsItens, 'fonte'), classesDosObjetos()])
  // a classe escolhida pela pessoa na ficha (04/12/2026) vale por cima da do pacote
  const classes = comAsClassesDaCamada(classesDoPacote, classesDaCamada)
  const resumos = new Map(resumosDaLista.map((r) => [r.numero, r]))
  const donoDoItem = new Map<string, string>()
  for (const [numero, itens] of itensPorNumero) for (const i of itens) donoDoItem.set(i, numero)

  const p = { $ids: lista(todosOsItens) }
  const [itens, hipoteses, periodos] = await Promise.all([
    porPublicacao(
      pubs,
      (esq, sigla) => `
        SELECT i.id AS item_id, '${sigla}' AS sigla, trim(coalesce(i.publication, '${sigla}') || ' ' || coalesce(p.volume, '')) AS publicacao,
          fa.site_id, fa.certainty, fa.reason, coalesce(g.pt, st.literal_name) AS sitio_nome
        FROM ${esq}.item i LEFT JOIN ${esq}.publication p ON p.sigla = i.publication
        LEFT JOIN ${esq}.assertion fa ON fa.id = (
          SELECT a.id FROM ${esq}.assertion a WHERE a.subject_type = 'item' AND a.subject_id = i.id AND a.field = 'findspot' AND a.site_id IS NOT NULL
          ORDER BY a.is_primary DESC, a.id LIMIT 1)
        LEFT JOIN ${esq}.site st ON st.id = fa.site_id
        LEFT JOIN main.glossary_entry g ON g.id = st.name_entry_id
        WHERE i.id IN ${EM_IDS}`,
      p,
    ),
    niveisDosItens(pubs, [...(niveis?.keys() ?? [])]).then((todos) => todosOsItens.flatMap((i) => todos.get(i) ?? [])),
    tabelaDosObjetos().then((t) => executar<L>(`SELECT id, period_code FROM ${t} WHERE id IN (SELECT value FROM json_each($ids))`, { $ids: lista(numeros) })),
  ])

  const mapa = new Map<string, Candidato>()
  for (const numero of numeros) {
    const resumo = resumos.get(numero)
    if (!resumo) continue
    mapa.set(numero, { numero, resumo, publicacoes: new Map(), periodo: null, sitio: null, certeza: null, niveis: new Set(), modalidades: new Set(), papeis: new Set(), elementos: new Map(), classe: classes.get(numero) ?? 'sem' })
  }
  for (const l of periodos) {
    const c = mapa.get(s(l.id)!)
    // um código que não é um dos períodos («F», o Ferro sem mais): vale o do número do objeto (F1, F2, F3)
    if (c) c.periodo = s(l.period_code)! in PERIODOS ? s(l.period_code) : c.numero.slice(0, 2)
  }
  for (const l of itens) {
    const c = mapa.get(donoDoItem.get(s(l.item_id)!) ?? '')
    if (!c) continue
    c.publicacoes.set(s(l.sigla)!, s(l.publicacao) ?? s(l.sigla)!)
    if (!c.sitio && l.site_id != null) {
      c.sitio = { id: `${s(l.sigla)}-${n(l.site_id)}`, nome: s(l.sitio_nome) ?? '—' }
      c.certeza = s(l.reason) === CERTEZA_DO_TEXTO ? CERTEZA_DO_TEXTO : s(l.certainty)
    }
  }
  // as peças só da CSSL: a publicação «CSSL» e o sítio do registro (as facetas)
  const daCssl = todosOsItens.filter((i) => i.startsWith('CSSL-'))
  if (daCssl.length > 0) {
    // O sítio do cadastro (auditoria de UI de 04/12/2026, N-1): `CSSL-<n>` (`cssl_sitio`), que a busca resolve como os do livro
    // (`aplicarSitioDeAgora`: o destino da mescla do pacote, `cssl_sitio.alvo`, e o nome de agora). Num pacote sem a tabela, o
    // de antes.
    const comSitios = await temTabelaDaCssl('cssl_sitio')
    const linhas = await executar<L>(
      `SELECT g.item_id, r.sitio, r.sitio_uuid, ${comSitios ? `(SELECT st.numero FROM ${ESQUEMA_DA_CSSL}.cssl_sitio st WHERE st.uuid = r.sitio_uuid)` : 'NULL'} AS sitio_numero
         FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao g JOIN ${ESQUEMA_DA_CSSL}.cssl_registro r ON r.uuid = g.uuid
        WHERE g.item_id IN ${EM_IDS}`,
      { $ids: lista(daCssl) },
    )
    for (const l of linhas) {
      const c = mapa.get(donoDoItem.get(s(l.item_id)!) ?? '')
      if (!c) continue
      c.publicacoes.set('CSSL', 'CSSL')
      const numero = n(l.sitio_numero)
      if (!c.sitio) c.sitio = { id: numero !== null ? `CSSL-${numero}` : `CSSL-SITIO-${s(l.sitio_uuid)}`, nome: s(l.sitio) ?? '—' }
    }
  }
  // as hipóteses da CSSL dos itens (segunda passada da CSSL), nas facetas Nível e Modalidade
  const daCsslH = (await temHipotesesDaCssl())
    ? await executar<L>(
        `SELECT DISTINCT l.item_id, ${SO_AS_REVISTAS('h.id')} AS id, h.level, NULL AS level_auto, h.modality FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l
           JOIN ${ESQUEMA_DA_CSSL}.hypothesis h ON h.uuid = l.uuid WHERE l.item_id IN ${EM_IDS}`,
        { ...p, $revistas: lista([...(niveis?.keys() ?? [])]) },
      )
    : []
  for (const l of [...hipoteses, ...daCsslH]) {
    const c = mapa.get(donoDoItem.get(s(l.item_id)!) ?? '')
    if (!c) continue
    c.niveis.add(nivelDaHipoteseDoLivro(niveis, { id: s(l.id) ?? '', nivel: s(l.level) as Nivel, nivelAutomatico: s(l.level_auto) as Nivel | null }).efetivo)
    c.modalidades.add(s(l.modality)!)
  }
  // os nomes das inscrições da CSSL (camada dos nomes), nos filtros «Nome na inscrição» e «Elemento teofórico»
  if (todosOsItens.length > 0 && (await temNomesNoPacote())) {
    const nomes = await executar<L>(
      `SELECT l.item_id, ni.papel, e.elemento_gl, eg.pt AS elemento, dg.pt AS divindade
         FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l JOIN ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni ON ni.uuid = l.uuid
         LEFT JOIN main.nome_elemento e ON e.gl_id = ni.gl_id LEFT JOIN main.glossary_entry eg ON eg.id = e.elemento_gl
         LEFT JOIN main.glossary_entry dg ON dg.id = e.divindade_gl
        WHERE l.item_id IN ${EM_IDS}`,
      p,
    )
    // os elementos à vista nos fragmentos (revisão final, item 7)
    const dosFragmentos = (await temElementosNosFragmentos())
      ? await executar<L>(
          `SELECT l.item_id, NULL AS papel, e.value AS elemento_gl, eg.pt AS elemento, dg.pt AS divindade
             FROM ${ESQUEMA_DA_CSSL}.cssl_ligacao l JOIN ${ESQUEMA_DA_CSSL}.nome_na_inscricao ni ON ni.uuid = l.uuid
             JOIN json_each(coalesce(ni.elementos, '[]')) e JOIN main.glossary_entry eg ON eg.id = e.value
             LEFT JOIN main.glossary_entry dg ON dg.id = eg.parent_id
            WHERE l.item_id IN ${EM_IDS}`,
          p,
        )
      : []
    for (const l of [...nomes, ...dosFragmentos]) {
      const c = mapa.get(donoDoItem.get(s(l.item_id)!) ?? '')
      if (!c) continue
      if (s(l.papel)) c.papeis.add(s(l.papel)!)
      if (s(l.elemento_gl)) c.elementos.set(s(l.elemento_gl)!, [s(l.elemento), s(l.divindade)].filter(Boolean).join(' · '))
    }
  }
  return mapa
}

// ---------------------------------------------------------------------------
// A camada do usuário
// ---------------------------------------------------------------------------

interface AcertoBruto {
  tipo: Tipo
  ref: string
  objeto: string | null
  objetos: string[]
  rotulo: string
  escopo: Escopo | null
}

async function acertosDoUsuario(consulta: string): Promise<AcertoBruto[]> {
  const linhas = await consultarUsuario<L>(
    `SELECT d.tipo, d.ref, d.objeto, d.objetos, d.rotulo, d.escopo FROM fts AS f JOIN doc AS d ON d.rowid = f.rowid WHERE f.fts MATCH $q ORDER BY d.rowid`,
    { $q: consulta },
  )
  return linhas.map((l) => {
    let objetos: unknown = []
    try {
      objetos = JSON.parse(s(l.objetos) ?? '[]')
    } catch {
      /* lista ilegível: sem objetos */
    }
    const escopo = s(l.escopo)
    return {
      tipo: s(l.tipo) as Tipo,
      ref: s(l.ref)!,
      objeto: s(l.objeto),
      objetos: Array.isArray(objetos) ? objetos.filter((o): o is string => typeof o === 'string') : [],
      rotulo: s(l.rotulo) ?? '',
      escopo: escopo !== null && (ESCOPOS as readonly string[]).includes(escopo) ? (escopo as Escopo) : null,
    }
  })
}

/** Os objetos SKC do estado que existem (não excluídos, não reservas, com número confirmado ou provisório), por número. */
const objetosSkc = (estado: Estado): Map<string, Registro> => objetosComNumero(estado)

const textoDe = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v.trim() : null)

/** Um objeto SKC como candidato da busca: publicação "SKC", período pelo prefixo do número, tipo e sítio da ficha. */
function candidatoSkc(numero: string, r: Registro, estado: Estado, livro: SitiosDoPacote | null, redirecionamentos: Redirecionamentos): Candidato {
  // Um sítio do usuário que o pacote publicou (Tarefa 16) é o sítio do livro: o id e o nome dele (a faceta Sítio os junta). Com
  // `destinosDosSitios` (Parte 2C, bloco 2), um sítio mesclado é o destino.
  const sitioId = textoDe(r.campos.sitio) === null ? null : destinoDe(redirecionamentos, textoDe(r.campos.sitio)!)
  // O nome de agora (corrigido → do livro → o guardado na ficha), e a marca «excluído» num sítio seu que se excluiu (Tarefa 12).
  const guardado = textoDe(r.campos.sitioNome)
  const sitioNome = (sitioId ? nomeDeAgoraDoSitio(estado, sitioId, livro, guardado, redirecionamentos) : null) ?? guardado ?? sitioId
  const rotuloDoSitio = nomeComMarcaDoSitio(estado, sitioId, sitioNome, redirecionamentos)
  const prefixo = numero.slice(0, 2)
  const ficha = lerFicha(r.campos)
  return {
    numero,
    resumo: {
      numero,
      itemId: r.id,
      origem: textoDaOrigem(ficha),
      tipo: tipoCurtoDe(ficha),
      sitio: sitioNome,
      sitioId,
      miniatura: null,
      display_mode: null,
      skc: true,
    },
    publicacoes: new Map([[SIGLA_SKC, SIGLA_SKC]]),
    periodo: prefixo in PERIODOS ? prefixo : null,
    sitio: sitioId ? { id: sitioId, nome: rotuloDoSitio ?? sitioId } : null,
    certeza: null,
    niveis: new Set(),
    modalidades: new Set(),
    // os nomes da inscrição do objeto (04/12/2026), nos filtros «Nome na inscrição» e «Elemento teofórico»
    linguas: linguasDoFiltro(linguaDaInscricao(textoDe(r.campos.inscricaoLingua) ?? '', textoDe(r.campos.inscricaoWss) ?? '')?.lingua),
    papeis: new Set(lerNomes(r.campos).map((n) => n.papel)),
    elementos: new Map(lerNomes(r.campos).flatMap((n) => (n.elemento ? [[n.elemento, n.elementoRotulo ?? n.elemento] as [string, string]] : []))),
    // a classe pelo tipo escrito na ficha (o objeto SKC não tem o vocabulário do livro)
    classe: classeDoTipoEmPortugues(tipoCurtoDe(ficha)),
    formaEscrita: formaDoTipoEmPortugues(tipoCurtoDe(ficha)) ?? '',
  }
}

/**
 * Os objetos SKC cuja inscrição tem um nome que os verbetes achados alcançam (04/12/2026): o próprio nome, o elemento
 * («-yhw»), a divindade dele («JHWH», «Javé») ou uma parte do título («servo do rei»).
 */
function objetosSkcDosNomes(skc: ReadonlyMap<string, Registro>, glIds: ReadonlySet<string>): string[] {
  if (glIds.size === 0) return []
  const saida: string[] = []
  for (const [nr, r] of skc)
    if (lerNomes(r.campos).some((n) => [n.nome, n.elemento, n.divindade, ...n.titulos].some((x) => x !== null && glIds.has(x)))) saida.push(nr)
  return saida
}

/** O sítio de um objeto do livro depois da troca da pessoa e com o nome corrigido: é o que a faceta Sítio conta e rotula. */
function aplicarSitioDeAgora(c: Candidato, estado: Estado, livro: SitiosDoPacote | null, redirecionamentos: Redirecionamentos): void {
  const s = sitioDoObjetoDoPacote(estado, c.numero, c.sitio?.id ?? null, redirecionamentos)
  if (s.id === null) return
  const guardado = s.trocado ? (textoDe(estado.registro('item-sitio', c.numero)?.campos.sitioNome) ?? c.sitio?.nome ?? null) : (c.sitio?.nome ?? null)
  const id = destinoDe(redirecionamentos, s.id)
  c.sitio = { id, nome: nomeDeAgoraDoSitio(estado, id, livro, guardado, redirecionamentos) ?? '—' }
}

/** Só filtros que um acerto solto do usuário pode cumprir: nenhum, ou apenas "Publicação: SKC". */
function filtrosDeixamOsSoltos(filtros: Filtros): boolean {
  const ativos = CHAVES_DE_FILTRO.filter((c) => (filtros[c]?.length ?? 0) > 0)
  return ativos.length === 0 || (ativos.length === 1 && ativos[0] === 'publicacao' && filtros.publicacao!.includes(SIGLA_SKC))
}

// ---------------------------------------------------------------------------
// Facetas
// ---------------------------------------------------------------------------

/** O mesmo que `localeCompare(…, 'pt', …)`, muito mais depressa numa lista de milhares. */
const COLACAO = new Intl.Collator('pt', { numeric: true, sensitivity: 'base' })
const comparar = (a: string, b: string) => COLACAO.compare(a, b)

/** O rótulo de uma publicação no filtro «Publicação»: o nome do livro (`rotuloDoLivro`: a Nunn é «Nunn»; Tarefa 25a). */
export const rotuloDaPublicacaoNaFaceta = (sigla: string, rotulo?: string): string => rotuloDoLivro(rotulo ?? sigla)

function facetas(escopo: readonly Candidato[], filtros: Filtros, extras: Extras, formas: Formas, comTermo = true): Faceta[] {
  // Cada lista conta os objetos que cumprem os OUTROS filtros: o que falha num só entra na lista desse; o que falha em dois, em nenhuma.
  const comFiltro = ativas(filtros)
  const deTodas: Candidato[] = []
  const soDe = new Map<ChaveDeFiltro, Candidato[]>()
  for (const c of escopo) {
    let falha: ChaveDeFiltro | null = null
    let duas = false
    for (const chave of comFiltro) {
      if (cumpre(c, filtros, chave)) continue
      if (falha !== null) duas = true
      falha = chave
      if (duas) break
    }
    if (falha === null) deTodas.push(c)
    else if (!duas) (soDe.get(falha) ?? soDe.set(falha, []).get(falha)!).push(c)
  }
  return CHAVES_DE_FACETA.filter((chave) => comTermo || chave !== 'termo').map((chave) => {
    const contagem = new Map<string, { rotulo: string; n: number }>()
    const pais = new Map<string, string>()
    const rotuloDe = (valor: string, c?: Candidato): string => {
      if (valor === SEM_VALOR) return 'Sem sítio'
      const grupo = nomeDoGrupo(chave, valor)
      if (grupo) return grupo
      switch (chave) {
        case 'termo':
          return ROTULO_DA_ORIGEM[valor as OrigemNoTermo] ?? valor
        case 'publicacao':
          return rotuloDaPublicacaoNaFaceta(valor, c?.publicacoes.get(valor))
        case 'periodo':
          return PERIODOS[valor] ?? valor
        case 'sitio':
          return eRegiao(valor) ? nomeDaRegiao(valor) : (c?.sitio?.nome ?? valor)
        case 'classe':
          return classeValida(valor) ? rotuloDaClasse(valor, true) : (formas.arvore.get(valor)?.completo ?? valor)
        case 'nivel':
          return ROTULO_DO_NIVEL[valor as Nivel] ?? valor
        case 'modalidade':
          return ROTULO_DA_MODALIDADE[valor as Modalidade] ?? valor
        case 'papel':
          return ROTULO_DO_PAPEL[valor] ?? valor
        case 'elemento':
          return c?.elementos.get(valor) ?? valor
        case 'certeza':
          return ROTULO_DA_CERTEZA[valor] ?? valor
        case 'material':
          return extras.materiais.get(valor) ?? valor
        case 'biblia':
          return nomeDoLivroBiblico(valor)
        case 'inscricao':
          return ROTULO_DA_INSCRICAO[valor] ?? valor
        case 'lingua':
          return extras.linguas.get(valor) ?? nomeDaLingua(valor)
        case 'escrita':
          return extras.escritas.get(valor) ?? valor
        case 'imagem':
          return ROTULO_DA_IMAGEM[valor] ?? valor
      }
    }
    for (const lista of [deTodas, soDe.get(chave) ?? []])
      for (const c of lista)
        for (const valor of valoresDe(c, chave)) {
          let entrada = contagem.get(valor)
          if (!entrada) {
            contagem.set(valor, (entrada = { rotulo: rotuloDe(valor, c), n: 0 }))
            const pai = chave === 'sitio' ? (valor === c.sitio?.id ? c.lugar?.regiao : undefined) : chave === 'classe' ? (formas.arvore.get(valor)?.pai ?? paiDoValor(chave, valor)) : paiDoValor(chave, valor)
            if (pai) pais.set(valor, pai)
          }
          entrada.n++
        }
    const ativos = filtros[chave] ?? []
    for (const valor of ativos) if (!contagem.has(valor)) contagem.set(valor, { rotulo: rotuloDe(valor), n: 0 })

    const opcoes = [...contagem].map(([valor, { rotulo, n: quantos }]): OpcaoDeFaceta => ({ valor, rotulo, n: quantos, ativa: ativos.includes(valor), ...(pais.has(valor) ? { pai: pais.get(valor)! } : {}), ...(chave === 'classe' && formas.arvore.has(valor) ? { curto: formas.arvore.get(valor)!.rotulo } : {}) }))
    const fim = (o: OpcaoDeFaceta) => (o.valor === SEM_VALOR ? 3 : o.valor === CHAVE_SEM_COORDENADA ? 2 : o.valor === CHAVE_FORA ? 1 : 0)
    if (chave === 'termo') opcoes.sort((a, b) => ORDEM_DAS_ORIGENS.indexOf(a.valor as OrigemNoTermo) - ORDEM_DAS_ORIGENS.indexOf(b.valor as OrigemNoTermo))
    else if (chave === 'periodo') opcoes.sort((a, b) => fim(a) - fim(b) || ORDEM_DOS_PERIODOS.indexOf(a.valor) - ORDEM_DOS_PERIODOS.indexOf(b.valor))
    else if (chave === 'nivel') opcoes.sort((a, b) => ['pre_iconographic', 'iconographic', 'iconological'].indexOf(a.valor) - ['pre_iconographic', 'iconographic', 'iconological'].indexOf(b.valor))
    else if (chave === 'classe') ordenarClasses(opcoes, formas)
    else if (chave === 'biblia') opcoes.sort((a, b) => ordemDaParte(a.valor) - ordemDaParte(b.valor) || ordemDoLivroBiblico(a.valor) - ordemDoLivroBiblico(b.valor))
    else if (chave === 'papel') opcoes.sort((a, b) => ORDEM_DOS_PAPEIS.indexOf(a.valor) - ORDEM_DOS_PAPEIS.indexOf(b.valor))
    else if (chave === 'modalidade') opcoes.sort((a, b) => ['asserted', 'probable', 'possible', 'questioned'].indexOf(a.valor) - ['asserted', 'probable', 'possible', 'questioned'].indexOf(b.valor))
    else if (chave === 'lingua' || chave === 'escrita') opcoes.sort((a, b) => comparar(a.rotulo, b.rotulo)) // em ordem alfabética (pedido de 26/12/2026, 21:19)
    else opcoes.sort((a, b) => fim(a) - fim(b) || b.n - a.n || comparar(a.rotulo, b.rotulo))
    return { chave, rotulo: ROTULO_DA_CHAVE[chave], opcoes }
  }).filter((f) => f.opcoes.length > 0)
}

/**
 * As classes e os subtipos delas, cada um logo depois do de cima: do que tem mais objetos ao que tem menos (decisão de 28/12/2026, 23:02).
 * No fim da lista dele, «Outras formas» e «Forma não indicada»; no fim de tudo, «Sem classe». Os tipos numerados, na ordem dos números.
 */
function ordenarClasses(opcoes: OpcaoDeFaceta[], formas: Formas): void {
  const dentro = new Map<string | undefined, OpcaoDeFaceta[]>()
  const nalista = new Set(opcoes.map((o) => o.valor))
  for (const o of opcoes) {
    const pai = o.pai !== undefined && nalista.has(o.pai) ? o.pai : undefined
    dentro.get(pai)?.push(o) ?? dentro.set(pai, [o])
  }
  const fim = (o: OpcaoDeFaceta) => (o.valor === 'sem' ? 3 : (formas.arvore.get(o.valor)?.resto ?? 0))
  const tipo = (o: OpcaoDeFaceta) => ordemDoTipo(o.curto ?? '')
  const lugar = (o: OpcaoDeFaceta) => ORDEM_DAS_CLASSES.indexOf(o.valor)
  const emOrdem = (pai: string | undefined): OpcaoDeFaceta[] =>
    (dentro.get(pai) ?? [])
      .sort((a, b) => fim(a) - fim(b) || (tipo(a) >= 0 && tipo(b) >= 0 ? tipo(a) - tipo(b) : b.n - a.n) || lugar(a) - lugar(b) || comparar(a.rotulo, b.rotulo))
      .flatMap((o) => [o, ...emOrdem(o.valor)])
  opcoes.splice(0, opcoes.length, ...emOrdem(undefined))
}

// ---------------------------------------------------------------------------
// Verbete em destaque
// ---------------------------------------------------------------------------

/**
 * O verbete em destaque: o que tem um nome (pt, pt_text, de, en, outra língua ou variante) igual à consulta
 * dobrada; se nenhum é igual e só um verbete casa, esse. Mais de um verbete casando sem nenhum
 * igual: sem destaque (a lista fica em "ver também").
 */
async function escolherDestaque(
  refs: readonly string[],
  digitado: string,
  tabela: FoldTabela,
  formas: ReadonlyMap<string, string> = new Map(),
  edicoes: ReadonlyMap<string, EdicaoDoVerbete> = new Map(),
): Promise<string | null> {
  if (refs.length === 0) return null
  const dobrado = fold(digitado, tabela)
  const linhas = await executar<L>(
    // `*`: as outras línguas (`other_forms`, pacote 10: o francês da MAQ) também são nomes do verbete
    `SELECT * FROM main.glossary_entry WHERE id IN ${EM_IDS}`,
    { $ids: lista(refs) },
  )
  const iguais = linhas.filter((l) => {
    let variantes: unknown = []
    try {
      variantes = JSON.parse(s(l.variants) ?? '[]')
    } catch {
      /* variantes ilegíveis: vale o resto */
    }
    // A forma em uso do usuário (Tarefa 11) também é um nome do verbete.
    const nomes = [formas.get(s(l.id) ?? ''), l.pt, l.pt_text, l.de, l.en, ...formasDeOutrasLinguas(l.other_forms), ...(Array.isArray(variantes) ? variantes : [])]
      .map(s)
      .filter((x): x is string => !!x)
    return nomes.some((nome) => fold(nome, tabela) === dobrado)
  })
  if (iguais.length > 0) {
    // O desempate é pelo estado DE AGORA (derivado), não pelo `status` cru do pacote (T17-B-10).
    const aprovado = (l: L) => {
      const id = s(l.id)!
      return Number(situacaoDoVerbete(edicoes.get(id) ?? null, s(l.pt) ?? s(l.de) ?? id, (s(l.status) as StatusDoVerbete | null) ?? 'proposed').status === 'approved')
    }
    iguais.sort((a, b) => aprovado(b) - aprovado(a) || refs.indexOf(s(a.id)!) - refs.indexOf(s(b.id)!))
    return s(iguais[0]!.id)
  }
  return refs.length === 1 ? refs[0]! : null
}

// ---------------------------------------------------------------------------
// buscar
// ---------------------------------------------------------------------------

function vazio(curta = false): ResultadoDaBusca {
  return {
    vazia: true,
    curta,
    verbetesRelacionados: [],
    termosMaisEspecificos: [],
    objetos: [],
    numeros: [],
    total: 0,
    totalSemFiltros: 0,
    contagens: { tudo: 0, texto: 0, termo: 0, local: 0, bibliografia: 0, colecao: 0 },
    facetas: [],
    usuario: [],
    contagensDoUsuario: { tudo: 0, texto: 0, termo: 0, local: 0, bibliografia: 0, colecao: 0 },
    paragrafos: [],
  }
}

/**
 * O trecho que a linha do achado mostra: o português, se casou; senão o original, se casou; senão, `casou` é false, e o trecho é o português (ou o
 * original): uma variante do glossário. A nota leva o número dela. O recorte com o destaque só é feito quando a linha aparece (28/12/2026: uma busca acha
 * milhares de trechos, e a tela mostra algumas dezenas).
 */
function trechoAchado(l: L, digitado: string, palavras: readonly string[], tabela: FoldTabela): { casou: boolean; trecho: ParagrafoAchado['trecho'] } {
  const pt = s(l.texto)
  const original = s(l.text) ?? ''
  const nota = l.kind === 'footnote' ? (n(l.ordinal) ?? null) : null
  const com = (texto: string, lingua: ParagrafoAchado['trecho']['lingua']): ParagrafoAchado['trecho'] => {
    let recorte: Trecho[] | null = null
    return {
      id: s(l.id)!,
      nota,
      texto,
      lingua,
      get recorte() {
        return (recorte ??= recorteDoTrecho(texto, digitado, tabela))
      },
    }
  }
  if (pt && casa(palavras, pt, tabela)) return { casou: true, trecho: com(pt, 'pt-BR') }
  // a língua do trecho (`passage.language`): o alemão, o inglês do GGIG e da KATZ, o francês da MAQ; sem ela, o alemão
  const linguaDoOriginal = normalizarLingua(l.language)
  if (casa(palavras, original, tabela)) return { casou: true, trecho: com(original, linguaDoOriginal) }
  return { casou: false, trecho: pt ? com(pt, 'pt-BR') : com(original, linguaDoOriginal) }
}

/**
 * As páginas de introdução das obras de catálogo achadas (Tarefa 5 da leitura): os trechos `<vol>.S.<p>` que estão num passo
 * de texto da leitura (`trechosNaLeitura`), um achado por passo, na ordem da leitura. O caminho abre o passo rolado até o
 * primeiro trecho que casou; o trecho mostrado é o primeiro com casamento visível, como no §.
 */
async function paginasDosTrechos(
  pubs: readonly PublicacaoAberta[],
  trechos: readonly string[],
  digitado: string,
  palavras: readonly string[],
  tabela: FoldTabela,
): Promise<ParagrafoAchado[]> {
  const naLeitura = await trechosNaLeitura(trechos)
  if (naLeitura.size === 0) return []
  const linhas = await porPublicacao(
    pubs.filter((p) => [...naLeitura.values()].some((t) => t.sigla === p.sigla)),
    (esq) => `SELECT p.id, p.kind, p.ordinal, p.language, p.text, r.texto
              FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id WHERE p.id IN ${EM_IDS}`,
    { $ids: lista([...naLeitura.keys()]) },
  )
  const daLinha = new Map(linhas.map((l) => [s(l.id)!, l]))
  const porPasso = new Map<string, { achado: ParagrafoAchado; passo: number; nota: boolean; casou: boolean }>()
  for (const id of trechos) {
    const t = naLeitura.get(id)
    const l = daLinha.get(id)
    if (!t || !l) continue
    // a nota do livro em capítulos é um achado à parte (Tarefa 24a da Nunn); a descrição da entrada vai ao passo dela
    const chave = `${t.sigla}|${t.passo}|${t.separado ?? ''}`
    const rota = t.rota ?? rotaDoTrecho(t.sigla, id)
    let atual = porPasso.get(chave)
    // o que se mostra: o primeiro trecho do passo que casou; até lá, o primeiro
    const visto = atual?.casou ? null : trechoAchado(l, digitado, palavras, tabela)
    if (!atual) {
      atual = {
        passo: t.passo,
        nota: t.separado !== undefined,
        casou: visto!.casou,
        achado: {
          tipo: 'pagina' as const,
          rotuloDoTipo: t.rotuloDoTipo,
          sigla: t.sigla,
          numero: t.pagina,
          rotulo: t.rotulo,
          caminho: rota,
          trechos: [],
          publicacoes: [t.sigla],
          trecho: visto!.trecho,
          trilha: t.trilha ?? [],
        },
      }
    } else if (visto?.casou) {
      atual.achado.trecho = visto.trecho
      atual.achado.caminho = rota
      atual.casou = true
    }
    if (!atual.achado.trechos.includes(id)) atual.achado.trechos.push(id)
    porPasso.set(chave, atual)
  }
  return [...porPasso.values()].sort((x, y) => x.passo - y.passo || Number(x.nota) - Number(y.nota)).map((x) => x.achado)
}

/**
 * Os §§ dos trechos achados (`busca.doc` `trecho` cujo `passage.locator` é «§N»), um por (publicação da página, número). O
 * trecho de uma tradução (`publication.translation_of`, o GGIG) vale para o § do original, se ele está aberto.
 */
async function paragrafosDosTrechos(
  pubs: readonly PublicacaoAberta[],
  trechos: readonly string[],
  digitado: string,
  palavras: readonly string[],
  tabela: FoldTabela,
): Promise<ParagrafoAchado[]> {
  if (trechos.length === 0) return []
  const linhas = await porPublicacao(
    pubs,
    (esq, sigla) => `SELECT '${sigla}' AS sigla, p.id, p.locator, p.kind, p.ordinal, p.language, p.text, r.texto,
                       (SELECT translation_of FROM ${esq}.publication WHERE sigla = '${sigla}') AS original
                     FROM ${esq}.passage p LEFT JOIN ${esq}.unit_pt_render r ON r.unit_id = p.id
                     WHERE p.id IN ${EM_IDS} AND p.locator GLOB '§[0-9]*'`,
    { $ids: lista(trechos) },
  )
  const abertas = new Map(pubs.map((p, i) => [p.sigla, i]))
  const daLinha = new Map(linhas.map((l) => [s(l.id)!, l]))
  const porChave = new Map<string, ParagrafoAchado>()
  // O trecho que se mostra: o primeiro que casou, na língua em que casou; sem casamento visível (uma variante do glossário), o
  // primeiro trecho, no português.
  const casou = new Set<string>()
  for (const id of trechos) {
    const l = daLinha.get(id)
    const numero = l ? numeroDoParagrafo(s(l.locator)) : null
    if (!l || numero === null) continue
    const daTraducao = s(l.sigla)!
    const original = s(l.original)
    const sigla = original && abertas.has(original) ? original : daTraducao
    const chave = `${sigla}|${numero}`
    const visto = casou.has(chave) ? null : trechoAchado(l, digitado, palavras, tabela)
    const p = porChave.get(chave) ?? {
      sigla,
      numero,
      rotulo: `${sigla} ${rotuloDoParagrafo(numero)}`,
      caminho: caminhoDoParagrafo(sigla, numero),
      trechos: [],
      publicacoes: [],
      trecho: visto!.trecho,
      trilha: [],
    }
    if (visto?.casou) {
      p.trecho = visto.trecho
      casou.add(chave)
    }
    p.trechos.push(id)
    if (!p.publicacoes.includes(daTraducao)) p.publicacoes.push(daTraducao)
    porChave.set(chave, p)
  }
  const achados = [...porChave.values()].sort((x, y) => (abertas.get(x.sigla) ?? 99) - (abertas.get(y.sigla) ?? 99) || x.numero - y.numero)
  const trilhas = await trilhasDosParagrafos(achados)
  for (const p of achados) p.trilha = trilhas.get(`${p.sigla}|${p.numero}`) ?? []
  return achados
}

/** Os §§ passam pelos filtros? Nenhum filtro, ou só o de publicação com a do § ou a de um texto que casou. */
function filtrosDeixamOsParagrafos(p: ParagrafoAchado, filtros: Filtros): boolean {
  const ativos = CHAVES_DE_FILTRO.filter((c) => (filtros[c]?.length ?? 0) > 0)
  if (ativos.length === 0) return true
  return ativos.length === 1 && ativos[0] === 'publicacao' && [p.sigla, ...p.publicacoes].some((x) => filtros.publicacao!.includes(x))
}

/**
 * O que a camada do usuário muda nos candidatos dos livros: o sítio de agora de cada objeto (a faceta Sítio), o trocado pela pessoa,
 * com o nome corrigido (Tarefa 12), e o destino de um sítio mesclado (Parte 2C, bloco 2: a faceta nunca mostra o absorvido como
 * valor próprio); e o nível e a certeza das hipóteses dela.
 */
function comACamada(todos: ReadonlyMap<string, Candidato>, estado: Estado, livro: SitiosDoPacote | null, destinos: Redirecionamentos): void {
  for (const c of todos.values()) if (!c.resumo.skc) aplicarSitioDeAgora(c, estado, livro, destinos)
  for (const h of estado.registros.get('hipotese')?.values() ?? []) {
    const alvo = (v: unknown) => numeroDeObjeto(v) ?? (typeof v === 'string' && v.startsWith('OB-') ? numeroDoObjeto(estado, v) : null)
    // Ancorada numa leitura SKC, a hipótese é do dono da leitura, como na tela (revisão 4 da Tarefa 10, m6; M13).
    const dono = objetoDaHipotese({ objeto: typeof h.campos.objeto === 'string' ? h.campos.objeto : null, ancora: lerAncora(h.campos.ancora) })
    const c = h.excluido ? undefined : todos.get(alvo(dono) ?? alvo(h.campos.alvo) ?? '')
    if (!c) continue
    if (typeof h.campos.nivel === 'string') c.niveis = new Set([...c.niveis, h.campos.nivel])
    if (typeof h.campos.modalidade === 'string') c.modalidades = new Set([...c.modalidades, h.campos.modalidade])
  }
}

/** A coordenada e a região do sítio de cada objeto. */
function comOsLugares(todos: ReadonlyMap<string, Candidato>, lugar: (id: string) => Lugar): void {
  for (const c of todos.values()) if (c.sitio) c.lugar = lugar(c.sitio.id)
}

function lugaresDoResultado(filtrados: readonly Candidato[]): LugarDoResultado[] {
  const porSitio = new Map<string, LugarDoResultado>()
  for (const c of filtrados) {
    if (!c.sitio || !c.lugar) continue
    const l = porSitio.get(c.sitio.id)
    if (l) l.numeros.push(c.numero)
    else porSitio.set(c.sitio.id, { id: c.sitio.id, nome: c.sitio.nome, ...c.lugar, numeros: [c.numero] })
  }
  return [...porSitio.values()]
}

let guardados: { motor: number; chaves: unknown[]; pedido: Promise<Map<string, Candidato>> } | null = null

/** Todos os objetos do pacote como candidatos, lidos uma vez por pacote aberto (e de novo se a pessoa muda um nível ou uma classe). */
function todosDoPacote(estado: Estado): Promise<Map<string, Candidato>> {
  const motor = geracaoDoBanco()
  const niveis = estado.registros.get('nivel')
  const classes = estado.registros.get('classe')
  if (guardados?.motor !== motor || guardados.chaves[0] !== niveis || guardados.chaves[1] !== classes) {
    const pedido = Promise.all([publicacoesAbertas(), tabelaDosObjetos().then(todosOsNumeros)]).then(([pubs, numeros]) => candidatos(pubs, numeros, niveis, classes))
    const entrada = { motor, chaves: [niveis, classes], pedido }
    guardados = entrada
    pedido.catch(() => {
      if (guardados === entrada) guardados = null
    })
  }
  return guardados.pedido
}

/** Lê já o que a busca sem palavra precisa (a tela dos filtros abriu): o primeiro filtro não espera. */
export async function prepararFiltros(): Promise<void> {
  await Promise.all([todosDoPacote(estadoAtual()), extrasDosObjetos()])
}

/** A busca avançada sem palavra (aprovada em 25/12/2026, 23:58): os filtros sobre todos os objetos, os dos livros e os seus. */
async function semPalavra(opcoes: OpcoesDaBusca): Promise<ResultadoDaBusca> {
  const estado = estadoAtual()
  await garantirOsDonosDosTrechos(estado)
  const [doPacote, redirecionamentos, resolucao, livro] = await Promise.all([
    todosDoPacote(estado),
    redirecionamentosOuNenhum(),
    resolucaoDeSitios(estado),
    sitiosDoPacote().catch((): SitiosDoPacote | null => null),
  ])
  const destinos = destinosDosSitios(resolucao, redirecionamentos)
  // cópias: o que a camada muda não fica no que está guardado
  const todos = new Map([...doPacote].map(([nr, c]) => [nr, { ...c }] as const))
  for (const [nr, r] of objetosSkc(estado)) if (!todos.has(nr)) todos.set(nr, candidatoSkc(nr, r, estado, livro, destinos))
  comACamada(todos, estado, livro, destinos)
  comOsLugares(todos, lugaresDosSitios(estado, livro, resolucao, redirecionamentos))
  const { extras, formas, motivos } = await comExtrasEMotivos(todos, opcoes.filtros, estado)
  const lista = [...todos.values()]
  const filtrados = lista.filter((c) => passa(c, opcoes.filtros)).sort((a, b) => COLACAO.compare(a.numero, b.numero))
  const nenhum = Object.fromEntries(ESCOPOS.map((e) => [e, 0])) as Record<Escopo, number>
  return {
    vazia: false,
    curta: false,
    semPalavra: true,
    verbetesRelacionados: [],
    objetos: filtrados.slice(0, opcoes.limite ?? LIMITE_PADRAO).map((c) => c.resumo),
    numeros: filtrados.map((c) => c.numero),
    total: filtrados.length,
    totalSemFiltros: lista.length,
    lugares: lugaresDoResultado(filtrados),
    paraMotivos: paraMotivos(lista, opcoes.filtros),
    motivos,
    contagens: { ...nenhum, tudo: filtrados.length },
    facetas: facetas(lista, opcoes.filtros, extras, formas, false),
    usuario: [],
    contagensDoUsuario: nenhum,
    paragrafos: [],
  }
}

export async function buscar(digitado: string, opcoes: OpcoesDaBusca): Promise<ResultadoDaBusca> {
  const tabela = opcoes.tabela ?? (await tabelaDoPacote())
  const palavras = palavrasDaConsulta(digitado, tabela)
  const consulta = montarConsulta(digitado, tabela)
  if (consulta === null) return opcoes.semPalavra ? semPalavra(opcoes) : vazio()
  if (palavras.join('').length < MINIMO_DE_CARACTERES) return vazio(true)

  const pubs = await publicacoesAbertas()
  // A hipótese ancorada num trecho do livro conta para o objeto dele (T17-B-4). Os donos vêm ANTES do índice, para a entrada
  // da hipótese sair com o mesmo objeto que a faceta Nível usa, esteja o cache cheio ou não (revisão 1, I1).
  await garantirOsDonosDosTrechos(estadoAtual())
  const estadoDoUsuario = await garantirIndiceDoUsuario(tabela)
  // "SKC 12", "IPIAO I: 60"…: só os objetos da referência (veja `objetosDaReferencia`).
  const exatos = await objetosDaReferencia(digitado, pubs, estadoDoUsuario)
  const [docs, todosOsAcertosComPublicados, redirecionamentos] = await Promise.all([
    exatos ? Promise.resolve([]) : documentos(consulta),
    exatos ? notasQueCitam(digitado, estadoDoUsuario) : acertosDoUsuario(consulta),
    redirecionamentosOuNenhum(),
  ])
  // Parte 2C, bloco 2: os sítios valem pelo destino (a resolução sobre este estado e o pacote).
  const [resolucao, pacoteDosSitios, livro] = await Promise.all([
    resolucaoDeSitios(estadoDoUsuario),
    pacoteDeSitiosOuVazio(),
    sitiosDoPacote().catch((): SitiosDoPacote | null => null),
  ])
  const destinos = destinosDosSitios(resolucao, redirecionamentos)
  const sitiosDaBusca: SitiosDaBusca = {
    resolucao,
    destinos,
    nomesAMais: (id) => nomesQueAchamODestino(estadoDoUsuario, resolucao, id, livro, pacoteDosSitios.grafias),
  }
  // O verbete ou sítio do usuário que o pacote publicou (Tarefa 16) é achado como o do livro (nos documentos do pacote), nunca aqui.
  // Um sítio mesclado em outro também não aparece como acerto seu: os objetos dele contam no destino (abaixo).
  const absorvidosAchados = todosOsAcertosComPublicados.filter((a) => a.tipo === 'sitio' && !redirecionamentos.has(a.ref) && destinos.has(a.ref))
  const todosOsAcertos = todosOsAcertosComPublicados.filter((a) => !redirecionamentos.has(a.ref) && !absorvidosAchados.includes(a))
  // Um verbete do LIVRO achado pela forma em uso do usuário (Tarefa 11) é o verbete do livro, com os objetos dele, e não um
  // acerto "na sua camada": entra entre os verbetes do pacote (uma vez só).
  const doLivro = todosOsAcertos.filter((a) => a.tipo === 'verbete' && !eVerbeteSkc(a.ref))
  const acertos = doLivro.length === 0 ? todosOsAcertos : todosOsAcertos.filter((a) => !doLivro.includes(a))
  const formas = formasEmUso(estadoDoUsuario)
  const skc = objetosSkc(estadoDoUsuario)
  const doTipo = (...tipos: string[]) => docs.filter((d) => tipos.includes(d.tipo))
  const verbetes = [...doTipo('verbete')]
  for (const a of doLivro) if (!verbetes.some((d) => d.ref === a.ref)) verbetes.push({ tipo: 'verbete', ref: a.ref, objeto: null, rotulo: a.rotulo })
  // As mesclas do glossário (04/12/2026): um verbete mesclado em outro vale pelo que ficou, e o que ficou leva os objetos dos
  // mesclados nele (as hipóteses continuam com o número de cada um).
  const mesclas = mesclasDoGlossario(estadoDoUsuario)
  const comOsMesclados = (refs: readonly string[]) =>
    mesclas.mapa.size === 0 ? [...refs] : [...new Set(refs.flatMap((r) => [mesclas.destino(r), ...mesclas.absorvidos(mesclas.destino(r))]))]

  // A busca hierárquica (18/12/2026): os termos abaixo dos verbetes achados, em qualquer profundidade, que não casam com a
  // consulta («Mais específicos»). Cada um vale pelo que ficou de uma mescla; um que já casou fica só nos achados.
  const refsDoTexto = comOsMesclados(verbetes.map((d) => d.ref))
  const abaixo = exatos ? [] : await abaixoNaHierarquia(refsDoTexto, tesauroDoUsuario(estadoDoUsuario).pais)
  const rotuloAbaixo = new Map<string, string>()
  for (const x of abaixo) {
    const id = mesclas.destino(x.id)
    if (!refsDoTexto.includes(id) && !eVerbeteSkc(id) && !rotuloAbaixo.has(id)) rotuloAbaixo.set(id, x.rotulo)
  }
  const especificos = [...rotuloAbaixo.keys()]
  const comEspecificos = opcoes.escopo === 'tudo' || opcoes.escopo === 'termo'

  // Cada fonte vira um conjunto de números de objeto.
  const nenhum = Promise.resolve<string[]>([])
  const [itensDeTexto, itensDeTermos, itensDeEspecificos, objetosDosEspecificos, itensDeObras, itensDeSitios, itensDeGrupos, citados] = await Promise.all([
    numerosDosItens(doTipo('item').map((d) => d.ref)),
    itensDosTermos(pubs, refsDoTexto).then(numerosDosItens),
    itensDosTermos(pubs, comOsMesclados(especificos)).then(numerosDosItens),
    comEspecificos ? objetosDosTermos(especificos) : Promise.resolve(new Map<string, Set<string>>()),
    itensDasObras(pubs, doTipo('obra').map((d) => d.ref)).then(numerosDosItens),
    exatos ? nenhum : itensDosSitios(pubs, palavras, tabela, sitiosDaBusca).then(numerosDosItens),
    exatos ? nenhum : itensDosGrupos(pubs, palavras, tabela).then(numerosDosItens),
    exatos ? Promise.resolve([...exatos]) : objetosCitados(digitado),
  ])
  if (!exatos) for (const nr of numerosNoTexto(digitado)) if (skc.has(nr)) citados.push(nr)
  // os objetos SKC pelos nomes da inscrição: os verbetes do pacote achados e os seus (04/12/2026)
  const dosNomesSkc = objetosSkcDosNomes(skc, new Set(comOsMesclados([...verbetes.map((d) => d.ref), ...acertos.filter((a) => a.tipo === 'verbete').map((a) => a.ref)])))
  itensDeTermos.push(...dosNomesSkc)
  const doTexto = new Set([...itensDeTexto, ...doTipo('trecho', 'catalogo').flatMap((d) => (d.objeto ? [d.objeto] : []))])
  const porEscopo: Record<Escopo, Set<string>> = {
    texto: new Set(),
    termo: new Set([...itensDeTermos, ...itensDeEspecificos]),
    local: new Set(itensDeSitios),
    bibliografia: new Set(itensDeObras),
    colecao: new Set(itensDeGrupos),
    tudo: new Set([...doTexto, ...itensDeTermos, ...itensDeEspecificos, ...itensDeObras, ...itensDeSitios, ...itensDeGrupos, ...citados]),
  }

  // Os sítios achados pela camada do usuário (Tarefa 12) e os objetos do livro deles.
  const dosSitios = await objetosDosSitiosAchados(pubs, [...acertos, ...absorvidosAchados].filter((a) => a.tipo === 'sitio').map((a) => a.ref), estadoDoUsuario, sitiosDaBusca)

  // A camada do usuário: cada acerto vale para os objetos dele, no "tudo" e no escopo do registro. Um sítio vale pelo destino,
  // com os absorvidos (os objetos SKC cuja ficha escolheu qualquer um deles), também o absorvido achado (que não aparece).
  const doUsuario = (a: AcertoBruto) => ['tudo' as Escopo, ...(a.escopo ? [a.escopo] : [])]
  for (const a of [...acertos, ...absorvidosAchados]) {
    const objetos = a.tipo === 'colecao' ? a.objetos : a.objeto ? [a.objeto] : []
    if (a.tipo === 'sitio') {
      const grupo = new Set(doGrupo(sitiosDaBusca, a.ref))
      for (const [nr, r] of skc) if (r.campos.sitio === a.ref || (typeof r.campos.sitio === 'string' && grupo.has(destinoDe(destinos, r.campos.sitio)))) objetos.push(nr)
      objetos.push(...(dosSitios.get(a.ref) ?? []))
    }
    for (const e of doUsuario(a)) for (const nr of objetos) porEscopo[e].add(nr)
  }

  const todos = await candidatos(pubs, [...porEscopo.tudo], estadoDoUsuario.registros.get('nivel'), estadoDoUsuario.registros.get('classe'))
  for (const nr of porEscopo.tudo) {
    const r = skc.get(nr)
    if (r && !todos.has(nr)) todos.set(nr, candidatoSkc(nr, r, estadoDoUsuario, livro, destinos))
  }
  comACamada(todos, estadoDoUsuario, livro, destinos)
  comOsLugares(todos, lugaresDosSitios(estadoDoUsuario, livro, resolucao, redirecionamentos))
  const { extras, formas: subtipos, motivos } = await comExtrasEMotivos(todos, opcoes.filtros, estadoDoUsuario)
  let verbeteDestaque: Verbete | undefined
  let relacionados = verbetes
  // (antes das contagens: o filtro «Termo» separa os objetos do destaque dos outros)
  if (comEspecificos || (opcoes.filtros.termo?.length ?? 0) > 0) {
    const glId = await escolherDestaque(
      verbetes.map((d) => d.ref),
      digitado,
      tabela,
      formas,
      edicoesDosVerbetes(estadoDoUsuario),
    )
    const destaque = glId ? mesclas.destino(glId) : null
    const doPacote = destaque && !eVerbeteSkc(destaque) ? ((await verbete(destaque)) ?? undefined) : undefined
    // Os objetos dos verbetes dos livros mesclados no destaque (04/12/2026) também são dele.
    const dosMesclados = doPacote ? (await Promise.all(mesclas.absorvidos(doPacote.id).filter((x) => !eVerbeteSkc(x)).map((x) => verbete(x)))).flatMap((v) => v?.objetos ?? []) : []
    const objetosDoDestaque = doPacote ? [...new Map([...doPacote.objetos, ...dosMesclados].map((o) => [o.numero, o] as const)).values()].sort((a, b) => comparar(a.numero, b.numero)) : []
    // O que o usuário fez no verbete (forma em uso e estado, Tarefa 11) vale sobre o do pacote.
    verbeteDestaque = doPacote && { ...doPacote, objetos: objetosDoDestaque, pt: formas.get(doPacote.id) ?? doPacote.pt, status: situacaoDoVerbete(edicoesDosVerbetes(estadoDoUsuario).get(doPacote.id) ?? null, doPacote.pt ?? doPacote.de ?? doPacote.id, doPacote.status).status }
    // «Ver também»: cada mesclado vale pelo que ficou, uma vez, com o nome dele.
    const doPacoteNomes = mesclas.mapa.size > 0 ? await formasDoPacote().catch(() => null) : null
    const vistos = new Set<string>(destaque ? [destaque] : [])
    relacionados = verbetes.flatMap((d) => {
      const r = mesclas.destino(d.ref)
      if (vistos.has(r)) return []
      vistos.add(r)
      return [r === d.ref ? d : { ...d, ref: r, rotulo: nomeVivo(r, d.rotulo, formas, doPacoteNomes) }]
    })
  } else {
    relacionados = []
  }
  // A origem de cada objeto na aba «Termo» (o filtro «Termo»): o destaque, os termos ligados ou só os mais específicos.
  const doDestaqueNoTermo = new Set(verbeteDestaque?.objetos.map((o) => o.numero) ?? [])
  const peloTexto = new Set(itensDeTermos)
  for (const nr of porEscopo.termo) {
    const c = todos.get(nr)
    if (c) c.termo = doDestaqueNoTermo.has(nr) ? 'verbete' : peloTexto.has(nr) ? 'ligados' : 'especificos'
  }
  const doEscopo = (escopo: Escopo) => [...porEscopo[escopo]].flatMap((nr) => todos.get(nr) ?? [])
  // Os §§ achados (Tarefa 26): a aba «Texto» conta os §§, em toda aba; a lista vem no «Tudo» (o bloco «Nos §§») e no «Texto».
  // As páginas de introdução das obras de catálogo (Tarefa 5 da leitura) entram na mesma lista, na ordem das publicações
  // (`publicacoesAbertas`: o catálogo antes do livro em parágrafos); o objeto que o mesmo trecho dá continua em `objetos`.
  const [dosParagrafos, dasPaginas, comLeitura] = await Promise.all([
    paragrafosDosTrechos(
      pubs,
      doTipo('trecho').filter((d) => !d.objeto).map((d) => d.ref),
      digitado,
      palavras,
      tabela,
    ),
    // como as outras consultas ao lado: se a ordem de leitura falha (um pacote velho estranho, um erro de SQL), a busca segue sem as páginas
    paginasDosTrechos(pubs, doTipo('trecho').map((d) => d.ref), digitado, palavras, tabela).catch((): ParagrafoAchado[] => []),
    haObraDeLeitura().catch(() => false),
  ])
  const ordemDaPublicacao = new Map(pubs.map((p, i) => [p.sigla, i]))
  // (a ordenação é estável: dentro de cada publicação, a ordem da leitura ou a dos §§)
  const todosOsParagrafos = [...dasPaginas, ...dosParagrafos]
    .sort((x, y) => (ordemDaPublicacao.get(x.sigla) ?? 99) - (ordemDaPublicacao.get(y.sigla) ?? 99))
    .filter((p) => filtrosDeixamOsParagrafos(p, opcoes.filtros))
  const contagens = Object.fromEntries(
    ESCOPOS.map((e) => [e, e === 'texto' ? todosOsParagrafos.length : doEscopo(e).filter((c) => passa(c, opcoes.filtros)).length]),
  ) as Record<Escopo, number>

  // O que não é de um objeto que existe vai para o grupo à parte.
  const soltos = acertos.filter((a) => !(a.objeto && todos.has(a.objeto)))
  const soltosDoEscopo = (e: Escopo) => (filtrosDeixamOsSoltos(opcoes.filtros) ? soltos.filter((a) => e === 'tudo' || a.escopo === e) : [])
  const contagensDoUsuario = Object.fromEntries(ESCOPOS.map((e) => [e, soltosDoEscopo(e).length])) as Record<Escopo, number>
  const usuario = soltosDoEscopo(opcoes.escopo)
    .map((a): AcertoDoUsuario => ({ tipo: a.tipo, ref: a.ref, rotulo: a.rotulo, skc: true, objeto: a.objeto }))
    .sort((a, b) => comparar(a.rotulo, b.rotulo) || comparar(a.ref, b.ref))

  const noEscopo = doEscopo(opcoes.escopo)
  const filtrados = noEscopo.filter((c) => passa(c, opcoes.filtros))
  const numeros = filtrados.map((c) => c.numero).sort(comparar)


  const paragrafos = opcoes.escopo === 'tudo' || opcoes.escopo === 'texto' ? todosOsParagrafos : []
  const doDestaque = verbeteDestaque ? new Set(verbeteDestaque.objetos.map((o) => o.numero)) : null
  const termoPeloDestaque = doDestaque ? doEscopo('termo').filter((c) => doDestaque.has(c.numero) && passa(c, opcoes.filtros)).length : undefined
  const termoPelosEspecificos = doDestaque ? doEscopo('termo').filter((c) => c.termo === 'especificos' && passa(c, opcoes.filtros)).length : undefined
  const termosMaisEspecificos = comEspecificos
    ? especificos
        .map((id) => ({ id, rotulo: formas.get(id) ?? rotuloAbaixo.get(id) ?? id, objetos: objetosDosEspecificos.get(id)?.size ?? 0 }))
        .sort((a, b) => b.objetos - a.objetos || comparar(a.rotulo, b.rotulo))
    : []

  const porNumero = new Map(filtrados.map((c) => [c.numero, c.resumo]))
  return {
    vazia: false,
    curta: false,
    verbeteDestaque,
    ...(termoPeloDestaque !== undefined ? { termoPeloDestaque } : {}),
    ...(termoPelosEspecificos !== undefined ? { termoPelosEspecificos } : {}),
    verbetesRelacionados: relacionados.slice(0, 12).map((d) => ({ id: d.ref, rotulo: formas.get(d.ref) ?? d.rotulo })),
    termosMaisEspecificos,
    objetos: numeros.slice(0, opcoes.limite ?? LIMITE_PADRAO).map((nr) => porNumero.get(nr)!),
    numeros,
    total: numeros.length,
    totalSemFiltros: noEscopo.length,
    lugares: lugaresDoResultado(filtrados),
    paraMotivos: paraMotivos(noEscopo, opcoes.filtros),
    motivos,
    contagens,
    facetas: facetas(noEscopo, opcoes.filtros, extras, subtipos, comEspecificos),
    usuario,
    contagensDoUsuario,
    paragrafos,
    paginasNoTexto: todosOsParagrafos.filter((p) => p.tipo === 'pagina').length,
    comLeitura,
  }
}
