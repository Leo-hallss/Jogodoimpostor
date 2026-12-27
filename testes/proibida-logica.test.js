'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'palavra-proibida', 'logica.js'), 'utf8');
const contexto = { crypto: globalThis.crypto };
vm.createContext(contexto);
vm.runInContext(codigo, contexto, { filename: 'jogos/palavra-proibida/logica.js' });
const L = contexto.LogicaProibida;
assert.ok(L, 'LogicaProibida não foi exposta em globalThis');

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

// Gerador fixo: devolve sempre o mesmo valor (válido enquanto valor < max).
function fixo(valor) {
  return () => valor;
}

function nomes(n) {
  return Array.from({ length: n }, (_, i) => 'J' + (i + 1));
}

function cartas(n) {
  return Array.from({ length: n }, (_, i) => ({ p: 'P' + i, x: ['a', 'b', 'c', 'd', 'e'] }));
}

// Os objetos de logica.js vêm de outro contexto (vm), por isso a comparação é por valor.
function plano(x) {
  return JSON.parse(JSON.stringify(x));
}

function eTipo(nome) {
  return (e) => Boolean(e) && e.name === nome;
}

// Vez com os resultados dados, por ordem ('certo', 'erro', 'passar').
function vezCom(resultados) {
  let v = L.novaVez();
  resultados.forEach((r, i) => {
    v = L.jogar(v, { p: 'C' + i, x: [] }, r);
  });
  return v;
}

// Avança n vezes sem jogadas (só muda de equipa e de ronda).
function avancar(partida, n) {
  let p = partida;
  for (let i = 0; i < n; i++) p = L.fecharVez(p, L.novaVez());
  return p;
}

// Partida 0-1 de 3 rondas (comeca = Laranja) com equipas dadas.
function partidaCom(equipas, rondas = 3) {
  return L.criarPartida({ equipas, rondas, aleatorio: fixo(0) });
}

const EQ2 = [['Ana', 'Bruno'], ['Carla', 'Diogo']];

// --- jogadores: 4, 5 e 20 ---

test('4 jogadores: equipas de 2 e 2, todos num só lado', () => {
  const eq = L.sortearEquipas(nomes(4), semente(1));
  assert.equal(eq.length, 2);
  assert.equal(eq[0].length, 2);
  assert.equal(eq[1].length, 2);
  assert.deepEqual([...eq[0], ...eq[1]].sort(), nomes(4).sort());
});

test('5 jogadores: equipas de 2 e 3, a maior sorteada nas duas vezes', () => {
  const rng = semente(2);
  const tamanhos = new Set();
  for (let i = 0; i < 200; i++) {
    const eq = L.sortearEquipas(nomes(5), rng);
    tamanhos.add(eq[0].length + '-' + eq[1].length);
    assert.ok(Math.abs(eq[0].length - eq[1].length) === 1);
    assert.deepEqual([...eq[0], ...eq[1]].sort(), nomes(5).sort());
  }
  assert.deepEqual([...tamanhos].sort(), ['2-3', '3-2']);
});

test('20 jogadores: equipas de 10 e 10 e partida criada', () => {
  const eq = L.sortearEquipas(nomes(20), semente(3));
  assert.equal(eq[0].length, 10);
  assert.equal(eq[1].length, 10);
  const p = L.criarPartida({ equipas: eq, rondas: 3, aleatorio: fixo(1) });
  assert.equal(p.equipas[0].length + p.equipas[1].length, 20);
});

test('limites: 3 e 21 jogadores são recusados; 4 e 20 aceites', () => {
  assert.equal(L.validarNomes(nomes(3)).ok, false);
  assert.equal(L.validarNomes(nomes(21)).ok, false);
  assert.equal(L.validarNomes(nomes(4)).ok, true);
  assert.equal(L.validarNomes(nomes(20)).ok, true);
  assert.throws(() => L.sortearEquipas(nomes(3), semente(4)), eTipo('Error'));
  assert.throws(() => L.sortearEquipas(nomes(21), semente(4)), eTipo('Error'));
});

