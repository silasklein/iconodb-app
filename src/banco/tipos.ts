/**
 * Os tipos que as consultas devolvem às telas. Objetos simples, sem SQL.
 *
 * Deslocamentos (`inicio`/`fim` de termos, âncoras e citações) ficam em CODE POINTS,
 * como o pipeline em Python os grava (R49); quem desenha o texto converte para UTF-16
 * (Tarefa 8, `codepointsParaUtf16`).
 */
import type { CodigoDePeriodo } from '../objetos-skc/numeracao'
import type { Motivo } from './certeza'
import type { ReferenciaDeFonte } from './referencias'
import type { TipoDeTexto } from '../leitura/ordem'
import type { ObraDaLista } from '../leitura/listaDeLiteratura'
import type { CapituloParalelo, DiferencaDoArtigo, VersaoAntiga, VersaoDaSecao } from '../leitura/versaoNova'
import type { LetraDoLivro } from '../texto/letraDoLivro'

/** O "número" de um objeto (CA00001); um item sem objeto atribuído usa o id do item. */
export type Numero = string

export type Nivel = 'pre_iconographic' | 'iconographic' | 'iconological'
export type Modalidade = 'asserted' | 'probable' | 'possible' | 'questioned'
export type Certeza = 'certain' | 'doubtful' | 'unknown'
export type ModoDeExibicao = 'traco' | 'tons'
export type EstadoDaTraducao = 'machine' | 'reviewed'

export const NIVEIS: readonly Nivel[] = ['pre_iconographic', 'iconographic', 'iconological']

export interface Contagens {
  objetos: number
  hipoteses: number
  verbetes: number
}

/** A fila de revisão do pacote, somada em todas as bases (comum e publicações). */
export interface Pendencias {
  total: number
  /** Do tipo com mais casos para o com menos; `tipo` é o motivo gravado no pipeline (review_queue.reason). */
  porTipo: { tipo: string; rotulo: string; quantidade: number }[]
}

/** Ocorrência de um verbete do glossário no texto português. */
export interface Termo {
  glId: string
  inicio: number
  fim: number
}

/** Uma hipótese marcada no texto português: `inicio` e `fim` são o que fica sublinhado. */
export interface Ancora {
  hipoteseId: string
  glId: string
  inicio: number
  fim: number
  /** A citação inteira no português (acesa quando a hipótese está aberta); ausente nos pacotes de antes do plano 5. */
  frase?: { inicio: number; fim: number }
  /** Null só numa hipótese SKC sem nível (ou sem certeza): nada é inventado no lugar. */
  nivel: Nivel | null
  modalidade: Modalidade | null
}

/** A leitura de uma fonte (uma por item-membro do objeto que tem descrição de catálogo). */
export interface Leitura {
  /** Rótulo da fonte, como "TESTE I: 2" (decisão 39). */
  fonte: string
  publicacao: string
  itemId: string
  passagemId: string
  /** Texto português renderizado; null quando o trecho não tem tradução. */
  texto: string | null
  /** O texto da fonte, como impresso (na língua da obra, `lingua`). */
  original: string
  /** A língua do original (`passage.language`, normalizada: «de», «fr», «en»; src/banco/linguas.ts); ausente: o alemão. */
  lingua?: string
  termos: Termo[]
  ancoras: Ancora[]
  estado: EstadoDaTraducao | null
  /** A fonte mudou depois da tradução. */
  desatualizada: boolean
  /** Os artigos do usuário que dizem o mesmo que este parágrafo do livro dele: não aparecem de novo (src/leitura/versaoNova.ts). */
  noArtigo?: VersaoAntiga[]
}

export interface ItemDaFonte {
  id: string
  publicacao: string
  /** 'figura': a figura de um livro em parágrafos (o GGG), sem os campos do catálogo (pacote 11). */
  tipo: 'catalog' | 'intro_figure' | 'figura'
  /** "TESTE I: 2", "TESTE I: Abb. 1" ou, numa figura do livro em parágrafos, "GGG: 3b", sem «Abb.» (decisão 39). */
  origem: string
  /** A mesma referência em partes, para juntar várias numa linha (`formatarReferencias`). */
  referencia: ReferenciaDeFonte
  /**
   * Item de catálogo (`kind 'catalog'`) sem imagem: o selo que o livro descreve só em texto («sem figura no livro», a Nunn;
   * decisão 96 e tela 2 da Nunn). Falso nas figuras e nos itens com imagem.
   */
  semFigura: boolean
  /** Os apelidos do item (`item_alias`, pacote 7+): o de prancha primeiro («Tf. 44,12»), depois o de catálogo («Gl. 12»); [] sem. */
  apelidos: string[]
  /** O item é de um livro em capítulos (a Nunn; Tarefa 24a): a ficha, «No livro» e «Discutida em» à maneira dele. */
  emCapitulos?: true
}

export interface Imagem {
  id: string
  itemId: string
  ordinal: number
  display_mode: ModoDeExibicao | null
  /** Caminho no pacote da imagem de tela (o que `urlImagem` espera). */
  tela: string | null
  /** Caminho no pacote da miniatura. */
  miniatura: string | null
  largura: number | null
  altura: number | null
  credito: string | null
  /** A legenda em português (schema 13; só a KAM a tem): mostrada no lugar do `credito`, que fica no `title`. */
  creditoPt?: string | null
  /** Graus (horário) com que o livro imprime a figura. */
  rotacao: number | null
  /**
   * A imagem que o pacote deixa fora da página da peça (pedido do usuário, 27/12/2026): a figura que junta várias peças, a que tem
   * legendas escritas por cima, e a que já está na peça por outra publicação (`fica`: a que se mostra no lugar dela).
   */
  fora?: { motivo: 'composta' | 'legendas' | 'repetida'; fica: string | null }
}

export interface DatacaoCssl {
  codigo: string
  relacao: 'within' | 'overlaps'
  aproximada: boolean
}

export interface Datacao {
  itemId: string
  esquema: string
  periodoDe: string | null
  periodoAte: string | null
  qualificador: string | null
  anoDe: number | null
  anoAte: number | null
  aproximada: boolean
  certeza: Certeza
  motivo: string | null
  cssl: DatacaoCssl[]
}

