'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Corre no mesmo contexto do teste (para os arrays devolvidos serem do mesmo tipo) e limpa o global depois.
const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'mafia', 'logica.js'), 'utf8');
vm.runInThisContext(codigo, { filename: 'jogos/mafia/logica.js' });
const L = globalThis.LogicaMafia;
delete globalThis.LogicaMafia;
assert.ok(L, 'LogicaMafia não foi exposta em globalThis');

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

// Os objetos de logica.js vêm de outro contexto (vm), por isso a comparação é por valor.
function plano(x) {
  return JSON.parse(JSON.stringify(x));
}

function nomes(n) {
  return Array.from({ length: n }, (_, i) => 'J' + (i + 1));
}

// Partida montada à mão: lista de [nome, papel, vivo?]. Por omissão, todos vivos.
function partidaManual(lista, extra) {
  const jogadores = lista.map(([nome, papel, vivo = true]) => ({ nome, papel, vivo }));
  return Object.assign({
    jogadores,
    mafiosos: jogadores.filter((j) => j.papel === 'mafioso').length,
    fase: 'noite',
    numero: 1,
    ultimoSalvo: null,
    historico: []
  }, extra || {});
}

// 6 jogadores: Ana e Bruno mafiosos, Carla médico, Dário detetive, Eva e Fábio cidadãos.
function base6(extra) {
  return partidaManual([
    ['Ana', 'mafioso'],
    ['Bruno', 'mafioso'],
    ['Carla', 'medico'],
    ['Dário', 'detetive'],
    ['Eva', 'cidadao'],
    ['Fábio', 'cidadao']
  ], extra);
}

function escolhe(lista, rng) {
  assert.ok(lista.length > 0, 'lista de alvos vazia');
  return lista[rng(lista.length)];
}

// --- constantes ---

test('constantes do contrato', () => {
  assert.equal(L.MIN_JOGADORES, 6);
  assert.equal(L.MAX_JOGADORES, 15);
  assert.equal(L.MAX_NOME, 20);
  assert.deepEqual(plano(L.TEMPOS), [2, 3, 5]);
  assert.deepEqual(Object.keys(plano(L.PAPEIS)).sort(), ['cidadao', 'detetive', 'mafioso', 'medico']);
  for (const id of Object.keys(L.PAPEIS)) {
    const p = plano(L.PAPEIS[id]);
    assert.equal(p.id, id);
    assert.ok(p.nome && p.icone && p.descricao, 'papel ' + id + ' sem campos');
  }
  assert.equal(plano(L.PAPEIS.mafioso).icone, '😈');
  assert.equal(plano(L.PAPEIS.medico).icone, '🩺');
  assert.equal(plano(L.PAPEIS.detetive).icone, '🔍');
  assert.equal(plano(L.PAPEIS.cidadao).icone, '🏠');
});

// --- nomes ---

test('nomes: 5 e 16 jogadores são recusados; 6 e 15 são aceites', () => {
  assert.equal(L.validarNomes(nomes(5)).ok, false);
  assert.equal(L.validarNomes(nomes(6)).ok, true);
  assert.equal(L.validarNomes(nomes(15)).ok, true);
  assert.equal(L.validarNomes(nomes(16)).ok, false);
});

test('nomes: 20 caracteres são válidos e 21 são recusados', () => {
  const vinte = 'A'.repeat(20);
  const vinteUm = 'A'.repeat(21);
  assert.equal(L.validarNomes([vinte, ...nomes(5)]).ok, true);
  const r = L.validarNomes([vinteUm, ...nomes(5)]);
  assert.equal(r.ok, false);
  assert.match(r.erros.join(' '), /20 caracteres/);
});

test('nomes: vazios e só espaços são recusados', () => {
  const r1 = L.validarNomes(['', ...nomes(5)]);
  assert.equal(r1.ok, false);
  assert.match(r1.erros.join(' '), /vazio/);
  const r2 = L.validarNomes(['   ', ...nomes(5)]);
  assert.equal(r2.ok, false);
});