test('validarNomes: nomes vazios, repetidos (sem maiúsculas) e longos são recusados', () => {
  assert.equal(L.validarNomes(['Ana', '  ', 'Bruno', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana', 'ana', 'Bruno', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'Carla', 'x'.repeat(21)]).ok, false);
});

// --- equipas ---

test('validarEquipas: 2 equipas, mínimo 2 em cada, 4 a 20 no total, sem repetidos', () => {
  assert.equal(L.validarEquipas(EQ2).ok, true);
  assert.equal(L.validarEquipas([['A', 'B'], ['C', 'D', 'E']]).ok, true, 'diferença de tamanho é permitida');
  assert.equal(L.validarEquipas([['A'], ['B', 'C', 'D']]).ok, false, 'equipa com 1 pessoa');
  assert.equal(L.validarEquipas([['A', 'B']]).ok, false, 'só uma equipa');
  assert.equal(L.validarEquipas([['A', 'B'], ['C', 'D'], ['E', 'F']]).ok, false, 'três equipas');
  assert.equal(L.validarEquipas([['A', 'B'], ['a ', 'C']]).ok, false, 'nome repetido sem maiúsculas');
  assert.equal(L.validarEquipas([['A', 'B'], ['A', 'C']]).ok, false, 'nome repetido entre equipas');
  const grande = [nomes(11), nomes(10).map((n) => n + 'x')];
  assert.equal(L.validarEquipas(grande).ok, false, '21 no total');
  assert.equal(L.validarEquipas('nada').ok, false);
});

test('sortearEquipas: entradas inválidas lançam erro e gerador mal feito também', () => {
  assert.throws(() => L.sortearEquipas(nomes(4), 'x'), eTipo('Error'));
  assert.throws(() => L.sortearEquipas(nomes(4), () => 9), eTipo('RangeError'));
});

test('criarPartida: equipas e rondas inválidas lançam erro; rondas só 3, 5 ou 7', () => {
  assert.throws(() => L.criarPartida({ equipas: [['A'], ['B', 'C']], rondas: 3, aleatorio: fixo(0) }), eTipo('Error'));
  assert.throws(() => L.criarPartida({ equipas: EQ2, rondas: 4, aleatorio: fixo(0) }), eTipo('Error'));
  assert.throws(() => L.criarPartida({ equipas: EQ2, rondas: 1, aleatorio: fixo(0) }), eTipo('Error'));
  [3, 5, 7].forEach((r) => {
    const p = L.criarPartida({ equipas: EQ2, rondas: r, aleatorio: fixo(0) });
    assert.equal(p.rondas, r);
    assert.equal(p.vez, 0);
    assert.deepEqual(plano(p.pontos), [0, 0]);
    assert.deepEqual(plano(p.historico), []);
  });
});

test('criarPartida: quem começa vem do gerador (0 ou 1)', () => {
  assert.equal(L.criarPartida({ equipas: EQ2, rondas: 3, aleatorio: fixo(0) }).comeca, 0);
  assert.equal(L.criarPartida({ equipas: EQ2, rondas: 3, aleatorio: fixo(1) }).comeca, 1);
});

// --- vez, pista e vigia ---

test('vezAtual: as equipas alternam a partir de comeca; ronda = par de vezes, a começar em 1', () => {
  const p = partidaCom(EQ2);
  const seq = [0, 1, 0, 1, 0, 1];
  const rondas = [1, 1, 2, 2, 3, 3];
  seq.forEach((eq, v) => {
    const q = { ...plano(p), vez: v };
    const a = L.vezAtual(q);
    assert.equal(a.equipa, eq, 'vez ' + v);
    assert.equal(a.ronda, rondas[v], 'ronda da vez ' + v);
  });
});

test('vezAtual: com comeca = 1, a Azul começa', () => {
  const p = L.criarPartida({ equipas: EQ2, rondas: 3, aleatorio: fixo(1) });
  assert.equal(L.vezAtual(p).equipa, 1);
  assert.equal(L.vezAtual(avancar(p, 1)).equipa, 0);
});

test('rotação: pista roda por todos os membros antes de repetir, com equipas de 2 e 3', () => {
  const eq = [['Ana', 'Bruno'], ['Carla', 'Diogo', 'Eva']];
  const p = partidaCom(eq, 5);
  const pistas = [];
  for (let v = 0; v < 10; v++) pistas.push(L.vezAtual(avancar(p, v)).pista);
  // Laranja (2): Ana, Bruno, Ana, Bruno, Ana. Azul (3): Carla, Diogo, Eva, Carla, Diogo.
  assert.deepEqual(pistas, ['Ana', 'Carla', 'Bruno', 'Diogo', 'Ana', 'Eva', 'Bruno', 'Carla', 'Ana', 'Diogo']);
});

test('rotação: cada membro dá pista antes de alguém repetir, mesmo no desempate', () => {
  const eq = [['A1', 'A2', 'A3'], ['B1', 'B2']];
  const p = partidaCom(eq, 3);
  // 3 rondas e depois desempate: a Laranja joga 6 vezes em 12 vezes (sem repetir até dar a volta de 3).
  const pistasLaranja = [];
  for (let v = 0; v < 12; v++) {
    const a = L.vezAtual(avancar(p, v));
    if (a.equipa === 0) pistasLaranja.push(a.pista);
  }
  assert.deepEqual(pistasLaranja.slice(0, 3).sort(), ['A1', 'A2', 'A3']);
  assert.deepEqual(pistasLaranja.slice(3, 6).sort(), ['A1', 'A2', 'A3']);
  assert.equal(new Set(pistasLaranja.slice(0, 3)).size, 3);
});

test('rotação: o vigia é sempre da equipa adversária e também roda', () => {
  const eq = [['Ana', 'Bruno'], ['Carla', 'Diogo', 'Eva']];
  const p = partidaCom(eq, 5);
  const vigiasLaranja = [];
  for (let v = 0; v < 10; v++) {
    const a = L.vezAtual(avancar(p, v));
    assert.ok(a.equipa === 0 ? eq[1].includes(a.vigia) : eq[0].includes(a.vigia), 'vigia da equipa adversária na vez ' + v);
    if (a.equipa === 0) vigiasLaranja.push(a.vigia);
  }
  // Pela Laranja, o vigia Azul roda: Carla, Diogo, Eva, Carla, Diogo.
  assert.deepEqual(vigiasLaranja, ['Carla', 'Diogo', 'Eva', 'Carla', 'Diogo']);
});

test('vezAtual: desempate marcado a partir da vez seguinte às rondas normais', () => {
  const p = partidaCom(EQ2, 3);
  assert.equal(L.vezAtual(avancar(p, 5)).desempate, false);
  assert.equal(L.vezAtual(avancar(p, 6)).desempate, true);
  assert.equal(L.vezAtual(avancar(p, 6)).ronda, 4);
});

// --- jogadas, passagens e pontos ---

test('pontuação: certo +1, erro -1, passar 0; a pontuação pode ser negativa', () => {
  assert.equal(L.pontosDaVez(vezCom(['certo', 'certo', 'passar'])), 2);
  assert.equal(L.pontosDaVez(vezCom(['erro', 'erro'])), -2);
  assert.equal(L.pontosDaVez(vezCom(['erro', 'certo', 'erro'])), -1);
  assert.equal(L.pontosDaVez(L.novaVez()), 0);
  const p = L.fecharVez(partidaCom(EQ2), vezCom(['erro', 'erro']));
  assert.deepEqual(plano(p.pontos), [-2, 0]);
  assert.equal(L.estado(p).fim, false);
});

test('passagens: até 3 por vez; a 4.ª lança erro', () => {
  let v = L.novaVez();
  for (let i = 0; i < 3; i++) v = L.jogar(v, { p: 'P' + i, x: [] }, 'passar');
  assert.equal(v.passagens, 3);
  assert.throws(() => L.jogar(v, { p: 'Q', x: [] }, 'passar'), eTipo('Error'));
  // Acertar ou errar continua permitido depois de 3 passagens.
  assert.equal(L.jogar(v, { p: 'Q', x: [] }, 'certo').passagens, 3);
});

test('corrigir: troca o resultado de uma jogada e recalcula os pontos', () => {
  const v = vezCom(['certo', 'erro', 'certo']);
  const c = L.corrigir(v, 1, 'certo');
  assert.equal(L.pontosDaVez(c), 3);
  assert.equal(c.jogadas[1].resultado, 'certo');
  assert.equal(c.jogadas[1].p, v.jogadas[1].p);
});

test('corrigir: não pode criar mais de 3 passagens; corrigir de passar para outro resultado baixa a conta', () => {
  const v = vezCom(['passar', 'passar', 'passar', 'certo']);
  assert.throws(() => L.corrigir(v, 3, 'passar'), eTipo('Error'));
  const w = vezCom(['passar', 'passar', 'certo', 'erro']);
  const c = L.corrigir(w, 3, 'passar');
  assert.equal(c.passagens, 3);
  const d = L.corrigir(v, 0, 'certo');
  assert.equal(d.passagens, 2);
});

test('corrigir: índice inexistente ou resultado inválido lança erro', () => {
  const v = vezCom(['certo']);
  assert.throws(() => L.corrigir(v, 1, 'certo'), eTipo('Error'));
  assert.throws(() => L.corrigir(v, -1, 'certo'), eTipo('Error'));
  assert.throws(() => L.corrigir(v, 0, 'talvez'), eTipo('Error'));
});

test('jogar e corrigir não alteram o objeto recebido', () => {
  const v = vezCom(['certo', 'passar']);
  const antes = plano(v);
  L.jogar(v, { p: 'X', x: [] }, 'erro');
  L.corrigir(v, 0, 'erro');
  L.fecharVez(partidaCom(EQ2), v);
  assert.deepEqual(plano(v), antes);

  const p = partidaCom(EQ2);
  const antesP = plano(p);
  L.fecharVez(p, v);
  assert.deepEqual(plano(p), antesP);
});

test('jogar: entradas inválidas lançam erro', () => {
  const v = L.novaVez();
  assert.throws(() => L.jogar(v, null, 'certo'), eTipo('Error'));
  assert.throws(() => L.jogar(v, { p: 'X', x: [] }, 'ok'), eTipo('Error'));
  assert.throws(() => L.jogar(null, { p: 'X', x: [] }, 'certo'), eTipo('Error'));
});

// --- fim, desempate e vitória ---

test('estado: só acaba com as duas equipas a jogar o mesmo número de vezes', () => {
  // Rondas = 3: fim só a partir de 6 vezes (par). Com 5 vezes não acaba, mesmo com pontos diferentes.
  let p = partidaCom(EQ2, 3);
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, L.novaVez());
  assert.equal(p.vez, 5);
  assert.equal(L.estado(p).fim, false);
});

test('vitória: depois das rondas, quem tiver mais pontos ganha', () => {
  let p = partidaCom(EQ2, 3);
  for (let r = 0; r < 3; r++) {
    p = L.fecharVez(p, vezCom(['certo']));
    p = L.fecharVez(p, L.novaVez());
  }
  // Laranja 3, Azul 0.
  assert.deepEqual(plano(L.estado(p)), { fim: true, vencedor: 0, desempate: false });
  assert.throws(() => L.fecharVez(p, L.novaVez()), eTipo('Error'));
});

test('vitória da Azul com pontos negativos da Laranja', () => {
  let p = partidaCom(EQ2, 3);
  for (let r = 0; r < 3; r++) {
    p = L.fecharVez(p, vezCom(['erro']));
    p = L.fecharVez(p, L.novaVez());
  }
  // Laranja -3, Azul 0.
  assert.deepEqual(plano(L.estado(p)), { fim: true, vencedor: 1, desempate: false });
  assert.deepEqual(plano(p.pontos), [-3, 0]);
});

test('empate no fim das rondas: desempate true e continua; um desempate decide', () => {
  let p = partidaCom(EQ2, 3);
  // Laranja +1 na 1.ª vez; Azul +1 na 2.ª vez. Empate 1-1.
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, L.novaVez());
  assert.deepEqual(plano(L.estado(p)), { fim: false, vencedor: null, desempate: true });
  assert.equal(L.vezAtual(p).desempate, true);
  // Desempate: Laranja acerta.
  p = L.fecharVez(p, vezCom(['certo']));
  assert.equal(L.estado(p).fim, false, 'só com a vez da Azul acaba');
  p = L.fecharVez(p, L.novaVez());
  assert.deepEqual(plano(L.estado(p)), { fim: true, vencedor: 0, desempate: true });
});

test('empate com dois desempates: continua uma ronda de cada vez até alguém ganhar', () => {
  let p = partidaCom(EQ2, 3);
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, vezCom(['certo']));
  p = avancar(p, 4);
  // 1.º desempate: empate 2-2.
  p = L.fecharVez(p, vezCom(['certo']));
  p = L.fecharVez(p, vezCom(['certo']));
  assert.deepEqual(plano(L.estado(p)), { fim: false, vencedor: null, desempate: true });
  // 2.º desempate: Azul ganha.
  p = L.fecharVez(p, L.novaVez());
  p = L.fecharVez(p, vezCom(['erro']));
  assert.deepEqual(plano(L.estado(p)), { fim: true, vencedor: 0, desempate: true });
  assert.equal(p.historico.length, 10);
  assert.equal(p.historico[8].desempate, true);
});

