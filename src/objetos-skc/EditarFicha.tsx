import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { escolhasDosNomes } from '../banco/consultas'
import { alterarCamposDoVerbete } from '../glossario/operacoes'
import { camposDoVerbeteNovo, eVerbeteSkc } from '../glossario/modelo'
import { useCarregar } from '../ui/useCarregar'
import { proximoId } from '../usuario/armazem'
import { camposDosNomes, lerNomes, LINGUAS, linguaDoWss, nomeDaLingua, PAPEIS, paraHebraico, paraTransliteracao, proporElemento, rotuloDoPapel, temHebraico, type NomeSkc } from './inscricao'
import { useOpcoesDeObra } from '../bibliografia/doUsuario'
import { useCampoSalvo } from '../usuario/campoSalvo'
import { criarSitio, pedidoDeFicha, reservarIdDoSitio } from '../sitios/operacoes'
import { eSitioNovoEscolhido, nomeDoSitioNovoEscolhido, useEscolhaDeSitio } from '../sitios/escolha'
import { registrar, registrarVarios, useEstado } from '../usuario/estado'
import { CampoDeEscolha, type OpcaoDeEscolha } from './CampoDeEscolha'
import { lerObjeto, type CampoDeTexto } from './modelo'
import { nomeDoPeriodo } from './numeracao'
import './Formulario.css'
import './ObjetoSkc.css'

/** O valor atual de um campo de texto do objeto, como o estado o tem. */
function useValor(id: string, campo: CampoDeTexto): string {
  return useEstado((e) => {
    const v = e.registro('objeto', id)?.campos[campo]
    return typeof v === 'string' ? v : ''
  })
}

/** Um campo de texto da ficha que grava sozinho (`useCampoSalvo`, Tarefa 7): 1 s depois da última tecla, ao sair, em Ctrl/⌘S e ao esconder a página. */
function CampoDaFicha({
  id,
  campo,
  rotulo,
  ajuda,
  longo = false,
  decimal = false,
  aoDigitar,
  normalizar,
  italico = false,
  rtl = false,
}: {
  id: string
  campo: CampoDeTexto
  rotulo: string
  ajuda?: string
  longo?: boolean
  decimal?: boolean
  aoDigitar?: () => void
  /** A forma gravada (a transliteração vira SBL). */
  normalizar?: (t: string) => string
  /** A transliteração, em itálico (pedido do usuário). */
  italico?: boolean
  /** O hebraico, da direita para a esquerda. */
  rtl?: boolean
}) {
  const valor = useValor(id, campo)
  const c = useCampoSalvo({ tipo: 'objeto', reg: id, campo, valor, normalizar })
  const idCampo = useId()
  const props = {
    id: idCampo,
    value: c.texto,
    className: italico ? 'form-translit' : rtl ? 'form-hebraico' : undefined,
    dir: rtl ? ('rtl' as const) : undefined,
    lang: rtl ? 'he' : undefined,
    onFocus: c.aoFocar,
    onBlur: () => void c.aoDesfocar(),
    'aria-describedby': ajuda ? `${idCampo}-ajuda` : undefined,
  }
  return (
    <div className="form-campo">
      <label htmlFor={idCampo}>{rotulo}</label>
      {longo ? (
        <textarea {...props} onChange={(e) => c.setTexto(e.target.value)} />
      ) : (
        <input
          {...props}
          type="text"
          autoComplete="off"
          inputMode={decimal ? 'decimal' : undefined}
          onChange={(e) => {
            c.setTexto(e.target.value)
            aoDigitar?.()
          }}
        />
      )}
      {ajuda && (
        <span id={`${idCampo}-ajuda`} className="form-ajuda">
          {ajuda}
        </span>
      )}
    </div>
  )
}