test('nomes: repetidos recusados, sem distinguir maiúsculas nem espaços', () => {
  const r = L.validarNomes(['Ana', ' ana ', 'Bruno', 'Carla', 'Dário', 'Eva']);
  assert.equal(r.ok, false);
  assert.match(r.erros.join(' '), /repetido/);
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'Carla', 'Dário', 'Eva', 'Fábio']).ok, true);
});

test('nomes: espaços são normalizados na lista devolvida', () => {
  const r = L.validarNomes(['  Ana   Maria ', ...nomes(5)]);
  assert.equal(r.ok, true);
  assert.equal(r.nomes[0], 'Ana Maria');
});

test('nomes: lista que não é array é recusada', () => {
  assert.equal(L.validarNomes(null).ok, false);
  assert.equal(L.validarNomes('Ana').ok, false);
});

// --- mafiosos ---

test('maxMafiosos e mafiososSugeridos: intervalo 1 a floor(n/3) e n fora de 6..15 recusado', () => {
  for (let n = 6; n <= 15; n++) {
    assert.equal(L.maxMafiosos(n), Math.floor(n / 3));
    const s = L.mafiososSugeridos(n);
    assert.ok(Number.isInteger(s) && s >= 1 && s <= L.maxMafiosos(n), 'sugerido fora do intervalo para n=' + n);
  }
  assert.throws(() => L.maxMafiosos(5));
  assert.throws(() => L.maxMafiosos(16));
  assert.throws(() => L.mafiososSugeridos(5));
  assert.throws(() => L.mafiososSugeridos(16));
});

test('mafiososSugeridos: tabela da simulação e nunca desce quando n sobe', () => {
  const esperado = { 6: 1, 7: 1, 8: 1, 9: 1, 10: 2, 11: 2, 12: 2, 13: 2, 14: 2, 15: 2 };
  let anterior = 0;
  for (let n = 6; n <= 15; n++) {
    assert.equal(L.mafiososSugeridos(n), esperado[n], 'n=' + n);
    assert.ok(L.mafiososSugeridos(n) >= anterior);
    anterior = L.mafiososSugeridos(n);
  }
});

// --- criar partida ---

test('criarPartida: contagem de papéis para todos os n e mafiosos válidos', () => {
  for (let n = 6; n <= 15; n++) {
    for (let m = 1; m <= Math.floor(n / 3); m++) {
      const p = L.criarPartida({ jogadores: nomes(n), mafiosos: m, aleatorio: semente(n * 100 + m) });
      const cont = {};
      for (const j of p.jogadores) cont[j.papel] = (cont[j.papel] || 0) + 1;
      assert.deepEqual(cont, { mafioso: m, medico: 1, detetive: 1, cidadao: n - m - 2 }, 'n=' + n + ' m=' + m);
      assert.equal(p.mafiosos, m);
      assert.deepEqual(p.jogadores.map((j) => j.nome), nomes(n));
      assert.ok(p.jogadores.every((j) => j.vivo === true));
      assert.equal(p.fase, 'noite');
      assert.equal(p.numero, 1);
      assert.equal(p.ultimoSalvo, null);
      assert.deepEqual(plano(p.historico), []);
    }
  }
});

test('criarPartida: mafiosos fora do intervalo são recusados', () => {
  for (const n of [6, 9, 15]) {
    const max = L.maxMafiosos(n);
    for (const m of [0, max + 1, -1, 1.5, '2', null, undefined]) {
      assert.throws(() => L.criarPartida({ jogadores: nomes(n), mafiosos: m, aleatorio: semente(1) }), undefined, 'n=' + n + ' m=' + m);
    }
  }
});

