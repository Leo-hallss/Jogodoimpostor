'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const PASTA = path.join(__dirname, '..', 'jogos', 'quem-sou-eu');
const URL_JOGO = pathToFileURL(path.join(PASTA, 'index.html')).href;
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

// Relógio falso: começa aqui e só avança com page.clock.runFor.
const T0 = new Date('2026-12-27T10:00:00Z');
// Posições do telemóvel (beta, gamma). Deitado (na testa, em paisagem) e ao alto são "na vertical".
const DEITADO = [0, 88];
const AO_ALTO = [90, 0];
const FRASE_SEM_SENSOR = 'O sensor de movimento não está disponível: usem os botões.';
const FRASE_IPHONE = 'Para o ligar, é preciso fechar a app e aceitar a autorização da próxima vez.';

let browser;

async function abrirBrowser() {
  const falhas = [];
  for (const canal of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch(canal ? { channel: canal } : {});
    } catch (e) {
      falhas.push(String(e.message).split('\n')[0]);
    }
  }
  throw new Error('Nenhum browser abriu: ' + falhas.join(' | '));
}

before(async () => {
  browser = await abrirBrowser();
});

after(async () => {
  if (browser) await browser.close();
});

// Corre dentro da página antes de qualquer script. Modos: sim, nao, granted, denied, rejeitada, pendente.
function modoSensor(modo) {
  window.__pedidos = 0;
  window.__resolverPedido = null;
  if (modo === 'sim') return;
  if (modo === 'nao') {
    window.DeviceOrientationEvent = undefined;
    return;
  }
  const D = function DeviceOrientationEvent() {};
  D.requestPermission = function () {
    window.__pedidos++;
    if (modo === 'granted') return Promise.resolve('granted');
    if (modo === 'denied') return Promise.resolve('denied');
    if (modo === 'rejeitada') return Promise.reject(new Error('negado'));
    return new Promise((resolve) => { window.__resolverPedido = resolve; });
  };
  window.DeviceOrientationEvent = D;
}

async function nova({ largura = 360, altura = 640, sensor = 'sim' } = {}) {
  const contexto = await browser.newContext({
    viewport: { width: largura, height: altura },
    locale: 'pt-PT'
  });
  await contexto.addInitScript(modoSensor, sensor);
  const page = await contexto.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await page.clock.install({ time: T0 });
  await page.goto(URL_JOGO);
  // A primeira visita abre a explicação sozinha; marca-a como vista e recarrega.
  await page.evaluate(() => window.Suntier && Suntier.marcarExplicacaoVista('quem-sou-eu'));
  await page.reload();
  await page.clock.pauseAt(new Date(T0.getTime() + 1000));
  return { page, erros, contexto };
}

// Cada teste corre no seu próprio contexto (storage e relógio limpos): não depende da ordem.
function caso(nome, opcoes, fn) {
  test(nome, async () => {
    const { page, erros, contexto } = await nova(opcoes);
    try {
      await fn(page);
      assert.deepEqual(erros, [], 'erros de consola');
    } finally {
      await contexto.close();
    }
  });
}

const bt = (page, nome) => page.getByRole('button', { name: nome, exact: true });
const avancar = (page, ms) => page.clock.runFor(ms);

async function estado(page) {
  return page.evaluate(() => {
    const p = document.querySelector('.qs-palco');
    const e = document.querySelector('[data-ecra]');
    const c = document.querySelector('[data-certas]');
    return {
      ecra: e ? e.getAttribute('data-ecra') : null,
      fase: p ? p.getAttribute('data-fase') : null,
      sinal: p ? p.getAttribute('data-sinal') : null,
      pausado: !!p && p.hasAttribute('data-pausado'),
      rotacao: p ? p.getAttribute('data-rotacao') : null,
      certas: c ? Number(c.getAttribute('data-certas')) : null
    };
  });
}

async function ateEstado(page, pred, max = 100, passo = 100) {
  for (let i = 0; i < max; i++) {
    const e = await estado(page);
    if (pred(e)) return e;
    await avancar(page, passo);
  }
  throw new Error('estado não chegou: ' + JSON.stringify(await estado(page)));
}

