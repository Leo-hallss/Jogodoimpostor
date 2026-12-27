'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'quem-sou-eu', 'logica.js'), 'utf8');
const contexto = { crypto: globalThis.crypto };
vm.createContext(contexto);
vm.runInContext(codigo, contexto, { filename: 'jogos/quem-sou-eu/logica.js' });
const L = contexto.LogicaQuemSou;
assert.ok(L, 'LogicaQuemSou não foi exposta em globalThis');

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

// Partida com ordem fixa (fixo(0)) e a regra de cada jogada dada.
function partidaCom(jogadores, rondas = 1) {
  return L.criarPartida({ jogadores, rondas, aleatorio: fixo(0) });
}

// Fecha uma vez com n certos (n = null: vez sem jogadas).
function fecharComCertos(partida, n) {
  let vez = L.novaVez();
  for (let i = 0; i < (n || 0); i++) vez = L.jogar(vez, 'P' + i, 'certo');
  return L.fecharVez(partida, vez);
}

// Avança todas as vezes sem pontos.
function acabarSemPontos(partida) {
  let p = partida;
  while (!L.estado(p).fim) p = L.fecharVez(p, L.novaVez());
  return p;
}

// --- constantes ---

test('constantes do contrato', () => {
  assert.equal(L.MIN_JOGADORES, 2);
  assert.equal(L.MAX_JOGADORES, 20);
  assert.equal(L.MAX_NOME, 20);
  assert.deepEqual(plano(L.RONDAS), [1, 2, 3]);
  assert.equal(L.SEGUNDOS, 60);
});

// --- nomes ---

test('nomes: 2 e 20 jogadores são válidos', () => {
  assert.equal(L.validarNomes(nomes(2)).ok, true);
  assert.equal(L.validarNomes(nomes(20)).ok, true);
});

test('nomes: 1 jogador e 21 jogadores são recusados', () => {
  assert.equal(L.validarNomes(nomes(1)).ok, false);
  assert.equal(L.validarNomes(nomes(21)).ok, false);
});

test('nomes: vazios e só com espaços são recusados', () => {
  const r = L.validarNomes(['Ana', '', '   ']);
  assert.equal(r.ok, false);
  assert.ok(r.erros.some((e) => e.includes('vazio')));
});

test('nomes: repetidos (também sem distinguir maiúsculas) são recusados', () => {
  const r = L.validarNomes(['Ana', 'Bruno', 'ana ']);
  assert.equal(r.ok, false);
  assert.ok(r.erros.some((e) => e.includes('repetido')));
});

test('nomes: 20 caracteres é o máximo; 21 é recusado', () => {
  assert.equal(L.validarNomes(['A'.repeat(20), 'B']).ok, true);
  assert.equal(L.validarNomes(['A'.repeat(21), 'B']).ok, false);
});

test('nomes: espaços a mais são normalizados', () => {
  const r = L.validarNomes(['  Ana   Maria ', 'Bruno']);
  assert.equal(r.ok, true);
  assert.deepEqual(plano(r.nomes), ['Ana Maria', 'Bruno']);
});

test('nomes: lista que não é array é recusada', () => {
  assert.equal(L.validarNomes(null).ok, false);
});

// --- partida e ordem ---

test('ordem é uma permutação dos nomes', () => {
  const lista = nomes(7);
  for (let seed = 1; seed <= 20; seed++) {
    const p = L.criarPartida({ jogadores: lista, rondas: 1, aleatorio: semente(seed) });
    assert.deepEqual([...p.ordem].sort(), [...lista].sort());
  }
});

test('ordem é sorteada: com sementes diferentes sai ordem diferente', () => {
  const a = L.criarPartida({ jogadores: nomes(6), rondas: 1, aleatorio: semente(1) });
  const b = L.criarPartida({ jogadores: nomes(6), rondas: 1, aleatorio: semente(99) });
  assert.notDeepEqual(plano(a.ordem), plano(b.ordem));
});

test('criarPartida sem gerador usa crypto e devolve permutação', () => {
  const p = L.criarPartida({ jogadores: nomes(4), rondas: 2 });
  assert.deepEqual([...p.ordem].sort(), nomes(4).sort());
  assert.equal(p.vez, 0);
  assert.deepEqual(plano(p.historico), []);
});

