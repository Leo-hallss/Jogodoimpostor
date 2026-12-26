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

Estado: a definir regras. Não construir nenhum jogo novo antes de o utilizador confirmar as regras.

Decidido pelo utilizador:
- App web por link, instalável e sem internet. Link em GitHub Pages (remoto já existe: Leo-hallss/Jogodoimpostor).
- Percurso: Menu -> Ver Jogos -> jogo -> explicação -> Jogar.
- Explicação com pequenas animações, por etapas; abre sozinha na 1.ª vez e depois pelo "?".
- Visual escuro néon, uma cor por jogo.
- Menu com definições (som, vibração, tema), favoritos e últimos jogados.
- Jogos: Impostor, Espião, Palavra Proibida, Quem Sou Eu?, Máfia. No futuro, jogos com um telemóvel por pessoa (precisam de servidor).

Por responder: palpite do espião, duração da Palavra Proibida, forma de marcar no Quem Sou Eu?, quem conduz a noite na Máfia, ordem de construção, repositório público ou não.
