import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router'
import { formatarLocalizador } from '../banco/referencias'
import { hipotese, textoDaHipotese } from '../banco/consultas'
import { rotaDaOrigem } from '../banco/leitura'
import { LinkComOrigem } from '../app/OrigemDosLinks'
import type { Hipotese, Modalidade, Nivel } from '../banco/tipos'
import { nomeDaLingua } from '../banco/linguas'
import { marcaDoLivro } from '../leitura/rotulos'
import { caminhoDaBusca } from '../busca/url'
import { useFormasEmUso, useNomeVivo } from '../glossario/doUsuario'
import { ConteudoSkc, nomeDaHipoteseSkc, useHipoteseSkc, type TextosDasLeituras } from '../hipoteses/ConteudoSkc'
import { eHipoteseSkc } from '../hipoteses/modelo'
import { comNivelRevisto, useNiveisDaCamada } from '../hipoteses/niveis'
import { usePosicao } from '../hipoteses/doUsuario'
import { marcarConferida } from '../hipoteses/operacoes'
import { NivelDaHipotese } from '../hipoteses/NivelDaHipotese'
import { PosicaoNaHipotese } from '../hipoteses/PosicaoNaHipotese'
import { AvisoDeErro } from '../ui/AvisoDeErro'
import { MarcadorDeNivel } from '../ui/MarcadorDeNivel'
import { IconButton } from '../ui/IconButton'
import { LerTudo } from '../ui/LerTudo'
import { SinalDeCerteza } from '../ui/SinalDeCerteza'
import { useCarregar } from '../ui/useCarregar'
import { CascaDoPainel } from './CascaDoPainel'
import { fraseDaHipotese } from './fraseDaFonte'
import {
  autores,
  nomeDaHipotese,
  ROTULO_DA_MODALIDADE,
  ROTULO_DA_RELIGIOSIDADE,
  ROTULO_DA_VERIFICACAO,
  ROTULO_DO_NIVEL,
  temAncora,
} from './rotulos'
import { TextoComTermos } from './Secoes'
import { Pedaco, TextoEmItalico } from '../texto/Italico'
import type { VerbeteDoTrecho } from './trechos'
import './PainelHipotese.css'

export interface OrdemNoTexto {
  /** 1 a total. */
  posicao: number
  total: number
  anterior: string | null
  seguinte: string | null
}

interface Props {
  id: string
  /** "folha": a folha de baixo do celular (Hipotese.dc.html), modal. "lateral": o painel de 380 px do computador (PC-ItemHipotese.dc.html). */
  variante: 'folha' | 'lateral'
  aoFechar: () => void
  /** Onde o foco volta ao fechar (a âncora da hipótese, ou quem abriu). */
  devolverFoco?: () => HTMLElement | null
  /** A hipótese entre as âncoras do texto, para "[" e "]". Sem ela (hipótese sem trecho), não há anterior/seguinte. */
  ordem?: OrdemNoTexto | null
  aoIr?: (id: string) => void
  /** A região do alvo está acesa na imagem. */
  regiaoAcesa?: boolean
  /** Os verbetes marcados no trecho da hipótese (`verbetesDaAncora`): um link para cada. */
  verbetes?: readonly VerbeteDoTrecho[]
  /** Hipótese SKC (Tarefa 10): os textos das leituras, para o aviso "o texto da fonte mudou", e o rótulo de cada fonte. */
  textos?: TextosDasLeituras
  rotulosDasFontes?: ReadonlyMap<string, string>
  /** As hipóteses iguais de outras fontes (a mesma linha em «Hipóteses por nível», O-1): «Também em» leva a cada uma. */
  irmas?: readonly { id: string; publicacao: string | null }[]
}

const SEM_VERBETES: readonly VerbeteDoTrecho[] = []
const SEM_IRMAS: NonNullable<Props['irmas']> = []
const SEM_TEXTOS: TextosDasLeituras = new Map()