export interface SitioDoItem {
  /** "<SIGLA>-<n>": o sítio é de uma publicação. */
  id: string
  /** O item cujo achado deu o sítio (na peça de dois livros, a figura que diz «pela fig. X no § N»; revisão do branch, M3). */
  itemId: string
  /** Forma em uso (verbete-nome em português) ou, sem verbete, como impresso. */
  nome: string
  literal: string
  glId: string | null
  lat: number | null
  lon: number | null
  certeza: Certeza
  /** O contexto do achado (assertion `context`), como impresso. */
  contexto: string | null
  /** O achado «do texto» (decisão 90.1; `assertion.reason = 'do_texto'`): tirado do texto do livro, não de uma ficha. */
  doTexto: boolean
  /** O trecho de onde o achado «do texto» veio (`assertion.passage_id`); null no achado comum e no tirado do crédito. */
  trechoId: string | null
  /** O § desse trecho (`passage.locator` «§N»), para o link à página do §; null sem trecho. */
  paragrafo: number | null
  /** No livro em capítulos, o lugar do livro de onde o achado «do texto» veio (`LugarDoAchado`); ausente nos outros. */
  noCapitulo?: LugarDoAchado
  /** A moeda (26/12/2026): o lugar é o da casa da moeda, e não o do achado (`assertion.reason = 'casa_da_moeda'`). */
  casaDaMoeda?: true
  /** O achado «do texto» é de um livro em capítulos (sem §§; Tarefa 25b da Nunn): o tirado do crédito fala do texto do capítulo. */
  emCapitulos?: true
}

/**
 * O lugar do livro em capítulos (a Nunn) de onde veio um achado «do texto» (Tarefa 25a da Nunn): a seção cujo trecho diz o lugar
 * (`assertion.passage_id`), ou a entrada do catálogo, quando o lugar é a linha do achado dela (`assertion.locator` «<item>#3», sem
 * trecho). O título é o do passo da leitura («Kap. 4 · Typ 1a», «Nunn Gl. 1»); a rota abre esse passo.
 */
export interface LugarDoAchado {
  tipo: 'secao' | 'entrada'
  titulo: string
  rota: string
}

export interface Medida {
  dim: string
  cm: number | null
  qualificador: string | null
}

export interface Medidas {
  /** Campo 6, como impresso. */
  texto: string | null
  /** O português do campo 6 («A. 8; L. 6,3»), quando há. */
  portugues?: string
  valores: Medida[]
}

export interface CampoDoCatalogo {
  itemId: string
  /** 3–8; 0 = aparato não dividido. */
  categoria: number
  unidade: string
  literal: string
  texto: string | null
  termos: Termo[]
  estado: EstadoDaTraducao | null
  desatualizada: boolean
  /** A língua do literal (a `publication.language` da obra do item; src/banco/linguas.ts); ausente: o alemão. */
  lingua?: string
}

export interface AlvoDaHipotese {
  tipo: 'item' | 'artifact' | 'element'
  id: string
  /** Número do objeto do alvo (o item, ou o item do elemento). */
  numero: Numero | null
  /** O item do alvo (o próprio item, ou o item do elemento); null para artefato. */
  itemId: string | null
  /** Rótulo do elemento (português, senão como no texto); null para o objeto inteiro. */
  rotulo: string | null
}

export interface TermoDaHipotese {
  glId: string
  /** Forma em uso (pt_text quando há, senão pt). */
  pt: string | null
  de: string | null
  /** O verbete é uma figura: um nome de deus, um ser, um objeto, uma postura, uma cena (`glossary_entry.kind` e `facet`: «Bes», «leão», «roseta»). */
  figura?: true
  /** O verbete nomeia uma cena (faceta «Cenas e composições»): é ela que resume a peça no subtítulo (28/12/2026). */
  cena?: true
}

export interface Autor {
  nome: string
  papel: 'author' | 'reported' | 'reporter'
}

export interface AncoraDaHipotese {
  unidade: string
  /**
   * `frase` (plano 5, 23/12/2026): `inicio` e `fim` são a citação inteira no português, achada palavra a palavra contra o
   * original; `termo` (os pacotes de antes): só a palavra do verbete.
   */
  metodo: 'termo' | 'frase' | 'sem_termo' | 'termo_ausente'
  glId: string | null
  inicio: number | null
  fim: number | null
}

export interface Hipotese {
  id: string
  nivel: Nivel
  /**
   * O nível automático quando o processamento aplicou um nível revisto pelo usuário (pacote 10, `hypothesis.level_auto`): então
   * `nivel` é o do usuário e este é o que a atribuição automática deu. null: o nível não foi revisto (ou o pacote é anterior).
   */
  nivelAutomatico: Nivel | null
  modalidade: Modalidade
  publicacao: string | null
  locator: string | null
  passagemId: string | null
  /** Recorte literal (na língua do livro) que sustenta a hipótese. */
  citacao: string | null
  /** A mesma citação no português (plano 5); null quando o pacote só sabe onde está a palavra, ou não há tradução. */
  citacaoPt?: string | null
  /**
   * A língua da citação: a da descrição da CSSL (`de`, `en`, `fr`), ou, nos livros, a do trecho quando não é o alemão (a MAQ,
   * `fr`; a KATZ, `en`; 10/12/2026). Ausente: alemão.
   */
  linguaDaCitacao?: string | null
  citacaoInicio: number | null
  citacaoFim: number | null
  /** Item cujo texto contém a citação, quando a hipótese é sobre outro item. */
  citadaDe: string | null
  alvo: AlvoDaHipotese
  termos: TermoDaHipotese[]
  autores: Autor[]
  verificacao: 'recorded' | 'source_checked' | 'passage_checked'
  religiosidade: 'attributed' | 'rejected' | 'open' | 'not_treated' | null
  ancora: AncoraDaHipotese | null
  /**
   * O que o livro diz de um tipo inteiro («Bes», «olho udjat»), e não de uma peça (Herrmann, 27/12/2026): vale para todas as peças do tipo, conta uma vez.
   * `grupo`: a seção do tipo; `pecas`: quantas peças ele tem. O alvo (`alvo`) é a primeira delas.
   */
  doTipo?: { grupo: string; titulo: string; pecas: number }
}

export type HipotesesPorNivel = Record<Nivel, Hipotese[]>

export interface Paralelo {
  grau: 'strict' | 'comparable'
  numero: Numero | null
  itemId: string | null
  externo: string | null
  semelhanca: string | null
  locator: string | null
}

/** Item citado no texto do objeto ("(cf. 2)"), por passage_item `mentions`. */
export interface Remissao {
  itemId: string
  /** null: a remissão aponta para um item que não existe no pacote. */
  numero: Numero | null
  origem: string | null
}

export interface Relacoes {
  paralelos: Paralelo[]
  remissoes: Remissao[]
}

export interface ReferenciaBibliografica {
  id: number
  /** A sigla da publicação (`bib_ref.publication`): com o trecho ou o item e o `raw`, identifica a citação entre os pacotes. */
  sigla: string
  itemId: string | null
  categoria: number | null
  bruto: string
  curta: string | null
  paginas: string | null
  obraId: string | null
  resolvida: boolean
  /** Quem resolveu (pacote 10, `bib_ref.resolved_by`): o processamento ('auto') ou uma ligação do usuário ('user'); null antes. */
  resolvidaPor: 'auto' | 'user' | null
  chicago: string | null
  chicagoHtml: string | null
  hipoteseId: string | null
  passagemId: string | null
}

