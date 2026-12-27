# GatherPlay

Coleção de jogos para grupo, num só telemóvel. Funciona no navegador e pode ser instalada no ecrã inicial.

## Como abrir

- Duplo clique em `index.html`: abre no navegador, sem servidor.
- Para instalar e jogar sem internet, abre a app pelo endereço https (GitHub Pages) uma vez, com rede. Depois funciona sem ligação. Em `file://` não há instalação nem modo sem internet.

## Jogos

- Pronto: Impostor, Espião (3 a 12 jogadores), Palavra Proibida (4 a 20 jogadores), Quem Sou Eu? (2 a 20 jogadores) e Máfia (6 a 15 jogadores, mais um narrador).
- Em breve: nenhum de momento. Os jogos ainda não prontos aparecem em "Ver Jogos" como "Em breve" e não abrem.

## Como se joga o Impostor

Jogo de grupo para um só telemóvel. A palavra passa de mão em mão; no fim, o grupo vota e tenta apanhar o impostor.

1. Escreve os nomes (3 a 15 jogadores) e escolhe a categoria, ou "Aleatória".
2. Em cada ecrã, passa o telemóvel. Cada pessoa vê a sua palavra e depois escondem-na.
3. Cada pessoa diz uma dica, sem dizer a palavra.
4. Votação: cada pessoa escolhe o(s) suspeito(s). Com 1 impostor escolhe-se 1 nome; com 2 impostores, 2.
5. O grupo ganha se acusar todos os impostores. Caso contrário, ganham os impostores.

Com 3 a 7 jogadores há 1 impostor; com 8 a 15 há 2.

Categorias incluídas: Comida, Animais, Lugares, Profissões, Objetos, Desporto, Filmes e séries (40 pares cada). Em "Criar categoria" podes fazer as tuas (mínimo 3 pares; cada par tem duas palavras parecidas, e o jogo sorteia qual recebe cada um).

## Como se joga o Espião

Jogo de grupo, num só telemóvel. Todos veem o mesmo local, menos uma pessoa, o espião, que vê só "És o espião".

- As perguntas são feitas à vez, com tempo (3, 5 ou 8 minutos; por omissão 5). A app sorteia quem começa.
- A qualquer momento o espião pode tentar adivinhar o local, uma só vez. Se acertar, ganha. Se errar, ganha o grupo.
- Quando o tempo acaba, ou quando alguém toca em "Votar já", cada pessoa vota em segredo.
- Se o grupo acusar o espião, ganha o grupo; senão, ganha o espião. Em caso de empate há uma segunda volta só entre os empatados; se voltar a empatar, o espião escapa.

## Como se joga a Palavra Proibida

Jogo de grupo, num só telemóvel, em duas equipas: Laranja e Azul. A app sorteia as equipas, equilibradas (mínimo 2 em cada; podes trocar pessoas de equipa antes de começar).

- Uma ronda é uma vez cada equipa. Jogam 3, 5 ou 7 rondas. A equipa que começa é sorteada. Quem dá as pistas vai rodando dentro da equipa.
- Cada vez dura 60 segundos. A equipa tenta adivinhar a palavra sem dizer as cinco palavras proibidas.
- Acertou: +1. Erro: -1 (o adversário ao lado vigia o ecrã e toca em Erro). Passar: 0, e no máximo 3 por vez. A pontuação pode ser negativa.
- A carta que está no ecrã quando o tempo acaba não conta.
- No fim da vez há um resumo das cartas, onde podes corrigir cada resultado antes de confirmar.
- Empate no fim: ronda de desempate, repetida até alguém ganhar.
- As cartas não se repetem até saírem todas, mesmo entre partidas.

Enquanto a vez corre, o ecrã fica sempre ligado.

## Como se joga o Quem Sou Eu?

Jogo para 2 ou mais pessoas, cada uma por si, num só telemóvel. Cada pessoa tem o telemóvel na testa, com o ecrã virado para fora, e os outros dão pistas sobre a palavra que ela não vê.