test('3, 5 e 7 rondas: o fim acontece só depois de 2 vezes cada equipa por ronda', () => {
  [3, 5, 7].forEach((r) => {
    let p = partidaCom(EQ2, r);
    p = avancar(p, 2 * r - 1);
    assert.equal(L.estado(p).fim, false, r + ' rondas: antes do fim');
    p = L.fecharVez(p, vezCom(['certo']));
    assert.equal(L.estado(p).fim, true, r + ' rondas: no fim');
    assert.equal(L.estado(p).vencedor, 1);
  });
});

test('fecharVez: grava histórico com equipa, ronda, pista, vigia e pontos', () => {
  const p = partidaCom(EQ2, 3);
  const q = L.fecharVez(p, vezCom(['certo', 'erro']));
  assert.equal(q.historico.length, 1);
  assert.equal(q.historico[0].equipa, 0);
  assert.equal(q.historico[0].ronda, 1);
  assert.equal(typeof q.historico[0].pista, 'string');
  assert.equal(typeof q.historico[0].vigia, 'string');
  assert.equal(q.historico[0].pontos, 0);
  assert.deepEqual(plano(q.pontos), [0, 0]);
});

// --- baralho ---

test('baralho: não repete até esgotar todas as cartas', () => {
  const b = L.baralho({ cartas: cartas(200), aleatorio: semente(11) });
  const saidas = new Set();
  for (let i = 0; i < 200; i++) saidas.add(b.tirar().p);
  assert.equal(saidas.size, 200);
  assert.equal(b.usadas().length, 200);
});