export interface ItemDetalhe {
  numero: Numero
  /** Os números que o usuário uniu a este (`objeto_unido`, CSSL 30/11/2026): o endereço antigo leva aqui. */
  numerosUnidos?: string[]
  /** Os itens-membros, na ordem das fontes. */
  itens: ItemDaFonte[]
  /** "TESTE I: 60": a origem do primeiro item. */
  origem: string
  /** Tipo curto (primeira frase do campo 5), para grades e listas. */
  tipo: string | null
  /** Campo 5 inteiro (português quando há). */
  descricao: string | null
  /** O nome da peça (`object_title`, plano 4): «Edícula de Idalion A». Ausente quando o pacote não o tem: vale a descrição. */
  titulo?: string
  datacoes: Datacao[]
  sitio: SitioDoItem | null
  medidas: Medidas | null
  acervo: string | null
  imagens: Imagem[]
  leituras: Leitura[]
  catalogo: CampoDoCatalogo[]
  hipotesesPorNivel: HipotesesPorNivel
  /** Hipóteses sobre outros alvos sustentadas pelos textos deste objeto. */
  outrasHipoteses: Hipotese[]
  relacoes: Relacoes
  bibliografia: ReferenciaBibliografica[]
  /** Os grupos de cima do objeto (nunca uma subcoleção), na ordem dos itens. */
  grupos: { id: string; titulo: string }[]
  /** «No livro»: onde o objeto está em cada livro, com a subcoleção quando há (schema 9). */
  noLivro: NoLivro[]
}

/** Um lugar do objeto no livro: a obra, o volume, o período, o grupo de cima e a subcoleção (null fora dela ou num pacote 5–8). */
export interface NoLivro {
  /** O item do objeto que está neste lugar (o «Ler no livro» da linha do catálogo abre o passo dele; Tarefa 5 da leitura). */
  itemId: string
  publicacao: string
  volume: string
  periodo: string | null
  /** O grupo de cima: `numero` e `subcolecoes` para o número do livro antes do título (decisão 81, `tituloDoGrupo`). */
  grupo: { id: string; titulo: string; tituloDe: string; numero: string | null; subcolecoes: number }
  /** `soEla`: a seção é só desta peça (o catálogo em que cada tipo de moeda é uma; Wyssmann 2019): as setas da ficha andam pelo capítulo. */
  subcolecao: { id: string; numero: string; titulo: string; tituloDe: string; soEla?: true } | null
  /** A linha é de um livro em parágrafos (o GGG): sem período, e a seção com o número e ponto («1. …», Tarefa 26). */
  emParagrafos: boolean
  /** A linha é de um livro em capítulos (a Nunn; Tarefa 24a): o caminho pelos títulos do livro, como na leitura. */
  emCapitulos?: true
}

/** Um objeto numa grade ou lista (grupo, verbete, obra, sítio). */
export interface ObjetoResumo {
  numero: Numero
  itemId: string
  origem: string
  tipo: string | null
  /** O `tipo` é o nome da peça (`object_title`, plano 4), com o lugar e o número: no cartão ele aparece inteiro. */
  nomeada?: true
  /** O nome do sítio como o livro (ou a ficha SKC) o tem; as telas mostram o nome de agora (src/sitios/doUsuario.ts). */
  sitio: string | null
  /** O id do sítio (`<SIGLA>-<n>` do livro, ou `SI-…` numa ficha SKC); null sem sítio. */
  sitioId?: string | null
  /**
   * Os motivos da peça só da CSSL (O-6 de 04/12/2026; a certeza, 22/12/2026): o que a fonte afirma, ou até dois com dúvida,
   * cada um com o sinal dele. O cartão os põe ao lado do tipo.
   */
  motivos?: Motivo[]
  /** Num verbete: a certeza da hipótese que liga a peça a ele (a mais certa, se há várias); ausente quando a fonte afirma. */
  certezaDoTermo?: Exclude<Modalidade, 'asserted'>
  miniatura: string | null
  display_mode: ModoDeExibicao | null
  /** Objeto da camada do usuário (SKC), vindo da busca: sem itemId do pacote, miniatura nem modo de exibição. */
  skc?: true
  /** Objeto SKC com número provisório (Tarefa 9: ainda não confirmado por uma sincronização). */
  provisorio?: true
  /** Objeto SKC sem número (rascunho): `numero` é o id do registro. */
  semNumero?: true
  /** O SKC, Nr. do objeto SKC (decisão 38), se já tem. */
  nrSkc?: number
  /** O período pedido na ficha do objeto SKC (o do rascunho sem número; o filtro de período dos Sítios, 29/11/2026). */
  periodo?: CodigoDePeriodo | null
  /**
   * O achado do objeto é «do texto» (decisão 90.1): a marca no cartão do sítio e no mapa, com o trecho e o § de onde veio
   * (null quando o achado foi tirado do crédito, sem trecho). Ausente no achado comum.
   */
  achadoDoTexto?: { sigla: string; trechoId: string | null; paragrafo: number | null; emCapitulos?: true; noCapitulo?: LugarDoAchado }
  /**
   * A figura do livro em parágrafos sem tipo (sem campo 5; Tarefa 26, fix 1): o rótulo dela («GGG: 3a», decisão 39), que o cartão
   * mostra na linha do tipo. Fica fora de `tipo`, que é a faceta «Tipo» da Busca. Ausente nos outros objetos.
   */
  figura?: string
  /** O selo de catálogo do livro em capítulos sem imagem (tela 2 da Nunn): o cartão diz «sem figura no livro». */
  semFigura?: true
}

/**
 * Os §§ (`§N`) de um grupo do livro em parágrafos (Tarefa 26): os trechos dele (`author_group_passage` e a introdução) e, no
 * capítulo, os das seções. null num grupo de livro de catálogo (o IPIAO), que não tem §§.
 */
export interface IntervaloDeParagrafos {
  primeiro: number
  ultimo: number
  total: number
}

