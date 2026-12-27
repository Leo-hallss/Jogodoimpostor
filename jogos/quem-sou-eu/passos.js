/* Passos da explicação do Quem Sou Eu (usados por app/explicacao.js).
 * Cada cena é um SVG animado. Os estilos vêm de um bloco <style> injetado uma só vez,
 * com prefixo qs-cena-, para não chocar com outros jogos.
 * Com prefers-reduced-motion as cenas ficam no estado final, que também se entende sozinho.
 * Os exemplos são só demonstração e nunca são uma partida.
 */
(function (raiz) {
  'use strict';

  var VERDE = '#39ff88';
  var LARANJA = '#ff9f1c';
  var ESCURO = '#0b0614';
  var PELE = '#f3d1b0';
  var CORPO = '#2a1648';

  // Centro do telemóvel de perfil (cenas 3 e 4): é em torno dele que o telemóvel roda.
  var CENTRO_X = 214;
  var CENTRO_Y = 72;

  var CSS = [
    '.qs-cena-caixa { display: flex; align-items: center; justify-content: center; width: 100%; height: 190px; padding: 10px; box-sizing: border-box; overflow: hidden; min-width: 0; }',
    '.qs-cena-svg { display: block; width: 100%; max-width: 300px; height: auto; max-height: 170px; }',
    '.qs-cena-svg text { font-family: inherit; }',
    '.qs-cena-entrar { animation: qs-cena-entrar 0.6s ease both; animation-delay: var(--d, 0s); }',
    '@keyframes qs-cena-entrar { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }',
    '.qs-cena-gira-baixo { transform-box: view-box; transform-origin: 214px 72px; animation: qs-cena-baixo 1.4s ease-in-out 0.5s both; }',
    '@keyframes qs-cena-baixo { from { transform: rotate(0deg); } to { transform: rotate(90deg); } }',
    '.qs-cena-gira-cima { transform-box: view-box; transform-origin: 214px 72px; animation: qs-cena-cima 1.4s ease-in-out 0.5s both; }',
    '@keyframes qs-cena-cima { from { transform: rotate(0deg); } to { transform: rotate(-90deg); } }',
    '.qs-cena-esvazia { animation: qs-cena-esvazia 2.4s linear 0.3s both; }',
    '@keyframes qs-cena-esvazia { from { stroke-dashoffset: 0; } to { stroke-dashoffset: 314.16; } }',
    '.qs-cena-cresce { transform-box: fill-box; transform-origin: 0 50%; animation: qs-cena-cresce 1s ease both; animation-delay: var(--d, 0s); }',
    '@keyframes qs-cena-cresce { from { transform: scaleX(0); } to { transform: none; } }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .qs-cena-entrar, .qs-cena-cresce { animation: none !important; }',
    '  .qs-cena-gira-baixo { animation: none !important; transform: rotate(90deg); }',
    '  .qs-cena-gira-cima { animation: none !important; transform: rotate(-90deg); }',
    '  .qs-cena-esvazia { animation: none !important; stroke-dashoffset: 314.16; }',
    '}'
  ].join('\n');

  function garantirEstilo() {
    if (document.getElementById('qs-cena-estilo')) return;
    var s = document.createElement('style');
    s.id = 'qs-cena-estilo';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // Monta a caixa da cena com o SVG (marcação fixa, sem dados do utilizador).
  function caixa(marcacao) {
    garantirEstilo();
    var c = document.createElement('div');
    c.className = 'qs-cena-caixa';
    c.innerHTML = '<svg class="qs-cena-svg" viewBox="0 0 300 170" aria-hidden="true" focusable="false">' +
      marcacao + '</svg>';
    return c;
  }

  // Cabeça e tronco de frente (cena 1).
  var CABECA_FRENTE =
    '<path d="M 104 170 Q 106 140 150 138 Q 194 140 196 170 Z" fill="' + CORPO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<rect x="140" y="128" width="20" height="14" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<circle cx="150" cy="100" r="38" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<circle cx="138" cy="106" r="3.5" fill="' + ESCURO + '"/>' +
    '<circle cx="162" cy="106" r="3.5" fill="' + ESCURO + '"/>' +
    '<path d="M 139 120 Q 150 128 161 120" fill="none" stroke="' + ESCURO + '" stroke-width="2.5" stroke-linecap="round"/>';

  // Cabeça de perfil, a olhar para a direita (cenas 3 e 4).
  var CABECA_PERFIL =
    '<path d="M 104 170 Q 106 140 150 138 Q 194 140 196 170 Z" fill="' + CORPO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<rect x="140" y="128" width="20" height="14" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<circle cx="150" cy="98" r="38" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
    '<path d="M 186 92 L 199 101 L 186 108 Z" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2" stroke-linejoin="round"/>' +
    '<circle cx="172" cy="88" r="3.5" fill="' + ESCURO + '"/>';

  // Telemóvel de perfil, na vertical, à frente da testa (cenas 3 e 4).
  // Corpo escuro com contorno; faixa verde do lado do ecrã e 3 raios a sair dele.
  // A mão fica atrás do corpo e roda com o telemóvel. Está no estado inicial (ecrã para a direita).
  function telemovelPerfil(cx, cy) {
    return '<circle cx="' + (cx - 9) + '" cy="' + (cy + 9) + '" r="6.5" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '<rect x="' + (cx - 9) + '" y="' + (cy - 20) + '" width="18" height="40" rx="4" fill="' + ESCURO + '" stroke="#f7f2ff" stroke-width="2"/>' +
      '<rect x="' + (cx + 3) + '" y="' + (cy - 16) + '" width="5" height="32" rx="2" fill="' + VERDE + '"/>' +
      '<path d="M ' + (cx + 12) + ' ' + (cy - 8) + ' L ' + (cx + 19) + ' ' + (cy - 12) +
        ' M ' + (cx + 13) + ' ' + cy + ' L ' + (cx + 21) + ' ' + cy +
        ' M ' + (cx + 12) + ' ' + (cy + 8) + ' L ' + (cx + 19) + ' ' + (cy + 12) +
        '" fill="none" stroke="' + VERDE + '" stroke-width="2.5" stroke-linecap="round"/>';
  }

  // 1. Telemóvel deitado na testa, ecrã virado para fora (para os outros).
  function cenaTesta() {
    return caixa(
      CABECA_FRENTE +
      '<g class="qs-cena-entrar" style="--d:0.2s">' +
        '<rect x="97" y="56" width="106" height="34" rx="7" fill="' + VERDE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<text x="150" y="79" text-anchor="middle" font-size="16" font-weight="800" fill="' + ESCURO + '">GELADO</text>' +
        '<circle cx="97" cy="73" r="8" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="203" cy="73" r="8" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '</g>'
    );
  }

  // 2. Os outros veem a palavra e dão pistas; a pessoa não vê nada.
  function cenaPistas() {
    return caixa(
      '<g class="qs-cena-entrar" style="--d:0s">' +
        '<path d="M 30 170 Q 32 124 66 122 Q 100 124 102 170 Z" fill="' + CORPO + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<rect x="57" y="112" width="18" height="13" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="66" cy="92" r="26" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="56" cy="100" r="2.5" fill="' + ESCURO + '"/>' +
        '<circle cx="76" cy="100" r="2.5" fill="' + ESCURO + '"/>' +
        '<path d="M 58 108 Q 66 113 74 108" fill="none" stroke="' + ESCURO + '" stroke-width="2" stroke-linecap="round"/>' +
        '<rect x="30" y="64" width="72" height="24" rx="6" fill="' + VERDE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<text x="66" y="80" text-anchor="middle" font-size="12" font-weight="800" fill="' + ESCURO + '">GELADO</text>' +
        '<circle cx="30" cy="76" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
        '<circle cx="102" cy="76" r="6" fill="' + PELE + '" stroke="' + ESCURO + '" stroke-width="2"/>' +
      '</g>' +
      '<g class="qs-cena-entrar" style="--d:0.4s">' +
        '<path d="M 140 58 L 116 74 L 156 58 Z" fill="#f7f2ff"/>' +
        '<rect x="130" y="22" width="110" height="36" rx="12" fill="#f7f2ff"/>' +
        '<text x="185" y="45" text-anchor="middle" font-size="15" font-weight="700" fill="#12071f">É frio!</text>' +
      '</g>' +
      '<g class="qs-cena-entrar" style="--d:1.2s">' +
        '<path d="M 136 140 L 118 158 L 160 140 Z" fill="#f7f2ff"/>' +
        '<rect x="120" y="104" width="174" height="36" rx="12" fill="#f7f2ff"/>' +
        '<text x="207" y="127" text-anchor="middle" font-size="15" font-weight="700" fill="#12071f">Come-se no verão!</text>' +
      '</g>'
    );
  }

  // 3. Ecrã para o chão: o telemóvel roda para baixo, com seta verde e +1.
  function cenaBaixo() {
    return caixa(
      CABECA_PERFIL +
      '<g class="qs-cena-gira-baixo">' + telemovelPerfil(CENTRO_X, CENTRO_Y) + '</g>' +
      '<g class="qs-cena-entrar" style="--d:0.2s">' +
        '<path d="M 248 72 A 34 34 0 0 1 214 106" fill="none" stroke="' + VERDE + '" stroke-width="3" stroke-linecap="round"/>' +
        '<polygon points="210,106 218,100 218,112" fill="' + VERDE + '"/>' +
      '</g>' +
      '<g class="qs-cena-entrar" style="--d:1.8s">' +
        '<rect x="14" y="14" width="80" height="40" rx="10" fill="' + VERDE + '"/>' +
        '<path d="M 24 34 L 31 41 L 44 27" fill="none" stroke="' + ESCURO + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
        '<text x="72" y="42" text-anchor="middle" font-size="24" font-weight="800" fill="' + ESCURO + '">+1</text>' +
      '</g>'
    );
  }

  // 4. Ecrã para o teto: o telemóvel roda para cima, com seta laranja e "passa".
  function cenaCima() {
    return caixa(
      CABECA_PERFIL +
      '<g class="qs-cena-gira-cima">' + telemovelPerfil(CENTRO_X, CENTRO_Y) + '</g>' +
      '<g class="qs-cena-entrar" style="--d:0.2s">' +
        '<path d="M 248 72 A 34 34 0 0 0 214 38" fill="none" stroke="' + LARANJA + '" stroke-width="3" stroke-linecap="round"/>' +
        '<polygon points="210,38 218,32 218,44" fill="' + LARANJA + '"/>' +
      '</g>' +
      '<g class="qs-cena-entrar" style="--d:1.8s">' +
        '<rect x="14" y="14" width="80" height="40" rx="10" fill="' + LARANJA + '"/>' +
        '<text x="54" y="31" text-anchor="middle" font-size="16" font-weight="800" fill="' + ESCURO + '">Passa</text>' +
        '<text x="54" y="46" text-anchor="middle" font-size="12" font-weight="700" fill="' + ESCURO + '">0 pontos</text>' +
      '</g>'
    );
  }

  // 5. Relógio a esvaziar e pontuação a subir.
  function cenaTempo() {
    return caixa(
      '<g class="qs-cena-entrar">' +
        '<circle cx="70" cy="85" r="50" fill="none" stroke="' + CORPO + '" stroke-width="10"/>' +
        '<circle cx="70" cy="85" r="50" fill="none" stroke="' + VERDE + '" stroke-width="10" stroke-dasharray="314.16" stroke-dashoffset="0" transform="rotate(-90 70 85)" class="qs-cena-esvazia"/>' +
        '<text x="70" y="93" text-anchor="middle" font-size="22" font-weight="800" fill="#f7f2ff">60 s</text>' +
      '</g>' +
      '<g class="qs-cena-entrar" style="--d:0.3s">' +
        '<text x="150" y="70" font-size="14" font-weight="700" fill="#f7f2ff">Ana 4</text>' +
        '<rect x="150" y="78" width="120" height="12" rx="6" fill="' + CORPO + '"/>' +
        '<rect class="qs-cena-cresce" style="--d:0.5s" x="150" y="78" width="96" height="12" rx="6" fill="' + VERDE + '"/>' +
        '<text x="150" y="122" font-size="14" font-weight="700" fill="#f7f2ff">Bruno 2</text>' +
        '<rect x="150" y="130" width="120" height="12" rx="6" fill="' + CORPO + '"/>' +
        '<rect class="qs-cena-cresce" style="--d:0.9s" x="150" y="130" width="48" height="12" rx="6" fill="#7fd8ff"/>' +
      '</g>'
    );
  }

  var PASSOS_QUEMSOU = [
    {
      titulo: 'Telemóvel na testa',
      texto: 'Segura o telemóvel na testa, deitado, com o ecrã virado para os outros.',
      cena: cenaTesta
    },
    {
      titulo: 'Os outros dão pistas',
      texto: 'Os outros veem a palavra e dão pistas; tu não a vês.',
      cena: cenaPistas
    },
    {
      titulo: 'Acertaste? Inclina para baixo',
      texto: 'Ecrã para o chão: +1 ponto.',
      cena: cenaBaixo
    },
    {
      titulo: 'Não sabes? Inclina para cima',
      texto: 'Ecrã para o teto: passas sem perder pontos.',
      cena: cenaCima
    },
    {
      titulo: '60 segundos cada um',
      texto: 'Volta a pô-lo direito para sair a palavra seguinte; no fim ganha quem tiver mais.',
      cena: cenaTempo
    }
  ];

  raiz.PASSOS_QUEMSOU = PASSOS_QUEMSOU;
})(globalThis);
