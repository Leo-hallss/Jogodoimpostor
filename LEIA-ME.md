# SuntierGames

Coleção de jogos para grupo, num só telemóvel. Funciona no navegador e pode ser instalada no ecrã inicial.

## Como abrir

- Duplo clique em `index.html`: abre no navegador, sem servidor.
- Para instalar e jogar sem internet, abre a app pelo endereço https (GitHub Pages) uma vez, com rede. Depois funciona sem ligação. Em `file://` não há instalação nem modo sem internet.

## Jogos

- Pronto: Impostor.
- Em breve: os restantes aparecem em "Ver Jogos" como "Em breve" e ainda não abrem.

## Como se joga o Impostor

Jogo de grupo para um só telemóvel. A palavra passa de mão em mão; no fim, o grupo vota e tenta apanhar o impostor.

1. Escreve os nomes (3 a 15 jogadores) e escolhe a categoria, ou "Aleatória".
2. Em cada ecrã, passa o telemóvel. Cada pessoa vê a sua palavra e depois escondem-na.
3. Cada pessoa diz uma dica, sem dizer a palavra.
4. Votação: cada pessoa escolhe o(s) suspeito(s). Com 1 impostor escolhe-se 1 nome; com 2 impostores, 2.
5. O grupo ganha se acusar todos os impostores. Caso contrário, ganham os impostores.

Com 3 a 7 jogadores há 1 impostor; com 8 a 15 há 2.

Categorias incluídas: Comida, Animais, Lugares, Profissões, Objetos, Desporto, Filmes e séries (40 pares cada). Em "Criar categoria" podes fazer as tuas (mínimo 3 pares; cada par tem duas palavras parecidas, e o jogo sorteia qual recebe cada um).

## Pastas

- `index.html`, `app/`: menu e base comum (`comum.js`, estilos, explicação).
- `jogos/lista.js`: lista dos jogos.
- `jogos/impostor/`: o Impostor (`index.html`, `passos.js`).
- `icones/`, `manifest.webmanifest`, `sw.js`: ícones, instalação e uso sem internet.
- `testes/`: testes. `memoria/`: notas do projeto.

## Acrescentar um jogo

1. Cria `jogos/<id>/` com `index.html` e `passos.js`.
2. Acrescenta a entrada em `jogos/lista.js`.
3. Acrescenta os ficheiros novos à lista `PRECARGA` de `sw.js`.
4. Sobe `VERSAO` em `sw.js`.

## Dados guardados

Ficam no navegador (localStorage), com prefixo `suntier.`: preferências, favoritos, recentes e explicações já vistas. O Impostor guarda também os nomes, as categorias próprias e a última escolha. Se o navegador não deixar gravar, a app continua na memória desta página.

## Testes

```
npm install
npm test
```

Ou um a um: `npm run test:logica`, `test:browser`, `test:menu`, `test:explicacao` e `test:offline`. Os testes de browser usam o Edge ou o Chrome instalados. As capturas ficam em `testes/capturas/`.
