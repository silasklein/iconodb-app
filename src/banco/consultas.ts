/**
 * As consultas do app. É o único lugar com SQL de leitura (além da busca, Tarefa 6);
 * as telas chamam estas funções e recebem objetos de src/banco/tipos.ts.
 *
 * comum.sqlite é `main`; cada publicação do pacote é um esquema `pub_<SIGLA>`. As
 * tabelas de publicação são lidas por UNION ALL sobre todos os esquemas abertos.
 * Os deslocamentos de texto ficam em code points (ver tipos.ts).
 *
 * As consultas moram em src/banco/consultas/, uma parte por assunto (24/12/2026); aqui fica a porta por onde se importam.
 */
export * from './tipos'
export {
  apelidoDoRotulo,
  caminhoDoTrecho,
  colunaDoCaminho,
  colunasUnidas,
  livrosEmCapitulos,
  objetosUnidos,
  origensDosItens,
  primeiraFrase,
  temColuna,
  temElementosNosFragmentos,
  temNivelAutomatico,
  temPalavrasNasInscricoes,
  temSubcolecoes,
  temTabelaDaCssl,
  temTitulosComoVerbetes,
  termos,
} from './consultas/base'
export { imagensDosObjetos } from './consultas/imagensDosObjetos'
export { numerosDosItens, pecasEntre, resumosDosItens, resumosDosObjetos } from './consultas/resumos'
export {
  chaveDoSitio,
  type IntroducaoDoSitio,
  introducoesDosSitios,
  type PecaDoSitioVizinho,
  PREFIXO_DO_GRUPO_DA_CSSL,
  PREFIXO_DO_ITEM_DA_CSSL,
  PREFIXO_DO_SITIO_DA_CSSL,
  primeiraPecaDaCssl,
  sitiosVizinhosDaCssl,
} from './consultas/cssl'
export { esquemasComTipo, SQL_PECAS_DO_TIPO } from './consultas/base'
export { hipotese, hipotesesDosTrechos, ITEM_DA_HIPOTESE_DA_CSSL, ordenarHipoteses, porNivel, temHipotesesDaCssl, textoDaHipotese } from './consultas/hipoteses'
export {
  chicagoDasObras,
  type CitacaoDoPacote,
  citacoesNaoResolvidasNoPacote,
  contagens,
  type ElementoSemRegiao,
  elementosSemRegiaoNoPacote,
  type LinhaDaFila,
  linhasDaFila,
  type LugarDoCaso,
  lugaresDosCasos,
  numerosDosTrechos,
  type OndeAparece,
  ondeApareceACitacao,
  type TraducaoNaoRevisada,
  traducoesNaoRevisadasNoPacote,
  verbetesAReverNoPacote,
} from './consultas/revisao'
export { grupo, grupos, tituloDaLegenda, vizinhos } from './consultas/grupos'
export { escolhasDosNomes, type EscolhasDosNomes, formasDosVerbetesDosNomes, itensDosNomes, temNomesNoPacote } from './consultas/nomes'
export { type InscricaoDoLivro, inscricoesDosLivros, leituraDoCorpus, type LeituraDoCorpus } from './consultas/inscricoes'
export { type ChaveDoNoLivro, compararNoLivro, item } from './consultas/item'
export {
  abaixoNaHierarquia,
  amostraDoVerbete,
  type AmostraDoVerbete,
  facetasDoGlossario,
  formasDosVerbetes,
  lugarNoTesauro,
  objetosDosTermos,
  temFacetas,
  type TermoMaisEspecifico,
  termosMaisEspecificos,
  verbete,
  objetosDosVerbetes, verbetes, verbetesSemContagem,
} from './consultas/glossario'
export { livrosNaBibliografia, objetosDasObrasComLigados, obra, obraNoApp, obras, paginasQueFaltam } from './consultas/obras'
export {
  type ClasseComFonte,
  classeDoObjetoNoPacote,
  classesDosObjetos,
  grafiasDoPacote,
  nomeDeSitioParaExibir,
  numerosDosObjetosNasArvores,
  objetosDoPacotePorSitio,
  objetosDosSitios,
  objetosDosSitiosPorPeriodo,
  paresSugeridos,
  partesDoPacote,
  redirecionamentos,
  sitio,
  sitios,
  tabelaDoComum,
} from './consultas/sitios'
export {
  type DadosDoLivroParaRegioes,
  type ElementoDoObjeto,
  elementosDoObjeto,
  fontesDosObjetos,
  imagem,
  localizadoresDosObjetos,
  numerosDosObjetos,
  pontosDoSeletor,
  quantasImagensDoObjeto,
  type RegiaoDoLivroParaExportar,
  regioes,
  regioesDoLivro,
  regioesDoLivroParaExportar,
  tabelaDosObjetos,
} from './consultas/regioes'
export {
  type AlvoDoPacote,
  alvosDoPacote,
  apelidosDosItens,
  objetosDasFontes,
  obrasDoPacote,
  type TipoDeAlvoDoPacote,
  trechosDaFonte,
  trechosDoLivro,
  trechosDoObjeto,
} from './consultas/alvos'
export { caminhoDasLinhas, caminhoDoGrupo, type CaminhoDoTrecho, livrosEmParagrafos, paragrafo, paragrafosQueCitam, trilhasDosParagrafos } from './consultas/paragrafos'
export { type Extras, extrasDosObjetos, type ExtrasDoObjeto, todosOsNumeros, type VerbeteComFaceta, verbetesParaEscolher } from './consultas/filtros'