test('criarPartida recusa rondas fora de 1, 2, 3 e nomes inválidos', () => {
  assert.throws(() => L.criarPartida({ jogadores: nomes(3), rondas: 0, aleatorio: fixo(0) }));
  assert.throws(() => L.criarPartida({ jogadores: nomes(3), rondas: 4, aleatorio: fixo(0) }));
  assert.throws(() => L.criarPartida({ jogadores: nomes(1), rondas: 1, aleatorio: fixo(0) }));
});

test('cada um joga uma vez por ronda, sempre pela mesma ordem', () => {
  const p0 = partidaCom(nomes(4), 3);
  let p = p0;
  for (let ronda = 1; ronda <= 3; ronda++) {
    const visto = [];
    for (let i = 0; i < 4; i++) {
      const v = L.vezAtual(p);
      assert.equal(v.ronda, ronda);
      visto.push(v.jogador);
      p = fecharComCertos(p, 0);
    }
    assert.deepEqual([...visto].sort(), nomes(4).sort());
    assert.deepEqual(visto, plano(p0.ordem));
  }
});

test('vezAtual dá numero de 1 a total', () => {
  let p = partidaCom(nomes(3), 2);
  for (let i = 1; i <= 6; i++) {
    const v = L.vezAtual(p);
    assert.equal(v.numero, i);
    assert.equal(v.total, 6);
    p = fecharComCertos(p, 0);
  }
});

test('vezAtual falha depois de a partida acabar', () => {
  const p = acabarSemPontos(partidaCom(nomes(2), 1));
  assert.throws(() => L.vezAtual(p));
});

// --- fim, empates e lugares ---

test('fim com 1, 2 e 3 rondas (3 jogadores)', () => {
  for (const rondas of [1, 2, 3]) {
    const total = rondas * 3;
    let p = partidaCom(nomes(3), rondas);
    for (let i = 0; i < total - 1; i++) p = fecharComCertos(p, 0);
    assert.equal(L.estado(p).fim, false, 'antes da última vez não acaba (rondas ' + rondas + ')');
    p = fecharComCertos(p, 0);
    assert.equal(L.estado(p).fim, true, 'acaba na última vez (rondas ' + rondas + ')');
  }
});

test('vencedor único com mais pontos', () => {
  let p = partidaCom(['Ana', 'Bruno'], 1);
  const primeiro = p.ordem[0];
  const segundo = p.ordem[1];
  p = fecharComCertos(p, 2);
  p = fecharComCertos(p, 0);
  assert.deepEqual(plano(L.estado(p)), { fim: true, vencedores: [primeiro] });
  assert.notEqual(primeiro, segundo);
});

test('empate com vários vencedores', () => {
  let p = partidaCom(['Ana', 'Bruno', 'Carla'], 1);
  p = fecharComCertos(p, 1);
  p = fecharComCertos(p, 1);
  p = fecharComCertos(p, 0);
  const e = L.estado(p);
  assert.equal(e.fim, true);
  assert.equal(e.vencedores.length, 2);
  assert.ok(!e.vencedores.includes(p.ordem[2]));
});

test('empate a 0 pontos: todos são vencedores', () => {
  const p = acabarSemPontos(partidaCom(nomes(4), 1));
  const e = L.estado(p);
  assert.equal(e.fim, true);
  assert.deepEqual([...e.vencedores].sort(), nomes(4).sort());
});

test('a meio da partida não há vencedores', () => {
  const p = fecharComCertos(partidaCom(nomes(3), 1), 5);
  assert.deepEqual(plano(L.estado(p)), { fim: false, vencedores: [] });
});

test('classificação com lugares 1, 1, 3', () => {
  let p = partidaCom(['Ana', 'Bruno', 'Carla'], 1);
  // Vez 1: 3 pontos; vez 2: 3 pontos; vez 3: 1 ponto.
  p = fecharComCertos(p, 3);
  p = fecharComCertos(p, 3);
  p = fecharComCertos(p, 1);
  const c = L.classificacao(p);
  assert.deepEqual(plano(c.map((l) => l.lugar)), [1, 1, 3]);
  assert.deepEqual(plano(c.map((l) => l.pontos)), [3, 3, 1]);
  assert.deepEqual([...c.map((l) => l.nome)].sort(), ['Ana', 'Bruno', 'Carla']);
});

test('classificação: quem passa tudo fica com 0', () => {
  let p = partidaCom(['Ana', 'Bruno'], 1);
  p = fecharComCertos(p, 2);
  p = fecharComCertos(p, 0);
  const c = L.classificacao(p);
  assert.equal(c[0].pontos, 2);
  assert.equal(c[1].pontos, 0);
  assert.equal(c[1].lugar, 2);
});

