# Plano: afastar os pares ainda muito parecidos

Objetivo: o impostor deve ser mais fácil de descobrir. Trocar 25 pares em `index.html`, mantendo 40 por categoria e sem repetir palavras dentro da categoria.

## Trocas (par antigo -> par novo)

Comida
- Croquete / Empada -> Croquete / Sushi
- Bifana / Cachorro-quente -> Bifana / Castanhas assadas
- Lulas / Amêijoas -> Lulas / Esparguete

Animais
- Gato / Cão -> Gato / Koala
- Baleia / Tubarão -> Baleia / Cisne
- Orca / Foca -> Cão / Foca
- Canguru / Koala -> Canguru / Flamingo
- Cisne / Flamingo -> Tubarão / Pantera

Lugares
- Praia / Piscina -> Praia / Parque de diversões
- Aeroporto / Estação -> Aeroporto / Supermercado
- Termas / Parque aquático -> Termas / Campo de golfe
- Circo / Parque de diversões -> Circo / Pista de gelo

Profissões
- Jornalista / Escritor -> Jornalista / Embaixador

Objetos
- Chave / Cadeado -> Chave / Telemóvel
- Televisão / Rádio -> Televisão / Lareira
- Telemóvel / Computador -> Computador / Piano
- Sofá / Cama -> Sofá / Banheira
- Lanterna / Vela -> Lanterna / Binóculos

Desporto
- Futebol / Basquetebol -> Futebol / Maratona
- Maratona / Caminhada -> Parapente / Caminhada
- Zumba / Hidroginástica -> Zumba / Basquetebol
- Parapente / Bungee jumping -> Bungee jumping / Luta livre

Filmes e séries
- Harry Potter / O Senhor dos Anéis -> Harry Potter / Shrek
- Friends / A Teoria do Big Bang -> Friends / Mr. Bean
- Shrek / Kung Fu Panda -> A Teoria do Big Bang / Regresso ao Futuro

## Etapas

- [x] 1. 25 trocas aplicadas em `index.html` (25/25, 40 pares por categoria, sem repetições).
- [x] 2. Testes: `test:logica` 27/27, `test:browser` 11/11. Falso alarme com "Telemóvel" corrigido em `testes/browser.test.js` (par forçado 6 vezes, 6 passaram).
- [x] 3. Conferência pelo orquestrador.

# Próximo: app SuntierGames

Estado: F1 concluída e conferida em 2026-12-26 (67 testes, 0 falhas). À espera do teste do utilizador antes de F2 (Espião) e F6 (publicar).

Decidido pelo utilizador:
- App web por link, instalável e sem internet. Link em GitHub Pages (remoto já existe: Leo-hallss/Jogodoimpostor).
- Percurso: Menu -> Ver Jogos -> jogo -> explicação -> Jogar.
- Explicação com pequenas animações, por etapas; abre sozinha na 1.ª vez e depois pelo "?".
- Visual escuro néon, uma cor por jogo.
- Menu com definições (som, vibração, tema), favoritos e últimos jogados.
- Jogos: Impostor, Espião, Palavra Proibida, Quem Sou Eu?, Máfia. No futuro, jogos com um telemóvel por pessoa (precisam de servidor).


## Regras confirmadas

- Espião (ciano, 3 a 12): todos veem o local menos o espião. Perguntas à vez com tempo, depois votação. O espião pode tentar adivinhar o local a qualquer momento, uma só vez.
- Palavra Proibida (laranja, 4+, 2 equipas): 1 palavra e 5 proibidas, 60 s, +1 certa, -1 erro, 3 passagens por ronda. Escolhe-se 3, 5 ou 7 rondas.
- Quem Sou Eu? (verde, 2+): telemóvel na testa, 60 s. Marca-se só por inclinação: para baixo acertou, para cima passa. Sem botões (escolha do utilizador). O iPhone exige autorização do sensor e https.
- Máfia (vermelho, 6 a 15 a jogar): uma pessoa é narrador e não joga (logo, 7 pessoas no mínimo). A app guia o narrador.
- Impostor (roxo): regras atuais, sem mudanças.