/**
 * Uma hipótese aberta: nível e modalidade, o termo, o recorte da fonte, autores, origem, alvo e
 * verificação, e os caminhos ao verbete e à busca pelo termo. No celular é uma folha modal (foco
 * preso, Esc, fundo que fecha, o resto inerte); no computador, um painel lateral não modal, que
 * fica sobre a coluna de leitura e nunca sobre a imagem. Em ambos o foco entra no painel e volta
 * à âncora ao fechar (CascaDoPainel).
 *
 * Tarefa 10: uma hipótese do livro tem, no fim, "Sua posição" (concordo, discordo, em aberto); uma hipótese SKC
 * (`HY-<aparelho>-<n>`) vem da camada do usuário, com o rótulo SKC (ConteudoSkc).
 *
 * Parte 2C, bloco 3 (Tarefa 13): antes de "Sua posição", o nível da hipótese do livro, que a pessoa pode rever
 * (NivelDaHipotese); o cabeçalho leva o nível que vale.
 */
export function PainelHipotese({ id, variante, aoFechar, devolverFoco, ordem = null, aoIr, regiaoAcesa = false, verbetes = SEM_VERBETES, textos = SEM_TEXTOS, rotulosDasFontes = SEM_TEXTOS, irmas = SEM_IRMAS }: Props) {
  const skc = eHipoteseSkc(id)
  const carga = useCarregar(() => (skc ? Promise.resolve(null) : hipotese(id)), id)
  const hSkc = useHipoteseSkc(skc ? id : '')
  const formas = useFormasEmUso()
  const nomeDe = useNomeVivo()
  const atual = { ordem, aoIr }
  const folha = variante === 'folha'

  // O nível que vale da hipótese do livro (Tarefa 13): o revisto pela pessoa muda o cabeçalho na hora.
  const niveis = useNiveisDaCamada()
  const doPacote = !skc && carga.fase === 'ok' ? carga.dados : null
  const h = useMemo(() => doPacote && comNivelRevisto(niveis, doPacote), [niveis, doPacote])
  const nome = skc ? (hSkc ? nomeDaHipoteseSkc(hSkc, nomeDe) : null) : h ? nomeDaHipotese(h, formas) : null
  // O nível de agora: o de uma hipótese SKC muda na hora quando a pessoa o edita; sem nível, nenhum marcador.
  const nivelAtual = skc ? (hSkc?.nivel ?? null) : (h?.nivel ?? null)

  return (
    <CascaDoPainel
      variante={variante}
      rotulo={nome ? `Hipótese ${nome}` : 'Hipótese'}
      ocupado={!skc && carga.fase === 'carregando'}
      aoFechar={aoFechar}
      devolverFoco={devolverFoco}
      chave={id}
      atalhos={{
        '[': () => {
          if (!atual.ordem?.anterior) return false
          atual.aoIr?.(atual.ordem.anterior)
        },
        ']': () => {
          if (!atual.ordem?.seguinte) return false
          atual.aoIr?.(atual.ordem.seguinte)
        },
      }}
    >
      <div className="painel-hipotese-topo">
        <span className="painel-hipotese-etiqueta">
          {(skc ? hSkc : h) && <EtiquetaDoPainel nivel={nivelAtual} certeza={skc ? (hSkc?.modalidade ?? null) : (h?.modalidade ?? null)} skc={skc} />}
        </span>
        <span className="painel-hipotese-topo-acoes">
          {h && <BotaoConferida id={h.id} />}
          <IconButton icon="fechar" label="Fechar o painel" shortcut="Escape" shortcutLabel="Esc" onClick={aoFechar} />
        </span>
      </div>
      {ordem && (
        <div className="painel-hipotese-ordem">
          <BotaoDeOrdem icone="anterior" rotulo="Hipótese anterior no texto" atalho="[" destino={ordem.anterior} aoIr={aoIr} />
          <span className="codigo">{`${ordem.posicao} / ${ordem.total} no texto`}</span>
          <BotaoDeOrdem icone="proximo" rotulo="Hipótese seguinte no texto" atalho="]" destino={ordem.seguinte} aoIr={aoIr} />
        </div>
      )}
      <div className="painel-hipotese-corpo">
        {skc ? (
          hSkc ? (
            <ConteudoSkc h={hSkc} regiaoAcesa={regiaoAcesa} textos={textos} rotulosDasFontes={rotulosDasFontes} />
          ) : (
            <p>Hipótese não encontrada.</p>
          )
        ) : (
          <>
            {carga.fase === 'erro' && <AvisoDeErro erro={carga.erro} aoTentar={carga.tentarDeNovo} />}
            {carga.fase === 'ok' && h === null && <p>Hipótese não encontrada.</p>}
            {h && doPacote && <Conteudo h={h} doPacote={doPacote} regiaoAcesa={regiaoAcesa} verbetes={verbetes} formas={formas} />}
            {h && irmas.length > 0 && (
              <p className="painel-hipotese-irmas">
                <span>Também em</span>{' '}
                {irmas.map((x) => (
                  <button key={x.id} type="button" className="marca-skc" aria-label={`A mesma hipótese segundo ${x.publicacao ? marcaDoLivro(x.publicacao) : x.id}`} onClick={() => aoIr?.(x.id)}>
                    {x.publicacao ? marcaDoLivro(x.publicacao) : x.id}
                  </button>
                ))}
              </p>
            )}
          </>
        )}
      </div>
      {!folha && (
        <p className="painel-hipotese-teclas">
          {ordem && (
            <>
              <kbd>[ ]</kbd> anterior e seguinte ·{' '}
            </>
          )}
          <kbd>H</kbd> todas por nível · <kbd>Esc</kbd> fecha
        </p>
      )}
    </CascaDoPainel>
  )
}