// --- jogadas, correção e imutabilidade ---

test('jogar acrescenta a jogada; certo vale +1, passar vale 0', () => {
  let v = L.novaVez();
  v = L.jogar(v, 'Gato', 'certo');
  v = L.jogar(v, 'Cão', 'passar');
  v = L.jogar(v, 'Rato', 'certo');
  assert.deepEqual(plano(v.jogadas), [
    { p: 'Gato', resultado: 'certo' },
    { p: 'Cão', resultado: 'passar' },
    { p: 'Rato', resultado: 'certo' }
  ]);
  assert.equal(L.pontosDaVez(v), 2);
});

test('jogar recusa resultados que não são certo nem passar, e palavras vazias', () => {
  const v = L.novaVez();
  assert.throws(() => L.jogar(v, 'Gato', 'erro'));
  assert.throws(() => L.jogar(v, '   ', 'certo'));
});

test('corrigir muda o resultado de uma jogada já feita', () => {
  let v = L.novaVez();
  v = L.jogar(v, 'Gato', 'certo');
  v = L.jogar(v, 'Cão', 'passar');
  const corrigida = L.corrigir(v, 1, 'certo');
  assert.equal(L.pontosDaVez(v), 1);
  assert.equal(L.pontosDaVez(corrigida), 2);
  assert.equal(corrigida.jogadas[1].resultado, 'certo');
});

test('corrigir recusa índice inexistente e resultado inválido', () => {
  const v = L.jogar(L.novaVez(), 'Gato', 'certo');
  assert.throws(() => L.corrigir(v, 1, 'certo'));
  assert.throws(() => L.corrigir(v, -1, 'certo'));
  assert.throws(() => L.corrigir(v, 0, 'erro'));
});

test('imutabilidade: jogar, corrigir e fecharVez não mudam o que recebem', () => {
  const v0 = L.jogar(L.novaVez(), 'Gato', 'passar');
  const v0Antes = plano(v0);
  L.jogar(v0, 'Cão', 'certo');
  L.corrigir(v0, 0, 'certo');
  assert.deepEqual(plano(v0), v0Antes);

  const p0 = partidaCom(nomes(3), 1);
  const p0Antes = plano(p0);
  const p1 = L.fecharVez(p0, v0);
  assert.deepEqual(plano(p0), p0Antes);
  assert.notEqual(p1, p0);
  assert.equal(p1.vez, 1);
  assert.equal(p0.vez, 0);
});

test('imutabilidade: a partida nova não partilha o histórico com a antiga', () => {
  const p1 = fecharComCertos(partidaCom(nomes(3), 1), 2);
  const p2 = fecharComCertos(p1, 1);
  assert.equal(p1.historico.length, 1);
  assert.equal(p2.historico.length, 2);
  assert.equal(p1.historico[0].pontos, 2);
});

// --- baralho ---

test('baralho: tira todas sem repetir até esgotar', () => {
  const palavras = ['a', 'b', 'c', 'd', 'e', 'f'];
  const b = L.baralho({ palavras, aleatorio: semente(7) });
  const tiradas = [];
  for (let i = 0; i < palavras.length; i++) tiradas.push(b.tirar());
  assert.deepEqual([...tiradas].sort(), [...palavras].sort());
});

test('baralho: ao esgotar baralha de novo e não repete a última logo a seguir', () => {
  const palavras = ['a', 'b', 'c'];
  for (let seed = 1; seed <= 40; seed++) {
    const b = L.baralho({ palavras, aleatorio: semente(seed) });
    let ultima = null;
    for (let i = 0; i < palavras.length; i++) ultima = b.tirar();
    const primeiraNova = b.tirar();
    assert.notEqual(primeiraNova, ultima, 'semente ' + seed);
  }
});

test('baralho: com 2 palavras, a seguir à última sai sempre a outra', () => {
  const b = L.baralho({ palavras: ['a', 'b'], usadas: ['b'], aleatorio: fixo(0) });
  assert.equal(b.tirar(), 'a');
  assert.equal(b.tirar(), 'b');
});

test('baralho: palavras usadas do tema não saem até esgotar', () => {
  const b = L.baralho({ palavras: ['a', 'b', 'c'], usadas: ['a'], aleatorio: semente(3) });
  const primeiras = [b.tirar(), b.tirar()];
  assert.ok(!primeiras.includes('a'));
  assert.notEqual(primeiras[0], primeiras[1]);
});