test('criarPartida: nomes inválidos e gerador mal feito são recusados', () => {
  assert.throws(() => L.criarPartida({ jogadores: nomes(5), mafiosos: 1, aleatorio: semente(1) }));
  assert.throws(() => L.criarPartida({ jogadores: nomes(6), mafiosos: 1, aleatorio: () => 99 }));
  assert.throws(() => L.criarPartida({ jogadores: nomes(6), mafiosos: 1, aleatorio: 'x' }));
});

test('criarPartida: mesma semente dá a mesma partida', () => {
  const a = L.criarPartida({ jogadores: nomes(9), mafiosos: 3, aleatorio: semente(42) });
  const b = L.criarPartida({ jogadores: nomes(9), mafiosos: 3, aleatorio: semente(42) });
  assert.deepEqual(plano(a), plano(b));
});

test('criarPartida: sorteio sem viés grosseiro', () => {
  const n = 9;
  const m = 3;
  const jogos = 3000;
  const rng = semente(7);
  const cont = {
    mafioso: Array(n).fill(0),
    medico: Array(n).fill(0),
    detetive: Array(n).fill(0)
  };
  for (let t = 0; t < jogos; t++) {
    const p = L.criarPartida({ jogadores: nomes(n), mafiosos: m, aleatorio: rng });
    p.jogadores.forEach((j, i) => { if (cont[j.papel]) cont[j.papel][i]++; });
  }
  // Esperado: mafioso 1000 por lugar (desvio ~26), médico e detetive 333 (desvio ~17).
  // Tolerância de mais de 4 desvios.
  cont.mafioso.forEach((c) => assert.ok(Math.abs(c - 1000) <= 120, 'mafioso em lugar com ' + c));
  cont.medico.forEach((c) => assert.ok(Math.abs(c - 333) <= 80, 'médico em lugar com ' + c));
  cont.detetive.forEach((c) => assert.ok(Math.abs(c - 333) <= 80, 'detetive em lugar com ' + c));
});

// --- parceiros e vivos ---

test('parceiros: mafiosos veem os outros mafiosos; os outros não veem ninguém', () => {
  const p = base6();
  assert.deepEqual(L.parceiros(p, 'Ana'), ['Bruno']);
  assert.deepEqual(L.parceiros(p, 'Bruno'), ['Ana']);
  assert.deepEqual(L.parceiros(p, 'Carla'), []);
  assert.deepEqual(L.parceiros(p, 'Eva'), []);
  const um = partidaManual([['Ana', 'mafioso'], ['Bruno', 'medico'], ['Carla', 'detetive'], ['Dário', 'cidadao'], ['Eva', 'cidadao'], ['Fábio', 'cidadao']]);
  assert.deepEqual(L.parceiros(um, 'Ana'), []);
});

test('parceiros: nome desconhecido é recusado', () => {
  assert.throws(() => L.parceiros(base6(), 'Zé'));
});

test('vivos e papelVivo: só contam quem está vivo', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'],
    ['Bruno', 'mafioso', false],
    ['Carla', 'medico', false],
    ['Dário', 'detetive'],
    ['Eva', 'cidadao'],
    ['Fábio', 'cidadao']
  ]);
  assert.deepEqual(L.vivos(p), ['Ana', 'Dário', 'Eva', 'Fábio']);
  assert.equal(L.papelVivo(p, 'medico'), false);
  assert.equal(L.papelVivo(p, 'detetive'), true);
  assert.equal(L.papelVivo(p, 'mafioso'), true);
});

// --- alvos ---

test('alvos: máfia só escolhe vivos que não são mafiosos', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'],
    ['Bruno', 'mafioso'],
    ['Carla', 'mafioso', false],
    ['Dário', 'medico'],
    ['Eva', 'detetive'],
    ['Fábio', 'cidadao', false],
    ['Gil', 'cidadao']
  ], { ultimoSalvo: 'Gil' });
  assert.deepEqual(L.alvos(p, 'mafia'), ['Dário', 'Eva', 'Gil']);
});