/** «Conferi na fonte» (plano 6): a pessoa leu o trecho e a hipótese diz mesmo o que está nele. Um toque marca, outro desmarca. */
function BotaoConferida({ id }: { id: string }) {
  const conferida = usePosicao(id)?.conferida === true
  return <IconButton icon="conferir" label={conferida ? 'Conferida por você: desmarcar' : 'Marcar como conferida na fonte'} pressionado={conferida} onClick={() => void marcarConferida(id, !conferida)} />
}

/** O cabeçalho (22/12/2026): os quadrados e o nome do nível, o sinal e a palavra da certeza, e a marca SKC. */
function EtiquetaDoPainel({ nivel, certeza, skc }: { nivel: Nivel | null; certeza: Modalidade | null; skc: boolean }) {
  return (
    <>
      <span className="painel-hipotese-etiqueta-parte">
        <MarcadorDeNivel nivel={nivel} tamanho="painel" comTexto={false} />
        {nivel ? ROTULO_DO_NIVEL[nivel] : 'Sem nível'}
      </span>
      {certeza && (
        <>
          {' '}
          <span className="painel-hipotese-etiqueta-parte painel-hipotese-certeza">
            <SinalDeCerteza certeza={certeza} comTexto={false} />
            {ROTULO_DA_MODALIDADE[certeza]}
          </span>
        </>
      )}
      {skc && (
        <>
          {' '}
          <span className="marca-skc">SKC</span>
        </>
      )}
    </>
  )
}

/**
 * «O que a fonte diz» (22/12/2026): numa hipótese com dúvida, a frase inteira da fonte, em português (ou a do original, quando não
 * dá para saber qual é a frase da tradução): é nela que se lê por que a fonte duvida.
 */