test('baralho: preserva em usadas() as palavras de outros temas, também ao mudar de ciclo', () => {
  const b = L.baralho({ palavras: ['a', 'b', 'c'], usadas: ['x', 'y'], aleatorio: semente(5) });
  assert.deepEqual([...b.usadas()].sort(), ['x', 'y']);
  b.tirar();
  b.tirar();
  assert.equal(b.usadas().length, 4);
  b.tirar();
  assert.deepEqual([...b.usadas()].filter((p) => p === 'x' || p === 'y').sort(), ['x', 'y']);
  // Esgotado o tema: só fica a palavra nova deste tema, além de x e y.
  const nova = b.tirar();
  const aposMudar = b.usadas();
  assert.ok(aposMudar.includes('x') && aposMudar.includes('y') && aposMudar.includes(nova));
  assert.equal(aposMudar.filter((p) => ['a', 'b', 'c'].includes(p)).length, 1);
});

test('baralho: usadas() devolve cópia e o array recebido não muda', () => {
  const entrada = ['x'];
  const b = L.baralho({ palavras: ['a', 'b'], usadas: entrada, aleatorio: fixo(0) });
  b.tirar();
  b.usadas().push('lixo');
  assert.deepEqual(entrada, ['x']);
  assert.ok(!b.usadas().includes('lixo'));
});

test('baralho: recusa lista de palavras vazia ou usadas que não são array', () => {
  assert.throws(() => L.baralho({ palavras: [], aleatorio: fixo(0) }));
  assert.throws(() => L.baralho({ palavras: ['a'], usadas: 'x', aleatorio: fixo(0) }));
});

// --- normalZ ---

test('normalZ: valores de referência', () => {
  const perto = (x, y) => assert.ok(Math.abs(x - y) < 1e-9, x + ' != ' + y);
  perto(L.normalZ(90, 0), 0);
  perto(L.normalZ(0, 0), 1);
  perto(L.normalZ(180, 0), -1);
  perto(L.normalZ(0, 90), 0);
  perto(L.normalZ(0, -90), 0);
});

test('normalZ: valores não finitos dão NaN', () => {
  assert.ok(Number.isNaN(L.normalZ(null, 0)));
  assert.ok(Number.isNaN(L.normalZ(0, NaN)));
  assert.ok(Number.isNaN(L.normalZ(undefined, 0)));
});

// --- detetor de inclinação ---

// Ângulos (beta, gamma) de um vetor "ecrã" u=(ux,uy,uz), com ux=-cosβ·sinγ, uy=sinβ, uz=cosβ·cosγ, γ em [-90,90].
function angulosDe(ux, uy, uz) {
  const s = uz < 0 ? -1 : 1;
  let beta = (Math.asin(uy) * 180) / Math.PI;
  if (s < 0) beta = 180 - beta;
  if (beta > 180) beta -= 360;
  if (beta < -180) beta += 360;
  const gamma = (Math.atan2(-ux * s, uz * s) * 180) / Math.PI;
  return { beta, gamma };
}

// Trajeto de uma posição horizontal h (unitária, no plano xy) para baixo (sinal -1) ou para cima (sinal +1).
function trajeto(h, sinal) {
  return (th) => [h[0] * Math.cos(th), h[1] * Math.cos(th), sinal * Math.sin(th)];
}

// Quadros de um movimento de "de" a "ate" graus em "passos", seguido de "pausaMs" na posição final.
function quadros(t0, fn, de, ate, passos, pausaMs) {
  const out = [];
  let t = t0;
  for (let i = 0; i <= passos; i++) {
    const th = ((de + ((ate - de) * i) / passos) * Math.PI) / 180;
    out.push({ t, u: fn(th) });
    t += 20;
  }
  const ultimo = out[out.length - 1].u;
  for (let k = 0; k < pausaMs / 20; k++) {
    out.push({ t, u: ultimo });
    t += 20;
  }
  return out;
}

// Alimenta o detetor com os quadros e devolve só os eventos (null fora).
function alimentar(det, lista) {
  const eventos = [];
  for (const q of lista) {
    const a = angulosDe(q.u[0], q.u[1], q.u[2]);
    const r = det.ler(a.beta, a.gamma, q.t);
    if (r !== null) eventos.push(r);
  }
  return eventos;
}