test('alvos: médico não pode salvar o último salvo, mas pode salvar-se', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'],
    ['Bruno', 'mafioso'],
    ['Carla', 'medico'],
    ['Dário', 'detetive'],
    ['Eva', 'cidadao'],
    ['Fábio', 'cidadao', false],
    ['Gil', 'cidadao']
  ], { ultimoSalvo: 'Eva' });
  assert.deepEqual(L.alvos(p, 'medico'), ['Ana', 'Bruno', 'Carla', 'Dário', 'Gil']);
  const semUltimo = Object.assign({}, p, { ultimoSalvo: null });
  assert.deepEqual(L.alvos(semUltimo, 'medico'), ['Ana', 'Bruno', 'Carla', 'Dário', 'Eva', 'Gil']);
});

test('alvos: detetive não pode investigar-se a si próprio', () => {
  const p = base6();
  assert.deepEqual(L.alvos(p, 'detetive'), ['Ana', 'Bruno', 'Carla', 'Eva', 'Fábio']);
});

test('alvos: votação só tem vivos', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'],
    ['Bruno', 'mafioso', false],
    ['Carla', 'medico'],
    ['Dário', 'detetive'],
    ['Eva', 'cidadao', false],
    ['Fábio', 'cidadao']
  ]);
  assert.deepEqual(L.alvos(p, 'votacao'), ['Ana', 'Carla', 'Dário', 'Fábio']);
});

test('alvos: papel morto não tem alvos; tipo desconhecido é recusado', () => {
  const semMedico = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico', false],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  assert.deepEqual(L.alvos(semMedico, 'medico'), []);
  const semDetetive = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico'],
    ['Dário', 'detetive', false], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  assert.deepEqual(L.alvos(semDetetive, 'detetive'), []);
  assert.throws(() => L.alvos(base6(), 'xpto'));
});

test('investigar: diz se é mafioso, vivo ou morto; nome desconhecido é recusado', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso', false], ['Carla', 'medico'],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  assert.equal(L.investigar(p, 'Ana'), true);
  assert.equal(L.investigar(p, 'Bruno'), true);
  assert.equal(L.investigar(p, 'Eva'), false);
  assert.throws(() => L.investigar(p, 'Zé'));
});

// --- fecharNoite ---

test('fecharNoite: vítima não salva sai e fica no histórico', () => {
  const q = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  assert.equal(q.fase, 'dia');
  assert.equal(q.numero, 1);
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Eva')).vivo, false);
  assert.deepEqual(plano(q.historico), [{
    tipo: 'noite', numero: 1, vitima: 'Eva', salvo: 'Carla', investigado: 'Ana', eraMafioso: true, morto: 'Eva'
  }]);
  assert.equal(q.ultimoSalvo, 'Carla');
});

test('fecharNoite: vítima salva não sai', () => {
  const q = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Eva', investigado: 'Eva' });
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Eva')).vivo, true);
  const h = plano(q.historico)[0];
  assert.equal(h.morto, null);
  assert.equal(h.eraMafioso, false);
  assert.equal(q.ultimoSalvo, 'Eva');
});

test('fecharNoite: médico atacado pode salvar-se', () => {
  const q = L.fecharNoite(base6(), { vitima: 'Carla', salvo: 'Carla', investigado: 'Ana' });
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Carla')).vivo, true);
  assert.equal(q.ultimoSalvo, 'Carla');
});

test('fecharNoite: médico atacado e não salvo sai, e o último salvo fica limpo', () => {
  const q = L.fecharNoite(base6(), { vitima: 'Carla', salvo: 'Eva', investigado: 'Ana' });
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Carla')).vivo, false);
  assert.equal(q.ultimoSalvo, null);
  assert.equal(plano(q.historico)[0].morto, 'Carla');
});

test('fecharNoite: médico atacado continua obrigado a escolher', () => {
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Carla', investigado: 'Ana' }));
});