async function texto(page, seletor) {
  const el = page.locator(seletor);
  return (await el.count()) ? (await el.first().textContent()).trim() : null;
}

async function emitir(page, b, g) {
  await page.evaluate(([b, g]) => {
    window.__pos = { b, g };
    if (window.__emissor) clearInterval(window.__emissor);
    window.__emissor = setInterval(() => {
      const ev = new Event('deviceorientation');
      ev.beta = window.__pos.b;
      ev.gamma = window.__pos.g;
      window.dispatchEvent(ev);
    }, 50);
  }, [b, g]);
}

async function pos(page, b, g) {
  await page.evaluate(([b, g]) => { window.__pos = { b, g }; }, [b, g]);
}

// Adiciona os nomes e começa: fica no ecrã da vez.
async function iniciar(page, nomes) {
  for (const n of nomes) {
    await page.fill('#nome', n);
    await bt(page, 'Adicionar').click();
  }
  await bt(page, 'Começar').click();
  await ateEstado(page, (e) => e.ecra === 'vez', 5);
}

// Espera os 800 ms do botão e toca em "Estou pronto".
async function estouPronto(page) {
  await avancar(page, 800);
  await page.locator('[data-atraso]').click();
}

// Com sensor: pronto, espera na vertical e contagem até à palavra.
async function entrarNaPalavra(page) {
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'palavra', 150);
}

// Inclina para certo (de cabeça para baixo) ou passar (de cabeça para cima), espera o sinal e volta à vertical.
async function responder(page, resultado, vertical = DEITADO) {
  await avancar(page, 300); // a vertical arma o detetor antes de inclinar
  await pos(page, resultado === 'certo' ? 180 : 0, 0);
  await ateEstado(page, (e) => e.sinal === resultado, 30, 50);
  await pos(page, vertical[0], vertical[1]);
  await ateEstado(page, (e) => e.fase === 'palavra', 60, 100);
  await avancar(page, 300); // a vertical arma o detetor para a palavra seguinte
}

async function esperarResumo(page) {
  await ateEstado(page, (e) => e.ecra === 'resumo', 900, 100);
}

async function confirmar(page) {
  await avancar(page, 800);
  await bt(page, 'Confirmar e continuar').click();
}

const total = (page) => texto(page, '[data-total]');