function OQueAFonteDiz({ h }: { h: Hipotese }) {
  const carga = useCarregar(() => textoDaHipotese(h), h.id)
  const frase = useMemo(() => {
    if (carga.fase !== 'ok' || !carga.dados) return null
    const a = h.ancora
    return fraseDaHipotese(carga.dados, {
      citacaoInicio: h.citacaoInicio,
      citacaoFim: h.citacaoFim,
      ancora: a && (a.metodo === 'termo' || a.metodo === 'frase') && (a.unidade === h.passagemId || h.passagemId === null) && a.inicio !== null && a.fim !== null ? { inicio: a.inicio, fim: a.fim } : null,
    })
  }, [carga, h])
  const destaque = useMemo(() => new Set(h.termos.map((t) => t.glId)), [h])
  if (!frase) return null
  const pt = frase.lingua === 'pt-BR'
  return (
    <section className="painel-hipotese-frase" aria-label="O que a fonte diz">
      <h3>
        O que a fonte diz
        {!pt && <span> · em {nomeDaLingua(frase.lingua)}</span>}
      </h3>
      {/* a frase da dúvida fica à vista quase sempre: só a descrição sem ponto, de meia página, começa cortada */}
      <LerTudo altura={330}>
        <p lang={frase.lingua}>
          <TextoComTermos texto={frase.texto} termos={frase.termos} destaque={destaque} portugues={pt} />
        </p>
      </LerTudo>
    </section>
  )
}

/** «Origem» (24/12/2026): o lugar do livro, em link quando o livro se lê no app. */
function Origem({ h }: { h: Hipotese }) {
  const carga = useCarregar(() => rotaDaOrigem(h.publicacao, h.passagemId), h.id)
  const lugar = formatarLocalizador(h.locator!)
  const rota = carga.fase === 'ok' ? carga.dados : null
  return rota ? (
    <LinkComOrigem to={rota} aria-label={`Ler no livro: ${lugar}`}>
      {lugar}
    </LinkComOrigem>
  ) : (
    <>{lugar}</>
  )
}

function BotaoDeOrdem({ icone, rotulo, atalho, destino, aoIr }: { icone: 'anterior' | 'proximo'; rotulo: string; atalho: string; destino: string | null; aoIr?: (id: string) => void }) {
  if (!destino) return <span className="painel-hipotese-ordem-vazio" aria-hidden="true" />
  return <IconButton icon={icone} label={rotulo} shortcut={atalho} tipPosition={icone === 'anterior' ? 'start' : 'end'} onClick={() => aoIr?.(destino)} />
}