test('fecharNoite: detetive atacado ainda investiga', () => {
  const q = L.fecharNoite(base6(), { vitima: 'Dário', salvo: 'Carla', investigado: 'Eva' });
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Dário')).vivo, false);
  const h = plano(q.historico)[0];
  assert.equal(h.investigado, 'Eva');
  assert.equal(h.eraMafioso, false);
  assert.equal(h.morto, 'Dário');
  const q2 = L.fecharNoite(base6(), { vitima: 'Dário', salvo: 'Carla', investigado: 'Bruno' });
  assert.equal(plano(q2.historico)[0].eraMafioso, true);
});

test('fecharNoite: detetive atacado continua obrigado a investigar', () => {
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Dário', salvo: 'Carla' }));
});

test('fecharNoite: papel morto recebe null; com nome é erro', () => {
  const semMedico = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico', false],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  const q = L.fecharNoite(semMedico, { vitima: 'Eva', salvo: null, investigado: 'Ana' });
  assert.equal(plano(q.historico)[0].salvo, null);
  assert.equal(plano(q.historico)[0].morto, 'Eva');
  assert.throws(() => L.fecharNoite(semMedico, { vitima: 'Eva', salvo: 'Eva', investigado: 'Ana' }));

  const semDetetive = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico'],
    ['Dário', 'detetive', false], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  const r = L.fecharNoite(semDetetive, { vitima: 'Eva', salvo: 'Carla', investigado: null });
  assert.equal(plano(r.historico)[0].investigado, null);
  assert.equal(plano(r.historico)[0].eraMafioso, null);
  assert.throws(() => L.fecharNoite(semDetetive, { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' }));
});

test('fecharNoite: erro se faltar escolha de papel vivo', () => {
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Eva', investigado: 'Ana' }));
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla' }));
});

test('fecharNoite: vítima inválida é recusada', () => {
  assert.throws(() => L.fecharNoite(base6(), { salvo: 'Carla', investigado: 'Ana' }));
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Ana', salvo: 'Carla', investigado: 'Ana' }));
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Zé', salvo: 'Carla', investigado: 'Ana' }));
  const morto = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico'],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao', false]
  ]);
  assert.throws(() => L.fecharNoite(morto, { vitima: 'Fábio', salvo: 'Carla', investigado: 'Ana' }));
});

test('fecharNoite: salvo e investigado inválidos são recusados', () => {
  // Não pode salvar a mesma pessoa que salvou na noite anterior.
  const com = base6({ ultimoSalvo: 'Eva' });
  assert.throws(() => L.fecharNoite(com, { vitima: 'Fábio', salvo: 'Eva', investigado: 'Ana' }));
  // Detetive não investiga a si próprio.
  assert.throws(() => L.fecharNoite(base6(), { vitima: 'Fábio', salvo: 'Carla', investigado: 'Dário' }));
  // Não se salva ninguém morto.
  const morto = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico'],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao', false]
  ]);
  assert.throws(() => L.fecharNoite(morto, { vitima: 'Eva', salvo: 'Fábio', investigado: 'Ana' }));
});

