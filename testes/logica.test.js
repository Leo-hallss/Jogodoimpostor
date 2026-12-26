'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'impostor', 'index.html'), 'utf8');
const m = html.match(/<script id="logica">([\s\S]*?)<\/script>/);
assert.ok(m, 'script id="logica" em falta no jogos/impostor/index.html');

const contexto = { crypto: globalThis.crypto };
vm.createContext(contexto);
vm.runInContext(m[1], contexto, { filename: 'jogos/impostor/index.html#logica' });
const L = contexto.Logica;
assert.ok(L, 'Logica não foi exposta em globalThis');

// Gerador determinístico para testes: devolve inteiros em [0, max).
function prng(seed) {
  let s = seed >>> 0;
  return function (max) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * max);
  };
}

function jogadores(n) {
  return Array.from({ length: n }, (_, i) => 'J' + (i + 1));
}

test('numImpostores: 1 para 3 a 7 jogadores, 2 para 8 a 15', () => {
  assert.equal(L.numImpostores(3), 1);
  assert.equal(L.numImpostores(7), 1);
  assert.equal(L.numImpostores(8), 2);
  assert.equal(L.numImpostores(15), 2);
});

test('numImpostores recusa 2 e 16 jogadores', () => {
  const eRangeError = (e) => e && e.name === 'RangeError';
  assert.throws(() => L.numImpostores(2), eRangeError);
  assert.throws(() => L.numImpostores(16), eRangeError);
});

test('validarNomes aceita 3 nomes distintos e recusa menos de 3', () => {
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'Carla']).ok, true);
  assert.equal(L.validarNomes(['Ana', 'Bruno']).ok, false);
});

test('validarNomes recusa nomes vazios, repetidos sem distinguir maiúsculas, longos e mais de 15', () => {
  assert.equal(L.validarNomes(['Ana', '  ', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana', 'ana', 'Carla']).ok, false);
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'Carla', 'A'.repeat(21)]).ok, false);
  assert.equal(L.validarNomes(['Ana', 'Bruno', 'Carla', 'A'.repeat(20)]).ok, true);
  assert.equal(L.validarNomes(jogadores(16)).ok, false);
  assert.equal(L.validarNomes(jogadores(15)).ok, true);
});

test('validarNomes remove espaços à volta do nome', () => {
  const r = L.validarNomes([' Ana ', 'Bruno', 'Carla']);
  assert.equal(r.ok, true);
  assert.deepEqual([...r.nomes], ['Ana', 'Bruno', 'Carla']);
});

test('validarNome aponta o problema de um nome a acrescentar', () => {
  assert.equal(L.validarNome('', []), 'Escreve um nome.');
  assert.match(L.validarNome('ANA', ['Ana']), /já está/);
  assert.equal(L.validarNome('Eva', ['Ana']), null);
  assert.match(L.validarNome('X', jogadores(15)), /15/);
});

test('validarCategoria exige nome, pelo menos 3 pares e palavras diferentes', () => {
  const ok = { nome: 'Teste', pares: [{ a: 'Sol', b: 'Lua' }, { a: 'Mar', b: 'Rio' }, { a: 'Pão', b: 'Bolo' }] };
  assert.equal(L.validarCategoria(ok).ok, true);
  assert.equal(L.validarCategoria({ nome: '', pares: ok.pares }).ok, false);
  assert.equal(L.validarCategoria({ nome: 'X', pares: ok.pares.slice(0, 2) }).ok, false);
  assert.equal(L.validarCategoria({ nome: 'X', pares: [{ a: 'Sol', b: 'sol' }, ...ok.pares.slice(1)] }).ok, false);
  assert.equal(L.validarCategoria({ nome: 'X', pares: [{ a: '', b: 'Lua' }, ...ok.pares.slice(1)] }).ok, false);
});

test('validarCategoria recusa pares repetidos (também invertidos)', () => {
  const r = L.validarCategoria({
    nome: 'X',
    pares: [{ a: 'Sol', b: 'Lua' }, { a: 'Lua', b: 'Sol' }, { a: 'Mar', b: 'Rio' }]
  });
  assert.equal(r.ok, false);
});

test('validarCategoria devolve a categoria limpa (espaços removidos)', () => {
  const r = L.validarCategoria({ nome: '  Teste  ', pares: [{ a: ' Sol ', b: 'Lua ' }, { a: 'Mar', b: 'Rio' }, { a: 'Pão', b: 'Bolo' }] });
  assert.equal(r.ok, true);
  assert.equal(r.categoria.nome, 'Teste');
  assert.equal(r.categoria.pares[0].a, 'Sol');
  assert.equal(r.categoria.pares[0].b, 'Lua');
});

