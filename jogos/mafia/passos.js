/* Passos da explicação da Máfia (usados por app/explicacao.js).
 * Cada cena é um SVG animado. Os estilos vêm de um bloco <style> injetado uma só vez,
 * com prefixo mf-cena-, para não chocar com outros jogos.
 * Com prefers-reduced-motion as cenas ficam no estado final, que também se entende sozinho.
 * Os exemplos são só demonstração e nunca são uma partida.
 */
(function (raiz) {
  'use strict';

  var VERMELHO = '#ff3b5c';
  var VERDE = '#39ff88';
  var AZUL = '#7fd8ff';
  var LARANJA = '#ff9f1c';
  var LUA = '#ffe9a8';
  var ESCURO = '#0b0614';
  var PELE = '#f3d1b0';
  var CORPO = '#2a1648';
  var CLARO = '#f7f2ff';

  var CSS = [
    '.mf-cena-caixa { display: flex; align-items: center; justify-content: center; width: 100%; height: 190px; padding: 10px; box-sizing: border-box; overflow: hidden; min-width: 0; }',
    '.mf-cena-svg { display: block; width: 100%; max-width: 300px; height: auto; max-height: 170px; }',
    '.mf-cena-svg text { font-family: inherit; }',
    '.mf-cena-entrar { animation: mf-cena-entrar 0.6s ease both; animation-delay: var(--d, 0s); }',
    '@keyframes mf-cena-entrar { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }',
    '.mf-cena-verso { transform-box: fill-box; transform-origin: 50% 50%; animation: mf-cena-verso 0.5s ease both; animation-delay: var(--d, 0s); }',
    '@keyframes mf-cena-verso { from { transform: scaleX(1); } to { transform: scaleX(0); } }',
    '.mf-cena-frente { transform-box: fill-box; transform-origin: 50% 50%; animation: mf-cena-frente 0.5s ease both; animation-delay: calc(var(--d, 0s) + 0.5s); }',
    '@keyframes mf-cena-frente { from { transform: scaleX(0); } to { transform: scaleX(1); } }',
    '.mf-cena-sai-fig { animation: mf-cena-sai-fig 2.2s ease-in-out 0.8s both; }',
    '@keyframes mf-cena-sai-fig { from { transform: translateX(0); opacity: 1; } to { transform: translateX(30px); opacity: 0.25; } }',
    '.mf-cena-balanca { transform-box: view-box; transform-origin: 150px 44px; animation: mf-cena-balanca 1.6s ease-in-out 0.4s both; }',
    '@keyframes mf-cena-balanca { from { transform: rotate(-12deg); } to { transform: rotate(0deg); } }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .mf-cena-entrar { animation: none !important; }',
    '  .mf-cena-verso { animation: none !important; transform: scaleX(0); }',
    '  .mf-cena-frente { animation: none !important; transform: none; }',
    '  .mf-cena-sai-fig { animation: none !important; transform: translateX(30px); opacity: 0.25; }',
    '  .mf-cena-balanca { animation: none !important; transform: none; }',
    '}'
  ].join('\n');

  function garantirEstilo() {
    if (document.getElementById('mf-cena-estilo')) return;
    var s = document.createElement('style');
    s.id = 'mf-cena-estilo';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // Monta a caixa da cena com o SVG (marcação fixa, sem dados do utilizador).
  function caixa(marcacao) {
    garantirEstilo();
    var c = document.createElement('div');
    c.className = 'mf-cena-caixa';
    c.innerHTML = '<svg class="mf-cena-svg" viewBox="0 0 300 170" aria-hidden="true" focusable="false">' +
      marcacao + '</svg>';
    return c;
  }

  // Cabeça e tronco de frente, centrados em x = 150 (as cenas deslocam o grupo se precisarem).
  function pessoaFrente(cor) {
    return '<path d="M 104 170 Q 106 140 150 138 Q 194 140 196 170 Z" fill="' + (cor || CORPO) + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '<rect x="140" y="128" width="20" height="14" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '<circle cx="150" cy="100" r="38" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '<circle cx="138" cy="106" r="3.5" fill="' + ESCURO + '"/>' +
      '<circle cx="162" cy="106" r="3.5" fill="' + ESCURO + '"/>' +
      '<path d="M 139 120 Q 150 128 161 120" fill="none" stroke="' + ESCURO + '" stroke-width="2.5" stroke-linecap="round"/>';
  }

  // Olho fechado: arco para baixo.
  function olhoFechado(x, y) {
    return '<path d="M ' + (x - 7) + ' ' + y + ' Q ' + x + ' ' + (y + 5) + ' ' + (x + 7) + ' ' + y +
      '" fill="none" stroke="' + ESCURO + '" stroke-width="2.5" stroke-linecap="round"/>';
  }

  // Pessoa de corpo inteiro, de pé, com ou sem braços no ar. cx = centro.
  function pessoa(cx, bracosNoAr, cor) {
    var bracos = bracosNoAr
      ? '<path d="M ' + (cx - 12) + ' 110 L ' + (cx - 22) + ' 58 M ' + (cx + 12) + ' 110 L ' + (cx + 22) + ' 58" fill="none" stroke="' + ESCURO + '" stroke-width="7" stroke-linecap="round"/>' +
        '<circle cx="' + (cx - 22) + '" cy="54" r="5" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="1.5"/>' +
        '<circle cx="' + (cx + 22) + '" cy="54" r="5" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="1.5"/>'
      : '<path d="M ' + (cx - 12) + ' 110 L ' + (cx - 18) + ' 146 M ' + (cx + 12) + ' 110 L ' + (cx + 18) + ' 146" fill="none" stroke="' + ESCURO + '" stroke-width="7" stroke-linecap="round"/>';
    return bracos +
      '<path d="M ' + (cx - 16) + ' 150 Q ' + (cx - 14) + ' 106 ' + cx + ' 104 Q ' + (cx + 14) + ' 106 ' + (cx + 16) + ' 150 Z" fill="' + cor + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '<circle cx="' + cx + '" cy="86" r="12" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>';
  }

  // 1. Narrador com o telemóvel na mão e a app a dizer "É de noite...".
  function cenaNarrador() {
    return caixa(
      '<g class="mf-cena-entrar" style="--d:0s">' +
        '<g transform="translate(-40 0)">' + pessoaFrente(CORPO) + '</g>' +
        '<rect x="98" y="126" width="24" height="36" rx="4" fill="' + ESCURO + '" stroke="' + CLARO + '" stroke-width="2"/>' +
        '<rect x="102" y="131" width="16" height="24" rx="2" fill="' + VERDE + '"/>' +
        '<circle cx="100" cy="150" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="120" cy="150" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '</g>' +
      '<g class="mf-cena-entrar" style="--d:0.4s">' +
        '<path d="M 176 62 L 170 80 L 198 62 Z" fill="' + CLARO + '"/>' +
        '<rect x="160" y="18" width="128" height="46" rx="12" fill="' + CLARO + '"/>' +
        '<text x="224" y="46" text-anchor="middle" font-size="15" font-weight="700" fill="#12071f">É de noite...</text>' +
      '</g>'
    );
  }

  // 2. Quatro cartas a virar, uma a uma, com o papel de cada um.
  function cenaPapeis() {
    var papeis = [
      { nome: 'Mafioso', icone: '😈' },
      { nome: 'Médico', icone: '🩺' },
      { nome: 'Detetive', icone: '🔍' },
      { nome: 'Cidadão', icone: '🏠' }
    ];
    var marcacao = '';
    papeis.forEach(function (p, i) {
      var x = 12 + i * 72;
      var y = 34;
      var d = (0.3 + i * 0.4) + 's';
      marcacao +=
        '<g class="mf-cena-verso" style="--d:' + d + '">' +
          '<rect x="' + x + '" y="' + y + '" width="60" height="96" rx="8" fill="' + CORPO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
          '<text x="' + (x + 30) + '" y="' + (y + 62) + '" text-anchor="middle" font-size="30" font-weight="800" fill="' + CLARO + '">?</text>' +
        '</g>' +
        '<g class="mf-cena-frente" style="--d:' + d + '">' +
          '<rect x="' + x + '" y="' + y + '" width="60" height="96" rx="8" fill="' + CLARO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
          '<text x="' + (x + 30) + '" y="' + (y + 56) + '" text-anchor="middle" font-size="26">' + p.icone + '</text>' +
          '<text x="' + (x + 30) + '" y="' + (y + 84) + '" text-anchor="middle" font-size="11" font-weight="800" fill="' + ESCURO + '">' + p.nome + '</text>' +
        '</g>';
    });
    return caixa(marcacao);
  }

  // 3. Lua, caras de olhos fechados e uma vermelha de olhos abertos (a máfia acordada).
  function cenaNoite() {
    var marcacao =
      '<g class="mf-cena-entrar" style="--d:0s">' +
        '<path d="M 262 14 A 20 20 0 1 0 262 54 A 13 20 0 0 1 262 14 Z" fill="' + LUA + '"/>' +
      '</g>';
    [40, 94, 150, 206, 260].forEach(function (x, i) {
      var y = 112;
      var d = (0.2 + i * 0.1) + 's';
      if (x === 150) {
        marcacao +=
          '<g class="mf-cena-entrar" style="--d:' + d + '">' +
            '<circle cx="' + x + '" cy="' + y + '" r="17" fill="' + VERMELHO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
            '<circle cx="' + (x - 7) + '" cy="' + (y - 4) + '" r="3" fill="' + ESCURO + '"/>' +
            '<circle cx="' + (x + 7) + '" cy="' + (y - 4) + '" r="3" fill="' + ESCURO + '"/>' +
            '<path d="M ' + (x - 6) + ' ' + (y + 8) + ' L ' + (x + 6) + ' ' + (y + 8) + '" stroke="' + ESCURO + '" stroke-width="2" stroke-linecap="round"/>' +
          '</g>';
      } else {
        marcacao +=
          '<g class="mf-cena-entrar" style="--d:' + d + '">' +
            '<circle cx="' + x + '" cy="' + y + '" r="17" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
            olhoFechado(x - 7, y - 4) +
            olhoFechado(x + 7, y - 4) +
            '<path d="M ' + (x - 6) + ' ' + (y + 8) + ' L ' + (x + 6) + ' ' + (y + 8) + '" stroke="' + ESCURO + '" stroke-width="2" stroke-linecap="round"/>' +
          '</g>';
      }
    });
    return caixa(marcacao);
  }

  // 4. Escudo do médico e lupa do detetive.
  function cenaAjuda() {
    return caixa(
      '<g class="mf-cena-entrar" style="--d:0s">' +
        '<path d="M 92 34 L 132 48 L 132 92 Q 132 124 92 142 Q 52 124 52 92 L 52 48 Z" fill="' + VERDE + '" stroke="' + ESCURO + '" stroke-width="2.5" stroke-linejoin="round"/>' +
        '<rect x="86" y="60" width="12" height="40" rx="2" fill="' + ESCURO + '"/>' +
        '<rect x="72" y="74" width="40" height="12" rx="2" fill="' + ESCURO + '"/>' +
        '<text x="92" y="162" text-anchor="middle" font-size="12" font-weight="800" fill="' + CLARO + '">Salva</text>' +
      '</g>' +
      '<g class="mf-cena-entrar" style="--d:0.4s">' +
        '<line x1="234" y1="102" x2="256" y2="124" stroke="' + AZUL + '" stroke-width="9" stroke-linecap="round"/>' +
        '<circle cx="212" cy="80" r="30" fill="' + ESCURO + '" stroke="' + AZUL + '" stroke-width="6"/>' +
        '<text x="212" y="92" text-anchor="middle" font-size="30" font-weight="800" fill="' + VERMELHO + '">?</text>' +
        '<text x="212" y="162" text-anchor="middle" font-size="12" font-weight="800" fill="' + CLARO + '">Descobre</text>' +
      '</g>'
    );
  }

  // 5. Sol, pessoas de mãos no ar a votar e uma figura a sair para o lado.
  function cenaVotacao() {
    var raios = '';
    var cx = 268;
    var cy = 26;
    for (var k = 0; k < 8; k++) {
      var a = (k * Math.PI) / 4;
      raios += '<line x1="' + (cx + Math.cos(a) * 17).toFixed(1) + '" y1="' + (cy + Math.sin(a) * 17).toFixed(1) +
        '" x2="' + (cx + Math.cos(a) * 24).toFixed(1) + '" y2="' + (cy + Math.sin(a) * 24).toFixed(1) +
        '" stroke="' + LARANJA + '" stroke-width="2.5" stroke-linecap="round"/>';
    }
    return caixa(
      '<g class="mf-cena-entrar" style="--d:0s">' +
        raios +
        '<circle cx="' + cx + '" cy="' + cy + '" r="11" fill="' + LARANJA + '"/>' +
      '</g>' +
      '<g class="mf-cena-entrar" style="--d:0.2s">' +
        pessoa(60, true, CORPO) +
        pessoa(120, true, CORPO) +
        pessoa(180, true, CORPO) +
      '</g>' +
      '<g class="mf-cena-sai-fig">' +
        pessoa(224, false, VERMELHO) +
      '</g>'
    );
  }

  // 6. Balança: 3 da cidade e 3 da máfia. Fica em equilíbrio, e a máfia ganha.
  function cenaBalanca() {
    function prato(x, cor) {
      return '<path d="M ' + (x - 28) + ' 100 H ' + (x + 28) + ' Q ' + (x + 24) + ' 116 ' + x + ' 116 Q ' + (x - 24) + ' 116 ' + (x - 28) + ' 100 Z" fill="' + cor + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="' + (x - 12) + '" cy="92" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="1.5"/>' +
        '<circle cx="' + x + '" cy="92" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="1.5"/>' +
        '<circle cx="' + (x + 12) + '" cy="92" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="1.5"/>';
    }
    return caixa(
      '<rect x="146" y="44" width="8" height="72" rx="2" fill="' + CORPO + '" stroke="' + CLARO + '" stroke-width="1"/>' +
      '<rect x="120" y="116" width="60" height="8" rx="3" fill="' + CORPO + '" stroke="' + CLARO + '" stroke-width="1"/>' +
      '<g class="mf-cena-balanca">' +
        '<line x1="50" y1="44" x2="250" y2="44" stroke="' + CLARO + '" stroke-width="4" stroke-linecap="round"/>' +
        '<line x1="50" y1="44" x2="26" y2="100" stroke="' + CLARO + '" stroke-width="1.5"/>' +
        '<line x1="50" y1="44" x2="74" y2="100" stroke="' + CLARO + '" stroke-width="1.5"/>' +
        '<line x1="250" y1="44" x2="226" y2="100" stroke="' + CLARO + '" stroke-width="1.5"/>' +
        '<line x1="250" y1="44" x2="274" y2="100" stroke="' + CLARO + '" stroke-width="1.5"/>' +
        prato(50, AZUL) +
        prato(250, VERMELHO) +
        '<text x="50" y="136" text-anchor="middle" font-size="12" font-weight="800" fill="' + CLARO + '">Cidade</text>' +
        '<text x="250" y="136" text-anchor="middle" font-size="12" font-weight="800" fill="' + CLARO + '">Máfia</text>' +
      '</g>' +
      '<circle cx="150" cy="44" r="5" fill="' + CLARO + '"/>' +
      '<text x="150" y="162" text-anchor="middle" font-size="12" font-weight="700" fill="' + CLARO + '">3 contra 3: a máfia ganha</text>'
    );
  }

  var PASSOS_MAFIA = [
    {
      titulo: 'Um narrador, sem jogar',
      texto: 'Fica com o telemóvel e a app diz-lhe o que ler.',
      cena: cenaNarrador
    },
    {
      titulo: 'Cada um vê o seu papel',
      texto: 'Em segredo, passando o telemóvel de mão em mão.',
      cena: cenaPapeis
    },
    {
      titulo: 'De noite, a máfia escolhe',
      texto: 'Todos fecham os olhos, e os mafiosos escolhem quem sai.',
      cena: cenaNoite
    },
    {
      titulo: 'Médico e detetive ajudam',
      texto: 'O médico salva uma pessoa; o detetive descobre se alguém é da máfia.',
      cena: cenaAjuda
    },
    {
      titulo: 'De dia, conversam e votam',
      texto: 'Votam de mão no ar, e sai quem tiver mais votos.',
      cena: cenaVotacao
    },
    {
      titulo: 'Quem ganha',
      texto: 'A cidade ganha se apanhar toda a máfia; a máfia ganha quando são tantos como os outros.',
      cena: cenaBalanca
    }
  ];

  raiz.PASSOS_MAFIA = PASSOS_MAFIA;
})(globalThis);
