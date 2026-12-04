# Mesclar verbetes do glossário — design (aprovado pelo usuário, 04/12/2026 09:49)

**Por quê.** Dois verbetes iguais (ex.: «Tell en-Nasḅeh» GL-002236 e GL-002156, ambos dos livros) só podiam ser renomeados:
«um verbete dos livros não se exclui». O usuário quer juntá-los «como na seção Sítio», sem repetições.

**Abordagem (a única que cabe).** Como a mescla dos sítios: um campo `mescladoEm` no registro `verbete` do que SAI (camada do
usuário; um evento `alterar`), `null` desfaz. Nada é apagado; os números GL não mudam; o pacote não é tocado. Outras
abordagens descartadas: injetar as mesclas no mapa de redirecionamentos do pacote (entraria na exportação e na fila da
Revisão, que tratam esse mapa como «publicado»); reescrever as hipóteses (modificaria dados).

**O que a pessoa vê.**
- «Mesclar com outro verbete…» na página de todo verbete (do livro e seu); o aviso «possível duplicado» oferece «Mesclar…» já
  com o outro escolhido.
- A caixa no lugar (como a dos sítios): a) «Com qual verbete?» (sem o próprio e os já mesclados); b) «Qual fica?», os dois
  lado a lado, sugerido o de mais objetos (empate: o dos livros, depois o menor número); c) o que acontece, e «Mesclar» (só ele
  grava; o foco começa em «Cancelar»).
- O que sai some da lista do Glossário, do campo Termo e dos possíveis duplicados; o endereço dele abre o que fica; a forma
  dele, o alemão e as grafias acham o que fica (lista, campo Termo, Busca). O que fica mostra a linha «Mesclado aqui: X (GL-…) ·
  Desfazer», e soma os objetos, as hipóteses (do livro e SKC), os nomes SKC, as notas e as grafias do que saiu.
- Desfazer: `mescladoEm = null`; tudo volta.

**Regras.** Cadeia: o destino é o fim da cadeia; um círculo (dois aparelhos) não mescla ninguém do círculo. Um registro
excluído (verbete SKC excluído) não mescla. Não se mescla num verbete que já saiu, nem consigo.

**Fica para depois.** Levar a mescla ao pipeline (o pacote reconstruído ainda tem os dois; o app mescla por cima).