export interface Grupo {
  id: string
  publicacao: string
  volume: string
  ordinal: number
  /** Título em português, ou o alemão quando falta. */
  titulo: string
  tituloDe: string
  periodo: string | null
  caminho: string[]
  introducaoId: string | null
  objetos: number
  imagens: number
  hipoteses: number
  /** `peca`: a imagem é de uma peça (não uma figura do livro: mapa, planta, tabela). */
  /** `item`: o item da imagem, para abrir a peça (a capa do Início leva a ela; null onde não se sabe). */
  /** `numero`: o objeto da peça, para a capa seguir as imagens que o usuário mudou nele (src/imagens-usuario/capa.ts). */
  capa: { miniatura: string; display_mode: ModoDeExibicao | null; peca: boolean; item?: string | null; numero?: string } | null
  /** O grupo de cima de uma subcoleção (schema 9); null num grupo de cima. */
  paiId: string | null
  /**
   * Numa subcoleção, o número do sumário («1.1», «1.5–1.8»). No grupo de cima, o número do título do livro ('1') quando
   * ele tem subcoleções (decisão 81), e null nos outros e num pacote 5–8. Subcoleção ou grupo de cima: só por `paiId`.
   */
  numero: string | null
  /** Quantas subcoleções o grupo tem (0 numa subcoleção e num pacote 5–8). */
  subcolecoes: number
  /** Os §§ do grupo no livro em parágrafos (o capítulo conta os das seções); null fora dele. */
  paragrafos: IntervaloDeParagrafos | null
  /** Capítulo de texto de um livro de catálogo (o IPIAO): as páginas e quantas peças cita. Ausente no grupo com entradas. */
  texto?: CapituloDeTexto
  /** O grupo é de um livro em capítulos (a Nunn; Tarefa 24a): as Coleções o mostram como capítulo, seção ou bloco do catálogo. */
  emCapitulos?: true
  /** O título de cima que é só texto: a rota do texto dele, que a linha da página da obra abre logo (ver `leiturasDeCima`). */
  leitura?: string
  /** O capítulo de um volume de vários autores (Frevel, Pyschny e Cornelius 2014): quem o escreveu, «Silvia Schroer e Florian Lippke». */
  autores?: string
}

/** Uma subcoleção na lista do grupo e nas vizinhas («anterior», «próxima»). */
export interface SubcolecaoResumo {
  id: string
  numero: string
  /** Título em português, ou o alemão quando falta. */
  titulo: string
  tituloDe: string
  objetos: number
  /** Os §§ da seção (o livro em parágrafos); null fora dele. */
  paragrafos: IntervaloDeParagrafos | null
  /** A seção de um capítulo de texto (o IPIAO). */
  texto?: CapituloDeTexto
  /** A seção só de texto, sem peça: a rota do texto dela (a que é só um título, a do texto da seguinte). */
  leitura?: string
}

export interface TextoDaIntroducao {
  id: string
  texto: string | null
  original: string
  termos: Termo[]
}

/**
 * Uma Abbildung do livro em capítulos no grupo (Tarefa 25b da Nunn; decisão 106): não é peça; aparece no bloco «Abbildungen» do
 * capítulo ou da seção e abre a página dela (`/item/<itemId>`).
 */
export interface AbbildungDoGrupo {
  itemId: string
  /** «Nunn Abb. 5», como o livro imprime. */
  rotulo: string
  /** O título da legenda, sem o «Abb. 5:» (o português; sem ele, o alemão); null sem legenda. */
  titulo: string | null
  /** A língua do original (`'de'`, `'fr'`…) quando o título é o impresso, sem tradução. */
  lang?: string
}

/** O capítulo de texto de um livro de catálogo (o IPIAO: «I. Datação», «V. Referências bíblicas»): sem entradas próprias, com as páginas e as peças que cita. */
export interface CapituloDeTexto {
  paginas: { de: number; ate: number } | null
  /** Quantas peças o texto dele (e o das seções) cita. */
  citadas: number
}

export interface GrupoDetalhe extends Omit<Grupo, 'subcolecoes'> {
  /** Os trechos da introdução, em ordem; vazio = sem introdução. */
  introducao: TextoDaIntroducao[]
  /** As peças (no livro em capítulos, sem as Abbildungen, que vêm em `abbildungen`). */
  itens: ObjetoResumo[]
  /** As peças que o capítulo de texto cita (o IPIAO), na ordem do texto; ausente fora dele. */
  citadas?: ObjetoResumo[]
  /** As Abbildungen do capítulo ou da seção do livro em capítulos, à parte das peças (Tarefa 25b da Nunn); [] ou ausente fora dele. */
  abbildungen?: AbbildungDoGrupo[]
  /** A outra versão do capítulo (o artigo de que ele veio, ou o capítulo que substitui o artigo; src/leitura/versaoNova.ts). */
  versao?: VersaoDaSecao | null
  /** O da outra obra que diz quase o mesmo (a tese e o livro; 24/12/2026). */
  paralelos?: CapituloParalelo[]
  /** As subcoleções do grupo, em ordem (vazio numa subcoleção e num pacote 5–8). */
  subcolecoes: SubcolecaoResumo[]
  /** O grupo de cima, numa subcoleção (com `numero` e `subcolecoes` para `tituloDoGrupo`). */
  pai: { id: string; titulo: string; tituloDe: string; numero: string | null; subcolecoes: number } | null
  /** A posição da subcoleção entre as do pai (1 a total); null num grupo de cima. */
  posicao: { n: number; total: number } | null
  anterior: SubcolecaoResumo | null
  proxima: SubcolecaoResumo | null
  /** Os §§ do próprio grupo, com a primeira frase (o português, ou o original), em ordem: «§§ desta seção». Vazio fora do livro em parágrafos. */
  paragrafosDaSecao: { numero: number; frase: string | null }[]
}

export type ContextoDeNavegacao = { tipo: 'grupo'; id: string } | { tipo: 'lista'; ids: string[] }

export interface Vizinhos {
  anterior: Numero | null
  proximo: Numero | null
  /** 1 a total. */
  posicao: number
  total: number
}

export interface VerbeteResumo {
  id: string
  tipo: 'concept' | 'name' | 'technical'
  pt: string | null
  de: string | null
  status: 'proposed' | 'approved'
}

/** Um verbete na lista do Glossário: o resumo, o inglês (a busca da lista) e quantos objetos ele tem. */
export interface VerbeteDaLista extends VerbeteResumo {
  en: string | null
  /** A faceta (o código de `glossary_facet`; facetas do glossário, 18/12/2026); nula sem faceta ou num pacote sem facetas. */
  faceta?: string | null
  /** O termo mais amplo (o pai) e o tipo da relação com ele (`broader_type`). */
  pai?: string | null
  relacao?: RelacaoComPai | null
  /** O que o filtro da lista acha além do `pt`, `de` e `en`: árabe, hebraico, as outras línguas e as variantes (fix round 1 da Tarefa 12). */
  formas: string[]
  /** Objetos com hipótese no termo, mais os achados no sítio cujo nome é este verbete (o mesmo de `Verbete.objetos`). */
  objetos: number
}