test('as 7 categorias incluídas têm 40 pares válidos, sem repetir pares nem palavras', () => {
  const cats = L.CATEGORIAS_INCLUIDAS;
  assert.equal(cats.length, 7);
  const ids = new Set(cats.map((c) => c.id));
  assert.equal(ids.size, 7, 'ids repetidos');
  const nomes = cats.map((c) => c.nome);
  assert.deepEqual([...nomes], ['Comida', 'Animais', 'Lugares', 'Profissões', 'Objetos', 'Desporto', 'Filmes e séries']);
  for (const c of cats) {
    assert.equal(c.pares.length, 40, c.nome + ' deve ter 40 pares');
    const v = L.validarCategoria({ nome: c.nome, pares: c.pares });
    assert.equal(v.ok, true, c.nome + ': ' + v.erros.join(' '));
    const pares = new Set();
    const palavras = new Set();
    for (const p of c.pares) {
      const chave = [p.a.toLowerCase(), p.b.toLowerCase()].sort().join('|');
      assert.equal(pares.has(chave), false, c.nome + ' repete o par ' + p.a + '/' + p.b);
      pares.add(chave);
      for (const w of [p.a, p.b]) {
        const k = w.toLowerCase();
        assert.equal(palavras.has(k), false, c.nome + ' repete a palavra ' + w);
        palavras.add(k);
      }
    }
  }
});

test('criarPool: "aleatoria" junta todas as categorias e uma categoria fica só com as suas', () => {
  assert.equal(L.criarPool(L.CATEGORIAS_INCLUIDAS, 'aleatoria').length, 280);
  assert.equal(L.criarPool(L.CATEGORIAS_INCLUIDAS, 'animais').length, 40);
  assert.throws(() => L.criarPool(L.CATEGORIAS_INCLUIDAS, 'nao-existe'));
});

test('sortearPartida: impostores certos e todos do grupo com a mesma palavra', () => {
  const pool = L.criarPool(L.CATEGORIAS_INCLUIDAS, 'aleatoria');
  for (let n = 3; n <= 15; n++) {
    const js = jogadores(n);
    for (let seed = 1; seed <= 25; seed++) {
      const p = L.sortearPartida({ jogadores: js, pool, usados: [], aleatorio: prng(seed * 101 + n) });
      assert.equal(p.impostores.length, L.numImpostores(n), 'nº de impostores para ' + n);
      assert.equal(new Set(p.impostores).size, p.impostores.length, 'impostores repetidos');
      p.impostores.forEach((i) => assert.ok(js.includes(i)));
      assert.notEqual(p.palavraGrupo, p.palavraImpostor);
      const par = pool.find((x) => x.chave === p.chavePar);
      assert.ok(par, 'par sorteado tem de existir no pool');
      assert.deepEqual(new Set([p.palavraGrupo, p.palavraImpostor]), new Set([par.a, par.b]));
      const palavraDe = (j) => (p.impostores.includes(j) ? p.palavraImpostor : p.palavraGrupo);
      const palavrasDoGrupo = new Set(js.filter((j) => !p.impostores.includes(j)).map(palavraDe));
      assert.deepEqual([...palavrasDoGrupo], [p.palavraGrupo]);
      assert.deepEqual([...p.ordemFala].sort(), js.slice().sort(), 'ordem de fala é uma permutação');
    }
  }
});

test('sortearPartida varia: impostores, qual palavra é do grupo e ordem de fala mudam', () => {
  const pool = L.criarPool(L.CATEGORIAS_INCLUIDAS, 'aleatoria');
  const js = jogadores(7);
  const impostoresVistos = new Set();
  let grupoEhA = 0;
  let grupoEhB = 0;
  const ordens = new Set();
  for (let seed = 1; seed <= 200; seed++) {
    const p = L.sortearPartida({ jogadores: js, pool, usados: [], aleatorio: prng(seed) });
    impostoresVistos.add(p.impostores[0]);
    const par = pool.find((x) => x.chave === p.chavePar);
    if (p.palavraGrupo === par.a) grupoEhA++; else grupoEhB++;
    ordens.add(p.ordemFala.join(','));
  }
  assert.equal(impostoresVistos.size, 7, 'todos devem poder ser impostor');
  assert.ok(grupoEhA > 0 && grupoEhB > 0, 'as duas palavras do par devem poder ser a do grupo');
  assert.ok(ordens.size > 1, 'a ordem de fala deve variar');
});

