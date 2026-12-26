'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'espiao', 'logica.js'), 'utf8');
const contexto = { crypto: globalThis.crypto };
vm.createContext(contexto);
vm.runInContext(codigo, contexto, { filename: 'jogos/espiao/logica.js' });
const L = contexto.LogicaEspiao;
assert.ok(L, 'LogicaEspiao não foi exposta em globalThis');

// Gerador semeado (mulberry32) para testes repetíveis: devolve inteiros em [0, max).
function semente(seed) {
  let a = seed >>> 0;
  return function (max) {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    const r = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return Math.floor(r * max);
  };
}

function nomes(n) {
  return Array.from({ length: n }, (_, i) => 'J' + (i + 1));
}

const CINCO = ['Ana', 'Bruno', 'Carla', 'Diogo', 'Eva'];

// Cada jogador vota em alvo; alvo vota no primeiro que não seja ele.
function votosPara(jogadores, alvo) {
  const v = {};
  jogadores.forEach((j) => {
    if (j !== alvo) v[j] = alvo;
  });
  v[alvo] = jogadores.find((x) => x !== alvo);
  return v;
}

function qui2(contagens, esperado) {
  return contagens.reduce((s, c) => s + ((c - esperado) * (c - esperado)) / esperado, 0);
}

// Os objetos de logica.js vêm de outro contexto (vm), por isso a comparação é por valor.
function plano(x) {
  return JSON.parse(JSON.stringify(x));
}

function igual(a, b) {
  assert.deepEqual(plano(a), b);
}

function eTipo(nome) {
  return (e) => Boolean(e) && e.name === nome;
}

function partidaCom(espiao, local) {
  return { espiao, local };
}

// --- constantes e locais ---

test('constantes: 3 a 12 jogadores e tempos 3, 5 ou 8 minutos', () => {
  assert.equal(L.MIN_JOGADORES, 3);
  assert.equal(L.MAX_JOGADORES, 12);
  assert.equal(L.MAX_NOME, 20);
  igual([...L.TEMPOS], [3, 5, 8]);
});

test('LOCAIS tem exatamente 40 locais, sem repetição (sem distinguir maiúsculas)', () => {
  assert.equal(L.LOCAIS.length, 40);
  const chaves = new Set(L.LOCAIS.map((l) => l.toLowerCase()));
  assert.equal(chaves.size, 40);
  L.LOCAIS.forEach((l) => {
    assert.equal(typeof l, 'string');
    assert.equal(l, l.trim());
    assert.ok(l.length > 0);
  });
});

test('LOCAIS não tem pares quase iguais conhecidos (Praia/Piscina, Cinema/Teatro)', () => {
  const lista = L.LOCAIS.map((l) => l.toLowerCase());
  const par = (a, b) => lista.includes(a) && lista.includes(b);
  assert.equal(par('praia', 'piscina'), false);
  assert.equal(par('cinema', 'teatro'), false);
  assert.equal(par('circo', 'parque de diversões'), false);
  assert.equal(par('escola', 'universidade'), false);
});

test('LOCAIS está congelada (não se altera a partir de fora)', () => {
  assert.equal(Object.isFrozen(L.LOCAIS), true);
});

// --- validarNomes ---

test('validarNomes aceita de 3 a 12 nomes distintos', () => {
  assert.equal(L.validarNomes(nomes(2)).ok, false);
  assert.equal(L.validarNomes(nomes(3)).ok, true);
  assert.equal(L.validarNomes(nomes(12)).ok, true);
  assert.equal(L.validarNomes(nomes(13)).ok, false);
});

test('validarNomes recusa 13 jogadores com erro, sem lançar exceção', () => {
  const r = L.validarNomes(nomes(13));
  assert.equal(r.ok, false);
  assert.ok(r.erros.length > 0);
});

test('validarNomes aceita 20 caracteres e recusa 21', () => {
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'A'.repeat(20)]).ok, true);
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'A'.repeat(21)]).ok, false);
});

test('validarNomes recusa nomes vazios ou só com espaços', () => {
  const r = L.validarNomes(['Ana', '   ', 'Carla']);
  assert.equal(r.ok, false);
  assert.ok(r.erros.some((e) => /vazio/.test(e)));
});