function contraste(a, b) {
  const lum = (rgb) => {
    const c = rgb.map((v) => {
      const x = v / 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

function rgbDe(texto) {
  return texto.match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
}

// Mede as palavras todas (no ecrã em que está a palavra): sem corte, sem palavra partida e no máximo 3 linhas.
function medirTodas() {
  const lista = [];
  (globalThis.PALAVRAS_QUEMSOU || []).forEach((t) => t.palavras.forEach((p) => lista.push(p)));
  const t = document.querySelector('[data-palavra]');
  const caixa = document.querySelector('.qs-palavra-caixa');
  const problemas = [];
  for (const p of lista) {
    t.textContent = '';
    p.split(' ').forEach((w, i) => {
      if (i) t.appendChild(document.createTextNode(' '));
      const s = document.createElement('span');
      s.className = 'qs-pal';
      s.textContent = w;
      t.appendChild(s);
    });
    window.dispatchEvent(new Event('resize'));
    const cabeL = t.scrollWidth <= t.clientWidth + 1;
    const cabeA = t.offsetHeight <= caixa.clientHeight + 1;
    const partidas = Array.from(t.querySelectorAll('.qs-pal'))
      .filter((s) => s.getClientRects().length > 1).map((s) => s.textContent);
    const fs = parseFloat(getComputedStyle(t).fontSize);
    const linhas = Math.round(t.offsetHeight / (fs * 1.1));
    if (!cabeL || !cabeA || partidas.length || linhas > 3) {
      problemas.push({ p, cabeL, cabeA, partidas, linhas, fs });
    }
  }
  return { total: lista.length, n: problemas.length, problemas: problemas.slice(0, 8) };
}

/* ---------- Partida com sensor ---------- */

caso('partida com sensor: deitado e ao alto, +1 e 0, sem botões, vencedor e jogar outra vez', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  const primeiro = await texto(page, '[data-jogador]'); // a ordem é sorteada
  const segundo = primeiro === 'Ana' ? 'Bruno' : 'Ana';
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  assert.equal(await page.locator('[data-resposta]').count(), 0, 'com sensor não há botões de resposta');
  await responder(page, 'certo');
  await responder(page, 'passar');
  await esperarResumo(page);
  assert.equal(await total(page), 'Total desta vez: +1');
  await confirmar(page);

  await ateEstado(page, (e) => e.ecra === 'vez', 5);
  assert.equal(await texto(page, '[data-jogador]'), segundo);
  await emitir(page, ...AO_ALTO);
  await entrarNaPalavra(page);
  assert.equal(await page.locator('[data-resposta]').count(), 0);
  await responder(page, 'passar', AO_ALTO);
  await esperarResumo(page);
  assert.equal(await total(page), 'Total desta vez: 0');
  await confirmar(page);

  assert.equal(await page.locator('[data-vencedor]').getAttribute('data-vencedor'), primeiro);
  assert.equal(await texto(page, '[data-vencedor]'), 'Ganha ' + primeiro);
  assert.equal(await page.locator('.qs-tabela tbody tr').count(), 2);

  await bt(page, 'Jogar outra vez').click();
  await ateEstado(page, (e) => e.ecra === 'vez', 5);
  assert.equal(await texto(page, 'h1'), 'Ronda 1 de 1');
});

caso('empate: mesma pontuação vai para "Empate entre"', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await esperarResumo(page);
  await confirmar(page);
  await ateEstado(page, (e) => e.ecra === 'vez', 5);
  await entrarNaPalavra(page);
  await esperarResumo(page);
  await confirmar(page);
  assert.match(await texto(page, '[data-vencedor]'), /^Empate entre (Ana e Bruno|Bruno e Ana)$/);
  assert.match(await page.locator('[data-vencedor]').getAttribute('data-vencedor'), /^(Ana, Bruno|Bruno, Ana)$/);
});

caso('ficar inclinado conta uma só vez', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 300);
  await pos(page, 180, 0);
  await ateEstado(page, (e) => e.sinal === 'certo', 30, 50);
  await avancar(page, 2000);
  const e = await estado(page);
  assert.equal(e.certas, 1, 'segurar a inclinação não conta de novo');
  assert.equal(e.fase, 'sinal');
  await pos(page, ...DEITADO);
  await ateEstado(page, (x) => x.fase === 'palavra', 60, 100);
  assert.equal((await estado(page)).certas, 1);
  await esperarResumo(page);
  assert.equal(await total(page), 'Total desta vez: +1');
});

caso('sinal certo e passar: contraste de pelo menos 4,5 nos dois temas', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 300);
  for (const tema of ['neon', 'claro']) {
    await page.evaluate((t) => Suntier.guardarPrefs({ tema: t }), tema);
    for (const resultado of ['certo', 'passar']) {
      await pos(page, resultado === 'certo' ? 180 : 0, 0);
      await ateEstado(page, (e) => e.sinal === resultado, 30, 50);
      const cores = await page.evaluate(() => ({
        fundo: getComputedStyle(document.querySelector('.qs-palco')).backgroundColor,
        texto: getComputedStyle(document.querySelector('.qs-sinal-texto')).color
      }));
      const r = contraste(rgbDe(cores.fundo), rgbDe(cores.texto));
      assert.ok(r >= 4.5, tema + ' ' + resultado + ': contraste ' + r.toFixed(2) + ' ' + JSON.stringify(cores));
      await pos(page, ...DEITADO);
      await ateEstado(page, (e) => e.fase === 'palavra', 60, 100);
      await avancar(page, 300);
    }
  }
});

/* ---------- Rotação ---------- */

caso('rotação: gamma -88 dá 90, gamma 88 dá 270, e a palavra fica no ecrã', { largura: 844, altura: 390, sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, 0, -88);
  await entrarNaPalavra(page);
  assert.equal((await estado(page)).rotacao, '90');
  const dentro = () => page.evaluate(() => {
    const r = document.querySelector('[data-palavra]').getBoundingClientRect();
    return r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1;
  });
  assert.equal(await dentro(), true, 'palavra a 90 graus dentro do ecrã');
  await pos(page, 0, 88);
  await ateEstado(page, (e) => e.rotacao === '270', 30, 50);
  assert.equal(await dentro(), true, 'palavra a 270 graus dentro do ecrã');
});

