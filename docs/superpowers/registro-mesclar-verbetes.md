# IconoDB — Mesclar verbetes do glossário: registro de decisões (04/12/2026)

**Pedido do usuário (09:41):** «Tell en-Nasḅeh» aparece duas vezes no glossário (GL-002236, 10 objetos, e GL-002156, 0
objetos), as duas dos livros, e não havia botão para juntá-las. Ele queria fazer isso como na seção Sítios. O desenho foi
aprovado às 09:49.

## Como funciona
- **«Mesclar com outro verbete…»** aparece na página de todo verbete (dos livros e seu). O aviso «possível duplicado» também
  oferece «Mesclar com X (GL-…)…», já com o outro escolhido.
- **Caixa no lugar** (igual à dos sítios): a) «Com qual verbete?», que procura no nome, no número GL, no nome do livro e no alemão;
  b) «Qual fica?», com os dois lado a lado (livro/seu, número, objetos); c) o que acontece. Só o botão «Mesclar» grava, e o
  foco começa em «Cancelar».
- **Sugestão de qual fica:** o que tem mais objetos; em empate, o dos livros; depois, o de número menor.
- **O que sai:** some da lista do Glossário, do campo Termo, dos possíveis duplicados e das sugestões da Busca. O endereço dele
  abre o que fica, com «Você abriu X, que foi mesclado em Y.». A forma em português, o alemão e as grafias dele continuam
  achando o que fica (na lista, no campo Termo e na Busca).
- **O que fica:** ganha a linha «Mesclado aqui: X (dos livros) · GL-… · desfazer». Soma os objetos, as hipóteses (do livro e
  SKC), os nomes dos objetos SKC, as notas e as grafias do que saiu. Na Busca, o destaque e os objetos também valem pelos dois.
- **Desfazer:** pede confirmação («X volta ao glossário…»). Depois, aparece «X voltou ao glossário.».

## Dados
- Nada é apagado nem reescrito. A mescla é só o campo `mescladoEm` no registro `verbete` do que sai (camada do usuário, um
  evento `alterar`); desfazer grava `null`. As hipóteses, as notas e os `[[GL-…]]` continuam com o número de cada verbete.
- Os números GL não mudam, e o pacote não é tocado.
- Cadeias: o destino é o fim da cadeia. Um círculo (dois aparelhos sem internet) não mescla ninguém do círculo. Um verbete seu
  excluído não mescla.

## Decisões minhas
- A mescla fica fora do mapa de redirecionamentos do pacote. Esse mapa alimenta a exportação e a fila da Revisão como
  «publicado»; a mescla tem um leitor próprio (`src/glossario/mesclas.ts`).
- Desfazer uma mescla do meio de uma cadeia (A→B→C, desfazer B) leva junto o que estava mesclado nele (A continua em B).
- Na linha «Grafias» do que fica entram o alemão e as grafias do que saiu; a forma em português dele aparece em «Mesclado
  aqui».

## Fica para depois
- Levar a mescla ao pipeline: um pacote reconstruído ainda tem os dois verbetes, e o app os mescla por cima.
- A contagem da lista soma os objetos dos dois; um objeto que estiver nos dois conta duas vezes na lista (na página, conta uma).

## Também nesta sessão: fontes sempre na caixa
[ONOM], [PN] e [CSSL] aparecem sempre como caixa (em «Elemento teofórico», em «Fora da CSSL» e nos cartões da Busca), com o
nome inteiro na dica e para o leitor de tela.