/**
 * Uma escolha (Sítio, Obra). Escolher uma opção grava o id e o rótulo juntos. O texto digitado à mão é o rótulo e grava
 * pelo `useCampoSalvo` (1 s depois da última tecla, ao sair, em Ctrl/⌘S e ao esconder a página, com a rede de segurança);
 * a primeira tecla tira o id, que não vale mais para um texto livre.
 */
function EscolhaDaFicha({ id, rotulo, campoId, campoRotulo, opcoes, livre, ajuda }: { id: string; rotulo: string; campoId: CampoDeTexto; campoRotulo: CampoDeTexto; opcoes: readonly OpcaoDeEscolha[]; livre?: (t: string) => OpcaoDeEscolha | null; ajuda?: string }) {
  const atual = useValor(id, campoRotulo)
  const atualId = useValor(id, campoId)
  const campo = useCampoSalvo({ tipo: 'objeto', reg: id, campo: campoRotulo, valor: atual })
  const limpouId = useRef(false)
  const [erro, setErro] = useState<string | null>(null)
  return (
    <>
      <CampoDeEscolha
        rotulo={rotulo}
        valor={campo.texto}
        aoMudarTexto={(t) => {
          campo.setTexto(t)
          if (atualId && !limpouId.current) {
            limpouId.current = true
            void registrar('objeto', id, 'alterar', { [campoId]: '' })
          }
        }}
        opcoes={opcoes}
        livre={livre}
        ajuda={ajuda}
        aoEscolher={(o) => {
          setErro(null)
          // "Novo sítio «…»" (Tarefa 12): o sítio e a ficha entram na MESMA gravação (tudo ou nada). Se falhar, nada foi gravado,
          // o texto continua no campo e a mensagem diz que dá para tentar de novo (nunca uma rejeição sem tratamento).
          if (eSitioNovoEscolhido(o.id)) {
            const nome = nomeDoSitioNovoEscolhido(o.id)
            void reservarIdDoSitio()
              .then((sitioId) => criarSitio({ nome }, { id: sitioId, junto: (sid, n) => [pedidoDeFicha(id, sid, n)] }))
              .then(
                () => {
                  limpouId.current = false
                  campo.setTexto(nome)
                },
                () => setErro(`Não foi possível criar o sítio «${nome}»; tente de novo. O que você escreveu continua no campo.`),
              )
            return
          }
          registrar('objeto', id, 'alterar', { [campoId]: o.id, [campoRotulo]: o.rotulo }).then(
            () => {
              limpouId.current = false
              campo.setTexto(o.rotulo)
            },
            () => setErro('Não foi possível guardar a escolha; tente de novo.'),
          )
        }}
        aoFocar={campo.aoFocar}
        aoDesfocar={() => void campo.aoDesfocar()}
      />
      {erro && (
        <p className="form-erro" role="alert">
          {erro}
        </p>
      )}
    </>
  )
}

/**
 * "Editar a ficha" (F) de um objeto SKC: os campos no lugar da ficha, cada um gravando sozinho. O período não se edita
 * aqui: ele deu o número, e um número confirmado não muda (o rascunho escolhe o período na cabeça da tela).
 */