/* ---------- Sensor: API, permissão e prazos ---------- */

caso('sem API de sensor: vai à contagem com aviso e botões', { sensor: 'nao' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'contagem', 5);
  assert.equal(await texto(page, '[data-aviso-sensor]'), FRASE_SEM_SENSOR);
  await ateEstado(page, (e) => e.fase === 'palavra', 60);
  await avancar(page, 400);
  assert.equal(await page.locator('[data-resposta]').count(), 2);
  await page.locator('[data-resposta="certo"]').click();
  await ateEstado(page, (e) => e.sinal === 'certo', 5);
});

caso('permissão concedida: sem botões e sem aviso', { sensor: 'granted' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await estouPronto(page);
  assert.equal(await page.evaluate(() => window.__pedidos), 1);
  await ateEstado(page, (e) => e.fase === 'palavra', 150);
  assert.equal(await page.locator('[data-aviso-sensor]').count(), 0);
  assert.equal(await page.locator('[data-resposta]').count(), 0);
});

caso('permissão negada: frase do iPhone e botões', { sensor: 'denied' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'contagem', 5);
  const aviso = await texto(page, '[data-aviso-sensor]');
  assert.ok(aviso.includes(FRASE_SEM_SENSOR) && aviso.includes(FRASE_IPHONE), aviso);
  await ateEstado(page, (e) => e.fase === 'palavra', 60);
  await avancar(page, 400);
  assert.equal(await page.locator('[data-resposta]').count(), 2);
});

caso('permissão rejeitada: frase do iPhone e botões', { sensor: 'rejeitada' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'contagem', 5);
  assert.ok((await texto(page, '[data-aviso-sensor]')).includes(FRASE_IPHONE));
});

caso('sem eventos durante 1500 ms: vai aos botões, sem a frase do iPhone', { sensor: 'granted' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await estouPronto(page);
  await avancar(page, 1000);
  assert.equal((await estado(page)).fase, null, 'ainda à espera do sensor aos 1000 ms');
  await ateEstado(page, (e) => e.fase === 'contagem', 10);
  assert.equal(await texto(page, '[data-aviso-sensor]'), FRASE_SEM_SENSOR);
});

caso('evento só com null: conta como sem dados e vai aos botões', { sensor: 'granted' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await page.evaluate(() => {
    setInterval(() => {
      const ev = new Event('deviceorientation');
      ev.beta = null;
      ev.gamma = null;
      window.dispatchEvent(ev);
    }, 50);
  });
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'contagem', 30);
  assert.equal(await texto(page, '[data-aviso-sensor]'), FRASE_SEM_SENSOR);
});

caso('duplo toque em "Estou pronto" arranca uma só vez; o botão só ativa após 700 ms', { sensor: 'granted' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await avancar(page, 100);
  assert.equal(await page.locator('[data-atraso]').isDisabled(), true);
  await avancar(page, 700);
  await page.locator('[data-atraso]').dblclick();
  assert.equal(await page.evaluate(() => window.__pedidos), 1);
  await ateEstado(page, (e) => e.fase === 'palavra', 150);
});

caso('toque em "Estou pronto" dispara o som no próprio gesto', { sensor: 'granted' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await page.evaluate(() => {
    window.__sons = [];
    Suntier.som = (nome) => { window.__sons.push(nome); };
  });
  await avancar(page, 800);
  await page.locator('[data-atraso]').click();
  assert.ok(await page.evaluate(() => window.__sons.includes('toque')), 'som "toque" logo no clique');
});

caso('permissão que responde depois de abrir "?" não arranca nada', { sensor: 'pendente' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await estouPronto(page);
  await bt(page, 'Como se joga').click();
  await page.evaluate(() => window.__resolverPedido('granted'));
  await avancar(page, 2000);
  let e = await estado(page);
  assert.equal(e.fase, null, 'não arrancou por trás da explicação');
  assert.equal(e.ecra, 'vez');
  await bt(page, 'Fechar explicação').click();
  await avancar(page, 1000);
  e = await estado(page);
  assert.equal(e.fase, null);
  assert.equal(await page.locator('[data-atraso]').count(), 1, 'volta ao "Estou pronto"');
});

