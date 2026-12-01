# Bar do Pato

Jogo de Truco Paulista para quatro jogadores em duas duplas. Vence a primeira dupla a fazer 12 pontos. O projeto foi desenvolvido em C para a disciplina de Algoritmos e Estrutura de Dados do SENAI CIMATEC (2026.2).

## Como jogar no navegador

1. Na página do repositório, selecione **main** e clique em **Code → Download ZIP**.
2. Extraia o ZIP inteiro. No Windows, clique com o botão direito no arquivo e escolha **Extrair Tudo**.
3. Abra `web/dist/index.html` no Chrome ou Edge. O jogo funciona offline, sem instalação.
4. Clique em **Novo jogo**, informe os quatro nomes e escolha **Abrir a mesa**. As regras ficam em **Como jogar**. Em **Configurações → Jukebox**, o estilo inicial é **Sertanejo**. Selecione **Game** para ouvir a trilha original.

O jogo salva a partida, a caderneta e o ranking no perfil do navegador. No menu inicial, abra **Caderneta** para buscar um jogador pelo nome. Para retomar, abra o mesmo arquivo no mesmo navegador e clique em **Continuar jogo**.

<details>
<summary>Como rodar no terminal (C99)</summary>

Na raiz do projeto, compile e execute com GCC.

**Windows (PowerShell)**

```powershell
gcc -std=c99 main.c -o truco.exe
.\truco.exe
```

**Linux ou macOS**

```bash
gcc -std=c99 main.c -o truco
./truco
```

</details>

## Entregas

<details>
<summary>1ª unidade</summary>

A primeira entrega prepara a mesa e o baralho. As cartas serão distribuídas e mostradas na tela. As jogadas ficam para a próxima unidade.

- [x] Cadastrar os quatro jogadores, mantendo nome, dupla e cartas de cada um juntos.
- [x] Organizar a mesa com as duplas alternadas: dupla 1, dupla 2, dupla 1, dupla 2.
- [x] Controlar a ordem dos jogadores e passar o primeiro para o fim a cada nova mão.
- [x] Criar e embaralhar as 40 cartas do baralho.
- [x] Retirar as cartas apenas pelo topo do baralho.
- [x] Distribuir três cartas para cada jogador.
- [x] Revelar a vira, calcular a manilha e mostrar as cartas de cada jogador.
- [x] Dividir o código em módulos e comentar o funcionamento.
- [x] Preparar o relatório com a participação de cada integrante.

</details>

<details>
<summary>2ª unidade</summary>

A segunda entrega coloca a mão para rolar e liga o VAR da mesa.

- [x] Transformar a mão do jogador em algo jogável: ele escolhe qualquer carta (da ponta ou do meio), ela sai da mão para a mesa e não volta até a próxima distribuição.
- [x] Jogar a rodada com as 4 cartas na mesa, comparando a força com a manilha valendo.
- [x] Apontar quem levou a rodada e quem levou a mão (2 de 3, com a regra de empate na 1ª rodada).
- [x] Pedir truco, aumentar (seis e doze), aceitar e correr, ajustando o valor da mão (1, 3, 6 ou 12 pontos).
- [x] Passar a vez de responder de uma dupla para a outra a cada pedido.
- [x] Girar a roda a cada nova mão, aproveitando a roda da 1ª unidade.
- [x] Ligar o VAR do começo ao fim da partida, registrando cada rodada com as cartas, a dupla vencedora e a aposta.
- [x] Navegar no VAR rodada por rodada nos dois sentidos, atravessando de uma mão para a outra (opção `V` durante a jogada e no fim da partida).
- [x] Preparar o relatório com a participação de cada integrante.

</details>

<details>
<summary>3ª unidade</summary>

A terceira entrega fecha as contas do bar, com caderneta, estatísticas, dados salvos em disco e um item criativo.

- [x] Revisar e corrigir os problemas identificados nas entregas anteriores.
- [x] Encerrar a partida aos 12 pontos, mostrando a dupla vencedora e o placar final.
- [x] Criar a caderneta em árvore AVL, com busca por nome e cadastro de novos jogadores com os contadores zerados.
- [x] Implementar a listagem da caderneta em ordem alfabética.
- [x] Integrar a caderneta ao cadastro dos jogadores.
- [x] Atualizar partidas jogadas, mãos ganhas, pedidos feitos, pedidos recebidos e fugas durante o jogo.
- [x] Salvar os dados ao fim de cada mão e recuperar a caderneta ao abrir o programa novamente.
- [x] Exibir o mural com os jogadores em ordem crescente de maos ganhas.
- [x] Exibir o mural da taxa de fuga calculada a partir dos contadores da caderneta.
- [x] Identificar e exibir a mão mais cara da partida.
- [x] Implementar o item criativo: sinais do parceiro e marcação visual das manilhas.
- [x] Organizar a interface no terminal com placar, cartas, comandos e resumos no tema do Bar do Pato.
- [x] Corrigir as alturas e o balanceamento da AVL após remoções.
- [x] Integrar a caderneta e os murais na `main.c`, com liberação dos vetores e da árvore.
- [x] Integrar a persistência na `main.c`, no fim de cada mão e no encerramento da partida.
- [x] Preparar o relatório com a participação de cada integrante.

</details>
