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

Estado: GatherPlay publicada em https://leo-hallss.github.io/Jogodoimpostor/ com Impostor, Espião, Palavra Proibida, Quem Sou Eu? e Máfia (o Pages publica o ramo main). Próximo: jogo à escolha do utilizador (sugeridos em 2026-12-27: Verdade ou Consequência, Eu Nunca, Mímica, Quem é Mais Provável, online). Por testar num telemóvel real: sensor, som, vibração, ecrã aceso.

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
- [x] F2. Espião (etapas em baixo).
- [x] F3. Palavra Proibida.
- [x] F4. Quem Sou Eu?
- [x] F5. Máfia.
- [x] F6. GitHub Pages ativo a partir do `main`. Publicar = avançar `main` para o `suntiergames`.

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

## F2: Espião

Etapas:
- [x] F2a. `app/moldura.js` e `app/moldura.css` (barra, ajuda, saída, retroceder), usados pelo Impostor. Pronto quando: testes antigos passam e, depois de sair para o menu, retroceder não volta ao jogo.
- [x] F2b. `jogos/espiao/logica.js` e `testes/espiao-logica.test.js`. Pronto quando: regras testadas.
- [x] F2c. `jogos/espiao/` (index.html, jogo.js, passos.js, estilo.css) e `testes/espiao.test.js`; lista 'pronto', sw.js, package.json, LEIA-ME. Pronto quando: partidas completas passam no navegador.
- [x] F2d. Mudar o nome visível da app de "SuntierGames" para "GatherPlay" (pedido em 2026-12-26: "juntem-se para jogar"), só depois de F2a e F2b acabarem, para não colidir. Inclui títulos, manifest, LEIA-ME, testes e ícone (o "S" passa a "G"). Manter `window.Suntier`, o prefixo `suntier.` do localStorage e o da cache, para ninguém perder favoritos e definições. Pronto quando: nenhum texto visível diz SuntierGames.
- [x] F2d2. Privacidade no mesmo telemóvel (pedido em 2026-12-26). Os nomes dos jogadores deixam de ficar guardados depois de fechar a app (só sessionStorage, em todos os jogos) e os já guardados em localStorage são apagados ao atualizar. Definições ganha "Apagar dados deste telemóvel", com confirmação: favoritos, recentes, categorias próprias, definições, explicações vistas. Só apaga chaves da app, porque o domínio github.io é partilhado. Pronto quando: teste mostra nomes vazios ao reabrir e tudo limpo após apagar.
- [x] F2e. Conferência pelo orquestrador.
- [x] F2f. Publicar no `main` e mandar o link (autorizado pelo utilizador em 2026-12-26, quando estiver pronto).

Regras em detalhe (as marcadas com * foram decididas pelo orquestrador; dizer ao utilizador):
- 3 a 12 jogadores, 1 espião. Todos veem o mesmo local; o espião vê "És o espião".
- *Tempo à escolha: 3, 5 ou 8 minutos (por omissão 5), com pausa. O jogo sorteia quem faz a primeira pergunta.
- *40 locais no total; em cada partida mostra-se a todos uma lista de 20 possíveis, que inclui o verdadeiro.
- O espião pode adivinhar a qualquer momento da ronda, uma só vez. Certo: ganha o espião. *Errado: ganha o grupo, porque ao tentar revelou-se.
- Votação quando o tempo acaba *ou quando o grupo tocar em "Votar já". Voto secreto, um por pessoa, ninguém vota em si.
- *Empate: segunda volta só entre os empatados; novo empate, o espião escapa.
- Grupo ganha se acusar o espião; senão ganha o espião.
- *Os locais não se repetem até saírem todos.

Contrato de `app/moldura.js`: `window.Moldura.iniciar({ id, nome, cor, passos, emCurso, aoTapar })`
- `emCurso()` -> booleano. `aoTapar()` tapa segredos e pausa o que for preciso, e devolve a função que repõe.
- Cria a barra (voltar, "?") e a caixa "Sair da partida?", abre a explicação na 1.ª visita, protege o retroceder.
- `Moldura.registarPartida()` regista em recentes.
- Sair para o menu volta atrás no histórico quando se veio do menu; senão substitui a página pelo menu.