/* ---------- Pausa, "?", retroceder, ecrã escondido ---------- */

caso('pausa para o relógio, continuar repõe, terminar vez acaba a vez', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 3000);
  await page.locator('[data-pausa]').click();
  assert.equal((await estado(page)).pausado, true);
  assert.equal(await texto(page, '.qs-palavra-texto'), '•••');
  const parado = await texto(page, '[data-relogio]');
  await avancar(page, 5000);
  assert.equal(await texto(page, '[data-relogio]'), parado);
  await bt(page, 'Continuar').click();
  await avancar(page, 1000);
  assert.notEqual(await texto(page, '[data-relogio]'), parado);
  await page.locator('[data-pausa]').click();
  await bt(page, 'Terminar vez').click();
  assert.equal((await estado(page)).ecra, 'resumo');
});

caso('cancelar na espera volta à vez; "Estou pronto" fica desativado de novo', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...AO_ALTO);
  await estouPronto(page);
  await ateEstado(page, (e) => e.fase === 'espera', 10);
  await page.locator('[data-cancelar]').click();
  await ateEstado(page, (e) => e.ecra === 'vez' && e.fase === null, 5);
  assert.equal(await page.locator('[data-atraso]').isDisabled(), true);
  await avancar(page, 800);
  assert.equal(await page.locator('[data-atraso]').isDisabled(), false);
});

caso('inclinar em pausa não conta', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await page.locator('[data-pausa]').click();
  await pos(page, 180, 0);
  await avancar(page, 1500);
  await pos(page, ...DEITADO);
  await bt(page, 'Continuar').click();
  await avancar(page, 1000);
  assert.equal((await estado(page)).certas, 0);
});

caso('"?" a meio tapa a palavra e pausa; fechar repõe e volta a correr', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 3000);
  // Em jogo o palco cobre a barra da moldura: o toque na "?" não chega, por isso dispara-se o clique.
  await page.evaluate(() => document.getElementById('ajuda').click());
  assert.equal((await estado(page)).pausado, true);
  assert.equal(await texto(page, '.qs-palavra-texto'), '•••');
  const parado = await texto(page, '[data-relogio]');
  await avancar(page, 3000);
  assert.equal(await texto(page, '[data-relogio]'), parado);
  await bt(page, 'Fechar explicação').click();
  assert.notEqual(await texto(page, '.qs-palavra-texto'), '•••');
  await avancar(page, 1000);
  assert.notEqual(await texto(page, '[data-relogio]'), parado);
});

caso('retroceder a meio da vez pede confirmação', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await page.goBack();
  assert.equal(await page.locator('#saida-titulo').isVisible(), true);
  assert.equal(await texto(page, '#saida-titulo'), 'Sair da partida?');
  await page.locator('#saida-ficar').click();
  assert.equal(await page.locator('#saida-titulo').isVisible(), false);
});

caso('ecrã escondido pausa a vez', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.equal((await estado(page)).pausado, true);
});

/* ---------- Temas e dados guardados ---------- */

caso('temas: só um ligado dá palavras desse tema; não deixa desligar o último; persistem', { sensor: 'sim' }, async (page) => {
  const ids = await page.evaluate(() => PALAVRAS_QUEMSOU.map((t) => t.id));
  assert.equal(ids.length, 6);
  for (const id of ids.filter((x) => x !== 'animais')) {
    await page.locator('[data-tema="' + id + '"]').click();
  }
  const ligados = () => page.evaluate(() => Array.from(document.querySelectorAll('[data-tema]'))
    .filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.getAttribute('data-tema')));
  assert.deepEqual(await ligados(), ['animais']);
  await page.locator('[data-tema="animais"]').click();
  assert.equal(await page.getByRole('alert').textContent(), 'Tem de ficar pelo menos um tema ligado.');
  assert.deepEqual(await ligados(), ['animais']);

  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  const palavra = await texto(page, '[data-palavra]');
  const doTema = await page.evaluate(() => PALAVRAS_QUEMSOU.find((t) => t.id === 'animais').palavras);
  assert.ok(doTema.includes(palavra), 'a palavra "' + palavra + '" é dos animais');

  await page.reload();
  await ateEstado(page, (e) => e.ecra === null || e.ecra === 'inicio', 3).catch(() => {});
  assert.deepEqual(await ligados(), ['animais'], 'a escolha persiste ao recarregar');
});