function Conteudo({
  h,
  doPacote,
  regiaoAcesa,
  verbetes,
  formas,
}: {
  h: Hipotese
  /** A hipótese como o pacote a traz (`nivel` e `nivelAutomatico` do pacote), para o seletor do nível. */
  doPacote: Hipotese
  regiaoAcesa: boolean
  verbetes: readonly VerbeteDoTrecho[]
  formas: ReadonlyMap<string, string>
}) {
  const termo = h.termos[0] ?? null
  const conferida = usePosicao(h.id)?.conferida === true
  // Os verbetes do trecho e, depois, os termos da hipótese que não estão nele.
  // Cada um com a forma em uso de agora (Tarefa 11); o texto do trecho é o do pacote.
  const lista: VerbeteDoTrecho[] = verbetes.map((v) => ({ ...v, texto: formas.get(v.glId) ?? v.texto }))
  for (const t of h.termos) if (!lista.some((v) => v.glId === t.glId)) lista.push({ glId: t.glId, texto: formas.get(t.glId) ?? t.pt ?? t.de ?? t.glId })
  const linhas: [string, ReactNode][] = []
  // a citação no português primeiro, e a da fonte logo abaixo (plano 5, 23/12/2026)
  if (h.citacao)
    linhas.push([
      'Fonte',
      <>
        {h.citacaoPt && <CitacaoEmPortugues texto={h.citacaoPt} className="painel-hipotese-citacao-pt" />}
        <span className={h.citacaoPt ? 'painel-hipotese-citacao-original' : undefined} lang={h.linguaDaCitacao ?? 'de'}>{`»${h.citacao}«`}</span>
      </>,
    ])
  if (h.autores.length > 0) linhas.push(['Autores', autores(h.autores)])
  if (h.locator) linhas.push(['Origem', <Origem h={h} />])
  linhas.push(['Sobre', <Sobre h={h} regiaoAcesa={regiaoAcesa} />])
  if (!temAncora(h)) linhas.push(['Trecho', 'sem trecho no texto PT'])
  if (h.religiosidade) linhas.push(['Religiosidade', ROTULO_DA_RELIGIOSIDADE[h.religiosidade]])
  if (conferida || h.verificacao !== 'recorded') linhas.push(['Verificação', conferida ? 'conferida na fonte por você' : ROTULO_DA_VERIFICACAO[h.verificacao]])
  const ids = [h.id, termo?.glId].filter(Boolean).join(' · ')

  return (
    <>
      <div className="painel-hipotese-cabeca">
        <h2>{nomeDaHipotese(h, formas)}</h2>
        <span className="painel-hipotese-ids codigo">
          {ids}
          {termo?.de && (
            <>
              {' · '}
              <span lang="de">{termo.de}</span>
            </>
          )}
        </span>
      </div>
      {h.modalidade !== 'asserted' && <OQueAFonteDiz h={h} />}
      <dl className="painel-hipotese-dados">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt>{rotulo}</dt>
            <dd>{valor}</dd>
          </div>
        ))}
      </dl>
      {lista.length > 1 && (
        <ul className="painel-hipotese-verbetes" aria-label="Verbetes no trecho">
          {lista.map((v) => (
            <li key={v.glId}>
              <Link to={`/verbete/${encodeURIComponent(v.glId)}`} aria-label={`Abrir verbete: ${v.texto}`}>
                <span className="painel-hipotese-verbetes-rotulo">Abrir verbete</span> {v.texto}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {lista.length > 0 && (
        <div className="painel-hipotese-acoes">
          {lista.length === 1 && (
            <Link className="painel-hipotese-principal" to={`/verbete/${encodeURIComponent(lista[0]!.glId)}`}>
              Abrir verbete
            </Link>
          )}
          <Link
            className="painel-hipotese-secundaria"
            to={caminhoDaBusca((termo && formas.get(termo.glId)) ?? termo?.pt ?? termo?.de ?? lista[0]!.texto, { escopo: 'termo' })}
            aria-label="Filtrar a busca por este termo"
          >
            Filtrar a busca
          </Link>
        </div>
      )}
      <NivelDaHipotese h={doPacote} />
      <PosicaoNaHipotese hipotese={h.id} />
    </>
  )
}

/** A citação de uma hipótese no português, com as palavras estrangeiras em itálico, como no texto. */
export function CitacaoEmPortugues({ texto, className }: { texto: string; className: string }) {
  const comAspas = `“${texto}”`
  return (
    <span className={className} lang="pt-BR">
      <TextoEmItalico texto={comAspas}>
        <Pedaco texto={comAspas} b={0} />
      </TextoEmItalico>
    </span>
  )
}

function Sobre({ h, regiaoAcesa }: { h: Hipotese; regiaoAcesa: boolean }) {
  const { alvo } = h
  const outroObjeto = alvo.numero && h.citadaDe
  return (
    <>
      {alvo.rotulo ? (
        <>
          <strong>{alvo.rotulo}</strong> (elemento)
        </>
      ) : h.doTipo ? (
        <>
          {'o tipo inteiro: '}
          <Link to={`/grupo/${encodeURIComponent(h.doTipo.grupo)}`}>{h.doTipo.titulo}</Link>
          {` (${h.doTipo.pecas} ${h.doTipo.pecas === 1 ? 'peça' : 'peças'})`}
        </>
      ) : (
        'objeto inteiro'
      )}
      {outroObjeto && (
        <>
          {' de '}
          <Link to={`/item/${encodeURIComponent(alvo.numero!)}`} className="codigo">
            {alvo.numero}
          </Link>
        </>
      )}
      {regiaoAcesa && ' · acesa na imagem'}
    </>
  )
}
