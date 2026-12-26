/* Passos da explicação do Jogo do Impostor (usados por app/explicacao.js).
 * Cada cena é um bloco HTML/CSS animado; as classes cena-* estão no <style> de index.html.
 * Com prefers-reduced-motion as cenas ficam no estado final, que também se entende sozinho.
 * Os exemplos (Maçã, Pera, Bruno) são só demonstração e nunca são palavras de uma partida.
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
    return nodo('div', 'cena');
  }

  // Uma pessoa: cabeça com inicial e, opcionalmente, o nome por baixo.
  function pessoa(inicial, esquerda, topo, atraso, nome) {
    var p = nodo('div', 'cena-pessoa cena-entrar');
    p.style.left = esquerda + '%';
    p.style.top = topo + 'px';
    p.style.setProperty('--d', atraso + 's');
    p.appendChild(nodo('div', 'cena-cabeca', inicial));
    if (nome) p.appendChild(nodo('div', 'cena-chip', nome));
    return p;
  }

  // 1. Juntem-se: os nomes entram um a um.
  function cenaNomes() {
    var c = cena();
    var nomes = [['A', 'Ana'], ['B', 'Bruno'], ['C', 'Carla'], ['D', 'Duarte']];
    nomes.forEach(function (n, i) {
      c.appendChild(pessoa(n[0], 12 + i * 25, 30, i * 0.7, n[1]));
    });
    return c;
  }

  // 2. Passem o telemóvel: o telemóvel vai e vem entre as pessoas.
  function cenaPassar() {
    var c = cena();
    ['A', 'B', 'C', 'D'].forEach(function (inicial, i) {
      c.appendChild(pessoa(inicial, 12 + i * 25, 104, 0));
    });
    c.appendChild(nodo('div', 'cena-telemovel'));
    return c;
  }

  // 3. Palavra em segredo: cada carta vira-se e mostra a palavra; a do impostor é outra.
  function carta(esquerda, rotulo, palavra, atraso) {
    var wrap = nodo('div', 'cena-carta');
    wrap.style.left = esquerda + '%';
    wrap.appendChild(nodo('div', 'cena-rotulo', rotulo));
    var inner = nodo('div', 'cena-carta-inner cena-virar');
    inner.style.setProperty('--d', atraso + 's');
    inner.appendChild(nodo('div', 'cena-face cena-face-frente', palavra));
    inner.appendChild(nodo('div', 'cena-face cena-face-verso', '?'));
    wrap.appendChild(inner);
    return wrap;
  }

  function cenaSegredo() {
    var c = cena();
    c.appendChild(carta(6, 'Grupo', 'Maçã', 0));
    c.appendChild(carta(52, 'Impostor', 'Pera', 0.9));
    return c;
  }

  // 4. Dicas: balões aparecem um a um, cada um com uma dica sem a palavra.
  function balao(nome, texto, posicao, atraso) {
    var b = nodo('div', 'cena-balao ' + posicao);
    b.style.setProperty('--d', atraso + 's');
    b.appendChild(nodo('b', null, nome));
    b.appendChild(document.createTextNode(' ' + texto));
    return b;
  }

  function cenaDicas() {
    var c = cena();
    c.appendChild(balao('Ana', 'Dá para morder.', 'balao-1', 0.2));
    c.appendChild(balao('Bruno', 'Costuma ser vermelha.', 'balao-2', 1.2));
    c.appendChild(balao('Carla', 'Faz bem à saúde.', 'balao-3', 2.2));
    return c;
  }

  // 5. Votação: os votos caem para a urna e a contagem fica visível.
  function cenaVotos() {
    var c = cena();
    [-96, -32, 32, 96].forEach(function (x, i) {
      var v = nodo('div', 'cena-voto', 'Bruno');
      v.style.setProperty('--x', x + 'px');
      v.style.setProperty('--d', (0.4 + i * 0.6) + 's');
      c.appendChild(v);
    });
    c.appendChild(nodo('div', 'cena-urna', 'Bruno: 4 votos'));
    return c;
  }

  // 6. Resultado: dois casos lado a lado.
  function painel(classe, texto, selo, classeSelo, atraso) {
    var p = nodo('div', 'cena-painel ' + classe);
    p.appendChild(nodo('p', 'cena-painel-texto', texto));
    var s = nodo('div', 'cena-selo ' + classeSelo, selo);
    s.style.setProperty('--d', atraso + 's');
    p.appendChild(s);
    return p;
  }

  function cenaResultado() {
    var c = cena();
    c.appendChild(painel('painel-verde', 'Acusam todos os impostores', 'Ganha o grupo', 'verde', 0.6));
    c.appendChild(painel('painel-vermelho', 'Acusam um inocente', 'Ganham os impostores', 'vermelho', 1.6));
    return c;
  }

  var PASSOS_IMPOSTOR = [
    {
      titulo: 'Juntem-se',
      texto: 'Escrevam o nome de cada jogador. São de 3 a 15 pessoas.',
      cena: cenaNomes
    },
    {
      titulo: 'Passem o telemóvel',
      texto: 'O telemóvel passa de mão em mão. Só quem o tem na mão olha para o ecrã.',
      cena: cenaPassar
    },
    {
      titulo: 'Vejam a palavra em segredo',
      texto: 'Cada um vê a sua palavra. O impostor recebe outra, parecida, e não sabe que é o impostor.',
      cena: cenaSegredo
    },
    {
      titulo: 'Digam uma dica',
      texto: 'Por ordem de fala, cada pessoa diz uma dica em voz alta, sem dizer a palavra.',
      cena: cenaDicas
    },
    {
      titulo: 'Votem no suspeito',
      texto: 'Cada pessoa vota em quem acha que é o impostor. Ninguém vota em si próprio.',
      cena: cenaVotos
    },
    {
      titulo: 'Quem ganha?',
      texto: 'O grupo ganha se acusar todos os impostores. Se acusar alguém inocente, ganham os impostores.',
      cena: cenaResultado
    }
  ];

  raiz.PASSOS_IMPOSTOR = PASSOS_IMPOSTOR;
})(globalThis);