caso('nomes só no sessionStorage; cartas usadas gravadas no localStorage', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Filipa', 'Bruno']);
  const sessao = await page.evaluate(() => sessionStorage.getItem('jogoQuemSou.jogadores'));
  assert.ok(sessao && sessao.includes('Filipa'));
  const local = await page.evaluate(() => Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('|'));
  assert.equal(local.includes('Filipa'), false);
  assert.equal(local.includes('Bruno'), false);

  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  const palavra = await texto(page, '[data-palavra]');
  await responder(page, 'certo');
  await esperarResumo(page);
  await confirmar(page);
  const usadas = await page.evaluate(() => JSON.parse(localStorage.getItem('jogoQuemSou.usadas')));
  assert.ok(usadas.includes(palavra), 'a palavra usada fica gravada');
});

/* ---------- Resumo ---------- */

caso('resumo corrigível e bloqueado 700 ms; nota de palavra a meio com o texto novo', { sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await responder(page, 'certo');
  await esperarResumo(page);
  const primeira = page.locator('li.qs-linha-resumo').first();
  assert.equal(await bt(page, 'Confirmar e continuar').isDisabled(), true, 'confirmar bloqueado');
  assert.equal(await primeira.getByRole('button', { name: 'Passou', exact: true }).isDisabled(), true, 'escolhas bloqueadas');
  await bt(page, 'Confirmar e continuar').click({ force: true });
  assert.equal((await estado(page)).ecra, 'resumo', 'toque cedo não confirma');
  await avancar(page, 800);
  assert.equal(await bt(page, 'Confirmar e continuar').isDisabled(), false);
  assert.equal(await total(page), 'Total desta vez: +1');
  await primeira.getByRole('button', { name: 'Passou', exact: true }).click();
  assert.equal(await total(page), 'Total desta vez: 0');
  const meio = await texto(page, '[data-meio]');
  assert.ok(meio && meio.includes('ficou a meio quando a vez acabou'), meio);
  assert.ok(!meio.includes('quando acabou o tempo'));
});

/* ---------- Layout ---------- */

caso('rotação de palavra "O" usa o tamanho inicial de 240 px', { largura: 390, altura: 844, sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await emitir(page, ...AO_ALTO);
  await entrarNaPalavra(page);
  await page.evaluate(() => {
    document.querySelector('[data-palavra]').textContent = 'O';
    window.dispatchEvent(new Event('resize'));
  });
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector('[data-palavra]')).fontSize), '240px');
});

test('as 240 palavras cabem sem corte nem palavra partida, com e sem botões, e sem scroll', async () => {
  const modos = [
    { nome: '320x568 ao alto', largura: 320, altura: 568, sensor: 'sim', vertical: AO_ALTO },
    { nome: '320x568 com botões', largura: 320, altura: 568, sensor: 'nao' },
    { nome: '390x844 ao alto', largura: 390, altura: 844, sensor: 'sim', vertical: AO_ALTO },
    { nome: '390x844 com botões', largura: 390, altura: 844, sensor: 'nao' },
    { nome: '844x390 deitado', largura: 844, altura: 390, sensor: 'sim', vertical: DEITADO },
    { nome: '844x390 com botões', largura: 844, altura: 390, sensor: 'nao' }
  ];
  for (const m of modos) {
    const { page, erros, contexto } = await nova(m);
    try {
      await iniciar(page, ['Ana', 'Bruno']);
      if (m.sensor === 'sim') await emitir(page, ...m.vertical);
      await entrarNaPalavra(page);
      const r = await page.evaluate(medirTodas);
      assert.equal(r.total, 240, m.nome + ': número de palavras');
      assert.equal(r.n, 0, m.nome + ': ' + JSON.stringify(r.problemas));
      const sem = await page.evaluate(() => ({
        s: document.documentElement.scrollWidth,
        c: document.documentElement.clientWidth
      }));
      assert.ok(sem.s <= sem.c, m.nome + ': scroll horizontal ' + JSON.stringify(sem));
      assert.deepEqual(erros, [], m.nome + ': erros de consola');
    } finally {
      await contexto.close();
    }
  }
});

