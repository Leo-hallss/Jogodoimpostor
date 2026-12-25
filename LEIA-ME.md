# Jogo do Impostor

Jogo de grupo para um só telemóvel. A palavra passa de mão em mão; no fim, o grupo vota e tenta apanhar o impostor.

## Como jogar

1. Abre `index.html` no navegador (funciona com duplo clique, sem servidor).
2. Escreve os nomes (3 a 15 jogadores) e escolhe a categoria, ou "Aleatória".
3. Em cada ecrã, passa o telemóvel. Cada pessoa vê a sua palavra e depois escondem-na.
4. Cada pessoa diz uma dica, sem dizer a palavra.
5. Votação: cada pessoa escolhe o(s) suspeito(s). Com 1 impostor escolhe-se 1 nome; com 2 impostores, 2.
6. O grupo ganha se acusar todos os impostores. Caso contrário, ganham os impostores.

Com 3 a 7 jogadores há 1 impostor; com 8 a 15 há 2.

## Categorias

- Incluídas: Comida, Animais, Lugares, Profissões, Objetos, Desporto, Filmes e séries (40 pares cada).
- Próprias: "Criar categoria" no início. Cada categoria tem pelo menos 3 pares. Cada par tem duas palavras parecidas: o grupo recebe uma e o impostor a outra. O jogo sorteia qual.

## Dados

Os nomes, as categorias próprias e a última categoria escolhida ficam guardados no navegador (localStorage). Se o navegador não deixar gravar, o jogo continua na memória desta página.

## Testes

```
npm install
npm run test:logica
npm run test:browser
```

- `testes/logica.test.js`: regras do jogo (sorteio, apuramento, validações, categorias).
- `testes/browser.test.js`: ponta a ponta com Playwright, a 390 px e 360 px. Usa o Edge instalado. As capturas ficam em `testes/capturas/`.