Contrato de `jogos/espiao/logica.js`: `window.LogicaEspiao` (sem DOM; aceita `aleatorio(max)` para testes; por omissão usa crypto)
- `MIN_JOGADORES`, `MAX_JOGADORES`, `LOCAIS` (40), `TEMPOS` [3, 5, 8]
- `validarNomes(lista)` -> `{ ok, erros, nomes }`
- `sortear({ jogadores, usados, aleatorio })` -> `{ espiao, local, listaLocais, primeiro, usados }`
- `apurarPalpite(partida, local)` -> `{ vencedor: 'espiao'|'grupo', motivo: 'palpite-certo'|'palpite-errado' }`
- `validarVotos(jogadores, candidatos, votos)`, `apurarVotos({ partida, jogadores, votos, votos2 })` -> `{ estado: 'segunda-volta', empatados, contagem }` ou `{ estado: 'fim', vencedor, motivo: 'apanhado'|'inocente'|'empate', acusado, contagem }`

## F3: Palavra Proibida (laranja #ff9f1c)

Etapas:
- [x] F3a. `jogos/palavra-proibida/logica.js` e `testes/proibida-logica.test.js`.
- [x] F3b. `jogos/palavra-proibida/cartas.js` (200 cartas) e `testes/proibida-cartas.test.js`.
- [x] F3c. Interface, explicação e testes no navegador; lista 'pronto', sw.js, package.json, LEIA-ME, prefixo `jogoProibida.` em apagarDados. Ecrã sempre ligado durante a vez (e na ronda do Espião).
- [x] F3d. Conferência pelo orquestrador, publicar no `main` e mandar o link.

Regras em detalhe (* = decidido pelo orquestrador; dizer ao utilizador):
- 4 ou mais jogadores (*máx. 20), 2 equipas: *Laranja e Azul, sorteadas e equilibradas; dá para trocar pessoas de equipa; mínimo 2 em cada.
- *Uma ronda = uma vez de cada equipa. 3, 5 ou 7 rondas (*por omissão 3). A equipa que começa é sorteada. Quem dá pistas vai rodando dentro da equipa.
- Vez de 60 s: Acertou +1, Erro -1 (o adversário ao lado vigia o ecrã e toca), Passar 0 e no máximo 3 por vez. A pontuação pode ser negativa.
- *A carta que está no ecrã quando o tempo acaba não conta.
- *No fim da vez, resumo das cartas, onde se pode corrigir cada resultado antes de confirmar.
- *Empate no fim: ronda de desempate, repetida até alguém ganhar.
- *As cartas não se repetem até saírem todas, mesmo entre partidas.

Contrato de `cartas.js`: `window.CARTAS_PROIBIDA = [{ p: 'Praia', x: ['areia','mar','sol','verão','toalha'] }, ...]`

Contrato de `logica.js`: `window.LogicaProibida` (sem DOM, estado imutável, `aleatorio(max)` opcional, por omissão crypto)
- `MIN_JOGADORES` 4, `MAX_JOGADORES` 20, `MAX_NOME` 20, `RONDAS` [3,5,7], `SEGUNDOS` 60, `MAX_PASSAR` 3, `EQUIPAS` ['Laranja','Azul']
- `validarNomes(lista)` -> `{ ok, erros, nomes }`; `sortearEquipas(nomes, aleatorio)` -> `[[...],[...]]`; `validarEquipas(equipas)` -> `{ ok, erros }`
- `criarPartida({ equipas, rondas, aleatorio })` -> partida `{ equipas, rondas, comeca, vez, pontos: [0,0], historico: [] }`
- `vezAtual(partida)` -> `{ equipa, ronda, desempate, pista, vigia }` (vigia: adversário sugerido, também rotativo)
- `baralho({ cartas, usadas, aleatorio })` -> `{ tirar() -> carta, usadas() -> [palavras] }`
- `novaVez()` -> `{ jogadas: [], passagens: 0 }`; `jogar(vez, carta, 'certo'|'erro'|'passar')` -> vez nova (lança erro na 4.ª passagem); `corrigir(vez, indice, resultado)`; `pontosDaVez(vez)`
- `fecharVez(partida, vez)` -> partida nova; `estado(partida)` -> `{ fim, vencedor: 0|1|null, desempate }`

## F4: Quem Sou Eu? (verde #39ff88)