test('angulosDe reproduz o vetor pelas fórmulas do contrato', () => {
  const pontos = [
    [0, 1, 0], [0, 0, -1], [-1, 0, 0], [1, 0, 0], [-0.5, 0.5, Math.SQRT1_2], [0.3, -0.6, -0.7416198487]
  ];
  for (const [ux, uy, uz] of pontos) {
    const { beta, gamma } = angulosDe(ux, uy, uz);
    const b = (beta * Math.PI) / 180;
    const g = (gamma * Math.PI) / 180;
    assert.ok(Math.abs(-Math.cos(b) * Math.sin(g) - ux) < 1e-9);
    assert.ok(Math.abs(Math.sin(b) - uy) < 1e-9);
    assert.ok(Math.abs(Math.cos(b) * Math.cos(g) - uz) < 1e-9);
    assert.ok(gamma >= -90 - 1e-9 && gamma <= 90 + 1e-9);
  }
});

const POSICOES = [
  ['ao alto', [0, 1, 0]],
  ['deitado com gamma perto de 90', [-1, 0, 0]],
  ['deitado com gamma perto de -90', [1, 0, 0]]
];

for (const [nome, h] of POSICOES) {
  test(`detetor (${nome}): baixar dá certo e levantar dá passar`, () => {
    const det = L.criarDetetor();
    const eventos = alimentar(det, [
      ...quadros(0, trajeto(h, -1), 0, 0, 1, 200),
      ...quadros(3000, trajeto(h, -1), 0, 90, 18, 300),
      ...quadros(6000, trajeto(h, -1), 90, 0, 18, 200),
      ...quadros(9000, trajeto(h, 1), 0, 90, 18, 300)
    ]);
    assert.deepEqual(eventos, ['pronto', 'certo', 'pronto', 'passar']);
  });
}

test('detetor: a passagem em gamma ±90 salta de sinal e beta salta 180', () => {
  const frames = quadros(0, trajeto([-1, 0, 0], -1), 0, 90, 18, 0);
  const angs = frames.map((q) => angulosDe(q.u[0], q.u[1], q.u[2]));
  let passou = false;
  for (let i = 0; i + 1 < angs.length; i++) {
    const saltaSinal = Math.sign(angs[i].gamma) !== Math.sign(angs[i + 1].gamma);
    const saltaBeta = Math.abs(angs[i + 1].beta - angs[i].beta) > 170;
    if (saltaSinal && saltaBeta) passou = true;
  }
  assert.ok(passou, 'a passagem não atravessou o salto de gamma/beta');
});

test('detetor: dispara uma só vez se ficar inclinado', () => {
  const det = L.criarDetetor();
  const eventos = alimentar(det, [
    ...quadros(0, trajeto([0, 1, 0], -1), 0, 0, 1, 200),
    ...quadros(3000, trajeto([0, 1, 0], -1), 0, 90, 18, 1500)
  ]);
  assert.deepEqual(eventos, ['pronto', 'certo']);
});

test('detetor: sem voltar à vertical não dispara de novo', () => {
  const det = L.criarDetetor();
  const eventos = alimentar(det, [
    { t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] },
    { t: 200, u: [0, 0, -1] }, { t: 400, u: [0, 0, -1] },
    { t: 600, u: [0, 0, 1] }, { t: 900, u: [0, 0, 1] }
  ]);
  assert.deepEqual(eventos, ['pronto', 'certo']);
  assert.equal(det.armado(), false);
});

test('detetor: pico de ruído com menos de 100 ms não dispara', () => {
  const det = L.criarDetetor();
  const eventos = alimentar(det, [
    { t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] },
    { t: 1000, u: [0, 0, -1] }, { t: 1040, u: [0, 0, -1] }, { t: 1080, u: [0, 0, -1] },
    { t: 1099, u: [0, 1, 0] }, { t: 1300, u: [0, 1, 0] }
  ]);
  assert.deepEqual(eventos, ['pronto']);
});

test('detetor: exatamente 100 ms inclinado já dispara', () => {
  const det = L.criarDetetor();
  alimentar(det, [{ t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] }]);
  assert.deepEqual(alimentar(det, [{ t: 1000, u: [0, 0, -1] }, { t: 1099, u: [0, 0, -1] }]), []);
  assert.deepEqual(alimentar(det, [{ t: 1100, u: [0, 0, -1] }]), ['certo']);
});