export interface Verbete extends VerbeteResumo {
  ptTexto: string | null
  ptProposta: string | null
  genero: 'm' | 'f' | null
  numeroGramatical: 'sg' | 'pl' | null
  en: string | null
  ar: string | null
  he: string | null
  variantes: string[]
  /** As formas em outras línguas (pacote 10, `glossary_entry.other_forms`), na ordem; [] sem elas. */
  outras: { lingua: string; forma: string }[]
  definicao: string | null
  pai: { id: string; pt: string | null } | null
  iconclass: { notacao: string; pt: string | null; de: string | null; en: string | null }[]
  sssl: { codigo: string; rotulo: string | null }[]
  hipoteses: Hipotese[]
  objetos: ObjetoResumo[]
  /** O verbete é um nome pessoal das inscrições (camada dos nomes): as linhas dele; null nos outros verbetes. */
  nomePessoal: NomePessoalDoVerbete | null
  /** No verbete de um elemento teofórico («-yhw») ou de uma divindade («JHWH»): os nomes pessoais com ele; [] nos outros. */
  nomesComElemento: { id: string; pt: string; he: string | null; transliteracao: string; elemento: string }[]
}

export interface NomePessoalDoVerbete {
  linguas: string[]
  transliteracao: string
  /** O verbete da grafia principal do mesmo nome (-yhw / -yh / -yw), quando é outro. */
  lema: { id: string; pt: string } | null
  noOnomasticon: number
  foraDaCssl: string | null
  elementos: { glId: string; forma: string; he: string | null; posicao: string; divindade: { id: string; pt: string } | null; fonte: string; incerto: boolean }[]
}

export interface ObraResumo {
  id: string
  /** Primeira citação curta ("Autor 1999"). */
  curta: string | null
  titulo: string | null
  /** `bib_entry.origin`: a publicação («TESTE I») ou 'SKC' (a obra do usuário publicada, pacote 10). */
  origem: string | null
  /** Objetos que citam a obra. */
  objetos: number
  /** Todas as citações curtas da obra, de todas as publicações, sem repetir (para as obras parecidas da Nova obra). */
  curtas: string[]
  /** O CSL JSON (`bib_entry.csl_json`), ou null. */
  csl: Record<string, unknown> | null
}

export interface Obra extends Omit<ObraResumo, 'objetos'> {
  chicago: string | null
  chicagoHtml: string | null
  /** Sigla → citações curtas como impressas nessa publicação. */
  citadaComo: Record<string, string[]>
  objetos: ObjetoResumo[]
}

export interface SitioResumo {
  id: string
  nome: string
  literal: string
  glId: string | null
  lat: number | null
  lon: number | null
  /** A região: o verbete-pai (`glossary_entry.parent_id`) do verbete que dá nome ao sítio; null quando não há (R18). */
  regiao: { id: string; nome: string } | null
  objetos: number
  /**
   * A coordenada é a da cidade ou aldeia vizinha, não a do sítio (as pesquisadas em 18/12/2026; a nota da coordenada começa
   * com «aproximada:»). O mapa mostra o ponto vazado e tracejado.
   */
  aproximada?: boolean
}

export interface Sitio extends Omit<SitioResumo, 'objetos'> {
  gradeRef: string | null
  metodo: 'grid' | 'gazetteer' | null
  fonteDaCoordenada: string | null
  notaDaCoordenada: string | null
  nota: string | null
  objetos: ObjetoResumo[]
}

export interface Regiao {
  /** Número no pacote; `RG-…` numa região da camada do usuário (src/imagens-usuario/regioes.ts). */
  id: number | string
  elementoId: string
  /** Rótulo em português, ou o do texto quando falta. */
  elemento: string
  elementoDe: string
  /** Como no banco: `<polygon points="x,y …"/>`, coordenadas de 0 a 1 (R4). */
  selector: string
  pontos: [number, number][]
}

/** Um trecho do texto da fonte, como impresso (o alemão do livro; no livro digitalizado, o corrigido), e o id dele no pacote. */
export interface TrechoDaFonte {
  id: string
  texto: string
  /**
   * O caminho de títulos onde o trecho começa (`passage.heading_path`, pacote 12), do mais externo ao mais interno, sem a sigla
   * (que os livros em parágrafos e em capítulos gravam no nível 0); null sem ele (a descrição do catálogo, um pacote 5–11; o []
   * vale como null).
   */
  caminho: string[] | null
}

/**
 * Uma correção do texto digitalizado (`correcao_de_leitura`, pacote 11): o trecho [inicio, fim) do texto corrigido, como foi
 * lido (`lido`) e a regra (PL, AYIN, ACENTO…). Nas consultas, `inicio` e `fim` já vêm em posições UTF-16 de `texto` (o pacote
 * os grava em code points; `correcoesEmUtf16`), prontos para `slice`.
 */
export interface CorrecaoDeLeitura {
  inicio: number
  fim: number
  lido: string
  regra: string
}

/** Um trecho (texto corrido ou nota) de um § do livro em parágrafos, nas três línguas. */
export interface TrechoDoParagrafo extends TrechoDaFonte {
  /** `passage.ordinal`: a posição do trecho no §; numa nota, o número da nota. */
  ordinal: number
  pagina: number | null
  /** O português renderizado (sem marcadores; `unit_pt_render`); null sem tradução. */
  portugues: string | null
  /** Os verbetes no português, em CODE POINTS (como em `Leitura.termos`). */
  termos: Termo[]
  estado: EstadoDaTraducao | null
  desatualizada: boolean
  /** O inglês da tradução (o GGIG) alinhado a este trecho (`aligned_passage`, noutro banco); vários juntos por espaço; null sem. */
  ingles: string | null
  /** As correções de leitura do trecho, em UTF-16 de `texto`, na ordem do texto. */
  correcoes: CorrecaoDeLeitura[]
  /** As correções de leitura do inglês (no banco da tradução), em UTF-16 de `ingles` (o juntado), na ordem do texto. */
  correcoesDoIngles: CorrecaoDeLeitura[]
  /** A página do inglês alinhado (`passage.page` no banco da tradução; a primeira, quando vários se juntam); null sem. */
  paginaDoIngles: number | null
  /** A língua do original do trecho (`passage.language`), quando não é a da obra: os artigos do usuário em português. */
  lingua?: string
  /** O negrito, o itálico e a citação recuada do livro neste trecho (src/texto/letraDoLivro.ts). */
  letra?: LetraDoLivro
  /** As obras da bibliografia que o trecho cita, como ele as escreve (`bib_ref.passage_id`). */
  obras?: readonly ObraDaLista[]
  /** O que o artigo de que o capítulo veio diz de outro modo aqui (src/leitura/versaoNova.ts). */
  diferencas?: readonly DiferencaDoArtigo[]
}

/** Um grupo da autora no caminho do § (o capítulo e a seção), com o título em português, para o link. */
export interface GrupoNoCaminho {
  id: string
  /** «I. Época de teste…» (o grupo de cima, `tituloDoGrupo`), «1. Selos de prova…» (a subcoleção, com o número). */
  rotulo: string
}

