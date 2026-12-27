/*
 * Regras da Máfia. Sem DOM. Script clássico: expõe globalThis.LogicaMafia.
 * O aleatório vem de crypto por omissão; os testes passam um gerador "aleatorio(max)".
 * O estado não muda: cada função devolve uma partida nova.
 */
(function (raiz) {
  'use strict';

  var MIN_JOGADORES = 6;
  var MAX_JOGADORES = 15;
  var MAX_NOME = 20;
  var TEMPOS = Object.freeze([2, 3, 5]);

  var PAPEIS = Object.freeze({
    mafioso: Object.freeze({
      id: 'mafioso',
      nome: 'Mafioso',
      icone: '😈',
      descricao: 'De noite, escolhes com a máfia quem sai do jogo. De dia, finge que és inocente.'
    }),
    medico: Object.freeze({
      id: 'medico',
      nome: 'Médico',
      icone: '🩺',
      descricao: 'De noite, escolhes uma pessoa para salvar. Podes ser tu.'
    }),
    detetive: Object.freeze({
      id: 'detetive',
      nome: 'Detetive',
      icone: '🔍',
      descricao: 'De noite, apontas para uma pessoa e o narrador diz-te se é da máfia.'
    }),
    cidadao: Object.freeze({
      id: 'cidadao',
      nome: 'Cidadão',
      icone: '🏠',
      descricao: 'Não tens poderes. De dia, ajuda a descobrir a máfia.'
    })
  });

  // Decidido por simulação de partidas ao acaso (cidade ganha entre 41% e 66%).
  // Nunca desce quando n sobe. Em caso de dúvida favorece a cidade: a máfia real joga melhor do que ao acaso.
  var MAFIOSOS_SUGERIDOS = Object.freeze({
    6: 1, 7: 1, 8: 1, 9: 1, 10: 2, 11: 2, 12: 2, 13: 2, 14: 2, 15: 2
  });

  // Espaços a mais não contam.
  function normalizarNome(s) {
    return String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  }

  function validarQuantidade(n) {
    if (!Number.isInteger(n) || n < MIN_JOGADORES || n > MAX_JOGADORES) {
      throw new RangeError('Número de jogadores fora de ' + MIN_JOGADORES + ' a ' + MAX_JOGADORES + '.');
    }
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
    if (lista.length < MIN_JOGADORES) erros.push('São precisos pelo menos ' + MIN_JOGADORES + ' jogadores.');
    if (lista.length > MAX_JOGADORES) erros.push('No máximo ' + MAX_JOGADORES + ' jogadores.');
    var vistos = new Set();
    lista.forEach(function (raw) {
      var n = normalizarNome(raw);
      if (!n) { erros.push('Há um nome vazio.'); return; }
      if (n.length > MAX_NOME) erros.push('"' + n + '" tem mais de ' + MAX_NOME + ' caracteres.');
      var k = n.toLowerCase();
      if (vistos.has(k)) erros.push('"' + n + '" está repetido.');
      vistos.add(k);
      nomes.push(n);
    });
    return { ok: erros.length === 0, erros: erros, nomes: nomes };
  }

  function maxMafiosos(n) {
    validarQuantidade(n);
    return Math.floor(n / 3);
  }

  function mafiososSugeridos(n) {
    validarQuantidade(n);
    return MAFIOSOS_SUGERIDOS[n];
  }

  // Papéis por ordem (antes de embaralhar): mafiosos, médico, detetive e o resto cidadãos.
  function distribuicao(n, mafiosos) {
    var lista = [];
    for (var i = 0; i < mafiosos; i++) lista.push('mafioso');
    lista.push('medico', 'detetive');
    while (lista.length < n) lista.push('cidadao');
    return lista;
  }

  function validarPartida(p) {
    if (!p || typeof p !== 'object' || !Array.isArray(p.jogadores) || !p.jogadores.length ||
        !Array.isArray(p.historico) || !Number.isInteger(p.numero)) {
      throw new Error('Partida inválida.');
    }
  }

  function jogador(partida, nome) {
    var alvo = normalizarNome(nome);
    var encontrados = partida.jogadores.filter(function (j) { return j.nome === alvo; });
    if (!encontrados.length) throw new Error('Jogador desconhecido.');
    return encontrados[0];
  }

  function nomesDe(lista) {
    return lista.map(function (j) { return j.nome; });
  }

  function vivosDe(partida) {
    return partida.jogadores.filter(function (j) { return j.vivo; });
  }

  function vivos(partida) {
    validarPartida(partida);
    return nomesDe(vivosDe(partida));
  }

  function papelVivo(partida, papel) {
    validarPartida(partida);
    return partida.jogadores.some(function (j) { return j.vivo && j.papel === papel; });
  }

  function criarPartida(opts) {
    var o = opts || {};
    var v = validarNomes(o.jogadores);
    if (!v.ok) throw new Error(v.erros[0]);
    var n = v.nomes.length;
    var mafiosos = o.mafiosos;
    if (!Number.isInteger(mafiosos) || mafiosos < 1 || mafiosos > maxMafiosos(n)) {
      throw new RangeError('Escolhe de 1 a ' + maxMafiosos(n) + ' mafiosos.');
    }
    var rng = escolherRng(o.aleatorio);
    var papeis = embaralhar(distribuicao(n, mafiosos), rng);
    return {
      jogadores: v.nomes.map(function (nome, i) {
        return { nome: nome, papel: papeis[i], vivo: true };
      }),
      mafiosos: mafiosos,
      fase: 'noite',
      numero: 1,
      ultimoSalvo: null,
      historico: []
    };
  }

  // Os outros mafiosos (vivos ou não). Quem não é mafioso não tem parceiros.
  function parceiros(partida, nome) {
    validarPartida(partida);
    var j = jogador(partida, nome);
    if (j.papel !== 'mafioso') return [];
    return nomesDe(partida.jogadores.filter(function (x) {
      return x.papel === 'mafioso' && x.nome !== j.nome;
    }));
  }

  function alvos(partida, tipo) {
    validarPartida(partida);
    var vivos = vivosDe(partida);
    if (tipo === 'mafia') {
      return nomesDe(vivos.filter(function (j) { return j.papel !== 'mafioso'; }));
    }
    if (tipo === 'medico') {
      if (!papelVivo(partida, 'medico')) return [];
      return nomesDe(vivos.filter(function (j) { return j.nome !== partida.ultimoSalvo; }));
    }
    if (tipo === 'detetive') {
      if (!papelVivo(partida, 'detetive')) return [];
      return nomesDe(vivos.filter(function (j) { return j.papel !== 'detetive'; }));
    }
    if (tipo === 'votacao') return nomesDe(vivos);
    throw new Error('Tipo de alvo desconhecido.');
  }

  // Diz se o jogador é mafioso, esteja vivo ou não.
  function investigar(partida, nome) {
    validarPartida(partida);
    return jogador(partida, nome).papel === 'mafioso';
  }

  // Papel vivo tem de escolher um alvo válido; papel morto tem de vir sem nome.
  function escolhaDePapel(partida, papel, tipo, valor) {
    if (!papelVivo(partida, papel)) {
      if (valor !== null && valor !== undefined) throw new Error('Este papel já saiu do jogo.');
      return null;
    }
    if (alvos(partida, tipo).indexOf(valor) === -1) {
      throw new Error('Escolha inválida para ' + PAPEIS[papel].nome + '.');
    }
    return valor;
  }

  function estado(partida) {
    validarPartida(partida);
    var mafiososVivos = 0;
    var outrosVivos = 0;
    vivosDe(partida).forEach(function (j) {
      if (j.papel === 'mafioso') mafiososVivos++;
      else outrosVivos++;
    });
    if (mafiososVivos === 0) return { fim: true, vencedor: 'cidade' };
    if (mafiososVivos >= outrosVivos) return { fim: true, vencedor: 'mafia' };
    return { fim: false, vencedor: null };
  }

  function fecharNoite(partida, escolhas) {
    validarPartida(partida);
    var e = escolhas || {};
    if (partida.fase !== 'noite') throw new Error('Não é noite.');
    if (estado(partida).fim) throw new Error('A partida já acabou.');
    var vitima = e.vitima;
    if (alvos(partida, 'mafia').indexOf(vitima) === -1) throw new Error('Vítima inválida.');
    // Médico e detetive escolhem mesmo que estejam a ser atacados nesta noite.
    var salvo = escolhaDePapel(partida, 'medico', 'medico', e.salvo);
    var investigado = escolhaDePapel(partida, 'detetive', 'detetive', e.investigado);
    var morto = salvo === vitima ? null : vitima;

    var jogadores = partida.jogadores.map(function (j) {
      return { nome: j.nome, papel: j.papel, vivo: j.vivo && j.nome !== morto };
    });
    var medicoVivo = jogadores.some(function (j) { return j.vivo && j.papel === 'medico'; });

    var entrada = {
      tipo: 'noite',
      numero: partida.numero,
      vitima: vitima,
      salvo: salvo,
      investigado: investigado,
      eraMafioso: investigado === null ? null : jogador(partida, investigado).papel === 'mafioso',
      morto: morto
    };

    return {
      jogadores: jogadores,
      mafiosos: partida.mafiosos,
      fase: 'dia',
      numero: partida.numero,
      // Sem médico vivo não há salvamento anterior a respeitar.
      ultimoSalvo: medicoVivo ? salvo : null,
      historico: partida.historico.concat([entrada])
    };
  }

  // nome = null quando ninguém sai (empate). Qualquer outro valor tem de ser um vivo.
  function fecharDia(partida, nome) {
    validarPartida(partida);
    if (partida.fase !== 'dia') throw new Error('Não é dia.');
    if (estado(partida).fim) throw new Error('A partida já acabou.');
    var eliminado = null;
    if (nome !== null) {
      var alvo = normalizarNome(nome);
      if (vivos(partida).indexOf(alvo) === -1) throw new Error('Só sai quem está vivo.');
      eliminado = alvo;
    }
    var papelEliminado = eliminado === null ? null : jogador(partida, eliminado).papel;
    var jogadores = partida.jogadores.map(function (j) {
      return { nome: j.nome, papel: j.papel, vivo: j.vivo && j.nome !== eliminado };
    });
    return {
      jogadores: jogadores,
      mafiosos: partida.mafiosos,
      fase: 'noite',
      numero: partida.numero + 1,
      // Se o médico sai, o último salvamento deixa de contar.
      ultimoSalvo: papelEliminado === 'medico' ? null : partida.ultimoSalvo,
      historico: partida.historico.concat([{ tipo: 'dia', numero: partida.numero, eliminado: eliminado }])
    };
  }

  raiz.LogicaMafia = {
    MIN_JOGADORES: MIN_JOGADORES,
    MAX_JOGADORES: MAX_JOGADORES,
    MAX_NOME: MAX_NOME,
    TEMPOS: TEMPOS,
    PAPEIS: PAPEIS,
    validarNomes: validarNomes,
    maxMafiosos: maxMafiosos,
    mafiososSugeridos: mafiososSugeridos,
    criarPartida: criarPartida,
    parceiros: parceiros,
    vivos: vivos,
    papelVivo: papelVivo,
    alvos: alvos,
    investigar: investigar,
    fecharNoite: fecharNoite,
    fecharDia: fecharDia,
    estado: estado
  };
})(globalThis);
