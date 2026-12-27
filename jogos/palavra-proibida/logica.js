/*
 * Regras da Palavra Proibida. Sem DOM. Script clássico: expõe globalThis.LogicaProibida.
 * O aleatório vem de crypto por omissão; os testes passam um gerador "aleatorio(max)".
 * O estado não muda: jogar, corrigir, fecharVez e criarPartida devolvem objetos novos.
 */
(function (raiz) {
  'use strict';

  var MIN_JOGADORES = 4;
  var MAX_JOGADORES = 20;
  var MAX_NOME = 20;
  var RONDAS = Object.freeze([3, 5, 7]);
  var SEGUNDOS = 60;
  var MAX_PASSAR = 3;
  var EQUIPAS = Object.freeze(['Laranja', 'Azul']);
  var RESULTADOS = Object.freeze(['certo', 'erro', 'passar']);

  // Espaços a mais não contam.
  function normalizarNome(s) {
    return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function clonar(x) {
    return JSON.parse(JSON.stringify(x));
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
    if (lista.length < MIN_JOGADORES) erros.push('São precisos pelo menos 4 jogadores.');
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

  function validarEquipas(equipas) {
    if (!Array.isArray(equipas) || equipas.length !== 2) return { ok: false, erros: ['São precisas 2 equipas.'] };
    var erros = [];
    equipas.forEach(function (eq, i) {
      if (!Array.isArray(eq)) erros.push('Equipa ' + (i + 1) + ' inválida.');
      else if (eq.length < 2) erros.push('Cada equipa tem de ter pelo menos 2 pessoas.');
    });
    if (erros.length) return { ok: false, erros: erros };
    var v = validarNomes(equipas[0].concat(equipas[1]));
    return { ok: v.ok, erros: v.erros };
  }

  // Equipas sorteadas: diferença máxima de 1 pessoa; com número ímpar, a maior também é sorteada.
  function sortearEquipas(nomes, aleatorio) {
    var rng = escolherRng(aleatorio);
    var v = validarNomes(nomes);
    if (!v.ok) throw new Error(v.erros[0]);
    var lista = embaralhar(v.nomes, rng);
    var metade = Math.floor(lista.length / 2);
    var tamanhoA = metade;
    // Ímpar: sorteia qual das equipas fica com a pessoa a mais.
    if (lista.length % 2 === 1 && escolher(rng, 2) === 0) tamanhoA = metade + 1;
    return [lista.slice(0, tamanhoA), lista.slice(tamanhoA)];
  }

  function validarCartas(cartas) {
    if (!Array.isArray(cartas) || !cartas.length) throw new Error('Não há cartas.');
    var vistas = new Set();
    cartas.forEach(function (c) {
      if (!c || typeof c.p !== 'string' || !normalizarNome(c.p)) throw new Error('Carta sem palavra.');
      if (!Array.isArray(c.x)) throw new Error('Carta sem palavras proibidas.');
      if (vistas.has(c.p)) throw new Error('Carta repetida: ' + c.p);
      vistas.add(c.p);
    });
    return cartas;
  }

  function validarVez(vez) {
    if (!vez || typeof vez !== 'object' || !Array.isArray(vez.jogadas)) throw new Error('Vez inválida.');
    vez.jogadas.forEach(function (j) {
      if (!j || typeof j.p !== 'string' || RESULTADOS.indexOf(j.resultado) === -1) throw new Error('Jogada inválida.');
    });
  }

  function validarCarta(c) {
    if (!c || typeof c !== 'object' || typeof c.p !== 'string' || !normalizarNome(c.p)) throw new Error('Carta inválida.');
  }

  function validarPartida(p) {
    if (!p || typeof p !== 'object' || !validarEquipas(p.equipas).ok || RONDAS.indexOf(p.rondas) === -1 ||
        (p.comeca !== 0 && p.comeca !== 1) || !Number.isInteger(p.vez) || p.vez < 0 ||
        !Array.isArray(p.pontos) || p.pontos.length !== 2 || !Array.isArray(p.historico)) {
      throw new Error('Partida inválida.');
    }
  }

  function contarPassagens(jogadas) {
    return jogadas.filter(function (j) { return j.resultado === 'passar'; }).length;
  }

  function criarPartida(opts) {
    var o = opts || {};
    var v = validarEquipas(o.equipas);
    if (!v.ok) throw new Error(v.erros[0]);
    if (RONDAS.indexOf(o.rondas) === -1) throw new Error('Escolhe 3, 5 ou 7 rondas.');
    var rng = escolherRng(o.aleatorio);
    return {
      equipas: [o.equipas[0].map(normalizarNome), o.equipas[1].map(normalizarNome)],
      rondas: o.rondas,
      comeca: escolher(rng, 2),
      vez: 0,
      pontos: [0, 0],
      historico: []
    };
  }

  // Cada vez é de uma equipa; as equipas alternam a partir de "comeca".
  // A pista e o vigia rodam pelos membros: a pista da equipa t é o k-ésimo turno dela, com k módulo o tamanho.
  function vezAtual(partida) {
    validarPartida(partida);
    var vez = partida.vez;
    var equipa = (partida.comeca + vez) % 2;
    var primeira = (equipa - partida.comeca + 2) % 2;
    var k = Math.floor((vez - primeira + 1) / 2);
    var eq = partida.equipas[equipa];
    var adv = partida.equipas[1 - equipa];
    var ronda = Math.floor(vez / 2) + 1;
    return {
      equipa: equipa,
      ronda: ronda,
      desempate: ronda > partida.rondas,
      pista: eq[k % eq.length],
      vigia: adv[k % adv.length]
    };
  }

  // Baralho sem repetições até esgotar. Ao esgotar, baralha de novo sem dar logo a última carta.
  function baralho(opts) {
    var o = opts || {};
    var cartas = validarCartas(o.cartas);
    var rng = escolherRng(o.aleatorio);
    var conhecidas = new Set(cartas.map(function (c) { return c.p; }));
    var entrada = o.usadas === undefined || o.usadas === null ? [] : o.usadas;
    if (!Array.isArray(entrada)) throw new Error('Lista de palavras usadas inválida.');

    // Palavras que já não existem são ignoradas.
    var ciclo = [];
    entrada.forEach(function (p) {
      if (typeof p === 'string' && conhecidas.has(p) && ciclo.indexOf(p) === -1) ciclo.push(p);
    });
    var ultima = ciclo.length ? ciclo[ciclo.length - 1] : null;
    var fila = embaralhar(cartas.filter(function (c) { return ciclo.indexOf(c.p) === -1; }), rng);

    function reabastecer() {
      ciclo = [];
      var tentativas = 0;
      do {
        fila = embaralhar(cartas, rng);
        tentativas++;
      } while (ultima !== null && cartas.length > 1 && fila[0].p === ultima && tentativas < 50);
      if (ultima !== null && cartas.length > 1 && fila[0].p === ultima) {
        var t = fila[0]; fila[0] = fila[1]; fila[1] = t;
      }
    }

    return {
      tirar: function () {
        if (!fila.length) reabastecer();
        var c = fila.shift();
        ciclo.push(c.p);
        ultima = c.p;
        return { p: c.p, x: c.x.slice() };
      },
      usadas: function () {
        return ciclo.slice();
      }
    };
  }

  function novaVez() {
    return { jogadas: [], passagens: 0 };
  }

  function jogar(vez, carta, resultado) {
    validarVez(vez);
    validarCarta(carta);
    if (RESULTADOS.indexOf(resultado) === -1) throw new Error('Resultado inválido.');
    if (resultado === 'passar' && contarPassagens(vez.jogadas) >= MAX_PASSAR) {
      throw new Error('Já não há passagens nesta vez.');
    }
    var jogadas = clonar(vez.jogadas).concat([{ p: carta.p, resultado: resultado }]);
    return { jogadas: jogadas, passagens: contarPassagens(jogadas) };
  }

  // Corrige o resultado de uma jogada já feita. Não pode passar de 3 passagens.
  function corrigir(vez, indice, resultado) {
    validarVez(vez);
    if (!Number.isInteger(indice) || indice < 0 || indice >= vez.jogadas.length) throw new Error('Jogada inexistente.');
    if (RESULTADOS.indexOf(resultado) === -1) throw new Error('Resultado inválido.');
    var jogadas = clonar(vez.jogadas);
    jogadas[indice].resultado = resultado;
    var passagens = contarPassagens(jogadas);
    if (passagens > MAX_PASSAR) throw new Error('Não pode haver mais de 3 passagens nesta vez.');
    return { jogadas: jogadas, passagens: passagens };
  }

  function pontosDaVez(vez) {
    validarVez(vez);
    return vez.jogadas.reduce(function (s, j) {
      if (j.resultado === 'certo') return s + 1;
      if (j.resultado === 'erro') return s - 1;
      return s;
    }, 0);
  }

  // Fecha a vez atual e avança para a seguinte. Devolve partida nova.
  function fecharVez(partida, vez) {
    validarPartida(partida);
    validarVez(vez);
    if (estado(partida).fim) throw new Error('A partida já acabou.');
    var atual = vezAtual(partida);
    var ganho = pontosDaVez(vez);
    var pontos = partida.pontos.slice();
    pontos[atual.equipa] += ganho;
    var entrada = {
      equipa: atual.equipa,
      ronda: atual.ronda,
      desempate: atual.desempate,
      pista: atual.pista,
      vigia: atual.vigia,
      jogadas: clonar(vez.jogadas),
      pontos: ganho
    };
    return {
      equipas: [partida.equipas[0].slice(), partida.equipas[1].slice()],
      rondas: partida.rondas,
      comeca: partida.comeca,
      vez: partida.vez + 1,
      pontos: pontos,
      historico: clonar(partida.historico).concat([entrada])
    };
  }

  // Só acaba quando as duas equipas jogaram o mesmo número de vezes (vez par) e há vencedor.
  // Empate no fim das rondas: desempate true e a partida continua, uma ronda de cada vez.
  function estado(partida) {
    validarPartida(partida);
    var total = partida.vez;
    var limite = partida.rondas * 2;
    var fim = total >= limite && total % 2 === 0 && partida.pontos[0] !== partida.pontos[1];
    var vencedor = fim ? (partida.pontos[0] > partida.pontos[1] ? 0 : 1) : null;
    var desempate = total > limite || (total === limite && !fim);
    return { fim: fim, vencedor: vencedor, desempate: desempate };
  }

  raiz.LogicaProibida = {
    MIN_JOGADORES: MIN_JOGADORES,
    MAX_JOGADORES: MAX_JOGADORES,
    MAX_NOME: MAX_NOME,
    RONDAS: RONDAS,
    SEGUNDOS: SEGUNDOS,
    MAX_PASSAR: MAX_PASSAR,
    EQUIPAS: EQUIPAS,
    validarNomes: validarNomes,
    sortearEquipas: sortearEquipas,
    validarEquipas: validarEquipas,
    criarPartida: criarPartida,
    vezAtual: vezAtual,
    baralho: baralho,
    novaVez: novaVez,
    jogar: jogar,
    corrigir: corrigir,
    pontosDaVez: pontosDaVez,
    fecharVez: fecharVez,
    estado: estado
  };
})(globalThis);