test('validarNomes recusa repetidos ignorando maiúsculas e espaços', () => {
  assert.equal(L.validarNomes(['Ana', 'ana', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana', '  ANA  ', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana Maria', 'ana   maria', 'Carla']).ok, false);
});

test('validarNomes devolve os nomes sem espaços à volta', () => {
  const r = L.validarNomes([' Ana ', 'Bruno', 'Carla']);
  assert.equal(r.ok, true);
  igual(r.nomes, ['Ana', 'Bruno', 'Carla']);
});

test('validarNomes recusa uma entrada que não é lista', () => {
  assert.equal(L.validarNomes(null).ok, false);
  assert.equal(L.validarNomes('Ana, Bruno, Carla').ok, false);
});

// --- sortear ---

test('sortear: espião e quem pergunta primeiro são jogadores; local é dos 40', () => {
  const rng = semente(1);
  for (let i = 0; i < 200; i++) {
    const r = L.sortear({ jogadores: CINCO, usados: [], aleatorio: rng });
    assert.ok(CINCO.includes(r.espiao));
    assert.ok(CINCO.includes(r.primeiro));
    assert.ok(L.LOCAIS.includes(r.local));
  }
});

test('sortear devolve só as chaves do contrato e usados com o local no fim', () => {
  const r = L.sortear({ jogadores: CINCO, usados: [], aleatorio: semente(2) });
  igual(Object.keys(r).sort(), ['espiao', 'listaLocais', 'local', 'primeiro', 'usados']);
  igual(r.usados, [r.local]);
});

test('sortear acrescenta o local aos usados sem apagar os anteriores', () => {
  const anteriores = plano(L.LOCAIS.slice(0, 5));
  const r = L.sortear({ jogadores: CINCO, usados: anteriores, aleatorio: semente(3) });
  igual(r.usados.slice(0, 5), anteriores);
  assert.equal(r.usados[5], r.local);
  assert.equal(anteriores.includes(r.local), false);
});

test('sortear nunca repete um local já usado enquanto houver outros', () => {
  const rng = semente(4);
  const usados = L.LOCAIS.slice(0, 39);
  const r = L.sortear({ jogadores: CINCO, usados, aleatorio: rng });
  assert.equal(r.local, L.LOCAIS[39]);
});

test('sortear recomeça quando os 40 locais se esgotam', () => {
  const r = L.sortear({ jogadores: CINCO, usados: L.LOCAIS.slice(), aleatorio: semente(5) });
  igual(r.usados, [r.local]);
  assert.ok(L.LOCAIS.includes(r.local));
});

test('40 locais sem repetição em cada ciclo, e depois recomeça', () => {
  const rng = semente(6);
  let usados = [];
  for (let ciclo = 0; ciclo < 3; ciclo++) {
    const vistos = new Set();
    for (let i = 0; i < 40; i++) {
      const r = L.sortear({ jogadores: CINCO, usados, aleatorio: rng });
      assert.equal(vistos.has(r.local), false, 'local repetido no ciclo ' + ciclo);
      vistos.add(r.local);
      usados = r.usados;
    }
    assert.equal(vistos.size, 40);
    assert.equal(usados.length, 40);
  }
});

test('sortear ignora em usados entradas que não são locais', () => {
  const r = L.sortear({ jogadores: CINCO, usados: ['Nada', 'Praia'], aleatorio: semente(7) });
  assert.ok(!r.usados.includes('Nada'));
});

test('sortear lista de 20 locais distintos, sempre com o verdadeiro', () => {
  const rng = semente(8);
  const posicoes = new Set();
  for (let i = 0; i < 300; i++) {
    const r = L.sortear({ jogadores: CINCO, usados: [], aleatorio: rng });
    assert.equal(r.listaLocais.length, 20);
    assert.equal(new Set(r.listaLocais).size, 20, 'lista com repetidos');
    assert.ok(r.listaLocais.includes(r.local), 'lista sem o verdadeiro');
    r.listaLocais.forEach((l) => assert.ok(L.LOCAIS.includes(l)));
    posicoes.add(r.listaLocais.indexOf(r.local));
  }
  assert.ok(posicoes.size >= 15, 'posição do verdadeiro quase fixa');
});