test('não repete o mesmo par enquanto houver pares por usar, depois recomeça', () => {
  const cat = L.CATEGORIAS_INCLUIDAS[0];
  const pool = L.criarPool([cat], cat.id);
  let usados = [];
  const vistos = [];
  for (let i = 0; i < 40; i++) {
    const p = L.sortearPartida({ jogadores: ['A', 'B', 'C'], pool, usados, aleatorio: prng(i + 1) });
    usados = p.usados;
    vistos.push(p.chavePar);
  }
  assert.equal(new Set(vistos).size, 40, 'os 40 pares devem sair sem repetir');
  const p41 = L.sortearPartida({ jogadores: ['A', 'B', 'C'], pool, usados, aleatorio: prng(99) });
  assert.equal(p41.usados.length, 1, 'ao esgotar, o ciclo recomeça');
});

test('sortearPartida recusa menos de 3 ou mais de 15 jogadores', () => {
  const pool = L.criarPool(L.CATEGORIAS_INCLUIDAS, 'aleatoria');
  assert.throws(() => L.sortearPartida({ jogadores: ['A', 'B'], pool, usados: [] }));
  assert.throws(() => L.sortearPartida({ jogadores: jogadores(16), pool, usados: [] }));
});

test('aleatorioCripto devolve inteiros no intervalo e baralhar mantém os elementos', () => {
  for (let i = 0; i < 2000; i++) {
    const x = L.aleatorioCripto(7);
    assert.ok(Number.isInteger(x) && x >= 0 && x < 7);
  }
  const lista = jogadores(15);
  const b = L.baralhar(lista);
  assert.deepEqual([...b].sort(), lista.slice().sort());
});

test('apurar: 1 impostor apanhado dá vitória ao grupo', () => {
  const j = ['Ana', 'Bruno', 'Carla'];
  const votos1 = { Ana: ['Carla'], Bruno: ['Carla'], Carla: ['Ana'] };
  const r = L.apurar({ jogadores: j, impostores: ['Carla'], votos1 });
  assert.equal(r.estado, 'final');
  assert.deepEqual([...r.acusados], ['Carla']);
  assert.equal(r.ganhador, 'grupo');
});

test('apurar: 1 impostor que escapa dá vitória aos impostores', () => {
  const j = ['Ana', 'Bruno', 'Carla'];
  const votos1 = { Ana: ['Carla'], Bruno: ['Carla'], Carla: ['Ana'] };
  const r = L.apurar({ jogadores: j, impostores: ['Bruno'], votos1 });
  assert.equal(r.estado, 'final');
  assert.equal(r.ganhador, 'impostores');
});

test('apurar: 2 impostores, os mais votados por total de votos', () => {
  const j = jogadores(8);
  const [p1, p2, p3, p4, p5, p6, p7, p8] = j;
  const votos1 = {
    [p1]: [p2, p3],
    [p2]: [p1, p3],
    [p3]: [p1, p2],
    [p4]: [p1, p2],
    [p5]: [p1, p2],
    [p6]: [p1, p2],
    [p7]: [p1, p2],
    [p8]: [p1, p2]
  };
  const r = L.apurar({ jogadores: j, impostores: [p1, p2], votos1 });
  assert.equal(r.estado, 'final');
  assert.deepEqual([...r.acusados].sort(), [p1, p2].sort());
  assert.equal(r.ganhador, 'grupo');
  assert.equal(r.contagem1[p1], 7);
  assert.equal(r.contagem1[p2], 7);
});

test('apurar: 2 impostores, um acusado inocente dá vitória aos impostores', () => {
  const j = jogadores(8);
  const [p1, p2, p3, p4, p5, p6, p7, p8] = j;
  const votos1 = {
    [p1]: [p3, p4],
    [p2]: [p3, p4],
    [p3]: [p1, p2],
    [p4]: [p1, p2],
    [p5]: [p1, p2],
    [p6]: [p1, p2],
    [p7]: [p1, p2],
    [p8]: [p1, p2]
  };
  // Acusados são p1 e p2 (6 votos cada); os impostores são p7 e p8, logo o grupo perde.
  const r = L.apurar({ jogadores: j, impostores: [p7, p8], votos1 });
  assert.equal(r.ganhador, 'impostores');
});

test('apurar: empate na fronteira pede segunda volta com as vagas em falta', () => {
  const j = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva'];
  const votos1 = {
    Ana: ['Carla', 'Bruno'],
    Bruno: ['Carla', 'Ana'],
    Carla: ['Ana', 'Bruno'],
    Duarte: ['Carla', 'Eva'],
    Eva: ['Carla', 'Duarte']
  };
  const r = L.apurar({ jogadores: j, impostores: ['Carla', 'Ana'], votos1 });
  assert.equal(r.estado, 'segundaVolta');
  assert.deepEqual([...r.acusadosCertos], ['Carla']);
  assert.deepEqual([...r.empatados].sort(), ['Ana', 'Bruno']);
  assert.equal(r.faltam, 1);
});