test('fecharNoite: fase errada e partida acabada são recusadas', () => {
  const dia = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  assert.throws(() => L.fecharNoite(dia, { vitima: 'Fábio', salvo: 'Carla', investigado: 'Ana' }));
  const acabada = partidaManual([
    ['Ana', 'mafioso', false], ['Bruno', 'mafioso', false], ['Carla', 'medico'],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao']
  ]);
  assert.throws(() => L.fecharNoite(acabada, { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' }), /já acabou/);
});

// --- fecharDia ---

test('fecharDia: quem sai morre, passa para a noite seguinte e fica no histórico', () => {
  const noite = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  const q = L.fecharDia(noite, 'Ana');
  assert.equal(q.fase, 'noite');
  assert.equal(q.numero, 2);
  assert.equal(plano(q.jogadores.find((j) => j.nome === 'Ana')).vivo, false);
  assert.deepEqual(plano(q.historico)[1], { tipo: 'dia', numero: 1, eliminado: 'Ana' });
  assert.equal(q.ultimoSalvo, 'Carla');
});

test('fecharDia: ninguém sai (empate)', () => {
  const noite = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Eva', investigado: 'Ana' });
  const antes = L.vivos(noite);
  const q = L.fecharDia(noite, null);
  assert.deepEqual(L.vivos(q), antes);
  assert.equal(q.numero, 2);
  assert.deepEqual(plano(q.historico)[1], { tipo: 'dia', numero: 1, eliminado: null });
});

test('fecharDia: médico que sai limpa o último salvo', () => {
  const noite = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Eva', investigado: 'Ana' });
  assert.equal(noite.ultimoSalvo, 'Eva');
  const q = L.fecharDia(noite, 'Carla');
  assert.equal(q.ultimoSalvo, null);
  assert.deepEqual(L.alvos(q, 'medico'), []);
});

test('ultimoSalvo: quem foi salvo não pode ser salvo na noite seguinte, mas volta a poder depois de outro salvamento', () => {
  const n1 = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Eva', investigado: 'Ana' });
  assert.equal(n1.ultimoSalvo, 'Eva');
  const d1 = L.fecharDia(n1, null);
  assert.throws(() => L.fecharNoite(d1, { vitima: 'Fábio', salvo: 'Eva', investigado: 'Ana' }));
  const n2 = L.fecharNoite(d1, { vitima: 'Fábio', salvo: 'Carla', investigado: 'Ana' });
  assert.equal(n2.ultimoSalvo, 'Carla');
  const d2 = L.fecharDia(n2, null);
  const n3 = L.fecharNoite(d2, { vitima: 'Eva', salvo: 'Eva', investigado: 'Ana' });
  assert.equal(n3.ultimoSalvo, 'Eva');
  assert.equal(n3.numero, 3);
});

test('fecharDia: quem sai tem de estar vivo; undefined e nomes desconhecidos são recusados', () => {
  const noite = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  assert.throws(() => L.fecharDia(noite, 'Eva'));
  assert.throws(() => L.fecharDia(noite, 'Zé'));
  assert.throws(() => L.fecharDia(noite));
});

test('fecharDia: fase errada e partida acabada são recusadas', () => {
  assert.throws(() => L.fecharDia(base6(), null));
  const dia = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  // Fase dia, mas o último mafioso já morreu: a partida acabou.
  const acabada = partidaManual([
    ['Ana', 'mafioso', false], ['Bruno', 'cidadao'], ['Carla', 'cidadao'], ['Dário', 'medico'], ['Eva', 'detetive'], ['Fábio', 'cidadao']
  ], { fase: 'dia' });
  assert.equal(L.estado(acabada).fim, true);
  assert.throws(() => L.fecharDia(acabada, null), /já acabou/);
  assert.equal(dia.fase, 'dia');
});

// --- estado e fim de jogo ---

test('estado: cidade ganha quando não há mafiosos vivos (depois do dia)', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'cidadao'], ['Carla', 'cidadao'],
    ['Dário', 'medico'], ['Eva', 'detetive'], ['Fábio', 'cidadao']
  ], { fase: 'dia' });
  assert.deepEqual(plano(L.estado(p)), { fim: false, vencedor: null });
  const q = L.fecharDia(p, 'Ana');
  assert.deepEqual(plano(L.estado(q)), { fim: true, vencedor: 'cidade' });
});

test('estado: máfia ganha quando os mafiosos vivos são tantos ou mais (depois da noite)', () => {
  // Ana e Bruno mafiosos; Carla médico, Dário detetive, Eva e Fábio cidadãos (Fábio já morreu).
  // A máfia mata Eva e ninguém a salva: sobram 2 mafiosos contra 2 outros.
  const p = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso'], ['Carla', 'medico'],
    ['Dário', 'detetive'], ['Eva', 'cidadao'], ['Fábio', 'cidadao', false]
  ]);
  assert.deepEqual(plano(L.estado(p)), { fim: false, vencedor: null });
  const q = L.fecharNoite(p, { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  assert.deepEqual(plano(L.estado(q)), { fim: true, vencedor: 'mafia' });
});