test('sortear com o gerador real (crypto) também devolve lista de 20 com o verdadeiro', () => {
  for (let i = 0; i < 100; i++) {
    const r = L.sortear({ jogadores: CINCO });
    assert.equal(r.listaLocais.length, 20);
    assert.equal(new Set(r.listaLocais).size, 20);
    assert.ok(r.listaLocais.includes(r.local));
  }
});

test('sortear recusa jogadores fora de 3 a 12', () => {
  assert.throws(() => L.sortear({ jogadores: nomes(2) }), eTipo('RangeError'));
  assert.throws(() => L.sortear({ jogadores: nomes(13) }), eTipo('RangeError'));
  assert.throws(() => L.sortear({ jogadores: ['Ana', 'ana', 'Carla'] }), eTipo('RangeError'));
});

test('sortear lança erro se o gerador devolver valor fora do intervalo', () => {
  assert.throws(() => L.sortear({ jogadores: CINCO, aleatorio: () => 99 }), eTipo('RangeError'));
});

test('sortear com 3 e com 12 jogadores funciona', () => {
  const r3 = L.sortear({ jogadores: nomes(3), aleatorio: semente(9) });
  assert.ok(nomes(3).includes(r3.espiao));
  const r12 = L.sortear({ jogadores: nomes(12), aleatorio: semente(10) });
  assert.ok(nomes(12).includes(r12.espiao));
  assert.ok(nomes(12).includes(r12.primeiro));
});

// --- apurarPalpite ---

test('palpite certo: ganha o espião', () => {
  const r = L.apurarPalpite(partidaCom('Ana', 'Praia'), 'Praia');
  igual(r, { vencedor: 'espiao', motivo: 'palpite-certo' });
});

test('palpite certo ignora maiúsculas, espaços e acentos', () => {
  const p = partidaCom('Ana', 'Estação de comboios');
  assert.equal(L.apurarPalpite(p, '  estacao DE  comboios ').motivo, 'palpite-certo');
});

test('palpite errado: ganha o grupo, porque o espião se revelou', () => {
  const r = L.apurarPalpite(partidaCom('Ana', 'Praia'), 'Hospital');
  igual(r, { vencedor: 'grupo', motivo: 'palpite-errado' });
});

test('apurarPalpite recusa palpite vazio ou não texto', () => {
  const p = partidaCom('Ana', 'Praia');
  assert.throws(() => L.apurarPalpite(p, '   '), eTipo('Error'));
  assert.throws(() => L.apurarPalpite(p, null), eTipo('Error'));
  assert.throws(() => L.apurarPalpite(null, 'Praia'), eTipo('Error'));
});

// --- validarVotos ---

test('validarVotos aceita votação completa e válida', () => {
  igual(L.validarVotos(CINCO, CINCO, votosPara(CINCO, 'Ana')), []);
});

test('validarVotos aponta quem ainda não votou', () => {
  const v = votosPara(CINCO, 'Ana');
  delete v.Eva;
  const erros = L.validarVotos(CINCO, CINCO, v);
  assert.ok(erros.some((e) => e.startsWith('Eva')));
});

test('validarVotos recusa voto em si próprio', () => {
  const v = votosPara(CINCO, 'Ana');
  v.Bruno = 'Bruno';
  assert.ok(L.validarVotos(CINCO, CINCO, v).some((e) => /si próprio/.test(e)));
});

test('validarVotos recusa voto num não candidato e nome desconhecido', () => {
  const v = votosPara(CINCO, 'Ana');
  v.Bruno = 'Zé';
  assert.ok(L.validarVotos(CINCO, CINCO, v).length > 0);
  const w = votosPara(CINCO, 'Ana');
  w.Fantasma = 'Ana';
  assert.ok(L.validarVotos(CINCO, CINCO, w).some((e) => /desconhecido/.test(e)));
});

test('validarVotos na segunda volta só aceita os empatados', () => {
  const v = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Bruno', Eva: 'Carla' };
  assert.ok(L.validarVotos(CINCO, ['Ana', 'Carla'], v).some((e) => /não é candidato/.test(e)));
});