## Fases

- [x] F1a. Menu e base comum. Pronto quando: menu, lista, filtros, favoritos, recentes e definições funcionam e persistem; teste próprio passa.
- [x] F1b. Impostor em `jogos/impostor/` com visual néon e explicação animada. Pronto quando: os testes antigos passam no novo caminho e a explicação tem teste próprio.
- [x] F1c. Instalação e uso sem internet (manifest, sw.js, ícones). Pronto quando: um teste abre menu e Impostor com a rede desligada.
- [x] F1d. Conferência: todos os testes, capturas vistas, LEIA-ME atualizado. Depois o utilizador testa.
- [ ] F2 a F5. Espião, Palavra Proibida, Quem Sou Eu?, Máfia, um de cada vez.
- [ ] F6. Publicar no GitHub Pages. O utilizador confirmou (2026-12-26) que o repositório pode ser público. Só publicar depois de ele testar a F1.

## Contrato técnico (F1)

HTML, CSS e JS simples, sem dependências nem recursos externos. Scripts clássicos (nada de módulos nem fetch), para abrir também com duplo clique (file://). Caminhos sempre relativos. Texto em português de Portugal. Alvo: 360 a 390 px, sem scroll horizontal, botões com pelo menos 44 px. Respeitar prefers-reduced-motion.

Ficheiros de F1a:
- `index.html` (menu), `app/menu.js`, `app/estilo.css`, `app/comum.js`, `jogos/lista.js`, `testes/menu.test.js`

Ficheiros de F1b:
- `jogos/impostor/index.html`, `jogos/impostor/passos.js`, `app/explicacao.js`, `app/explicacao.css`, `testes/logica.test.js`, `testes/browser.test.js`, `testes/explicacao.test.js`

`jogos/lista.js`: `window.SUNTIER_JOGOS = [{ id, nome, frase, icone, cor, jogadores, tipo, estado }]`
- tipo: 'grupo' (um telemóvel), 'sozinho', 'online'. estado: 'pronto' ou 'breve'. A página do jogo é `jogos/<id>/index.html`.
- ids e cores: impostor #b14cff, espiao #22e6ff, palavra-proibida #ff9f1c, quem-sou-eu #39ff88, mafia #ff3b5c.

`app/comum.js`: `window.Suntier`
- `prefs()` -> `{ som, vibracao, tema }` (por omissão true, true, 'neon'); `guardarPrefs(parcial)`; tema: 'neon' ou 'claro'.
- `aplicarTema()`: põe `data-tema` em `<html>`; corre sozinho ao carregar.
- `favoritos()`, `alternarFavorito(id)`, `recentes()`, `registarJogo(id)` (mais recente primeiro, máx. 5, sem repetidos).
- `explicacaoVista(id)`, `marcarExplicacaoVista(id)`.
- `som(nome)`: 'toque', 'certo', 'erro', por Web Audio; `vibrar(ms)`. Ambos respeitam as definições e nunca lançam erro.
- localStorage com prefixo `suntier.`; se falhar, continua em memória.

`app/estilo.css`, variáveis em :root e em [data-tema="claro"]: `--fundo --cartao --texto --texto-suave --linha --cor` (cor do jogo) `--erro --certo --raio`. Classes: `.botao .botao-secundario .botao-icone .cartao .topo`.

`app/explicacao.js`: `window.Explicacao.abrir({ id, nome, cor, passos: [{ titulo, texto, cena }], aoFechar })`; `cena` é uma função que devolve um elemento animado (SVG/CSS). Janela com pontos de progresso, Anterior, Seguinte, Saltar e, no fim, "Jogar". Fecha com Escape e aceita deslizar.

## Notas da F1

- A app real usa `history.pushState` para proteger o retroceder a meio da partida.
- Depois de "Sair para o menu", o retroceder do telemóvel passa ainda pelo jogo antes de sair da app. Inofensivo, por melhorar.
- Som, vibração e instalação num telemóvel real ainda não foram testados.
- Ao mudar ficheiros da app, subir `VERSAO` em `sw.js`.