- Cada ronda, todos jogam uma vez, de 60 segundos. A ordem é sorteada. Há 1, 2 ou 3 rondas (por omissão, 1).
- Só começa quando o telemóvel está na vertical: conta 3, 2, 1 e aparece a palavra.
- Inclinar para baixo (ecrã virado para o chão) = acertou, +1. Inclinar para cima (ecrã virado para o teto) = passa, 0. As passagens não têm limite.
- Para sair a palavra seguinte, é preciso voltar à vertical.
- A palavra que está no ecrã quando o tempo acaba não conta.
- No fim há um resumo das palavras, onde podes corrigir cada resultado antes de confirmar.
- Empate no primeiro lugar: vitória partilhada.
- Seis temas à escolha, todos ligados por omissão. As palavras não se repetem até saírem todas.

O jogo usa o sensor de movimento. No iPhone, a app pede autorização para o usar, e só funciona por https. Sem sensor, ou se a autorização for recusada, não há inclinação: aparecem os botões "Acertou" e "Passar". Com sensor, não há botões.

## Como se joga a Máfia

Jogo para um narrador e 6 a 15 jogadores, num só telemóvel. O narrador não joga: fica com o telemóvel e a app diz-lhe o que ler.

- Papéis: mafiosos, 1 médico, 1 detetive e o resto cidadãos. A app sugere o número de mafiosos conforme os jogadores; pode ser ajustado de 1 até um terço dos jogadores (arredondado para baixo).
- Distribuição: o telemóvel passa de mão em mão, e cada pessoa vê o seu papel em segredo. Os mafiosos veem quem são os outros mafiosos. No fim, o telemóvel vai para o narrador, que vê a lista de todos.
- Noite, pela ordem: a máfia escolhe a vítima (nunca um mafioso); o médico escolhe quem salva (pode ser ele próprio, mas não a mesma pessoa duas noites seguidas); o detetive investiga uma pessoa (não ele próprio), e o narrador responde-lhe por gestos se é mafioso.
- Se o médico ou o detetive já saiu, o narrador lê na mesma a frase e espera uns segundos, para ninguém perceber.
- Quem é atacado e não é salvo sai. O médico atacado nessa noite ainda salva, e o detetive ainda investiga.
- Dia: a app diz o que aconteceu e mostra o papel de quem saiu. Conversam com tempo (2, 3 ou 5 minutos; por omissão 3, com pausa e "Votar já"). Votam de mão no ar, e o narrador toca em quem sai, ou em "Ninguém sai" (empate).
- A cidade ganha quando não há mafiosos vivos. A máfia ganha quando os mafiosos vivos são tantos ou mais do que os outros. Isto verifica-se depois da noite e depois do dia.
- O narrador pode voltar um passo atrás se se enganar.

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

Ficam no navegador (localStorage), com prefixo `suntier.`: preferências, favoritos, recentes e explicações já vistas. O Impostor guarda também as categorias próprias e a última escolha. Os nomes dos jogadores ficam só no sessionStorage: somem ao fechar a app. Se o navegador não deixar gravar, a app continua na memória desta página.

Em Definições, "Apagar dados deste telemóvel" apaga só as chaves desta app (`suntier.`, `jogoImpostor.`, `jogoEspiao.`, `jogoProibida.`, `jogoQuemSou.` e `jogoMafia.`), com confirmação. Nunca apaga o resto do domínio, que é partilhado.

## Testes

```
npm install
npm test
```

Ou um a um: `npm run test:logica`, `test:browser`, `test:menu`, `test:explicacao`, `test:offline`, `test:espiao-logica`, `test:espiao`, `test:proibida-logica`, `test:proibida-cartas`, `test:proibida`, `test:quemsou-logica`, `test:quemsou-palavras`, `test:quemsou`, `test:mafia-logica` e `test:mafia`. Os testes de browser usam o Edge ou o Chrome instalados. As capturas ficam em `testes/capturas/`.