test('baralho: depois de esgotar, recomeça e a carta seguinte não é a última dada', () => {
  const rng = semente(12);
  const b = L.baralho({ cartas: cartas(3), aleatorio: rng });
  let ultima = null;
  let violacoes = 0;
  for (let ciclo = 0; ciclo < 300; ciclo++) {
    const saidas = new Set();
    for (let i = 0; i < 3; i++) {
      const c = b.tirar();
      if (i === 0 && ciclo > 0 && c.p === ultima) violacoes++;
      saidas.add(c.p);
      ultima = c.p;
    }
    assert.equal(saidas.size, 3, 'ciclo ' + ciclo + ' sem repetidas');
  }
  assert.equal(violacoes, 0);
});

test('baralho: após esgotar, usadas() volta a ter só a carta tirada', () => {
  const b = L.baralho({ cartas: cartas(4), aleatorio: semente(13) });
  for (let i = 0; i < 4; i++) b.tirar();
  assert.equal(b.usadas().length, 4);
  const nova = b.tirar();
  assert.deepEqual(plano(b.usadas()), [nova.p]);
});

test('baralho: ignora em usadas as palavras que já não existem', () => {
  const b = L.baralho({ cartas: cartas(5), usadas: ['Fantasma', 'P2'], aleatorio: semente(14) });
  assert.deepEqual(plano(b.usadas()), ['P2']);
  const saidas = [];
  for (let i = 0; i < 4; i++) saidas.push(b.tirar().p);
  assert.ok(!saidas.includes('P2'));
  assert.deepEqual([...saidas].sort(), ['P0', 'P1', 'P3', 'P4']);
});