/** A seção em que o § está (o grupo mais interno: a subcoleção ou, fora dela, o capítulo) e os §§ dela, em ordem (decisão 91, a8). */
export interface SecaoDoParagrafo {
  id: string
  /** É uma subcoleção («da seção»), não o grupo de cima («do capítulo»). */
  subcolecao: boolean
  paragrafos: number[]
}

/** O § vizinho: o número e a primeira frase (do português, ou do original sem tradução). */
export interface VizinhoDoParagrafo {
  numero: number
  frase: string | null
}

/** Uma figura que o § cita (`passage_item 'mentions'`): o item, o objeto dele e o número e a letra no livro (os links do texto). */
export interface ReferenciaDoParagrafo {
  itemId: string
  objeto: Numero
  numero: number
  sufixo: string
  /**
   * O volume do item citado («II»; a leitura, fix final m2): a numeração do catálogo é única na obra, e a remissão a outro
   * volume diz o volume dele no nome acessível. Sem o campo (o §), o volume do passo.
   */
  volume?: string
}

/** Um § do livro em parágrafos (rota `/paragrafo/:sigla/:numero`). */
export interface ParagrafoDetalhe {
  sigla: string
  numero: number
  /** O ano da publicação (o «TESTEG 2021» do trilho do alemão); null sem. */
  ano: number | null
  /** A tradução inglesa aberta (`publication.translation_of`, o GGIG); null sem. */
  traducao: { sigla: string; ano: number | null } | null
  /**
   * O caminho do grupo (a subcoleção, quando há) em que o § está, do livro ao título mais interno, em PORTUGUÊS (Tarefa 25):
   * a obra e os `grupos`; [] fora de grupo.
   */
  caminho: string[]
  /** Os grupos do caminho, do de cima ao mais interno, para os links. */
  grupos: GrupoNoCaminho[]
  /** A seção do § e os §§ dela; null fora de grupo. */
  secao: SecaoDoParagrafo | null
  /** As figuras que o § cita, item por item (mais de um item pode ser o mesmo objeto). */
  referencias: ReferenciaDoParagrafo[]
  /** O texto corrido, em ordem. */
  trechos: TrechoDoParagrafo[]
  /** As notas do §, em ordem. */
  notas: TrechoDoParagrafo[]
  /** As figuras citadas no § (`passage_item 'mentions'`), uma por objeto, na ordem das fontes. */
  figuras: ObjetoResumo[]
  /**
   * As hipóteses sustentadas por um trecho ou uma nota do § (`hypothesis.passage_id`; segunda passada do GGG, q8), na ordem de
   * leitura (os trechos, depois as notas; em cada um, pela posição da citação): a citação em `texto` (code points) e o alvo,
   * uma figura citada no § ou um elemento dela. [] no § sem hipótese (e no pacote de antes).
   */
  hipoteses: Hipotese[]
  anterior: VizinhoDoParagrafo | null
  seguinte: VizinhoDoParagrafo | null
}

/** Um § que cita uma figura (`paragrafosQueCitam`): «Discutida em». */
export interface ParagrafoQueCita {
  sigla: string
  numero: number
  /** O primeiro trecho do § que cita a figura. */
  trechoId: string
  /** A frase do § que cita a figura (decisão 91, a3). */
  frase: string
  /** 'pt': a frase é do português; 'original': do texto do livro (o trecho não tem tradução, ou ela não deixou achar a frase). */
  lingua: 'pt' | 'original'
  /** O caminho do §, em português, como `ParagrafoDetalhe.caminho` (a obra primeiro). */
  caminho: string[]
}

/**
 * Um livro em parágrafos (o GGG) ou a tradução dele (o GGIG) como obra da Bibliografia (Tarefa 26): a obra igual da
 * Bibliografia comum (mesmo título e ano), ou uma entrada própria `LIVRO-<sigla>`, com os números do livro.
 */
export interface LivroNaBibliografia {
  sigla: string
  /** O id na Bibliografia (a rota `/obra/:id`): o `bib_entry` igual, ou `LIVRO-<sigla>`. */
  obraId: string
  /** «Autora – Autor 2010»: os sobrenomes e o ano do CSL da publicação. */
  curta: string
  titulo: string
  csl: Record<string, unknown> | null
  /** A sigla do original, numa tradução (`publication.translation_of`). */
  traducaoDe: string | null
  /** A sigla da tradução aberta do livro. */
  traducao: string | null
  /** Os capítulos (os grupos de cima), os §§ (`§N`) e as figuras do próprio livro. */
  capitulos: number
  paragrafos: number
  figuras: number
  /** O primeiro § (o «Ler o § 1»); null sem §§. */
  primeiro: number | null
}

// ---------------------------------------------------------------------------
// A leitura de uma obra de catálogo (o IPIAO no formato do §; src/banco/leitura.ts)
// ---------------------------------------------------------------------------

/** Uma obra de catálogo que se lê do começo ao fim (`obrasDeLeitura`): os volumes na ordem de `volume.ordinal`. */
export interface ObraDeLeitura {
  sigla: string
  /** `rotulo`: «TESTE I»; `primeiro`: a rota do 1º passo do volume. */
  volumes: { volume: string; rotulo: string; primeiro: string }[]
}

/** Uma linha DE | PT de um passo: um trecho de introdução, a descrição de uma entrada ou um campo dela. */
export interface LinhaDaLeitura {
  /** `passage.id` (o trecho ou a descrição) ou `catalog_field.unit_id` (o campo). */
  id: string
  /** «Descrição», «3 · Local e contexto do achado», …, «Mapa» (a legenda); null no texto corrido. */
  rotulo: string | null
  /** O original (na língua da obra: o alemão, o francês da MAQ, o inglês da KATZ). */
  texto: string
  /** O português renderizado (`unit_pt_render`); null sem tradução. */
  portugues: string | null
  /** Os verbetes no português, em CODE POINTS. */
  termos: Termo[]
  estado: EstadoDaTraducao | null
  desatualizada: boolean
  /** O caminho de títulos do trecho (`TrechoDaFonte.caminho`; q6 da decisão 93); ausente ou null sem ele. */
  /** O caminho de títulos do trecho (`TrechoDaFonte.caminho`; q6 da decisão 93); ausente ou null sem ele. */
  caminho?: string[] | null
  /** As obras da lista «Literatur» (`src/leitura/listaDeLiteratura.ts`); ausente nos outros trechos. */
  obras?: { bruto: string; bibId: string }[]
  /**
   * Só na legenda (`caption`, a linha «Mapa»): as entradas do catálogo (itemIds) cujos sítios o mapa do app mostra sob a linha,
   * as da parte do livro que a legenda abre (desenho «O IPIAO lido no formato do §», § 9).
   */
  mapa?: { entradas: string[] }
  /**
   * Os títulos que começam nesta linha, dentro do passo (q6 da decisão 93, tela 6 da Nunn): o alemão impresso e o título na
   * língua da página (o português, ou o alemão sem tradução). Ausente sem eles.
   */
  cabecalhos?: { de: string; pt: TituloNaLingua }[]
  /** As medidas da entrada do livro em capítulos: a escala da prancha («(prancha 2:1)»), mostrada à parte no português. */
  escala?: string | null
}