test('apurar: segunda volta resolve o empate', () => {
  const j = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva'];
  const votos1 = {
    Ana: ['Carla', 'Bruno'],
    Bruno: ['Carla', 'Ana'],
    Carla: ['Ana', 'Bruno'],
    Duarte: ['Carla', 'Eva'],
    Eva: ['Carla', 'Duarte']
  };
  const votos2 = { Ana: ['Bruno'], Bruno: ['Ana'], Carla: ['Ana'], Duarte: ['Ana'], Eva: ['Bruno'] };
  const r = L.apurar({ jogadores: j, impostores: ['Carla', 'Ana'], votos1, votos2 });
  assert.equal(r.estado, 'final');
  assert.deepEqual([...r.acusados].sort(), ['Ana', 'Carla']);
  assert.equal(r.ganhador, 'grupo');
  assert.equal(r.contagem2.Ana, 3);
});

test('apurar: segunda volta que volta a empatar dá vitória aos impostores', () => {
  const j = ['Ana', 'Bruno', 'Carla'];
  const votos1 = { Ana: ['Bruno'], Bruno: ['Carla'], Carla: ['Ana'] };
  const votos2 = { Ana: ['Bruno'], Bruno: ['Carla'], Carla: ['Ana'] };
  const r = L.apurar({ jogadores: j, impostores: ['Ana'], votos1, votos2 });
  assert.equal(r.estado, 'final');
  assert.equal(r.acusados, null);
  assert.equal(r.ganhador, 'impostores');
  assert.equal(r.motivo, 'empate-segunda-volta');
});

test('apurar: segunda volta com um só impostor apanhado dá vitória ao grupo', () => {
  const j = ['Ana', 'Bruno', 'Carla'];
  const votos1 = { Ana: ['Bruno'], Bruno: ['Carla'], Carla: ['Ana'] };
  const votos2 = { Ana: ['Bruno'], Bruno: ['Ana'], Carla: ['Ana'] };
  const r = L.apurar({ jogadores: j, impostores: ['Ana'], votos1, votos2 });
  assert.equal(r.ganhador, 'grupo');
  assert.deepEqual([...r.acusados], ['Ana']);
  const r2 = L.apurar({ jogadores: j, impostores: ['Bruno'], votos1, votos2 });
  assert.equal(r2.ganhador, 'impostores');
});

test('apurar recusa votos em si próprio, escolhas em falta e repetidas', () => {
  const j = ['Ana', 'Bruno', 'Carla'];
  assert.throws(() => L.apurar({ jogadores: j, impostores: ['Carla'], votos1: { Ana: ['Ana'], Bruno: ['Carla'], Carla: ['Ana'] } }), /si próprio/);
  assert.throws(() => L.apurar({ jogadores: j, impostores: ['Carla'], votos1: { Ana: [], Bruno: ['Carla'], Carla: ['Ana'] } }));
  assert.throws(() => L.apurar({ jogadores: j, impostores: ['Carla'], votos1: { Ana: ['Carla'], Bruno: ['Carla'] } }), /ainda não votou/);
  assert.throws(() => L.apurar({ jogadores: ['Ana', 'Bruno', 'Carla', 'Duarte'], impostores: ['Carla', 'Ana'], votos1: { Ana: ['Carla', 'Carla'], Bruno: ['Carla', 'Ana'], Carla: ['Ana', 'Bruno'], Duarte: ['Carla', 'Ana'] } }), /repetiu/);
});

test('validarVotos2: quem empata não vota em si próprio na segunda volta', () => {
  const erros = L.validarVotos2(['Ana', 'Bruno', 'Carla'], ['Ana', 'Bruno'], 1, { Ana: ['Ana'], Bruno: ['Ana'], Carla: ['Bruno'] });
  assert.ok(erros.length > 0);
  const ok = L.validarVotos2(['Ana', 'Bruno', 'Carla'], ['Ana', 'Bruno'], 1, { Ana: ['Bruno'], Bruno: ['Ana'], Carla: ['Bruno'] });
  assert.equal(ok.length, 0);
});

test('selecionarTopo: sem empate na fronteira devolve os N primeiros', () => {
  const c = Object.create(null);
  Object.assign(c, { A: 3, B: 2, C: 1 });
  const r = L.selecionarTopo(['A', 'B', 'C'], c, 2);
  assert.equal(r.empate, false);
  assert.deepEqual([...r.escolhidos], ['A', 'B']);
});