export function EditarFicha({ id, aoFechar, foco }: { id: string; aoFechar: () => void; foco?: 'sitio' }) {
  const registro = useEstado((e) => e.registro('objeto', id))
  const raiz = useRef<HTMLElement>(null)
  useEffect(() => {
    // `foco`: o campo que a Revisão quer corrigir (o Sítio); senão, o primeiro.
    const rotulo = foco === 'sitio' ? [...(raiz.current?.querySelectorAll('label') ?? [])].find((l) => l.textContent === 'Sítio') : null
    const campo = rotulo?.htmlFor ? document.getElementById(rotulo.htmlFor) : null
    if (campo instanceof HTMLInputElement) {
      campo.focus()
      campo.scrollIntoView?.({ block: 'center' })
    } else raiz.current?.querySelector<HTMLInputElement>('input')?.focus()
  }, [foco])
  // Os sítios com o nome de agora e "Novo sítio «…»" (Tarefa 12).
  const { opcoes: opcoesDeSitio, livre: sitioNovoLivre } = useEscolhaDeSitio()
  // As obras da Bibliografia: as dos livros e as do usuário (marca SKC), juntas (Parte 2C, bloco 3).
  const opcoesDeObra = useOpcoesDeObra()
  if (!registro) return null
  const o = lerObjeto(registro)
  const teclar = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && (e.target as HTMLElement).getAttribute('aria-expanded') !== 'true') {
      e.preventDefault()
      e.stopPropagation()
      ;(document.activeElement as HTMLElement | null)?.blur()
      aoFechar()
    }
  }
  return (
    <section ref={raiz} className="objeto-editar" role="region" aria-label="Editar a ficha" onKeyDown={teclar}>
      <div className="objeto-editar-topo">
        <h2 className="form-secao-titulo">Editar a ficha</h2>
        <button type="button" className="objeto-botao" onClick={aoFechar}>
          Pronto
        </button>
      </div>
      <p className="form-ajuda">Cada campo se grava sozinho. As imagens se editam no painel da imagem («Editar», sob cada uma).</p>
      <CampoDaFicha id={id} campo="titulo" rotulo="Tipo e descrição curta" ajuda="Vira o título do objeto." />
      <p className="form-ajuda">
        Período: {o.periodo ? nomeDoPeriodo(o.periodo) : 'ainda não escolhido'} (dá o número; um número confirmado não muda, nem se a datação for revista).
      </p>
      <div className="objeto-editar-duas">
        <EscolhaDaFicha
          id={id}
          rotulo="Sítio"
          campoId="sitio"
          campoRotulo="sitioNome"
          opcoes={opcoesDeSitio}
          livre={sitioNovoLivre}
          ajuda="Busca nos sítios do banco e nas grafias. Um nome que não existe pode virar «Novo sítio»."
        />
        <CampoDaFicha id={id} campo="datacao" rotulo="Datação" ajuda="Texto livre, como na fonte." />
        <CampoDaFicha id={id} campo="material" rotulo="Material" />
      </div>
      <fieldset className="form-campo objeto-editar-medidas">
        <legend className="form-legenda">
          Medidas <span className="form-apoio">(cm)</span>
        </legend>
        <div className="form-linha form-medidas">
          <CampoDaFicha id={id} campo="altura" rotulo="Altura" decimal />
          <CampoDaFicha id={id} campo="largura" rotulo="Largura" decimal />
          <CampoDaFicha id={id} campo="espessura" rotulo="Espessura" decimal />
        </div>
      </fieldset>
      <div className="objeto-editar-duas">
        <CampoDaFicha id={id} campo="acervo" rotulo="Acervo" />
        <CampoDaFicha id={id} campo="inventario" rotulo="Inventário" />
      </div>
      <fieldset className="form-origens">
        <legend className="form-legenda">De onde vem</legend>
        <label className="form-origem-escolha">
          <input type="radio" name={`origem-${id}`} checked={o.origemTipo === 'publicacao'} onChange={() => void registrar('objeto', id, 'alterar', { origemTipo: 'publicacao' })} />
          Publicação
        </label>
        <label className="form-origem-escolha">
          <input type="radio" name={`origem-${id}`} checked={o.origemTipo === 'achado'} onChange={() => void registrar('objeto', id, 'alterar', { origemTipo: 'achado' })} />
          Achado recente / comunicação pessoal
        </label>
        {o.origemTipo === 'publicacao' ? (
          <>
            <EscolhaDaFicha id={id} rotulo="Obra" campoId="obra" campoRotulo="obraRotulo" opcoes={opcoesDeObra} ajuda="Busca na Bibliografia; o que não estiver lá fica como referência livre." />
            <div className="form-linha">
              <CampoDaFicha id={id} campo="pagina" rotulo="Página" />
              <CampoDaFicha id={id} campo="figura" rotulo="Figura" />
            </div>
          </>
        ) : (
          <CampoDaFicha id={id} campo="achado" rotulo="Nota do achado (quem, quando, onde)" longo />
        )}
      </fieldset>
      <InscricaoDaFicha id={id} />
      <NomesDaFicha id={id} />
    </section>
  )
}

