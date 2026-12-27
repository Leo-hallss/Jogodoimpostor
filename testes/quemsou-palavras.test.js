'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'jogos', 'quem-sou-eu', 'palavras.js'), 'utf8');
const contexto = {};
vm.createContext(contexto);
vm.runInContext(codigo, contexto, { filename: 'jogos/quem-sou-eu/palavras.js' });
const TEMAS = Array.from(contexto.PALAVRAS_QUEMSOU || []);

const IDS = ['famosos', 'personagens', 'animais', 'profissoes', 'objetos', 'comida'];
const NOMES = ['Famosos', 'Personagens', 'Animais', 'Profissões', 'Objetos', 'Comida'];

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

// Partes de uma palavra (separadas por espaço ou hífen).
function partes(s) {
  return s.split(/[ -]+/).filter(Boolean);
}

// Nomes próprios que levam maiúscula fora da primeira letra (sem acentos, minúsculas).
const PROPRIOS = new Set([
  'vermelho', 'bosques', 'monstro', 'dentes',
  'ronaldo', 'rodrigues', 'einstein', 'pessoa', 'camões', 'jackson', 'messi', 'monroe', 'vinci',
  'marley', 'presley', 'shakespeare', 'chaplin', 'senna', 'curie', 'newton', 'swift', 'bolt',
  'picasso', 'gogh', 'beethoven', 'mercury', 'disney', 'edison', 'cruise', 'gates', 'dalí',
  'kahlo', 'pitt', 'jagger', 'winfrey', 'neymar', 'potter', 'neve', 'pan', 'simpson', 'donald',
  'botas', 'holmes', 'homem', 'vader', 'bela', 'lightyear', 'doo', 'maravilha', 'poppins',
  'natal', 'brás', 'saramago'
].map(sem));

// Termos do português do Brasil que não devem aparecer (comparados sem acentos e sem maiúsculas).
const TERMOS_BRASILEIROS = [
  'celular', 'onibus', 'geladeira', 'sorvete', 'garcom', 'acougueiro', 'trem', 'banheiro',
  'cafezinho', 'xicara', 'suco', 'feijoada', 'cachorro', 'moca', 'cafe da manha', 'pao de queijo',
  'caminhao', 'mandioca', 'bagunca'
];

test('carrega 6 temas em window.PALAVRAS_QUEMSOU', () => {
  assert.equal(TEMAS.length, 6);
});

test('ids e nomes na ordem certa', () => {
  assert.deepEqual(TEMAS.map((t) => t.id), IDS);
  assert.deepEqual(TEMAS.map((t) => t.nome), NOMES);
});

test('cada tema tem só id, nome, icone e palavras, e o icone é um emoji', () => {
  TEMAS.forEach((t) => {
    assert.deepEqual(Object.keys(t).sort(), ['icone', 'id', 'nome', 'palavras'], 'chaves erradas em ' + t.id);
    assert.equal(typeof t.icone, 'string', 'icone não é string em ' + t.id);
    assert.ok(/^\p{Extended_Pictographic}$/u.test(t.icone), 'icone não é um emoji em ' + t.id);
  });
});

test('exatamente 40 palavras por tema, todas strings', () => {
  TEMAS.forEach((t) => {
    assert.ok(Array.isArray(t.palavras), 'palavras não é array em ' + t.id);
    assert.equal(t.palavras.length, 40, 'o tema ' + t.id + ' não tem 40 palavras');
    t.palavras.forEach((p) => assert.equal(typeof p, 'string', 'palavra não é string em ' + t.id));
  });
});

test('nenhuma palavra se repete em lado nenhum (sem acentos nem maiúsculas)', () => {
  const vistas = new Map();
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      const k = sem(p);
      assert.ok(!vistas.has(k), 'palavra repetida: "' + p + '" e "' + vistas.get(k) + '"');
      vistas.set(k, p);
    });
  });
});

test('nenhuma parte com 4 ou mais letras aparece em duas palavras (evita quase iguais)', () => {
  const donos = new Map();
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      partes(p).forEach((parte) => {
        const l = letras(parte);
        if (l.length < 4) return;
        if (donos.has(l) && donos.get(l) !== p) {
          assert.fail('"' + parte + '" aparece em "' + donos.get(l) + '" e em "' + p + '"');
        }
        donos.set(l, p);
      });
    });
  });
});

test('dentro de cada tema, nenhuma palavra contém outra', () => {
  TEMAS.forEach((t) => {
    t.palavras.forEach((a, i) => {
      t.palavras.forEach((b, j) => {
        if (i === j) return;
        assert.ok(!letras(a).includes(letras(b)), '"' + a + '" contém "' + b + '" em ' + t.id);
      });
    });
  });
});

test('dentro de cada tema, nenhuma palavra partilha a raiz (5 primeiras letras) com outra', () => {
  TEMAS.forEach((t) => {
    const vistas = new Map();
    t.palavras.forEach((p) => {
      const r = raiz(p);
      assert.ok(!vistas.has(r), 'raiz repetida em ' + t.id + ': "' + p + '" e "' + vistas.get(r) + '"');
      vistas.set(r, p);
    });
  });
});

test('limites: palavra até 22 caracteres e nenhuma parte com mais de 14 letras', () => {
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      assert.ok(p.length <= 22, 'palavra demasiado longa: "' + p + '" (' + p.length + ')');
      partes(p).forEach((parte) => {
        assert.ok(letras(parte).length <= 14, 'parte demasiado longa em "' + p + '": "' + parte + '"');
      });
    });
  });
});

test('sem espaços a mais nem caracteres estranhos', () => {
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      assert.equal(p, p.trim(), 'espaço no início ou fim: "' + p + '"');
      assert.ok(!/ {2,}/.test(p), 'espaços duplos em "' + p + '"');
      assert.ok(/^[\p{L}\- ]+$/u.test(p), 'caracter estranho em "' + p + '"');
    });
  });
});

test('capitalização: primeira letra maiúscula, resto minúsculo (exceto nomes próprios)', () => {
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      const primeira = p[0];
      assert.equal(primeira, primeira.toUpperCase(), 'não começa com maiúscula: "' + p + '"');
      partes(p).slice(1).forEach((parte) => {
        if (parte[0] !== parte[0].toUpperCase()) return;
        assert.ok(PROPRIOS.has(sem(parte)), 'maiúscula fora de nome próprio em "' + p + '": "' + parte + '"');
      });
    });
  });
});

test('sem termos do português do Brasil', () => {
  TEMAS.forEach((t) => {
    t.palavras.forEach((p) => {
      const limpo = ' ' + sem(p).replace(/[^a-z]+/g, ' ').trim() + ' ';
      TERMOS_BRASILEIROS.forEach((termo) => {
        assert.ok(!limpo.includes(' ' + termo + ' '), 'termo brasileiro "' + termo + '" em "' + p + '"');
      });
    });
  });
});