test('baralho: se usadas tem todas, recomeça sem dar erro', () => {
  const todas = cartas(3).map((c) => c.p);
  const b = L.baralho({ cartas: cartas(3), usadas: todas, aleatorio: semente(15) });
  const c = b.tirar();
  assert.ok(todas.includes(c.p));
  assert.equal(b.usadas().length, 1);
});

test('baralho: cartas inválidas ou repetidas lançam erro', () => {
  assert.throws(() => L.baralho({ cartas: [], aleatorio: semente(1) }), eTipo('Error'));
  assert.throws(() => L.baralho({ cartas: [{ p: 'A', x: [] }, { p: 'A', x: [] }], aleatorio: semente(1) }), eTipo('Error'));
  assert.throws(() => L.baralho({ cartas: [{ x: [] }], aleatorio: semente(1) }), eTipo('Error'));
  assert.throws(() => L.baralho({ cartas: cartas(3), usadas: 'P1', aleatorio: semente(1) }), eTipo('Error'));
});

// --- estatística semeada ---

test('estatística: equipas e quem começa variam sem viés (gerador semeado)', () => {
  const N = 6000;
  const rng = semente(20260327);
  const limiteDesvio = 5 * Math.sqrt(N / 4);
  const contaEquipa0 = Object.fromEntries(nomes(7).map((n) => [n, 0]));
  let tamanhoMaior0 = 0;
  for (let i = 0; i < N; i++) {
    const eq = L.sortearEquipas(nomes(7), rng);
    eq[0].forEach((n) => { contaEquipa0[n] += 1; });
    if (eq[0].length === 4) tamanhoMaior0 += 1;
  }
  Object.values(contaEquipa0).forEach((c) => {
    assert.ok(Math.abs(c - N / 2) < limiteDesvio, 'jogador enviesado para a equipa: ' + c);
  });
  assert.ok(Math.abs(tamanhoMaior0 - N / 2) < limiteDesvio, 'a equipa maior não é sorteada: ' + tamanhoMaior0);

  let comeca0 = 0;
  for (let i = 0; i < N; i++) {
    if (L.criarPartida({ equipas: EQ2, rondas: 3, aleatorio: rng }).comeca === 0) comeca0 += 1;
  }
  assert.ok(Math.abs(comeca0 - N / 2) < limiteDesvio, 'quem começa enviesado: ' + comeca0);
});

test('estatística: com o gerador real, cada jogador pode ficar em cada equipa e começar', () => {
  const vistosEquipa0 = new Set();
  const vistosEquipaA = new Set();
  let comecaZero = 0;
  let comecaUm = 0;
  for (let i = 0; i < 2000; i++) {
    const eq = L.sortearEquipas(nomes(4));
    eq[0].forEach((n) => vistosEquipa0.add(n));
    eq[1].forEach((n) => vistosEquipaA.add(n));
    const p = L.criarPartida({ equipas: eq, rondas: 3 });
    if (p.comeca === 0) comecaZero++;
    else comecaUm++;
  }
  assert.equal(vistosEquipa0.size, 4);
  assert.equal(vistosEquipaA.size, 4);
  assert.ok(comecaZero > 0 && comecaUm > 0);
});
