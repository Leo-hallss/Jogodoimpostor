/*
 * Regras do Espião. Sem DOM. Script clássico: expõe globalThis.LogicaEspiao.
 * O aleatório vem de crypto por omissão; os testes passam um gerador "aleatorio(max)".
 */
(function (raiz) {
  'use strict';

  var MIN_JOGADORES = 3;
  var MAX_JOGADORES = 12;
  var MAX_NOME = 20;
  var TEMPOS = Object.freeze([3, 5, 8]);
  var TAMANHO_LISTA = 20;

  var LOCAIS = Object.freeze([
    'Hospital',
    'Praia',
    'Aeroporto',
    'Supermercado',
    'Escola',
    'Biblioteca',
    'Cinema',
    'Museu',
    'Estádio',
    'Restaurante',
    'Estação de comboios',
    'Hotel',
    'Igreja',
    'Castelo',
    'Banco',
    'Farmácia',
    'Cabeleireiro',
    'Esquadra da polícia',
    'Tribunal',
    'Lar de idosos',
    'Jardim zoológico',
    'Parque de diversões',
    'Navio de cruzeiro',
    'Estação espacial',
    'Floresta',
    'Montanha',
    'Deserto',
    'Quinta',
    'Campo de golfe',
    'Ginásio',
    'Discoteca',
    'Padaria',
    'Oficina mecânica',
    'Cozinha',
    'Lavandaria',
    'Prisão',
    'Fábrica',
    'Estúdio de televisão',
    'Cemitério',
    'Termas'
  ]);

  // Espaços a mais não contam; maiúsculas também não.
  function normalizarNome(s) {
    return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  }

  // Para comparar palpites de local: sem maiúsculas, espaços nem acentos.
  function chaveLocal(s) {
    return normalizarNome(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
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

  // Índice uniforme em [0, n), validado para apanhar geradores mal feitos.
  function escolher(rng, n) {
    var k = rng(n);
    if (!Number.isInteger(k) || k < 0 || k >= n) throw new RangeError('Gerador aleatório devolveu um valor fora do intervalo.');
    return k;
  }

  function validarNomes(lista) {
    var erros = [];
    var nomes = [];
    if (!Array.isArray(lista)) return { ok: false, erros: ['Lista de jogadores inválida.'], nomes: [] };
    if (lista.length < MIN_JOGADORES) erros.push('São precisos pelo menos 3 jogadores.');
    if (lista.length > MAX_JOGADORES) erros.push('No máximo 12 jogadores.');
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

  // usados: locais já saídos nesta série. Quando se esgotam, recomeça com os 40.
  // Devolve o local, o espião, quem pergunta primeiro e a lista de 20 possíveis.
  function sortear(opts) {
    var o = opts || {};
    var v = validarNomes(o.jogadores);
    if (!v.ok) throw new RangeError(v.erros[0]);
    var nomes = v.nomes;
    var rng = typeof o.aleatorio === 'function' ? o.aleatorio : aleatorioCripto;

    var noConjunto = new Set(LOCAIS);
    var feitos = (Array.isArray(o.usados) ? o.usados : []).filter(function (l) { return noConjunto.has(l); });
    var disponiveis = LOCAIS.filter(function (l) { return feitos.indexOf(l) === -1; });
    if (!disponiveis.length) {
      feitos = [];
      disponiveis = LOCAIS.slice();
    }
    var local = disponiveis[escolher(rng, disponiveis.length)];
    feitos = feitos.concat([local]);

    var espiao = nomes[escolher(rng, nomes.length)];
    var primeiro = nomes[escolher(rng, nomes.length)];

    // 19 locais distintos diferentes do verdadeiro (Fisher-Yates parcial).
    var outros = LOCAIS.filter(function (l) { return l !== local; });
    for (var i = 0; i < TAMANHO_LISTA - 1; i++) {
      var j = i + escolher(rng, outros.length - i);
      var t = outros[i]; outros[i] = outros[j]; outros[j] = t;
    }
    var listaLocais = outros.slice(0, TAMANHO_LISTA - 1);
    // O verdadeiro entra numa posição sorteada entre as 20.
    listaLocais.splice(escolher(rng, TAMANHO_LISTA), 0, local);

    return {
      espiao: espiao,
      local: local,
      listaLocais: listaLocais,
      primeiro: primeiro,
      usados: feitos
    };
  }

  // Palpite do espião: certo ganha o espião, errado ganha o grupo.
  function apurarPalpite(partida, palpite) {
    if (!partida || typeof partida.local !== 'string') throw new Error('Dados da partida em falta.');
    if (typeof palpite !== 'string' || !normalizarNome(palpite)) throw new Error('Escreve um local para adivinhar.');
    if (chaveLocal(palpite) === chaveLocal(partida.local)) {
      return { vencedor: 'espiao', motivo: 'palpite-certo' };
    }
    return { vencedor: 'grupo', motivo: 'palpite-errado' };
  }

  function lerVoto(votos, j) {
    return Object.prototype.hasOwnProperty.call(votos, j) ? votos[j] : undefined;
  }

  // Devolve a lista de erros (vazia se estiver tudo certo).
  // Cada jogador vota uma vez, num candidato, nunca em si próprio.
  function validarVotos(jogadores, candidatos, votos) {
    if (!Array.isArray(jogadores) || !Array.isArray(candidatos) || !votos || typeof votos !== 'object') {
      return ['Dados de votação em falta.'];
    }
    var erros = [];
    if (!candidatos.length) erros.push('Não há candidatos para votar.');
    candidatos.forEach(function (c) {
      if (jogadores.indexOf(c) === -1) erros.push('Candidato desconhecido: ' + c + '.');
    });
    Object.keys(votos).forEach(function (k) {
      if (jogadores.indexOf(k) === -1) erros.push('Voto de nome desconhecido: ' + k + '.');
    });
    jogadores.forEach(function (j) {
      var x = lerVoto(votos, j);
      if (typeof x !== 'string') { erros.push(j + ' ainda não votou.'); return; }
      if (x === j) erros.push(j + ' não pode votar em si próprio.');
      else if (candidatos.indexOf(x) === -1) erros.push('Voto inválido: ' + x + ' não é candidato.');
    });
    return erros;
  }

  function contagem(candidatos, votos) {
    var c = Object.create(null);
    candidatos.forEach(function (x) { c[x] = 0; });
    Object.keys(votos).forEach(function (v) {
      var x = votos[v];
      if (typeof x === 'string' && Object.prototype.hasOwnProperty.call(c, x)) c[x] += 1;
    });
    return c;
  }

  // Candidatos com a contagem mais alta, pela ordem da lista (vazio nunca acontece com votos válidos).
  function maisVotados(candidatos, c) {
    var topo = Math.max.apply(null, candidatos.map(function (x) { return c[x]; }));
    return candidatos.filter(function (x) { return c[x] === topo; });
  }

  function resolverAcusado(partida, acusado, c1, c2) {
    var base = { estado: 'fim', acusado: acusado, contagem: c1 };
    if (c2) base.contagem2 = c2;
    if (acusado === partida.espiao) {
      return Object.assign(base, { vencedor: 'grupo', motivo: 'apanhado' });
    }
    return Object.assign(base, { vencedor: 'espiao', motivo: 'inocente' });
  }

  // Sem votos2, um empate devolve 'segunda-volta' (só entre os empatados).
  // Com votos2, empate outra vez: o espião escapa.
  function apurarVotos(opts) {
    var o = opts || {};
    var partida = o.partida;
    var jogadores = o.jogadores;
    if (!partida || !Array.isArray(jogadores) || jogadores.indexOf(partida.espiao) === -1) {
      throw new Error('Dados da partida em falta.');
    }
    var e1 = validarVotos(jogadores, jogadores, o.votos);
    if (e1.length) throw new Error(e1[0]);
    var c1 = contagem(jogadores, o.votos);
    var topo = maisVotados(jogadores, c1);
    if (topo.length === 1) return resolverAcusado(partida, topo[0], c1);

    if (o.votos2 === undefined || o.votos2 === null) {
      return { estado: 'segunda-volta', empatados: topo, contagem: c1 };
    }
    var e2 = validarVotos(jogadores, topo, o.votos2);
    if (e2.length) throw new Error(e2[0]);
    var c2 = contagem(topo, o.votos2);
    var topo2 = maisVotados(topo, c2);
    if (topo2.length === 1) return resolverAcusado(partida, topo2[0], c1, c2);
    return { estado: 'fim', vencedor: 'espiao', motivo: 'empate', acusado: null, contagem: c1, contagem2: c2 };
  }

  raiz.LogicaEspiao = {
    MIN_JOGADORES: MIN_JOGADORES,
    MAX_JOGADORES: MAX_JOGADORES,
    MAX_NOME: MAX_NOME,
    TEMPOS: TEMPOS,
    LOCAIS: LOCAIS,
    validarNomes: validarNomes,
    sortear: sortear,
    apurarPalpite: apurarPalpite,
    validarVotos: validarVotos,
    apurarVotos: apurarVotos
  };
})(globalThis);