/**
 * A inscrição (04/12/2026; formato em src/objetos-skc/inscricao.ts): a transliteração vira a forma do SBL ao gravar e preenche
 * o hebraico enquanto ele é o que a transliteração dá (ou está vazio); o hebraico se corrige à mão.
 */
function InscricaoDaFicha({ id }: { id: string }) {
  const translit = useValor(id, 'inscricaoTranslit')
  const he = useValor(id, 'inscricaoHe')
  const lingua = useValor(id, 'inscricaoLingua')
  const wss = useValor(id, 'inscricaoWss')
  // Um campo preenche o outro enquanto o outro está vazio ou é o que o primeiro dava antes (o que a pessoa corrigiu à mão
  // fica): escreve-se na transliteração ou no hebraico (pedido do usuário, 04/12: «it’s easier writing in Hebrew»).
  const anterior = useRef({ translit, he })
  useEffect(() => {
    const antes = anterior.current
    anterior.current = { translit, he }
    if (translit !== antes.translit && (he === '' || he === (paraHebraico(antes.translit) ?? ''))) {
      const novo = paraHebraico(translit) ?? ''
      if (novo !== he) void registrar('objeto', id, 'alterar', { inscricaoHe: novo })
    } else if (he !== antes.he && (translit === '' || translit === paraTransliteracao(antes.he))) {
      const novo = paraTransliteracao(he)
      if (novo !== translit) void registrar('objeto', id, 'alterar', { inscricaoTranslit: novo })
    }
  }, [translit, he, id])
  const idLingua = useId()
  const doWss = linguaDoWss(wss)
  return (
    <fieldset className="form-campo objeto-editar-inscricao">
      <legend className="form-legenda">Inscrição</legend>
      <CampoDaFicha
        id={id}
        campo="inscricaoTranslit"
        rotulo="Transliteração (SBL, em itálico)"
        italico
        normalizar={paraTransliteracao}
        ajuda="Pode digitar ' para ʾ, ` para ʿ e j por y, ou escrever em hebraico: o app passa para a forma do SBL ao gravar. ‹ › e [ ] marcam o restaurado."
      />
      <CampoDaFicha
        id={id}
        campo="inscricaoHe"
        rotulo="Hebraico"
        rtl
        ajuda="Escreva aqui ou na transliteração: um preenche o outro (ש vira š; com o ponto de sin, ś). O que você corrigir à mão fica."
      />
      <CampoDaFicha id={id} campo="inscricaoTraducao" rotulo="Tradução" />
      <div className="objeto-editar-duas">
        <div className="form-campo">
          <label htmlFor={idLingua}>Língua</label>
          <select id={idLingua} value={lingua} onChange={(e) => void registrar('objeto', id, 'alterar', { inscricaoLingua: e.target.value })}>
            <option value="">—</option>
            {LINGUAS.map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <CampoDaFicha
          id={id}
          campo="inscricaoWss"
          rotulo="Avigad e Sass 1997, nº"
          decimal
          ajuda={doWss ? `Pelo número, a língua é: ${nomeDaLingua(doWss)}.` : 'Opcional: com o número do corpus, a língua vem de Avigad e Sass.'}
        />
      </div>
    </fieldset>
  )
}

type Escolhas = Awaited<ReturnType<typeof escolhasDosNomes>>
const SEM_ESCOLHAS: Escolhas = { nomes: [], titulos: [], elementos: [] }
const NOME_VAZIO: NomeSkc = { papel: 'dono', genero: 'm', nome: null, leitura: '', elemento: null, divindade: null, elementoRotulo: null, titulos: [] }
const rotuloDoElemento = (e: Escolhas['elementos'][number]) => `${e.posicao === 'sufixo' ? '-' + e.forma : e.forma + '-'}${e.divindade ? ` · ${e.divindade.pt}` : ''}`

/** Os nomes na inscrição: uma linha por pessoa (papel, nome do glossário ou novo, leitura, elemento, título). */
function NomesDaFicha({ id }: { id: string }) {
  const registro = useEstado((e) => e.registro('objeto', id))
  const salvos = registro ? lerNomes(registro.campos) : []
  const [linhas, setLinhas] = useState<NomeSkc[]>(salvos)
  const chaveSalva = JSON.stringify(camposDosNomes(salvos))
  // o que chega de fora (outro aparelho) substitui as linhas, salvo as que estão pela metade aqui
  const ultima = useRef(chaveSalva)
  useEffect(() => {
    if (chaveSalva !== ultima.current) {
      ultima.current = chaveSalva
      setLinhas(salvos)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chaveSalva])
  const carga = useCarregar(() => escolhasDosNomes(), '')
  const escolhas = carga.fase === 'ok' ? carga.dados : SEM_ESCOLHAS
  const verbetesSeus = useEstado((e) => e.registros.get('verbete'))
  const opcoesDeNome: OpcaoDeEscolha[] = [
    ...escolhas.nomes.map((n) => ({ id: n.id, rotulo: n.pt, apoio: [n.he, n.transliteracao].filter(Boolean).join(' · ') })),
    ...[...(verbetesSeus?.values() ?? [])]
      .filter((v) => !v.excluido && eVerbeteSkc(v.id) && v.campos.tipo === 'name')
      .map((v) => ({ id: v.id, rotulo: String(v.campos.formaEmUso || v.campos.forma || v.id), apoio: typeof v.campos.he === 'string' ? v.campos.he : undefined, skc: true })),
  ]
  const opcoesDeTitulo: OpcaoDeEscolha[] = [
    ...escolhas.titulos.map((t) => ({ id: t.id, rotulo: t.pt })),
    ...[...(verbetesSeus?.values() ?? [])]
      .filter((v) => !v.excluido && eVerbeteSkc(v.id) && v.campos.tipo === 'concept' && v.campos.titulo === true)
      .map((v) => ({ id: v.id, rotulo: String(v.campos.formaEmUso || v.campos.forma || v.id), skc: true })),
  ]
  const salvar = (novas: NomeSkc[]) => {
    setLinhas(novas)
    const valor = camposDosNomes(novas)
    if (JSON.stringify(valor) !== ultima.current) {
      ultima.current = JSON.stringify(valor)
      void registrar('objeto', id, 'alterar', { nomes: valor })
    }
  }
  const mudar = (k: number, m: Partial<NomeSkc>) => salvar(linhas.map((l, i) => (i === k ? { ...l, ...m } : l)))
  const elementoDe = (leitura: string): Pick<NomeSkc, 'elemento' | 'divindade' | 'elementoRotulo'> => {
    const e = proporElemento(leitura, escolhas.elementos)
    return e ? { elemento: e.id, divindade: e.divindade?.id ?? null, elementoRotulo: rotuloDoElemento(e) } : { elemento: null, divindade: null, elementoRotulo: null }
  }
  return (
    <fieldset className="form-campo objeto-editar-nomes">
      <legend className="form-legenda">Nomes na inscrição</legend>
      {linhas.map((l, k) => (
        <LinhaDoNome
          key={k}
          ordem={k + 1}
          linha={l}
          opcoesDeNome={opcoesDeNome}
          opcoesDeTitulo={opcoesDeTitulo}
          elementos={escolhas.elementos}
          escolhas={escolhas}
          mudar={(m) => mudar(k, m)}
          elementoDe={elementoDe}
          tirar={() => salvar(linhas.filter((_, i) => i !== k))}
        />
      ))}
      <div>
        <button type="button" className="objeto-botao" onClick={() => setLinhas([...linhas, { ...NOME_VAZIO, titulos: [] }])}>
          Acrescentar nome
        </button>
      </div>
      <p className="form-ajuda">
        O nome vem do glossário, ou vira um verbete seu («a revisar»), achado pela mesma busca. Um fragmento fica só com a leitura.
      </p>
    </fieldset>
  )
}

function LinhaDoNome({
  ordem,
  linha,
  opcoesDeNome,
  opcoesDeTitulo,
  elementos,
  escolhas,
  mudar,
  elementoDe,
  tirar,
}: {
  ordem: number
  linha: NomeSkc
  opcoesDeNome: readonly OpcaoDeEscolha[]
  opcoesDeTitulo: readonly OpcaoDeEscolha[]
  elementos: Escolhas['elementos']
  escolhas: Escolhas
  mudar: (m: Partial<NomeSkc>) => void
  elementoDe: (leitura: string) => Pick<NomeSkc, 'elemento' | 'divindade' | 'elementoRotulo'>
  tirar: () => void
}) {
  const rotuloDoNome = opcoesDeNome.find((o) => o.id === linha.nome)?.rotulo ?? ''
  const [textoDoNome, setTextoDoNome] = useState(rotuloDoNome)
  useEffect(() => setTextoDoNome(rotuloDoNome), [rotuloDoNome])
  const rotuloDoTitulo = opcoesDeTitulo.find((o) => o.id === linha.titulos[0])?.rotulo ?? ''
  const [textoDoTitulo, setTextoDoTitulo] = useState(rotuloDoTitulo)
  useEffect(() => setTextoDoTitulo(rotuloDoTitulo), [rotuloDoTitulo])
  const [leitura, setLeitura] = useState(linha.leitura)
  useEffect(() => setLeitura(linha.leitura), [linha.leitura])
  const [erro, setErro] = useState<string | null>(null)
  const idPapel = useId()
  const idLeitura = useId()
  const idElemento = useId()
  const papel = rotuloDoPapel(linha.papel, linha.genero)
  const escolherNome = async (o: OpcaoDeEscolha) => {
    setErro(null)
    if (o.id.startsWith('novo:')) {
      const forma = o.id.slice('novo:'.length)
      try {
        const vid = await proximoId('GL')
        // o nome digitado em hebraico: o hebraico do verbete, e a leitura (se ainda vazia) em transliteração
        const emHebraico = temHebraico(forma)
        const l = linha.leitura || (emHebraico ? paraTransliteracao(forma) : '')
        await registrarVarios([
          { tipo: 'verbete', reg: vid, op: 'criar', campos: camposDoVerbeteNovo(forma) },
          { tipo: 'verbete', reg: vid, op: 'alterar', campos: { tipo: 'name' } },
          ...(emHebraico ? [{ tipo: 'verbete' as const, reg: vid, op: 'alterar' as const, campos: { he: forma, variantes: [l] } }] : []),
        ])
        setTextoDoNome(forma)
        mudar({ nome: vid, leitura: l, ...(linha.elemento || !l ? {} : elementoDe(l)) })
      } catch {
        setErro(`Não foi possível criar o nome «${forma}»; tente de novo.`)
      }
      return
    }
    const doPacote = escolhas.nomes.find((n) => n.id === o.id)
    const l = linha.leitura || doPacote?.transliteracao || ''
    setTextoDoNome(o.rotulo)
    mudar({ nome: o.id, leitura: l, ...(linha.elemento ? {} : elementoDe(l)) })
  }
  const escolherTitulo = async (o: OpcaoDeEscolha) => {
    setErro(null)
    if (o.id.startsWith('novo:')) {
      const forma = o.id.slice('novo:'.length)
      try {
        const vid = await proximoId('GL')
        await registrarVarios([
          { tipo: 'verbete', reg: vid, op: 'criar', campos: camposDoVerbeteNovo(forma) },
          { tipo: 'verbete', reg: vid, op: 'alterar', campos: { tipo: 'concept' } },
          { tipo: 'verbete', reg: vid, op: 'alterar', campos: { titulo: true } },
        ])
        setTextoDoTitulo(forma)
        mudar({ titulos: [vid] })
      } catch {
        setErro(`Não foi possível criar o título «${forma}»; tente de novo.`)
      }
      return
    }
    setTextoDoTitulo(o.rotulo)
    mudar({ titulos: [o.id] })
  }
  const gravarLeitura = () => {
    // a leitura também se escreve em hebraico (vira transliteração)
    const l = paraTransliteracao(leitura).trim()
    setLeitura(l)
    if (l === linha.leitura) return
    mudar({ leitura: l, ...(linha.elemento ? {} : elementoDe(l)) })
    // o nome novo (seu) guarda o hebraico e a transliteração para a busca
    if (linha.nome && eVerbeteSkc(linha.nome) && l) void alterarCamposDoVerbete(linha.nome, { he: paraHebraico(l), variantes: [l] }).catch(() => undefined)
  }
  return (
    <fieldset className="objeto-editar-nome" aria-label={`Nome ${ordem}`}>
      <div className="objeto-editar-duas">
        <div className="form-campo">
          <label htmlFor={idPapel}>Papel</label>
          <select
            id={idPapel}
            value={papel}
            onChange={(e) => {
              const p = PAPEIS.find(([, , r]) => r === e.target.value)
              if (p) mudar({ papel: p[0], genero: p[1] })
            }}
          >
            {PAPEIS.map(([, , r]) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </div>
        <CampoDeEscolha
          rotulo="Nome"
          valor={textoDoNome}
          aoMudarTexto={setTextoDoNome}
          opcoes={opcoesDeNome}
          livre={(t) => (t.trim() ? { id: `novo:${t.trim()}`, rotulo: `Novo nome «${t.trim()}»` } : null)}
          aoEscolher={(o) => void escolherNome(o)}
        />
      </div>
      <div className="objeto-editar-duas">
        <div className="form-campo">
          <label htmlFor={idLeitura}>Leitura (transliteração)</label>
          <input id={idLeitura} type="text" autoComplete="off" className="form-translit" value={leitura} onChange={(e) => setLeitura(e.target.value)} onBlur={gravarLeitura} />
        </div>
        <div className="form-campo">
          <label htmlFor={idElemento}>Elemento teofórico</label>
          <select
            id={idElemento}
            value={linha.elemento ?? ''}
            onChange={(e) => {
              const el = elementos.find((x) => x.id === e.target.value)
              mudar(el ? { elemento: el.id, divindade: el.divindade?.id ?? null, elementoRotulo: rotuloDoElemento(el) } : { elemento: null, divindade: null, elementoRotulo: null })
            }}
          >
            <option value="">nenhum</option>
            {elementos.map((el) => (
              <option key={el.id} value={el.id}>
                {rotuloDoElemento(el)}
              </option>
            ))}
          </select>
        </div>
      </div>
      <CampoDeEscolha
        rotulo="Título (opcional)"
        valor={textoDoTitulo}
        aoMudarTexto={(t) => {
          setTextoDoTitulo(t)
          if (t.trim() === '' && linha.titulos.length > 0) mudar({ titulos: [] })
        }}
        opcoes={opcoesDeTitulo}
        livre={(t) => (t.trim() ? { id: `novo:${t.trim()}`, rotulo: `Novo título «${t.trim()}»` } : null)}
        aoEscolher={(o) => void escolherTitulo(o)}
      />
      <div>
        <button type="button" className="objeto-botao" onClick={tirar}>
          Tirar este nome
        </button>
      </div>
      {erro && (
        <p className="form-erro" role="alert">
          {erro}
        </p>
      )}
    </fieldset>
  )
}
