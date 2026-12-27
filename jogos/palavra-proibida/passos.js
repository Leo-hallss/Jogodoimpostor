/* Passos da explicação da Palavra Proibida (usados por app/explicacao.js).
 * Cada cena é um bloco HTML/CSS animado; as classes pp-* estão em jogos/palavra-proibida/estilo.css.
 * Com prefers-reduced-motion as cenas ficam no estado final, que também se entende sozinho.
 * Os exemplos são só demonstração e nunca são uma partida.
 */
(function (raiz) {
  'use strict';

  function nodo(tag, classe, texto) {
    var n = document.createElement(tag);
    if (classe) n.className = classe;
    if (texto !== undefined) n.textContent = texto;
    return n;
  }

  function cena() {
    return nodo('div', 'pp-cena');
  }

  function atraso(n, segundos) {
    n.style.setProperty('--d', segundos + 's');
    return n;
  }

  // 1. Duas equipas: os nomes entram em cada coluna.
  function cenaEquipas() {
    var c = cena();
    var duas = nodo('div', 'pp-duas');
    [
      ['Laranja', 'pp-eq-laranja', ['Ana', 'Bruno']],
      ['Azul', 'pp-eq-azul', ['Carla', 'Duarte']]
    ].forEach(function (equipa, i) {
      var coluna = nodo('div', 'pp-coluna-demo ' + equipa[1]);
      coluna.appendChild(nodo('div', 'pp-eq-titulo', 'Equipa ' + equipa[0]));
      equipa[2].forEach(function (nome, j) {
        coluna.appendChild(atraso(nodo('div', 'pp-chip-demo pp-entrar', nome), (i * 2 + j) * 0.5));
      });
      duas.appendChild(coluna);
    });
    c.appendChild(duas);
    return c;
  }

  // 2. Quem dá as pistas vê a palavra e as proibidas.
  function cenaPalavra() {
    var c = cena();
    var cartao = nodo('div', 'pp-cartao-demo pp-entrar');
    cartao.appendChild(nodo('div', 'pp-rotulo-demo', 'A tua equipa não pode ver'));
    cartao.appendChild(nodo('div', 'pp-palavra-demo', 'Praia'));
    var lista = nodo('ul', 'pp-lista-demo');
    ['Areia', 'Mar', 'Sol', 'Verão', 'Toalha'].forEach(function (palavra, i) {
      lista.appendChild(atraso(nodo('li', 'pp-entrar', palavra), 0.4 + i * 0.25));
    });
    cartao.appendChild(lista);
    c.appendChild(cartao);
    return c;
  }

  // Balão com a pista, a marca (Certo ou Errado) e, se for o caso, o alinhamento à direita.
  function balao(texto, tipo, marca, segundos, direita) {
    var b = nodo('div', 'pp-balao pp-entrar ' + tipo + (direita ? ' pp-balao-direita' : ''));
    atraso(b, segundos);
    b.appendChild(nodo('span', null, texto));
    b.appendChild(nodo('span', 'pp-marca', marca));
    return b;
  }

  // 3. Pistas: uma certa e uma errada, porque diz a proibida "Areia".
  function cenaPistas() {
    var c = cena();
    c.appendChild(balao('"Vou lá em agosto"', 'pp-certo', 'Certo', 0.2, false));
    c.appendChild(balao('"Tem areia!"', 'pp-errado', 'Errado', 1.2, true));
    return c;
  }

  // 4. Vigia: a equipa adversária ouve a pista errada e toca em Erro.
  function cenaVigia() {
    var c = cena();
    c.appendChild(balao('"Tem areia!"', 'pp-errado', 'Errado', 0.2, false));
    var linha = nodo('div', 'pp-linha-demo');
    linha.appendChild(nodo('span', 'pp-rotulo-demo', 'Vigia: Duarte'));
    linha.appendChild(atraso(nodo('span', 'pp-botao-demo pp-pulsar', 'Erro'), 1.2));
    c.appendChild(linha);
    return c;
  }

  // 5. Pontos: acertar, errar e passar.
  function cenaPontos() {
    var c = cena();
    var badges = nodo('div', 'pp-badges');
    badges.appendChild(atraso(nodo('div', 'pp-badge pp-certo-badge pp-entrar', 'Acertou: +1'), 0.2));
    badges.appendChild(atraso(nodo('div', 'pp-badge pp-errado-badge pp-entrar', 'Erro: -1'), 0.6));
    badges.appendChild(atraso(nodo('div', 'pp-badge pp-passar-badge pp-entrar', 'Passar: até 3 por vez'), 1));
    c.appendChild(badges);
    return c;
  }

  function linhaPlacar(nome, pontos, larguraPct, classe, segundos) {
    var linha = nodo('div', 'pp-barra-linha ' + classe);
    linha.appendChild(nodo('span', 'pp-barra-nome', nome + ' ' + pontos));
    var fundo = nodo('div', 'pp-barra-fundo');
    var cheia = atraso(nodo('div', 'pp-barra-cheia pp-crescer'), segundos);
    cheia.style.width = larguraPct + '%';
    fundo.appendChild(cheia);
    linha.appendChild(fundo);
    return linha;
  }

  // 6. Fim: mais pontos ganha; empate vai a desempate.
  function cenaFim() {
    var c = cena();
    c.appendChild(linhaPlacar('Laranja', 7, 100, 'pp-eq-laranja', 0.2));
    c.appendChild(linhaPlacar('Azul', 5, 71, 'pp-eq-azul', 0.5));
    c.appendChild(atraso(nodo('div', 'pp-selo pp-entrar', 'Mais pontos ganha. Se empatarem, há desempate.'), 1.4));
    return c;
  }

  var PASSOS_PROIBIDA = [
    {
      titulo: 'Formem duas equipas',
      texto: 'Laranja e Azul, com pelo menos 2 pessoas em cada uma. Toquem num nome para o passar para a outra equipa.',
      cena: cenaEquipas
    },
    {
      titulo: 'Quem dá pistas vê a carta',
      texto: 'Vê a palavra e as 5 proibidas. A sua equipa não pode olhar para o ecrã.',
      cena: cenaPalavra
    },
    {
      titulo: 'Deem pistas sem dizer as proibidas',
      texto: 'Com "Praia": "Vou lá em agosto" está certo. "Tem areia!" está errado, porque "areia" é proibida.',
      cena: cenaPistas
    },
    {
      titulo: 'Um adversário vigia',
      texto: 'Alguém da equipa adversária fica ao lado a ver o ecrã. Se ouvir uma palavra proibida, toca em Erro.',
      cena: cenaVigia
    },
    {
      titulo: 'Acertar dá pontos',
      texto: 'Acertou: +1. Erro: -1. Passar não tira pontos, mas só se pode passar até 3 vezes por vez.',
      cena: cenaPontos
    },
    {
      titulo: 'Quem tiver mais pontos ganha',
      texto: 'Ao fim das rondas ganha a equipa com mais pontos. Se empatarem, jogam vezes de desempate até uma equipa passar à frente.',
      cena: cenaFim
    }
  ];

  raiz.PASSOS_PROIBIDA = PASSOS_PROIBIDA;
})(globalThis);