// --- apurarVotos ---

test('apurarVotos: espião apanhado, o grupo ganha', () => {
  const r = L.apurarVotos({
    partida: partidaCom('Carla', 'Praia'),
    jogadores: CINCO,
    votos: votosPara(CINCO, 'Carla')
  });
  assert.equal(r.estado, 'fim');
  assert.equal(r.vencedor, 'grupo');
  assert.equal(r.motivo, 'apanhado');
  assert.equal(r.acusado, 'Carla');
  assert.equal(r.contagem.Carla, 4);
});

test('apurarVotos: inocente acusado, o espião ganha', () => {
  const r = L.apurarVotos({
    partida: partidaCom('Carla', 'Praia'),
    jogadores: CINCO,
    votos: votosPara(CINCO, 'Bruno')
  });
  assert.equal(r.estado, 'fim');
  assert.equal(r.vencedor, 'espiao');
  assert.equal(r.motivo, 'inocente');
  assert.equal(r.acusado, 'Bruno');
});

test('apurarVotos: empate sem segunda volta devolve segunda-volta só com os empatados', () => {
  const jog = ['Ana', 'Bruno', 'Carla', 'Diogo'];
  const votos = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Ana' };
  // Ana 2, Carla 2: empate
  const r = L.apurarVotos({ partida: partidaCom('Bruno', 'Praia'), jogadores: jog, votos });
  assert.equal(r.estado, 'segunda-volta');
  igual(r.empatados, ['Ana', 'Carla']);
});

test('apurarVotos: empate resolvido na segunda volta, espião apanhado', () => {
  const jog = ['Ana', 'Bruno', 'Carla', 'Diogo'];
  const votos = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Ana' };
  const votos2 = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Carla' };
  const r = L.apurarVotos({ partida: partidaCom('Carla', 'Praia'), jogadores: jog, votos, votos2 });
  assert.equal(r.estado, 'fim');
  assert.equal(r.acusado, 'Carla');
  assert.equal(r.vencedor, 'grupo');
  assert.equal(r.motivo, 'apanhado');
  assert.equal(r.contagem2.Carla, 3);
});

test('apurarVotos: empate resolvido na segunda volta, inocente acusado', () => {
  const jog = ['Ana', 'Bruno', 'Carla', 'Diogo'];
  const votos = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Ana' };
  const votos2 = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Carla' };
  const r = L.apurarVotos({ partida: partidaCom('Ana', 'Praia'), jogadores: jog, votos, votos2 });
  assert.equal(r.vencedor, 'espiao');
  assert.equal(r.motivo, 'inocente');
  assert.equal(r.acusado, 'Carla');
});

test('apurarVotos: novo empate na segunda volta, o espião escapa', () => {
  const jog = ['Ana', 'Bruno', 'Carla', 'Diogo'];
  const votos = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Ana' };
  const votos2 = { Ana: 'Carla', Bruno: 'Ana', Carla: 'Ana', Diogo: 'Carla' };
  const r = L.apurarVotos({ partida: partidaCom('Ana', 'Praia'), jogadores: jog, votos, votos2 });
  assert.equal(r.estado, 'fim');
  assert.equal(r.vencedor, 'espiao');
  assert.equal(r.motivo, 'empate');
  assert.equal(r.acusado, null);
});