/** Um título na língua da página: o português, ou o original impresso (com `lang`: a língua da obra, src/banco/linguas.ts). */
export interface TituloNaLingua {
  texto: string
  lang?: string
}

/** Uma parte da trilha do passo (src/leitura/trilha.ts): o grupo (link), o título com a rota da 1ª seção dele, ou só o título. */
export interface ParteDaTrilha {
  rotulo: string
  /** A língua do original, quando o rótulo é o título impresso sem tradução. */
  lang?: string
  grupo?: string
  rota?: string
}

/** O passo vizinho (‹ ›): a rota, o rótulo («p. 10», «TESTE I: 2»), o tipo e a primeira frase (do português, ou do original). */
export interface VizinhoDaLeitura {
  rota: string
  rotulo: string
  tipo: TipoDeTexto | 'entrada'
  frase: string | null
}

/** Um passo da leitura (rotas `/ler/:sigla/trecho/:id` e `/ler/:sigla/entrada/:chave`). */
export interface PassoDetalhe {
  sigla: string
  /** A língua do original da obra (`publication.language`: «de», «fr» na MAQ, «en» na KATZ; src/banco/linguas.ts). */
  lingua: string
  volume: string
  /** «TESTE I». */
  obra: string
  /** O ano do volume (`volume.year`; sem ele, o da publicação): «TESTE I 2020, p. 11» no alemão. null sem ano no pacote. */
  ano: number | null
  tipo: 'texto' | 'entrada'
  rotuloDoTipo: TipoDeTexto | 'entrada'
  /** «TESTE I, p. 10» (texto) ou «TESTE I: 1» (entrada, decisão 39). */
  titulo: string
  /** A página impressa: a do locator, no texto; `text_page` mais o deslocamento de `volume.page_offsets`, na entrada. */
  pagina: number | null
  /** O caminho do grupo do passo, em português, como `ParagrafoDetalhe.caminho` ([] fora de grupo). */
  caminho: string[]
  grupos: GrupoNoCaminho[]
  linhas: LinhaDaLeitura[]
  /** As figuras citadas (`passage_item 'mentions'` dos trechos do passo, ou da descrição), uma por objeto, na ordem das fontes. */
  figuras: ObjetoResumo[]
  /** A peça da entrada (o objeto dela), no passo de entrada; null no texto. */
  entrada: ObjetoResumo | null
  /**
   * As menções do passo (`passage_item 'mentions'` dos trechos, ou da descrição, sem a própria entrada), item por item, com o
   * objeto: os números do catálogo citados no texto viram links (como `ParagrafoDetalhe.referencias`).
   */
  referencias: ReferenciaDoParagrafo[]
  /** k de m no bloco (texto) ou entre as entradas do grupo ou da subcoleção (entrada). */
  posicao: { n: number; total: number; de: 'bloco' | 'grupo' | 'subcolecao' }
  /** A rota do 1º passo do bloco, ou da 1ª entrada do grupo, quando `posicao.n` > 1; null no primeiro. */
  inicio: string | null
  /** O trecho pedido por `/trecho/:id`, para rolar até ele; null na entrada. */
  alvo: string | null
  anterior: VizinhoDaLeitura | null
  seguinte: VizinhoDaLeitura | null
  /** No passo de texto do livro em capítulos, a seção inteira (`secaoDaObra`); null nos outros passos. */
  secao?: SecaoDetalhe | null
  /**
   * A trilha (Tarefa 23 da Nunn): os títulos do caminho do passo e os grupos dele, em português (src/leitura/trilha.ts). No
   * catálogo com grupo, só os grupos (como antes); sem grupo, os títulos da parte (tela 6); no livro em capítulos, o capítulo,
   * os títulos e as subcoleções até o título acima da seção (tela 1).
   */
  trilha?: ParteDaTrilha[]
  /** O título da seção do livro em capítulos, abaixo do título do passo (decisão 110, q1 A); null sem ele. */
  subtitulo?: TituloNaLingua | null
  /** O título acima da seção (o das irmãs: «III. Figuras sentadas»), para a meta «seção 2 de 3 de «…»». */
  conjunto?: TituloNaLingua | null
  /** A entrada do livro em capítulos num bloco do catálogo: «A. I. 1» e a faixa dos apelidos («Gl. 1–20»). */
  bloco?: { rotulo: string; faixa: string | null } | null
  /** O rótulo da imagem da entrada do livro em capítulos: o livro e o apelido de prancha («Nunn Tf. 44,12»). */
  prancha?: string | null
  /** A entrada do catálogo sem figura no livro (o selo só em texto; tela 1c da Nunn). */
  semFigura?: boolean
}

// ---------------------------------------------------------------------------
// O livro em capítulos (a Nunn; Tarefa 22 da Nunn; src/banco/leitura.ts, `secaoDaObra` e `secoesQueCitam`)
// ---------------------------------------------------------------------------

/** Uma peça que a seção cita: a referência do § mais a série e os apelidos (os links «Tf. 9,1», «Nr. 12» do texto). */
export interface ReferenciaDaSecao extends ReferenciaDoParagrafo {
  /** G, R, S, T, K; '' na Abb. */
  serie: string
  apelidos: string[]
  /** Os trechos da seção que a citam (`passage_item`); sem o campo, vale para a seção inteira. */
  trechos?: string[]
}

/**
 * Uma remissão de um trecho a outro livro ou volume (`passage_ref`): a do livro em capítulos ao § do livro em parágrafos
 * (`target_volume` = a sigla dele, `target_passage` = o id inteiro do trecho), ou a outro volume da mesma obra.
 */
export interface RemissaoDaSecao {
  trechoId: string
  /** Como impressa («Autorin 2021, 6»). */
  bruto: string
  /** A sigla do livro (ou o volume da mesma obra) da remissão (`target_volume`). */
  sigla: string
  pagina: number
  /** O trecho de destino (`target_passage`); null sem ele (pendente, ou página sem trecho). */
  trechoAlvo: string | null
  /** A rota do destino: o § (`/paragrafo/…`) ou o passo da leitura que o contém; null quando o pacote não tem o destino. */
  rota: string | null
}

