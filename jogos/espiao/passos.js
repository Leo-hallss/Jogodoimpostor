/* Passos da explicação do Espião (usados por app/explicacao.js).
 * Cada cena é um bloco HTML/CSS animado; as classes esp-* estão em jogos/espiao/estilo.css.
 * Com prefers-reduced-motion as cenas ficam no estado final, que também se entende sozinho.
 * Os nomes e o local das cenas são só demonstração e nunca são uma partida.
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
    return nodo('div', 'esp-cena');
  }

  // Uma pessoa: cabeça com inicial e, opcionalmente, o nome por baixo. realce: atraso do brilho (s).
  function pessoa(inicial, esquerda, topo, atraso, nome, realce) {
    var p = nodo('div', 'esp-pessoa esp-entrar' + (realce !== undefined ? ' esp-realce' : ''));
    p.style.left = esquerda + '%';
    p.style.top = topo + 'px';
    p.style.setProperty('--d', atraso + 's');
    if (realce !== undefined) p.style.setProperty('--r', realce + 's');
    p.appendChild(nodo('div', 'esp-cabeca', inicial));
    if (nome) p.appendChild(nodo('div', 'esp-chip', nome));
    return p;
  }

  // Balão com nome opcional em destaque e texto.
  function balao(nome, texto, classe, atraso) {
    var b = nodo('div', 'esp-balao ' + classe);
    b.style.setProperty('--d', atraso + 's');
    if (nome) {
      b.appendChild(nodo('b', null, nome));
      b.appendChild(document.createTextNode(' '));
    }
    b.appendChild(document.createTextNode(texto));
    return b;
  }

  // 1. Juntem-se: os nomes entram um a um.
  function cenaNomes() {
    var c = cena();
    [['A', 'Ana'], ['B', 'Bruno'], ['C', 'Carla'], ['D', 'Duarte']].forEach(function (n, i) {
      c.appendChild(pessoa(n[0], 12 + i * 25, 30, i * 0.7, n[1]));
    });
    return c;
  }

  // 2. Local em segredo: a carta do grupo vira-se e mostra o local; a do espião fica com "?".
  function carta(esquerda, rotulo, frente, verso, espiao) {
    var wrap = nodo('div', 'esp-carta');
    wrap.style.left = esquerda + '%';
    wrap.appendChild(nodo('div', 'esp-carta-rotulo', rotulo));
    if (espiao) {
      var fixa = nodo('div', 'esp-carta-in');
      fixa.appendChild(nodo('div', 'esp-face esp-face-tracejada', frente));
      wrap.appendChild(fixa);
      return wrap;
    }
    var inner = nodo('div', 'esp-carta-in esp-virar');
    inner.appendChild(nodo('div', 'esp-face esp-face-frente', frente));
    inner.appendChild(nodo('div', 'esp-face esp-face-verso', verso));
    wrap.appendChild(inner);
    return wrap;
  }

  function cenaSegredo() {
    var c = cena();
    c.appendChild(carta(8, 'Grupo', 'Praia', '?', false));
    c.appendChild(carta(52, 'Espião', '?', '?', true));
    return c;
  }

  // 3. Perguntar à vez: o brilho passa de pessoa em pessoa e aparece a pergunta.
  function cenaPerguntas() {
    var c = cena();
    c.appendChild(balao('Ana:', 'Costumas ir lá de noite?', 'esp-balao-1', 0.2));
    c.appendChild(pessoa('A', 18, 92, 0, 'Ana', 0));
    c.appendChild(pessoa('B', 50, 92, 0, 'Bruno', 1));
    c.appendChild(pessoa('C', 82, 92, 0, 'Carla', 2));
    return c;
  }

  // 4. Respostas: uma resposta certa e outra que diz demais (riscada, com carimbo).
  function cenaResposta() {
    var c = cena();
    c.appendChild(balao('Bruno:', 'Sim, quando está vazio.', 'esp-balao-1', 0.2));
    c.appendChild(balao('Carla:', 'Ao pé da praia do Guincho!', 'esp-balao-2 esp-demais', 1.2));
    c.appendChild(nodo('div', 'esp-carimbo', 'Demais!'));
    return c;
  }

  // 5. Adivinhar: o espião diz um palpite e a escolha pulsa; só pode fazê-lo uma vez.
  function cenaAdivinhar() {
    var c = cena();
    c.appendChild(balao('Carla:', 'Será a Praia?', 'esp-balao-1', 0.2));
    var chips = nodo('div', 'esp-chips');
    ['Hospital', 'Praia', 'Escola'].forEach(function (l) {
      chips.appendChild(nodo('span', 'esp-mini' + (l === 'Praia' ? ' esp-escolhido' : ''), l));
    });
    c.appendChild(chips);
    var selo = nodo('div', 'esp-selo', 'Só uma vez');
    selo.style.setProperty('--d', '1.4s');
    c.appendChild(selo);
    return c;
  }

  // 6. Votação: os votos caem para a urna e o selo mostra quem ganha.
  function cenaVotos() {
    var c = cena();
    [-102, -34, 34, 102].forEach(function (x, i) {
      var v = nodo('div', 'esp-voto', 'Carla');
      v.style.setProperty('--x', x + 'px');
      v.style.setProperty('--d', (0.4 + i * 0.6) + 's');
      c.appendChild(v);
    });
    c.appendChild(nodo('div', 'esp-urna', 'Carla: 4 votos'));
    var selo = nodo('div', 'esp-selo', 'Apanhado: ganha o grupo');
    selo.style.setProperty('--d', '3s');
    c.appendChild(selo);
    return c;
  }

  var PASSOS_ESPIAO = [
    {
      titulo: 'Juntem-se',
      texto: 'Escrevam o nome de cada jogador. São de 3 a 12 pessoas, e só uma delas é o espião.',
      cena: cenaNomes
    },
    {
      titulo: 'Vejam o local em segredo',
      texto: 'Todos veem o mesmo local, menos o espião. O espião vê "És o espião" e não sabe onde estão.',
      cena: cenaSegredo
    },
    {
      titulo: 'Perguntem à vez',
      texto: 'O jogo sorteia quem começa. Cada pessoa, por ordem, faz uma pergunta sobre o local.',
      cena: cenaPerguntas
    },
    {
      titulo: 'Respondam sem revelar demais',
      texto: 'Respondam de forma que quem está no local perceba, mas sem o dizer. Se disserem demais, o espião fica a saber.',
      cena: cenaResposta
    },
    {
      titulo: 'O espião pode adivinhar',
      texto: 'Em qualquer altura da ronda, o espião pode adivinhar o local, uma só vez. Se acertar, ganha. Se errar, ganha o grupo.',
      cena: cenaAdivinhar
    },
    {
      titulo: 'Votem e vejam quem ganha',
      texto: 'Quando o tempo acaba, ou quando o grupo tocar em "Votar já", cada pessoa vota em quem acha que é o espião. Se apanharem o espião, ganha o grupo.',
      cena: cenaVotos
    }
  ];

  raiz.PASSOS_ESPIAO = PASSOS_ESPIAO;
})(globalThis);
