'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'palavra-proibida', 'cartas.js'), 'utf8');
const contexto = { window: {} };
vm.createContext(contexto);
vm.runInContext(codigo, contexto, { filename: 'jogos/palavra-proibida/cartas.js' });
const CARTAS = Array.from(contexto.window.CARTAS_PROIBIDA || []);

// Nomes próprios que podem levar maiúscula fora da primeira letra.
const PROPRIOS = new Set(['Portugal', 'Açores', 'Madeira', 'Lisboa', 'Alfama', 'África', 'Antártida', 'Terra', 'Páscoa', 'Natal']);

// Termos do português do Brasil que não devem aparecer (comparados sem acentos e sem maiúsculas).
const TERMOS_BRASILEIROS = [
  'celular', 'onibus', 'geladeira', 'banheiro', 'trem', 'cafezinho', 'suco', 'sorvete',
  'xicara', 'garcom', 'cachorro', 'moca', 'cafe da manha', 'pao de queijo', 'feijoada',
  'bagunca', 'caminhao', 'mandioca', 'menina', 'garoto'
];

// Termos que não podem aparecer em nenhuma palavra nem proibida (comparados como o teste acima).
const TERMOS_A_EVITAR = ['saque', 'fantasia', 'digitar', 'réveillon', 'salva-vidas'];

function sem(s) {
  return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// Só letras, para comparar palavras de vários termos (espaços e hífenes saem).
function letras(s) {
  return sem(s).replace(/[^a-z]/g, '');
}

function raiz(s) {
  return letras(s).slice(0, 5);
}

test('carrega 200 cartas em window.CARTAS_PROIBIDA', () => {
  assert.equal(CARTAS.length, 200);
});

test('cada carta tem só p (string) e x (array de 5 strings)', () => {
  CARTAS.forEach((c, i) => {
    assert.deepEqual(Object.keys(c).sort(), ['p', 'x'], 'chaves erradas na carta ' + i);
    assert.equal(typeof c.p, 'string', 'p não é string na carta ' + i);
    assert.ok(Array.isArray(c.x), 'x não é array na carta ' + i);
    assert.equal(c.x.length, 5, 'a carta ' + c.p + ' não tem 5 proibidas');
    c.x.forEach((w) => assert.equal(typeof w, 'string', 'proibida não é string em ' + c.p));
  });
});

test('as 5 proibidas de cada carta são distintas (sem acentos nem maiúsculas)', () => {
  CARTAS.forEach((c) => {
    const vistas = new Set(c.x.map(sem));
    assert.equal(vistas.size, 5, 'proibidas repetidas em ' + c.p);
  });
});

test('nenhuma palavra se repete entre as cartas (sem acentos nem maiúsculas)', () => {
  const vistas = new Map();
  CARTAS.forEach((c) => {
    const k = sem(c.p);
    assert.ok(!vistas.has(k), 'palavra repetida: ' + c.p + ' e ' + vistas.get(k));
    vistas.set(k, c.p);
  });
});

test('nenhuma proibida contém a palavra nem é contida por ela', () => {
  CARTAS.forEach((c) => {
    const p = letras(c.p);
    c.x.forEach((w) => {
      const x = letras(w);
      assert.ok(!x.includes(p), 'a proibida "' + w + '" contém a palavra ' + c.p);
      assert.ok(!p.includes(x), 'a palavra ' + c.p + ' contém a proibida "' + w + '"');
    });
  });
});

test('nenhuma proibida partilha a raiz (primeiras 5 letras) com a palavra', () => {
  CARTAS.forEach((c) => {
    const r = raiz(c.p);
    c.x.forEach((w) => {
      assert.notEqual(raiz(w), r, 'a proibida "' + w + '" partilha a raiz com ' + c.p);
    });
  });
});

test('dentro de cada carta, nenhuma proibida contém outra', () => {
  CARTAS.forEach((c) => {
    c.x.forEach((a, i) => {
      c.x.forEach((b, j) => {
        if (i === j) return;
        assert.ok(!letras(a).includes(letras(b)), '"' + a + '" contém "' + b + '" em ' + c.p);
      });
    });
  });
});

test('limites de tamanho: palavra até 20 caracteres, proibida até 18', () => {
  CARTAS.forEach((c) => {
    assert.ok(c.p.length <= 20, 'palavra demasiado longa: ' + c.p);
    c.x.forEach((w) => assert.ok(w.length <= 18, 'proibida demasiado longa: ' + w + ' em ' + c.p));
  });
});

test('sem termos do português do Brasil', () => {
  const textos = [];
  CARTAS.forEach((c) => {
    textos.push(c.p);
    c.x.forEach((w) => textos.push(w));
  });
  textos.forEach((t) => {
    const limpo = ' ' + sem(t).replace(/[^a-z]+/g, ' ').trim() + ' ';
    TERMOS_BRASILEIROS.forEach((termo) => {
      assert.ok(!limpo.includes(' ' + termo + ' '), 'termo brasileiro "' + termo + '" em "' + t + '"');
    });
  });
});

test('sem espaços a mais nem caracteres estranhos', () => {
  const todos = [];
  CARTAS.forEach((c) => {
    todos.push(c.p, ...c.x);
  });
  todos.forEach((t) => {
    assert.equal(t, t.trim(), 'espaço no início ou fim: "' + t + '"');
    assert.ok(!/ {2,}/.test(t), 'espaços duplos em "' + t + '"');
    assert.ok(/^[\p{L}\- ]+$/u.test(t), 'caracter estranho em "' + t + '"');
  });
});

test('capitalização: palavra com inicial maiúscula, resto minúsculo (exceto nomes próprios)', () => {
  CARTAS.forEach((c) => {
    const palavras = c.p.split(' ');
    assert.equal(palavras[0][0], palavras[0][0].toUpperCase(), 'a palavra ' + c.p + ' não começa com maiúscula');
    palavras.slice(1).forEach((w) => {
      if (PROPRIOS.has(w)) return;
      assert.equal(w, w.toLowerCase(), 'maiúscula fora de nome próprio em "' + c.p + '"');
    });
  });
  CARTAS.forEach((c) => {
    c.x.forEach((w) => {
      w.split(' ').forEach((parte) => {
        if (PROPRIOS.has(parte)) return;
        assert.equal(parte, parte.toLowerCase(), 'proibida "' + w + '" com maiúscula fora de nome próprio');
      });
    });
  });
});

test('sem termos a evitar (saque, fantasia, digitar, réveillon, salva-vidas)', () => {
  const textos = [];
  CARTAS.forEach((c) => {
    textos.push(c.p);
    c.x.forEach((w) => textos.push(w));
  });
  textos.forEach((t) => {
    const limpo = sem(t).replace(/[^a-z]+/g, ' ');
    TERMOS_A_EVITAR.forEach((termo) => {
      const alvo = sem(termo).replace(/[^a-z]+/g, ' ').trim();
      assert.ok(!limpo.includes(alvo), 'termo a evitar "' + termo + '" em "' + t + '"');
    });
  });
});