test('apurarVotos: segunda volta com votos inválidos lança erro', () => {
  const jog = ['Ana', 'Bruno', 'Carla', 'Diogo'];
  const votos = { Ana: 'Carla', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Ana' };
  const votos2 = { Ana: 'Ana', Bruno: 'Carla', Carla: 'Ana', Diogo: 'Carla' };
  assert.throws(() => L.apurarVotos({ partida: partidaCom('Ana', 'Praia'), jogadores: jog, votos, votos2 }), eTipo('Error'));
});

test('apurarVotos: votação incompleta ou inválida lança erro', () => {
  const v = votosPara(CINCO, 'Carla');
  delete v.Diogo;
  assert.throws(() => L.apurarVotos({ partida: partidaCom('Carla', 'Praia'), jogadores: CINCO, votos: v }), eTipo('Error'));
  const w = votosPara(CINCO, 'Carla');
  w.Ana = 'Ana';
  assert.throws(() => L.apurarVotos({ partida: partidaCom('Carla', 'Praia'), jogadores: CINCO, votos: w }), eTipo('Error'));
});

test('apurarVotos: sem partida válida lança erro', () => {
  assert.throws(() => L.apurarVotos({ jogadores: CINCO, votos: votosPara(CINCO, 'Ana') }), eTipo('Error'));
  assert.throws(
    () => L.apurarVotos({ partida: partidaCom('Zé', 'Praia'), jogadores: CINCO, votos: votosPara(CINCO, 'Ana') }),
    eTipo('Error')
  );
});

test('apurarVotos: com 3 jogadores e um voto por pessoa funciona', () => {
  const jog = ['Ana', 'Bruno', 'Carla'];
  const r = L.apurarVotos({ partida: partidaCom('Ana', 'Praia'), jogadores: jog, votos: votosPara(jog, 'Ana') });
  assert.equal(r.motivo, 'apanhado');
});

test('apurarVotos: com 12 jogadores, votação unânime contra o espião', () => {
  const jog = nomes(12);
  const r = L.apurarVotos({ partida: partidaCom('J7', 'Praia'), jogadores: jog, votos: votosPara(jog, 'J7') });
  assert.equal(r.motivo, 'apanhado');
  assert.equal(r.contagem.J7, 11);
});

// --- estatística: sem viés evidente ---

test('estatística: espião, primeiro, local e posição variam sem viés (gerador semeado)', () => {
  const N = 6000;
  const rng = semente(20260326);
  const contaEspiao = Object.fromEntries(CINCO.map((n) => [n, 0]));
  const contaPrimeiro = Object.fromEntries(CINCO.map((n) => [n, 0]));
  const conjunto = Object.fromEntries(CINCO.flatMap((a) => CINCO.map((b) => [a + '|' + b, 0])));
  const contaLocal = new Array(40).fill(0);
  const contaPosicao = new Array(20).fill(0);

  for (let i = 0; i < N; i++) {
    const r = L.sortear({ jogadores: CINCO, usados: [], aleatorio: rng });
    contaEspiao[r.espiao] += 1;
    contaPrimeiro[r.primeiro] += 1;
    conjunto[r.espiao + '|' + r.primeiro] += 1;
    contaLocal[L.LOCAIS.indexOf(r.local)] += 1;
    contaPosicao[r.listaLocais.indexOf(r.local)] += 1;
  }

  // Valores críticos de qui-quadrado com p = 0,001 (df = células - 1).
  const critico = { df4: 18.47, df24: 51.18, df19: 43.82, df39: 72.05 };
  const qEspiao = qui2(Object.values(contaEspiao), N / 5);
  const qPrimeiro = qui2(Object.values(contaPrimeiro), N / 5);
  const qConjunto = qui2(Object.values(conjunto), N / 25);
  const qLocal = qui2(contaLocal, N / 40);
  const qPosicao = qui2(contaPosicao, N / 20);

  assert.ok(qEspiao < critico.df4, 'espião enviesado: ' + qEspiao.toFixed(2));
  assert.ok(qPrimeiro < critico.df4, 'primeiro enviesado: ' + qPrimeiro.toFixed(2));
  assert.ok(qConjunto < critico.df24, 'primeiro depende do espião: ' + qConjunto.toFixed(2));
  assert.ok(qLocal < critico.df39, 'local enviesado: ' + qLocal.toFixed(2));
  assert.ok(qPosicao < critico.df19, 'posição do local enviesada: ' + qPosicao.toFixed(2));
});

test('estatística: com o gerador real, cada jogador pode ser espião e quem começa', () => {
  const vistosEspiao = new Set();
  const vistosPrimeiro = new Set();
  for (let i = 0; i < 2000; i++) {
    const r = L.sortear({ jogadores: CINCO });
    vistosEspiao.add(r.espiao);
    vistosPrimeiro.add(r.primeiro);
  }
  assert.equal(vistosEspiao.size, 5);
  assert.equal(vistosPrimeiro.size, 5);
});