caso('ecrãs sem scroll horizontal em 320 px', { largura: 320, altura: 568, sensor: 'nao' }, async (page) => {
  const sem = async (onde) => {
    const r = await page.evaluate(() => ({
      s: document.documentElement.scrollWidth,
      c: document.documentElement.clientWidth
    }));
    assert.ok(r.s <= r.c, onde + ': scroll horizontal ' + JSON.stringify(r));
  };
  await sem('inicio');
  await iniciar(page, ['Ana', 'Bruno']);
  await sem('vez');
  await entrarNaPalavra(page);
  await sem('palavra');
});

/* ---------- Capturas ---------- */

caso('capturas dos ecrãs principais', { largura: 360, altura: 640, sensor: 'sim' }, async (page) => {
  const foto = async (nome) => {
    await page.screenshot({ path: path.join(CAPTURAS, nome) });
  };
  await page.fill('#nome', 'Ana');
  await bt(page, 'Adicionar').click();
  await page.fill('#nome', 'Bruno');
  await bt(page, 'Adicionar').click();
  await foto('quemsou-inicio.png');
  await bt(page, 'Começar').click();
  await ateEstado(page, (e) => e.ecra === 'vez', 5);

  await page.setViewportSize({ width: 844, height: 390 });
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 300);
  await foto('quemsou-palavra-deitada-844x390.png');
  await responder(page, 'certo');
  await page.evaluate(() => {});
  await pos(page, 180, 0);
  await ateEstado(page, (e) => e.sinal === 'certo', 30, 50);
  await foto('quemsou-sinal-certo.png');
  await pos(page, ...DEITADO);
  await ateEstado(page, (e) => e.fase === 'palavra', 60, 100);
  await avancar(page, 300);
  await pos(page, 0, 0);
  await ateEstado(page, (e) => e.sinal === 'passar', 30, 50);
  await foto('quemsou-sinal-passar.png');
  await pos(page, ...DEITADO);
  await ateEstado(page, (e) => e.fase === 'palavra', 60, 100);
  await esperarResumo(page);
  await foto('quemsou-resumo.png');
  await confirmar(page);
  await ateEstado(page, (e) => e.ecra === 'vez', 5);
  await page.setViewportSize({ width: 360, height: 640 });
  await emitir(page, ...AO_ALTO);
  await entrarNaPalavra(page);
  await esperarResumo(page);
  await confirmar(page);
  await ateEstado(page, (e) => e.ecra === 'resultado', 5);
  await foto('quemsou-resultado.png');
});

caso('capturas com tema claro: palavra e sinal', { largura: 360, altura: 640, sensor: 'sim' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await page.evaluate(() => Suntier.guardarPrefs({ tema: 'claro' }));
  await emitir(page, ...DEITADO);
  await entrarNaPalavra(page);
  await avancar(page, 300);
  await page.screenshot({ path: path.join(CAPTURAS, 'quemsou-palavra-claro.png') });
  await pos(page, 180, 0);
  await ateEstado(page, (e) => e.sinal === 'certo', 30, 50);
  await page.screenshot({ path: path.join(CAPTURAS, 'quemsou-sinal-claro.png') });
});

caso('captura da palavra ao alto com botões', { largura: 390, altura: 844, sensor: 'nao' }, async (page) => {
  await iniciar(page, ['Ana', 'Bruno']);
  await entrarNaPalavra(page);
  await avancar(page, 500);
  await page.screenshot({ path: path.join(CAPTURAS, 'quemsou-palavra-ao-alto-botoes.png') });
  assert.equal(await page.locator('[data-resposta]').count(), 2);
});