/** Uma seção do livro em capítulos (`secaoDaObra`; o passo de texto da leitura dele): como o § do livro em parágrafos. */
export interface SecaoDetalhe {
  sigla: string
  /** «K2.B.III.2», «K2» (o texto do capítulo antes da 1ª seção), «ANH.<sítio>». */
  localizador: string
  ano: number | null
  /** «Kap. 2 · B. III. 2» (decisão 110, q1 A e q8), «Anhang · Tell X». */
  titulo: string
  /** O título impresso da seção (o último do caminho: «2. Musterfiguren mit Kind», o sítio); null no texto do capítulo. */
  tituloDaSecao: string | null
  /** 'apendice': o sítio do Anhang. */
  rotulo: 'secao' | 'apendice'
  /** O título da seção em inglês, no artigo do usuário que tem tradução inglesa. */
  tituloEmIngles?: string
  /** O inglês é o da edição publicada (o Keel), e não uma tradução feita para o app. */
  edicaoInglesa?: { ano: string; referencia: string }
  /** O caminho de títulos impresso, sem a sigla, do capítulo à seção. */
  caminho: string[]
  /** Os grupos da autora da seção (o capítulo e a subcoleção), em português, para a trilha. */
  grupos: GrupoNoCaminho[]
  /** As páginas impressas do texto corrido da seção. */
  paginas: { primeira: number | null; ultima: number | null }
  /** O texto corrido, em ordem. */
  trechos: TrechoDoParagrafo[]
  /** As legendas das Abb. da seção. */
  legendas: TrechoDoParagrafo[]
  /** As notas do capítulo que a seção chama, em ordem (`ordinal` = o número da nota no capítulo). */
  notas: TrechoDoParagrafo[]
  /** As peças citadas (`passage_item 'mentions'`), item por item, em ordem de série, número e letra. */
  referencias: ReferenciaDaSecao[]
  /** As peças citadas, uma por objeto, na ordem das fontes. */
  figuras: ObjetoResumo[]
  remissoes: RemissaoDaSecao[]
  /**
   * As hipóteses sustentadas por um trecho, uma legenda ou uma nota da seção (`hypothesis.passage_id`; segunda passada da Nunn,
   * n8), na ordem de leitura (os trechos, as legendas, depois as notas; em cada um, pela posição da citação), como as do §
   * (`ParagrafoDetalhe.hipoteses`). [] na seção sem hipótese (e no pacote de antes).
   */
  hipoteses: Hipotese[]
  /**
   * As peças das hipóteses que a seção não cita (fora de `figuras`), uma por objeto: a figura de subtipo de que fala a hipótese
   * da seção do tipo-pai (regra s2). A prévia da citação tira daqui o rótulo da peça. [] quando todas as peças estão citadas.
   */
  alvos: ObjetoResumo[]
  /** k de m entre as seções irmãs (o mesmo título acima); `de`: esse título («III. …», «Anhang»), null no texto do capítulo. */
  posicao: { n: number; total: number; de: string | null }
  /** A rota da seção na leitura (`/ler/<sigla>/trecho/<1º trecho>`). */
  rota: string
  /** Os passos vizinhos da leitura do livro (seções e entradas), para ‹ ›. */
  anterior: VizinhoDaLeitura | null
  seguinte: VizinhoDaLeitura | null
  /** A outra versão do texto (o artigo de que o capítulo veio, ou o capítulo que o substitui) e o que o título dele diz de outro modo. */
  versao?: VersaoDaSecao | null
  /** O da outra obra que diz quase o mesmo (a tese e o livro; 24/12/2026). */
  paralelos?: CapituloParalelo[]
  diferencasDoTitulo?: readonly DiferencaDoArtigo[]
}

/** Uma seção (ou o sítio do Anhang) que cita a peça (`secoesQueCitam`): «Discutida em» (tela 3 da Nunn). */
export interface SecaoQueCita {
  sigla: string
  localizador: string
  /** «Kap. 2 · B. III. 2», «Anhang · Tell X». */
  titulo: string
  /** O primeiro trecho da seção (texto corrido, depois as notas) que cita a peça. */
  trechoId: string
  /** A frase que cita a peça (pelo apelido dela); sem achar, a primeira do trecho. */
  frase: string
  lingua: 'pt' | 'original'
  /** O caminho de títulos impresso da seção, sem a sigla. */
  caminho: string[]
  /**
   * O caminho da seção em português, como a leitura o mostra (a trilha e o título da seção; no Anhang, só o Apêndice): a linha
   * embaixo da frase em «Discutida em» (tela 3 da Nunn; Tarefa 24a).
   */
  trilha: string[]
  /** A rota da leitura, rolada até o trecho. */
  rota: string
}

/**
 * O tipo da relação de um verbete com o termo mais amplo (facetas do glossário, 18/12/2026; ISO 25964): «é um tipo de»
 * (genérica), «é um exemplo de» (instância: um nome sob um conceito) ou «interpreta» (uma interpretação sob o motivo que ela
 * interpreta; fica em «Interpretações», fora da árvore do motivo).
 */
export type RelacaoComPai = 'generica' | 'instancia' | 'interpreta'

/** Uma faceta ou subfaceta do glossário (`glossary_facet`). */
export interface FacetaDoGlossario {
  codigo: string
  rotulo: string
  /** A faceta de cima, numa subfaceta. */
  pai: string | null
  ordem: number
}

/** De onde veio a faceta de um verbete (`facet_source`). */
export type OrigemDaFaceta = 'sssl' | 'iconclass' | 'herdada' | 'nivel' | 'nome_pessoal' | 'decisao' | 'usuario'

/** Um termo ligado a outro, com quantos objetos (os dele e os dos de baixo, ou os em comum, nos relacionados). */
export interface TermoComObjetos {
  id: string
  rotulo: string
  objetos: number
}

/** O lugar do verbete no tesauro (facetas do glossário, 18/12/2026). */
export interface LugarNoTesauro {
  /** A faceta e, se for subfaceta, a de cima; nula sem faceta ou num pacote sem facetas. */
  faceta: { codigo: string; rotulo: string; acima: { codigo: string; rotulo: string } | null } | null
  origem: OrigemDaFaceta | null
  relacao: RelacaoComPai | null
  /** Do termo mais alto ao mais amplo deste (o pai), para a trilha. */
  ancestrais: { id: string; rotulo: string }[]
  /** Os termos abaixo pela relação «interpreta». */
  interpretacoes: TermoComObjetos[]
  /** Os relacionados sugeridos pelos objetos em comum (`glossary_related`): `objetos` é quantos em comum. */
  sugeridos: TermoComObjetos[]
  /** Os relacionados que a pessoa ligou e que o `user-import` já levou ao pacote (`glossary_related.origem = 'usuario'`). */
  ligadosNoPacote: TermoComObjetos[]
}