test('detetor: começar já inclinado não dispara', () => {
  const det = L.criarDetetor();
  const eventos = alimentar(det, [
    { t: 0, u: [0, 0, -1] }, { t: 1000, u: [0, 0, -1] }, { t: 2000, u: [0, 0, -1] },
    { t: 2100, u: [0, 1, 0] }, { t: 2300, u: [0, 1, 0] },
    { t: 2400, u: [0, 0, -1] }, { t: 2600, u: [0, 0, -1] }
  ]);
  assert.deepEqual(eventos, ['pronto', 'certo']);
});

test('detetor: começa desarmado e armado() acompanha o estado', () => {
  const det = L.criarDetetor();
  assert.equal(det.armado(), false);
  alimentar(det, [{ t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] }]);
  assert.equal(det.armado(), true);
  alimentar(det, [{ t: 200, u: [0, 0, -1] }, { t: 300, u: [0, 0, -1] }]);
  assert.equal(det.armado(), false);
});

test('detetor: null e NaN são ignorados sem mudar o estado', () => {
  const det = L.criarDetetor();
  alimentar(det, [{ t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] }]);
  assert.equal(det.ler(null, 0, 0), null);
  assert.equal(det.ler(0, NaN, 10), null);
  assert.equal(det.ler(undefined, undefined, 20), null);
  // Um null no meio da inclinação não corta o tempo contado.
  const a = angulosDe(0, 0, -1);
  assert.equal(det.ler(a.beta, a.gamma, 1000), null);
  assert.equal(det.ler(null, 0, 1050), null);
  assert.equal(det.ler(a.beta, a.gamma, 1100), 'certo');
});

test('detetor: vertical() diz se a última leitura válida estava de pé', () => {
  const det = L.criarDetetor();
  det.ler(90, 0, 0);
  assert.equal(det.vertical(), true);
  det.ler(90, 0, 10);
  assert.equal(det.vertical(), true);
  const a = angulosDe(0, 0, -1);
  det.ler(a.beta, a.gamma, 20);
  assert.equal(det.vertical(), false);
});

test('detetor: reiniciar() volta a começar desarmado', () => {
  const det = L.criarDetetor();
  alimentar(det, [{ t: 0, u: [0, 1, 0] }, { t: 100, u: [0, 1, 0] }]);
  assert.equal(det.armado(), true);
  det.reiniciar();
  assert.equal(det.armado(), false);
});

// --- rotação do texto ---

// Beta e gamma de uma direção horizontal com ângulo "a" (graus) em gamma=90.
function dirDe(a) {
  const r = (a * Math.PI) / 180;
  return { beta: (Math.atan2(Math.cos(r), -Math.sin(r)) * 180) / Math.PI, gamma: 90 };
}

test('rotacaoTexto: (90, 0, 0) dá 0', () => {
  assert.equal(L.rotacaoTexto(90, 0, 0), 0);
});

test('rotacaoTexto: gamma 90 dá 270 e gamma -90 dá 90 (ecrã a 0)', () => {
  assert.equal(L.rotacaoTexto(0, 90, 0), 270);
  assert.equal(L.rotacaoTexto(0, -90, 0), 90);
});

test('rotacaoTexto: com anguloEcra 90, gamma -90 dá 0 e gamma 90 dá 180', () => {
  assert.equal(L.rotacaoTexto(0, -90, 90), 0);
  assert.equal(L.rotacaoTexto(0, 90, 90), 180);
});

test('rotacaoTexto: inclinado (|normalZ| > 0,6) mantém o anterior', () => {
  assert.equal(L.rotacaoTexto(0, 0, 0, 90), 90);
  assert.equal(L.rotacaoTexto(180, 0, 0, 270), 270);
  assert.equal(L.rotacaoTexto(0, 0, 0, 180), 180);
});

test('rotacaoTexto: histerese, só muda passados os 35 graus do novo múltiplo', () => {
  // Ângulo 50: a 40 de 90, fica em 0.
  const a50 = dirDe(50);
  assert.equal(L.rotacaoTexto(a50.beta, a50.gamma, 0, 0), 0);
  // Ângulo 60: a 30 de 90, passa para 90.
  const a60 = dirDe(60);
  assert.equal(L.rotacaoTexto(a60.beta, a60.gamma, 0, 0), 90);
  // Do lado de 90 para 0: 40 fica em 90; 30 passa para 0.
  const a40 = dirDe(40);
  assert.equal(L.rotacaoTexto(a40.beta, a40.gamma, 0, 90), 90);
  const a30 = dirDe(30);
  assert.equal(L.rotacaoTexto(a30.beta, a30.gamma, 0, 90), 0);
});