test('estado: máfia ganha depois do dia', () => {
  const p = partidaManual([
    ['Ana', 'mafioso'], ['Bruno', 'mafioso', false], ['Carla', 'cidadao'],
    ['Dário', 'cidadao'], ['Eva', 'medico', false], ['Fábio', 'detetive', false]
  ], { fase: 'dia' });
  assert.equal(L.estado(p).fim, false);
  const q = L.fecharDia(p, 'Carla');
  assert.deepEqual(plano(L.estado(q)), { fim: true, vencedor: 'mafia' });
});

test('estado: ninguém sai quando ainda não há fim', () => {
  const noite = L.fecharNoite(base6(), { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  const q = L.fecharDia(noite, null);
  assert.deepEqual(plano(L.estado(q)), { fim: false, vencedor: null });
});

// --- imutabilidade ---

test('imutabilidade: as funções não mudam a partida recebida', () => {
  const p = base6();
  const antes = plano(p);
  const noite = L.fecharNoite(p, { vitima: 'Eva', salvo: 'Carla', investigado: 'Ana' });
  assert.deepEqual(plano(p), antes);
  assert.notEqual(noite, p);
  assert.notEqual(noite.jogadores, p.jogadores);
  const antesNoite = plano(noite);
  const dia = L.fecharDia(noite, 'Ana');
  assert.deepEqual(plano(noite), antesNoite);
  assert.notEqual(dia, noite);
  assert.notEqual(dia.historico, noite.historico);
});

// --- partidas ao acaso ---

test('2000 partidas ao acaso acabam sempre com vencedor coerente', () => {
  const rng = semente(2026);
  const vencedores = { cidade: 0, mafia: 0 };
  for (let t = 0; t < 2000; t++) {
    const n = 6 + rng(10);
    const m = 1 + rng(L.maxMafiosos(n));
    let p = L.criarPartida({ jogadores: nomes(n), mafiosos: m, aleatorio: rng });
    let passos = 0;
    for (;;) {
      passos++;
      assert.ok(passos < 500, 'partida sem fim');
      const vitima = escolhe(L.alvos(p, 'mafia'), rng);
      const salvo = L.papelVivo(p, 'medico') ? escolhe(L.alvos(p, 'medico'), rng) : null;
      const investigado = L.papelVivo(p, 'detetive') ? escolhe(L.alvos(p, 'detetive'), rng) : null;
      p = L.fecharNoite(p, { vitima, salvo, investigado });
      if (L.estado(p).fim) break;
      const vivos = L.vivos(p);
      const k = rng(vivos.length + 1);
      p = L.fecharDia(p, k === vivos.length ? null : vivos[k]);
      if (L.estado(p).fim) break;
    }
    const fim = L.estado(p);
    assert.equal(fim.fim, true);
    const mafiososVivos = p.jogadores.filter((j) => j.vivo && j.papel === 'mafioso').length;
    const outrosVivos = p.jogadores.filter((j) => j.vivo && j.papel !== 'mafioso').length;
    if (mafiososVivos === 0) {
      assert.equal(fim.vencedor, 'cidade');
    } else {
      assert.equal(fim.vencedor, 'mafia');
      assert.ok(mafiososVivos >= outrosVivos, 'máfia ganhou com menos mafiosos do que outros');
    }
    vencedores[fim.vencedor]++;
  }
  assert.equal(vencedores.cidade + vencedores.mafia, 2000);
  assert.ok(vencedores.cidade > 0 && vencedores.mafia > 0, 'só um lado ganha: ' + JSON.stringify(vencedores));
});
