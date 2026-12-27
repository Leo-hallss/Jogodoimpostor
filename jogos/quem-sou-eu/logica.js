/*
 * Regras do Quem Sou Eu?. Sem DOM. Script clássico: expõe globalThis.LogicaQuemSou.
 * O aleatório vem de crypto por omissão; os testes passam um gerador "aleatorio(max)".
 * O estado não muda: jogar, corrigir, fecharVez e criarPartida devolvem objetos novos.
 */
(function (raiz) {
  'use strict';

  var MIN_JOGADORES = 2;
  var MAX_JOGADORES = 20;
  var MAX_NOME = 20;
  var RONDAS = Object.freeze([1, 2, 3]);
  var SEGUNDOS = 60;
  var RESULTADOS = Object.freeze(['certo', 'passar']);
  // Inclinação: |normalZ| acima de 0,6 conta como inclinado; abaixo de 0,35 conta como vertical.
  var LIMITE_INCLINADO = 0.6;
  var LIMITE_VERTICAL = 0.35;
  var MS_ESTAVEL = 100;
  var MARGEM_HISTERESE = 35;
  var ORIENTACOES = Object.freeze([0, 90, 180, 270]);

  // Espaços a mais não contam.
  function normalizarNome(s) {
    return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function clonar(x) {
    return JSON.parse(JSON.stringify(x));
  }

  function finito(x) {
    return typeof x === 'number' && isFinite(x);
  }

  function normaliza360(x) {
    return ((x % 360) + 360) % 360;
  }

  function aleatorioCripto(max) {
    if (!Number.isInteger(max) || max < 1) throw new RangeError('Limite aleatório inválido.');
    var cripto = raiz.crypto;
    if (!cripto || typeof cripto.getRandomValues !== 'function') throw new Error('Sem gerador aleatório seguro.');
    var intervalo = 4294967296;
    var limite = intervalo - (intervalo % max);
    var buf = new Uint32Array(1);
    for (;;) {
      cripto.getRandomValues(buf);
      if (buf[0] < limite) return buf[0] % max;
    }
  }

  function escolherRng(f) {
    if (f === undefined || f === null) return aleatorioCripto;
    if (typeof f !== 'function') throw new Error('O gerador aleatório tem de ser uma função.');
    return f;
  }

  // Índice uniforme em [0, n), validado para apanhar geradores mal feitos.
  function escolher(rng, n) {
    var k = rng(n);
    if (!Number.isInteger(k) || k < 0 || k >= n) throw new RangeError('Gerador aleatório devolveu um valor fora do intervalo.');
    return k;
  }

  // Fisher-Yates sobre uma cópia; devolve a lista embaralhada.
  function embaralhar(lista, rng) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = escolher(rng, i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function validarNomes(lista) {
    var erros = [];
    var nomes = [];
    if (!Array.isArray(lista)) return { ok: false, erros: ['Lista de jogadores inválida.'], nomes: [] };
    if (lista.length < MIN_JOGADORES) erros.push('São precisos pelo menos 2 jogadores.');
    if (lista.length > MAX_JOGADORES) erros.push('No máximo 20 jogadores.');
    var vistos = new Set();
    lista.forEach(function (raw) {
      var n = normalizarNome(raw);
      if (!n) { erros.push('Há um nome vazio.'); return; }
      if (n.length > MAX_NOME) erros.push('"' + n + '" tem mais de 20 caracteres.');
      var k = n.toLowerCase();
      if (vistos.has(k)) erros.push('"' + n + '" está repetido.');
      vistos.add(k);
      nomes.push(n);
    });
    return { ok: erros.length === 0, erros: erros, nomes: nomes };
  }

  function validarPartida(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.ordem) || p.ordem.length < MIN_JOGADORES ||
        RONDAS.indexOf(p.rondas) === -1 || !Number.isInteger(p.vez) || p.vez < 0 || !Array.isArray(p.historico)) {
      throw new Error('Partida inválida.');
    }
  }

  // Ordem sorteada uma vez; cada ronda passa por todos, pela mesma ordem.
  function criarPartida(opts) {
    var o = opts || {};
    var v = validarNomes(o.jogadores);
    if (!v.ok) throw new Error(v.erros[0]);
    if (RONDAS.indexOf(o.rondas) === -1) throw new Error('Escolhe 1, 2 ou 3 rondas.');
    var rng = escolherRng(o.aleatorio);
    return {
      ordem: embaralhar(v.nomes, rng),
      rondas: o.rondas,
      vez: 0,
      historico: []
    };
  }

  // Cada vez é de um jogador: a vez n é do jogador ordem[n módulo tamanho].
  function vezAtual(partida) {
    validarPartida(partida);
    var n = partida.ordem.length;
    var total = partida.rondas * n;
    if (partida.vez >= total) throw new Error('A partida já acabou.');
    return {
      jogador: partida.ordem[partida.vez % n],
      ronda: Math.floor(partida.vez / n) + 1,
      numero: partida.vez + 1,
      total: total
    };
  }

  function validarPalavra(p) {
    if (typeof p !== 'string' || !normalizarNome(p)) throw new Error('Palavra inválida.');
  }

  // Baralho sem repetições até esgotar. Palavras de outros temas em "usadas" ficam guardadas.
  // Ao esgotar, só se limpam as deste tema, e a última não sai logo a seguir.
  function baralho(opts) {
    var o = opts || {};
    if (!Array.isArray(o.palavras) || !o.palavras.length) throw new Error('Não há palavras.');
    var tema = o.palavras.map(function (p) {
      validarPalavra(p);
      return p;
    });
    var deTema = new Set(tema);
    if (deTema.size !== tema.length) throw new Error('Palavra repetida.');
    var rng = escolherRng(o.aleatorio);
    var entrada = o.usadas === undefined || o.usadas === null ? [] : o.usadas;
    if (!Array.isArray(entrada)) throw new Error('Lista de palavras usadas inválida.');

    var usadas = [];
    entrada.forEach(function (p) {
      if (typeof p === 'string' && usadas.indexOf(p) === -1) usadas.push(p);
    });
    var ultima = null;
    usadas.forEach(function (p) {
      if (deTema.has(p)) ultima = p;
    });
    var fila = embaralhar(tema.filter(function (p) { return usadas.indexOf(p) === -1; }), rng);

    function reabastecer() {
      usadas = usadas.filter(function (p) { return !deTema.has(p); });
      fila = embaralhar(tema, rng);
      if (ultima !== null && tema.length > 1 && fila[0] === ultima) {
        var t = fila[0]; fila[0] = fila[1]; fila[1] = t;
      }
    }

    return {
      tirar: function () {
        if (!fila.length) reabastecer();
        var p = fila.shift();
        usadas.push(p);
        ultima = p;
        return p;
      },
      usadas: function () {
        return usadas.slice();
      }
    };
  }

  function novaVez() {
    return { jogadas: [] };
  }

  function validarVez(vez) {
    if (!vez || typeof vez !== 'object' || !Array.isArray(vez.jogadas)) throw new Error('Vez inválida.');
    vez.jogadas.forEach(function (j) {
      if (!j || typeof j.p !== 'string' || RESULTADOS.indexOf(j.resultado) === -1) throw new Error('Jogada inválida.');
    });
  }

  function jogar(vez, palavra, resultado) {
    validarVez(vez);
    validarPalavra(palavra);
    if (RESULTADOS.indexOf(resultado) === -1) throw new Error('Resultado inválido.');
    return { jogadas: clonar(vez.jogadas).concat([{ p: palavra, resultado: resultado }]) };
  }

  // Corrige o resultado de uma jogada já feita.
  function corrigir(vez, indice, resultado) {
    validarVez(vez);
    if (!Number.isInteger(indice) || indice < 0 || indice >= vez.jogadas.length) throw new Error('Jogada inexistente.');
    if (RESULTADOS.indexOf(resultado) === -1) throw new Error('Resultado inválido.');
    var jogadas = clonar(vez.jogadas);
    jogadas[indice].resultado = resultado;
    return { jogadas: jogadas };
  }

  function pontosDaVez(vez) {
    validarVez(vez);
    return vez.jogadas.reduce(function (s, j) {
      return j.resultado === 'certo' ? s + 1 : s;
    }, 0);
  }

  // Fecha a vez atual e avança para a seguinte. Devolve partida nova.
  function fecharVez(partida, vez) {
    validarPartida(partida);
    validarVez(vez);
    if (estado(partida).fim) throw new Error('A partida já acabou.');
    var atual = vezAtual(partida);
    var entrada = {
      jogador: atual.jogador,
      ronda: atual.ronda,
      pontos: pontosDaVez(vez),
      jogadas: clonar(vez.jogadas)
    };
    return {
      ordem: partida.ordem.slice(),
      rondas: partida.rondas,
      vez: partida.vez + 1,
      historico: clonar(partida.historico).concat([entrada])
    };
  }

  // Lugares em competição: empatados têm o mesmo lugar, e o seguinte salta (1, 1, 3).
  function classificacao(partida) {
    validarPartida(partida);
    var linhas = partida.ordem.map(function (nome) {
      var pontos = partida.historico.reduce(function (s, e) {
        return e.jogador === nome ? s + e.pontos : s;
      }, 0);
      return { nome: nome, pontos: pontos };
    });
    var ordenadas = linhas.slice().sort(function (a, b) { return b.pontos - a.pontos; });
    return ordenadas.map(function (l) {
      var lugar = 1 + ordenadas.filter(function (o) { return o.pontos > l.pontos; }).length;
      return { nome: l.nome, pontos: l.pontos, lugar: lugar };
    });
  }

  // Acaba quando se jogam todas as vezes. Empate no topo: vários vencedores.
  function estado(partida) {
    validarPartida(partida);
    var total = partida.rondas * partida.ordem.length;
    var fim = partida.vez >= total;
    var vencedores = [];
    if (fim) {
      var pts = classificacao(partida);
      var melhor = pts[0].pontos;
      vencedores = pts.filter(function (l) { return l.pontos === melhor; }).map(function (l) { return l.nome; });
    }
    return { fim: fim, vencedores: vencedores };
  }

  // Vertical do ecrã: cosβ·cosγ. +1 ecrã para o teto, -1 ecrã para o chão, 0 de lado.
  function normalZ(beta, gamma) {
    if (!finito(beta) || !finito(gamma)) return NaN;
    var b = beta * Math.PI / 180;
    var g = gamma * Math.PI / 180;
    return Math.cos(b) * Math.cos(g);
  }

  // Detetor de inclinação. Começa desarmado: só arma depois de estar vertical 100 ms.
  function criarDetetor() {
    var armado = false;
    var naVertical = false;
    var inicioVertical = null;
    var inicioInclinado = null;

    function reiniciar() {
      armado = false;
      naVertical = false;
      inicioVertical = null;
      inicioInclinado = null;
    }

    // Leituras inválidas (null, NaN) não mudam o estado.
    function ler(beta, gamma, agoraMs) {
      var z = normalZ(beta, gamma);
      if (!finito(z) || !finito(agoraMs)) return null;
      var absZ = Math.abs(z);
      naVertical = absZ <= LIMITE_VERTICAL;

      if (!armado) {
        if (!naVertical) { inicioVertical = null; return null; }
        if (inicioVertical === null) inicioVertical = agoraMs;
        if (agoraMs - inicioVertical >= MS_ESTAVEL) {
          armado = true;
          inicioVertical = null;
          return 'pronto';
        }
        return null;
      }

      if (absZ < LIMITE_INCLINADO) { inicioInclinado = null; return null; }
      if (inicioInclinado === null) inicioInclinado = agoraMs;
      if (agoraMs - inicioInclinado < MS_ESTAVEL) return null;
      armado = false;
      inicioInclinado = null;
      return z < 0 ? 'certo' : 'passar';
    }

    return {
      ler: ler,
      vertical: function () { return naVertical; },
      armado: function () { return armado; },
      reiniciar: reiniciar
    };
  }

  // Rotação do texto (0, 90, 180 ou 270) para ficar direito no ecrã.
  // Com o telemóvel inclinado (|normalZ| > 0,6) mantém a orientação anterior.
  // Histerese: só muda se o ângulo ficar a menos de 35 graus do novo múltiplo.
  function rotacaoTexto(beta, gamma, anguloEcra, anterior) {
    var valida = ORIENTACOES.indexOf(anterior) !== -1;
    var z = normalZ(beta, gamma);
    if (!finito(z) || Math.abs(z) > LIMITE_INCLINADO) return valida ? anterior : 0;

    var b = beta * Math.PI / 180;
    var g = gamma * Math.PI / 180;
    var ux = -Math.cos(b) * Math.sin(g);
    var uy = Math.sin(b);
    var a = Math.atan2(ux, uy) * 180 / Math.PI;
    var r = normaliza360(a - (finito(anguloEcra) ? anguloEcra : 0));
    var multiplo = Math.round(r / 90) * 90;
    var novo = normaliza360(multiplo);

    if (valida && novo !== anterior && Math.abs(r - multiplo) >= MARGEM_HISTERESE) return anterior;
    return novo;
  }

  raiz.LogicaQuemSou = {
    MIN_JOGADORES: MIN_JOGADORES,
    MAX_JOGADORES: MAX_JOGADORES,
    MAX_NOME: MAX_NOME,
    RONDAS: RONDAS,
    SEGUNDOS: SEGUNDOS,
    validarNomes: validarNomes,
    criarPartida: criarPartida,
    vezAtual: vezAtual,
    baralho: baralho,
    novaVez: novaVez,
    jogar: jogar,
    corrigir: corrigir,
    pontosDaVez: pontosDaVez,
    fecharVez: fecharVez,
    classificacao: classificacao,
    estado: estado,
    normalZ: normalZ,
    criarDetetor: criarDetetor,
    rotacaoTexto: rotacaoTexto
  };
})(globalThis);