Etapas:
- [x] F4a. `jogos/quem-sou-eu/logica.js` e `testes/quemsou-logica.test.js`. Pronto quando: regras e inclinação testadas.
- [x] F4b. `jogos/quem-sou-eu/palavras.js` (6 temas x 40) e `testes/quemsou-palavras.test.js`. Pronto quando: teste passa e o orquestrador leu a lista.
- [x] F4c. `index.html`, `jogo.js`, `passos.js`, `estilo.css`. Pronto quando: uma partida completa corre com sensor simulado.
- [x] F4d. Integração: lista 'pronto', sw.js (v6 e precarga), package.json, LEIA-ME, prefixo `jogoQuemSou.` em apagarDados, `testes/quemsou.test.js`.
- [x] F4e. Conferência pelo orquestrador, publicar no `main` e mandar o link.

Regras em detalhe (* = decidido pelo orquestrador; dizer ao utilizador):
- 2 ou mais jogadores (*máx. 20), cada um por si. *Cada ronda, todos jogam uma vez de 60 s; 1, 2 ou 3 rondas (*por omissão 1). *A ordem é sorteada.
- Telemóvel na testa, ecrã para fora. Inclinar para baixo (ecrã para o chão) = acertou, +1. Para cima (ecrã para o teto) = passa, 0. *Passagens sem limite.
- *Só começa quando o telemóvel está na vertical, com contagem 3, 2, 1. É preciso voltar à vertical para sair a palavra seguinte.
- Com sensor não há botões. *Sem sensor ou com a autorização recusada aparecem "Acertou" e "Passar" (o utilizador não respondeu a esta pergunta; dizer-lhe).
- *A palavra que fica no ecrã no fim do tempo não conta. *Resumo com correção. *Empate: vitória partilhada.
- *6 temas à escolha, todos ligados por omissão. As palavras não se repetem até saírem todas.

Contrato de `palavras.js`: `window.PALAVRAS_QUEMSOU = [{ id, nome, icone, palavras: [40 textos] }, ...]`; ids: famosos, personagens, animais, profissoes, objetos, comida. Nenhuma palavra repetida entre temas.

Contrato de `logica.js`: `window.LogicaQuemSou` (sem DOM, estado imutável, `aleatorio(max)` opcional, por omissão crypto)
- `MIN_JOGADORES` 2, `MAX_JOGADORES` 20, `MAX_NOME` 20, `RONDAS` [1,2,3], `SEGUNDOS` 60
- `validarNomes(lista)` -> `{ ok, erros, nomes }`
- `criarPartida({ jogadores, rondas, aleatorio })` -> `{ ordem: [nomes baralhados], rondas, vez: 0, historico: [] }`
- `vezAtual(partida)` -> `{ jogador, ronda, numero, total }` (numero = posição de 1 a total de vezes)
- `baralho({ palavras, usadas, aleatorio })` -> `{ tirar() -> texto, usadas() -> [textos] }`. `usadas` pode ter palavras de temas desligados: ficam preservadas em `usadas()`; ao esgotar as escolhidas só essas se limpam, sem dar logo a última.
- `novaVez()` -> `{ jogadas: [] }`; `jogar(vez, palavra, 'certo'|'passar')`; `corrigir(vez, indice, resultado)`; `pontosDaVez(vez)`; jogada = `{ p, resultado }`
- `fecharVez(partida, vez)` -> partida nova; `classificacao(partida)` -> `[{ nome, pontos, lugar }]` ordenada, empatados com o mesmo lugar (1, 1, 3); `estado(partida)` -> `{ fim, vencedores: [nomes] }`
- `normalZ(beta, gamma)` = cos(beta)*cos(gamma), em graus: +1 ecrã para o teto, -1 ecrã para o chão, 0 vertical. Não depende de o telemóvel estar ao alto ou deitado.
- `criarDetetor()` -> `{ ler(beta, gamma, agoraMs) -> null|'certo'|'passar'|'pronto', vertical(), armado(), reiniciar() }`. Dispara com |normalZ| >= 0.6 mantido 100 ms ou mais ('certo' se negativo, 'passar' se positivo), uma só vez; rearma com |normalZ| <= 0.35 mantido 100 ms, e nesse momento devolve 'pronto'. Começa desarmado. Valores null ou não finitos são ignorados.
- `rotacaoTexto(beta, gamma, anguloEcra, anterior)` -> 0|90|180|270, graus CSS no sentido dos ponteiros para o texto ficar direito, mesmo com a rotação do telemóvel bloqueada. ux = -cos(beta)*sin(gamma), uy = sin(beta); a = atan2(ux, uy) em graus; resultado = a - anguloEcra, arredondado a 90 e normalizado. Se |normalZ| > 0.6 mantém `anterior`; histerese: só muda se ficar a menos de 35 graus do novo múltiplo.

## F5: Máfia (vermelho #ff3b5c)

Pedido e publicação autorizados pelo utilizador em 2026-12-27. Botões sem sensor no Quem Sou Eu?: ficam assim.

Etapas:
- [x] F5a. `jogos/mafia/logica.js` e `testes/mafia-logica.test.js`. Pronto quando: regras testadas e equilíbrio medido por simulação.
- [x] F5b. `jogos/mafia/` index.html, jogo.js, estilo.css. Pronto quando: partida completa corre no navegador.
- [x] F5c. `jogos/mafia/passos.js` e integração: lista 'pronto', sw.js v7, package.json, LEIA-ME, prefixo `jogoMafia.`.
- [x] F5d. `testes/mafia.test.js`.
- [x] F5e. Conferência pelo orquestrador, publicar no `main` e mandar o link.

Regras em detalhe (* = decidido pelo orquestrador; dizer ao utilizador):
- 6 a 15 jogadores mais um narrador, que não joga, não se regista e fica com o telemóvel. Papéis: mafiosos, 1 médico, 1 detetive, o resto cidadãos.
- *Número de mafiosos sugerido pela app (1 até 9 jogadores, 2 a partir de 10; equilíbrio simulado entre 41% e 66% para a cidade), e ajustável de 1 a floor(n/3).
- Distribuição: o telemóvel passa de mão em mão, cada um vê o seu papel em segredo (*os mafiosos veem os parceiros), e no fim vai para o narrador, que vê a lista de todos.
- Noite, pela ordem: máfia escolhe a vítima (não pode ser mafioso), médico escolhe quem salva (*pode ser ele próprio; *não a mesma pessoa duas noites seguidas), detetive investiga uma pessoa (não ele próprio) e o narrador responde-lhe por gestos se é mafioso.
- *Se o médico ou o detetive já saiu, o narrador lê na mesma a frase e espera uns segundos, para ninguém perceber.
- Quem é atacado e não é salvo sai. *O médico atacado nessa noite ainda salva, e o detetive ainda investiga.
- Dia: a app diz o que aconteceu, *mostra o papel de quem saiu, conversa com tempo (*2, 3 ou 5 min, por omissão 3, com pausa e "Votar já"), votação de mão no ar; o narrador toca em quem sai ou em *"Ninguém sai" (empate).
- Cidade ganha quando não há mafiosos vivos; máfia ganha quando os mafiosos vivos são tantos ou mais do que os outros. Verifica-se depois da noite e depois do dia.
- *O narrador pode voltar um passo atrás se se enganar.

Contrato de `logica.js`: `window.LogicaMafia` (sem DOM, estado imutável, `aleatorio(max)` opcional, por omissão crypto)
- `MIN_JOGADORES` 6, `MAX_JOGADORES` 15, `MAX_NOME` 20, `TEMPOS` [2,3,5], `PAPEIS` { mafioso, medico, detetive, cidadao } -> `{ id, nome, icone, descricao }`
- `validarNomes(lista)` -> `{ ok, erros, nomes }`; `maxMafiosos(n)`; `mafiososSugeridos(n)`
- `criarPartida({ jogadores, mafiosos, aleatorio })` -> `{ jogadores: [{ nome, papel, vivo }], mafiosos, fase: 'noite', numero: 1, ultimoSalvo: null, historico: [] }`. `papel` é o id. A ordem dos jogadores é a da lista.
- `parceiros(partida, nome)` -> nomes dos outros mafiosos ([] se não for mafioso)
- `vivos(partida)` -> nomes; `papelVivo(partida, papel)` -> booleano
- `alvos(partida, 'mafia'|'medico'|'detetive'|'votacao')` -> nomes possíveis
- `investigar(partida, nome)` -> booleano (é mafioso)
- `fecharNoite(partida, { vitima, salvo, investigado })` -> partida com fase 'dia'. `salvo` e `investigado` são null se esse papel já saiu, obrigatórios se está vivo. Acrescenta ao histórico `{ tipo:'noite', numero, vitima, salvo, investigado, eraMafioso, morto }` (morto null se foi salvo)
- `fecharDia(partida, nome|null)` -> partida com fase 'noite' e numero+1; histórico `{ tipo:'dia', numero, eliminado }`
- `estado(partida)` -> `{ fim, vencedor: 'cidade'|'mafia'|null }`. Fechar noite ou dia com a partida acabada lança erro, tal como fechar na fase errada.
