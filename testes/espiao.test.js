'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const URL_JOGO = pathToFileURL(path.join(__dirname, '..', 'jogos', 'espiao', 'index.html')).href;
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

// Relógio falso: começa aqui e só avança com page.clock.runFor.
const T0 = new Date('2026-12-26T10:00:00Z');
const ATRASO = 700;
const TRES = ['Ana', 'Bruno', 'Carla'];
const QUATRO = ['Ana', 'Bruno', 'Carla', 'Duarte'];
const DOZE = ['Ana', 'Bruno', 'Carla', 'Duarte', 'Eva', 'Filipe', 'Gil', 'Helena', 'Inês', 'João', 'Kiko', 'Luísa'];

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

async function nova(largura = 390, altura = 844) {
  const contexto = await browser.newContext({
    viewport: { width: largura, height: altura },
    locale: 'pt-PT'
  });
  const page = await contexto.newPage();
  const erros = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') erros.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => erros.push('pageerror: ' + err.message));
  await page.clock.install({ time: T0 });
  await page.goto(URL_JOGO);
  // A primeira visita abre a explicação sozinha; marca-a como vista e recarrega.
  await page.evaluate(() => window.Suntier && window.Suntier.marcarExplicacaoVista('espiao'));
  await page.reload();
  await page.clock.pauseAt(new Date(T0.getTime() + 1000));
  return { page, erros, contexto };
}

async function avancar(page, ms) {
  await page.clock.runFor(ms);
}

function botao(page, nome) {
  return page.getByRole('button', { name: nome, exact: true });
}

async function titulo(page) {
  return (await page.locator('h1').first().textContent()).trim();
}

async function relogio(page) {
  return (await page.locator('[data-relogio]').textContent()).trim();
}

async function semScroll(page, onde) {
  const r = await page.evaluate(() => ({
    s: document.documentElement.scrollWidth,
    c: document.documentElement.clientWidth
  }));
  assert.ok(r.s <= r.c, onde + ': scrollWidth ' + r.s + ' > clientWidth ' + r.c);
}

// Adiciona os nomes e carrega em Começar. Minutos opcionais (por omissão, 5).
async function comecar(page, nomes, minutos) {
  if (minutos) await botao(page, minutos + ' min').click();
  for (const n of nomes) {
    await page.fill('#nome', n);
    await botao(page, 'Adicionar').click();
  }
  await botao(page, 'Começar').click();
}

// Passa o telemóvel a cada pessoa, lê o papel e chega à ronda.
async function distribuir(page, nomes, gancho) {
  const papeis = [];
  for (let i = 0; i < nomes.length; i++) {
    await avancar(page, ATRASO);
    if (gancho) await gancho('passar');
    await botao(page, 'Ver o meu papel').click();
    await avancar(page, ATRASO);
    const segredo = (await page.locator('[data-segredo]').textContent()).trim();
    const espiao = segredo === 'És o espião';
    papeis.push({ nome: nomes[i], espiao, local: espiao ? null : segredo });
    if (gancho) await gancho('papel');
    await botao(page, 'Já vi, esconder').click();
  }
  assert.equal(await titulo(page), 'Ronda');
  return papeis;
}

async function iniciarRonda(page, nomes, minutos, gancho) {
  await comecar(page, nomes, minutos);
  return distribuir(page, nomes, gancho);
}

function espiaoDe(papeis) {
  return papeis.find((p) => p.espiao).nome;
}

function localDe(papeis) {
  const civis = papeis.filter((p) => !p.espiao);
  assert.equal(new Set(civis.map((p) => p.local)).size, 1, 'todos os civis devem ter o mesmo local');
  return civis[0].local;
}

// Cada um vota alvo; quem é alvo vota no primeiro outro nome.
function votosPara(nomes, alvo) {
  const mapa = {};
  for (const n of nomes) mapa[n] = n === alvo ? nomes.find((x) => x !== n) : alvo;
  return mapa;
}

// rondas: lista de mapas nome -> voto. Passa o telemóvel a cada pessoa, em cada ronda.
// Devolve o rótulo de cada ronda vista no primeiro ecrã de voto.
async function votar(page, nomes, rondas, gancho) {
  const rotulos = [];
  for (let r = 0; r < rondas.length; r++) {
    for (const nome of nomes) {
      assert.equal(await titulo(page), 'Passe o telemóvel a ' + nome);
      if (nome === nomes[0]) rotulos.push((await page.locator('.rotulo').first().textContent()).trim());
      if (gancho) await gancho('votar-passe');
      await avancar(page, ATRASO);
      await botao(page, 'Votar').click();
      if (gancho) await gancho('votar');
      await botao(page, rondas[r][nome]).click();
      await botao(page, 'Confirmar voto').click();
    }
  }
  return rotulos;
}

async function resultado(page) {
  return {
    vencedor: await page.locator('[data-vencedor]').getAttribute('data-vencedor'),
    motivo: await page.locator('[data-motivo]').getAttribute('data-motivo')
  };
}

/* ---------- Partida ---------- */

test('partida completa com 3 jogadores: um espião, o resto com o mesmo local', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, TRES, 5);
    assert.equal(papeis.filter((p) => p.espiao).length, 1);
    const local = localDe(papeis);
    const lista = await page.locator('.esp-locais li').allTextContents();
    assert.equal(lista.length, 20);
    assert.ok(lista.includes(local), 'a lista de 20 tem o local verdadeiro');
    const primeiro = (await page.locator('.esp-destaque').textContent()).trim();
    assert.ok(TRES.includes(primeiro));

    const espiao = espiaoDe(papeis);
    await botao(page, 'Votar já').click();
    await votar(page, TRES, [votosPara(TRES, espiao)]);
    assert.deepEqual(await resultado(page), { vencedor: 'grupo', motivo: 'apanhado' });
    assert.equal(await page.locator('.esp-destaque').nth(0).textContent(), espiao);
    assert.equal(await page.locator('.esp-destaque').nth(1).textContent(), local);

    const recentes = await page.evaluate(() => Suntier.recentes());
    assert.ok(JSON.stringify(recentes).includes('espiao'), 'partida registada em recentes');
    const usados = JSON.parse(await page.evaluate(() => localStorage.getItem('jogoEspiao.usados')));
    assert.ok(usados.includes(local), 'o local fica nos usados no fim da partida');

    await botao(page, 'Mudar jogadores ou tempo').click();
    assert.equal(await titulo(page), 'Espião');
    assert.equal(await page.locator('ol[aria-label="Jogadores"] li').count(), 3);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('partida completa com 12 jogadores e jogar outra vez', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, DOZE, 5);
    assert.equal(papeis.length, 12);
    assert.equal(papeis.filter((p) => p.espiao).length, 1);
    localDe(papeis);
    const espiao = espiaoDe(papeis);
    await botao(page, 'Votar já').click();
    await votar(page, DOZE, [votosPara(DOZE, espiao)]);
    assert.deepEqual(await resultado(page), { vencedor: 'grupo', motivo: 'apanhado' });

    await botao(page, 'Jogar outra vez').click();
    const outra = await distribuir(page, DOZE);
    assert.equal(outra.filter((p) => p.espiao).length, 1);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('votação: inocente acusado dá vitória ao espião', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, TRES, 5);
    const alvo = papeis.find((p) => !p.espiao).nome;
    await botao(page, 'Votar já').click();
    await votar(page, TRES, [votosPara(TRES, alvo)]);
    assert.deepEqual(await resultado(page), { vencedor: 'espiao', motivo: 'inocente' });
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Palpite ---------- */

test('palpite certo ganha o espião', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, TRES, 5);
    const local = localDe(papeis);
    await botao(page, 'Sou o espião: adivinhar o local').click();
    assert.equal(await titulo(page), 'Adivinhar o local');
    assert.match(await page.locator('.aviso').textContent(), /uma tentativa/);
    assert.equal(await botao(page, 'Confirmar palpite').isDisabled(), true);
    await botao(page, local).click();
    await botao(page, 'Confirmar palpite').click();
    assert.deepEqual(await resultado(page), { vencedor: 'espiao', motivo: 'palpite-certo' });
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('palpite errado ganha o grupo', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, TRES, 5);
    const local = localDe(papeis);
    await botao(page, 'Sou o espião: adivinhar o local').click();
    const outro = (await page.locator('.esp-opcao').allTextContents()).map((t) => t.trim()).find((t) => t !== local);
    await botao(page, outro).click();
    await botao(page, 'Confirmar palpite').click();
    assert.deepEqual(await resultado(page), { vencedor: 'grupo', motivo: 'palpite-errado' });
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('cancelar o palpite volta à ronda e o relógio fica parado durante o palpite', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    await avancar(page, 4000);
    assert.equal(await relogio(page), '2:56');
    await botao(page, 'Sou o espião: adivinhar o local').click();
    await avancar(page, 30000);
    assert.equal(await titulo(page), 'Adivinhar o local');
    await botao(page, 'Cancelar').click();
    assert.equal(await titulo(page), 'Ronda');
    assert.equal(await relogio(page), '2:56');
    await avancar(page, 2000);
    assert.equal(await relogio(page), '2:54');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

// Simula navigator.wakeLock (ver menu.test.js); aqui só interessa se o ecrã está preso.
function instalarSimuladorEcra() {
  const est = { pedidos: 0, soltos: 0, vivos: [] };
  window.__ecra = est;
  Object.defineProperty(est, 'ativo', { get() { return est.vivos.length > 0; } });
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request() {
        est.pedidos += 1;
        return Promise.resolve({
          addEventListener() {},
          release() { est.soltos += 1; est.vivos.pop(); return Promise.resolve(); }
        }).then((s) => { est.vivos.push(s); return s; });
      }
    }
  });
}

async function estadoEcra(page) {
  return page.evaluate(() => ({ pedidos: __ecra.pedidos, soltos: __ecra.soltos, ativo: __ecra.ativo }));
}

test('ecrã fica ligado só com o relógio a correr: pausa, palpite, fim do tempo e cancelar', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await page.evaluate(instalarSimuladorEcra);
    await iniciarRonda(page, TRES, 3);
    await page.waitForTimeout(30);
    assert.equal((await estadoEcra(page)).ativo, true, 'a correr: ecrã ligado');

    await botao(page, 'Pausar').click();
    assert.equal((await estadoEcra(page)).ativo, false, 'em pausa: ecrã livre');

    await botao(page, 'Continuar').click();
    assert.equal((await estadoEcra(page)).ativo, true, 'a retomar: ecrã ligado');

    await botao(page, 'Sou o espião: adivinhar o local').click();
    assert.equal((await estadoEcra(page)).ativo, false, 'no palpite: ecrã livre');

    await botao(page, 'Cancelar').click();
    assert.equal((await estadoEcra(page)).ativo, true, 'ao cancelar o palpite: ecrã ligado');

    await avancar(page, 181000);
    assert.equal(await titulo(page), 'O tempo acabou');
    assert.equal((await estadoEcra(page)).ativo, false, 'no fim do tempo: ecrã livre');
    assert.equal((await estadoEcra(page)).pedidos, 3);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Tempo e pausa ---------- */

test('aos 10 s avisa, no fim toca e segue para a votação com um toque', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    await avancar(page, 170000);
    assert.equal(await page.locator('.esp-alerta').isVisible(), true);
    assert.equal(await relogio(page), '0:10');
    await avancar(page, 10500);
    assert.equal(await titulo(page), 'O tempo acabou');
    assert.equal(await botao(page, 'Votar já').count(), 0);
    await botao(page, 'Ir para a votação').click();
    assert.equal(await titulo(page), 'Passe o telemóvel a Ana');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('pausa e continua o relógio', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    await botao(page, 'Pausar').click();
    await avancar(page, 10000);
    assert.equal(await relogio(page), '3:00');
    await botao(page, 'Continuar').click();
    await avancar(page, 1000);
    assert.equal(await relogio(page), '2:59');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('? no ecrã do papel tapa o local e pausa; ao fechar, repõe', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await comecar(page, TRES, 5);
    await avancar(page, ATRASO);
    await botao(page, 'Ver o meu papel').click();
    await avancar(page, ATRASO);
    const antes = (await page.locator('[data-segredo]').textContent()).trim();
    assert.notEqual(antes, '•••');
    await page.click('#ajuda');
    assert.equal((await page.locator('[data-segredo]').textContent()).trim(), '•••');
    await page.keyboard.press('Escape');
    assert.equal((await page.locator('[data-segredo]').textContent()).trim(), antes);
    assert.equal(await page.locator('.explicacao-fundo').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('? na ronda pausa o relógio; ao fechar, continua', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    assert.equal(await relogio(page), '3:00');
    await page.click('#ajuda');
    await avancar(page, 5000);
    assert.equal(await relogio(page), '3:00');
    await page.keyboard.press('Escape');
    await avancar(page, 2000);
    assert.equal(await relogio(page), '2:58');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Votação e empates ---------- */

test('duplo empate: o espião escapa', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, QUATRO, 5);
    await botao(page, 'Votar já').click();
    const r1 = { Ana: 'Bruno', Bruno: 'Ana', Carla: 'Ana', Duarte: 'Bruno' };
    const r2 = { Ana: 'Bruno', Bruno: 'Ana', Carla: 'Bruno', Duarte: 'Ana' };
    const rotulos = await votar(page, QUATRO, [r1, r2]);
    assert.deepEqual(rotulos, ['Votação secreta', 'Segunda volta (só entre os empatados)']);
    const r = await resultado(page);
    assert.deepEqual(r, { vencedor: 'espiao', motivo: 'empate' });
    assert.match(await page.locator('[data-motivo]').textContent(), /escapa/);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('segunda volta com vencedor: o mais votado é acusado', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, QUATRO, 5);
    const espiao = espiaoDe(papeis);
    await botao(page, 'Votar já').click();
    const r1 = { Ana: 'Bruno', Bruno: 'Ana', Carla: 'Ana', Duarte: 'Bruno' };
    const r2 = { Ana: 'Bruno', Bruno: 'Ana', Carla: 'Bruno', Duarte: 'Bruno' };
    await votar(page, QUATRO, [r1, r2]);
    if (espiao === 'Bruno') {
      assert.deepEqual(await resultado(page), { vencedor: 'grupo', motivo: 'apanhado' });
    } else {
      assert.deepEqual(await resultado(page), { vencedor: 'espiao', motivo: 'inocente' });
    }
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Segredo, armazenamento e nomes ---------- */

test('durante a ronda o segredo não fica no DOM, na URL nem no armazenamento', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const papeis = await iniciarRonda(page, TRES, 5);
    const local = localDe(papeis);
    const html = await page.content();
    assert.ok(!html.includes('És o espião'), 'o texto do espião não está no DOM');
    assert.ok(!html.includes('data-espiao'));
    const aparicoes = await page.evaluate((loc) => Array.from(document.querySelectorAll('body *'))
      .filter((e) => Array.from(e.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() === loc))
      .map((e) => !!e.closest('.esp-locais')), local);
    assert.deepEqual(aparicoes, [true], 'o local só aparece na lista de 20');
    const armazenado = await page.evaluate(() => JSON.stringify({
      local: Object.keys(localStorage).map((k) => localStorage.getItem(k)),
      sessao: Object.keys(sessionStorage).map((k) => sessionStorage.getItem(k))
    }));
    assert.ok(!armazenado.includes(local), 'o local não está no armazenamento durante a ronda');
    assert.ok(!decodeURIComponent(page.url()).includes(local), 'o local não está na URL');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('nomes ficam só em sessionStorage; contexto novo começa sem nomes', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await botao(page, 'Começar').isDisabled();
    assert.equal(await botao(page, 'Começar').isDisabled(), true, 'Começar desativado com menos de 3');
    for (const n of ['Ana', 'Bruno']) {
      await page.fill('#nome', n);
      await botao(page, 'Adicionar').click();
    }
    assert.equal(await botao(page, 'Começar').isDisabled(), true);
    await page.fill('#nome', 'Carla');
    await botao(page, 'Adicionar').click();
    assert.equal(await botao(page, 'Começar').isDisabled(), false);
    await botao(page, 'Remover Carla').click();
    assert.equal(await page.locator('ol[aria-label="Jogadores"] li').count(), 2);
    await page.fill('#nome', 'Carla');
    await botao(page, 'Adicionar').click();

    const sessao = await page.evaluate(() => sessionStorage.getItem('jogoEspiao.jogadores'));
    assert.ok(sessao.includes('Carla'), 'os nomes ficam em sessionStorage');
    const local = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)])));
    assert.ok(!local.includes('Ana') && !local.includes('Carla'), 'nenhum nome no localStorage');
    assert.deepEqual(erros, []);

    const { page: p2, erros: e2, contexto: c2 } = await nova();
    try {
      assert.equal(await p2.locator('ol[aria-label="Jogadores"] li').count(), 0);
      assert.equal(await p2.getByText('Ainda sem jogadores.').isVisible(), true);
      assert.deepEqual(e2, []);
    } finally {
      await c2.close();
    }
  } finally {
    await contexto.close();
  }
});

test('voltar da bfcache leva ao início', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 5);
    await page.evaluate(() => {
      const ev = new Event('pageshow');
      Object.defineProperty(ev, 'persisted', { value: true });
      window.dispatchEvent(ev);
    });
    assert.equal(await titulo(page), 'Espião');
    assert.equal(await page.locator('[data-relogio]').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Layout ---------- */

test('360 px sem scroll horizontal em todos os ecrãs e nas seis cenas', async () => {
  const { page, erros, contexto } = await nova(360, 740);
  try {
    const nomes = ['Bartolomeu Gonçalves', 'Bruno', 'Carla'];
    for (const n of nomes) {
      await page.fill('#nome', n);
      await botao(page, 'Adicionar').click();
    }
    await botao(page, '3 min').click();
    await semScroll(page, 'início');

    await page.click('#ajuda');
    await semScroll(page, 'explicação 1');
    for (let i = 2; i <= 6; i++) {
      await botao(page, 'Seguinte').click();
      await semScroll(page, 'explicação ' + i);
    }
    await botao(page, 'Jogar').click();

    await botao(page, 'Começar').click();
    const papeis = await distribuir(page, nomes, async (onde) => semScroll(page, onde));
    await semScroll(page, 'ronda');

    await botao(page, 'Sou o espião: adivinhar o local').click();
    await semScroll(page, 'palpite');
    await botao(page, 'Cancelar').click();

    await botao(page, 'Votar já').click();
    await votar(page, nomes, [votosPara(nomes, espiaoDe(papeis))], async (onde) => semScroll(page, onde));
    await semScroll(page, 'resultado');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('papel: ? tapa o rótulo, o local e a frase, e repõe-nos; o título é o mesmo para todos', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await comecar(page, TRES, 5);
    const seletor = '[data-segredo], [data-tapar]';
    for (let i = 0; i < TRES.length; i++) {
      await avancar(page, ATRASO);
      await botao(page, 'Ver o meu papel').click();
      await avancar(page, ATRASO);
      assert.equal(await titulo(page), 'Só para ti');
      const antes = await page.locator(seletor).allTextContents();
      assert.equal(antes.length, 3);
      assert.ok(antes.every((t) => t.trim() !== '•••'));
      await page.click('#ajuda');
      assert.deepEqual(await page.locator(seletor).allTextContents(), ['•••', '•••', '•••']);
      await page.keyboard.press('Escape');
      assert.deepEqual(await page.locator(seletor).allTextContents(), antes);
      await botao(page, 'Já vi, esconder').click();
    }
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('papel: a frase ocupa as mesmas linhas e o cartão a mesma altura, a 360 e a 390 px', async () => {
  for (const largura of [360, 390]) {
    const { page, erros, contexto } = await nova(largura, 740);
    try {
      await comecar(page, TRES, 5);
      const medidas = [];
      for (let i = 0; i < TRES.length; i++) {
        await avancar(page, ATRASO);
        await botao(page, 'Ver o meu papel').click();
        await avancar(page, ATRASO);
        medidas.push(await page.evaluate(() => {
          const frase = document.querySelector('.esp-frase');
          const faixa = document.createRange();
          faixa.selectNodeContents(frase);
          const linhas = new Set(Array.from(faixa.getClientRects()).map((r) => Math.round(r.top))).size;
          return {
            espiao: document.querySelector('[data-segredo]').textContent.trim() === 'És o espião',
            texto: frase.textContent.trim(),
            linhas,
            cartao: Math.round(document.querySelector('.esp-papel').getBoundingClientRect().height)
          };
        }));
        await botao(page, 'Já vi, esconder').click();
      }
      const onde = largura + ' px ' + JSON.stringify(medidas);
      assert.equal(medidas.filter((m) => m.espiao).length, 1, onde);
      assert.ok(medidas.some((m) => m.espiao && m.texto === 'Descobre o local sem te denunciares. Podes adivinhar uma vez.'), onde);
      assert.equal(new Set(medidas.map((m) => m.linhas)).size, 1, 'mesmo número de linhas: ' + onde);
      assert.equal(new Set(medidas.map((m) => m.cartao)).size, 1, 'mesma altura do cartão: ' + onde);
      assert.deepEqual(erros, []);
    } finally {
      await contexto.close();
    }
  }
});

test('Votar já por engano: Voltar à ronda retoma o relógio a correr ou em pausa', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    await avancar(page, 4000);
    assert.equal(await relogio(page), '2:56');
    await botao(page, 'Votar já').click();
    assert.equal(await titulo(page), 'Passe o telemóvel a Ana');
    await avancar(page, 30000);
    await botao(page, 'Voltar à ronda').click();
    assert.equal(await titulo(page), 'Ronda');
    assert.equal(await relogio(page), '2:56');
    assert.equal(await botao(page, 'Pausar').count(), 1);
    await avancar(page, 2000);
    assert.equal(await relogio(page), '2:54');

    await botao(page, 'Pausar').click();
    await botao(page, 'Votar já').click();
    await avancar(page, 5000);
    await botao(page, 'Voltar à ronda').click();
    assert.equal(await titulo(page), 'Ronda');
    assert.equal(await botao(page, 'Continuar').count(), 1);
    await avancar(page, 5000);
    assert.equal(await relogio(page), '2:54');

    await botao(page, 'Continuar').click();
    await botao(page, 'Votar já').click();
    await avancar(page, ATRASO);
    await botao(page, 'Votar').click();
    await botao(page, 'Bruno').click();
    await botao(page, 'Confirmar voto').click();
    assert.equal(await titulo(page), 'Passe o telemóvel a Bruno');
    assert.equal(await botao(page, 'Voltar à ronda').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('depois de o tempo acabar, a passagem para a votação não oferece Voltar à ronda', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await iniciarRonda(page, TRES, 3);
    await avancar(page, 181000);
    assert.equal(await titulo(page), 'O tempo acabou');
    await botao(page, 'Ir para a votação').click();
    assert.equal(await titulo(page), 'Passe o telemóvel a Ana');
    assert.equal(await botao(page, 'Voltar à ronda').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('ronda a 390x844: Pausar, Votar já e Sou o espião ficam acima dos locais e visíveis; A correr centrado sob o relógio', async () => {
  const { page, erros, contexto } = await nova(390, 844);
  try {
    await iniciarRonda(page, TRES, 3);
    const m = await page.evaluate(() => {
      const caixa = (n) => {
        const r = n.getBoundingClientRect();
        return { y: r.top, b: r.bottom, cx: (r.left + r.right) / 2 };
      };
      const estado = document.querySelector('.esp-estado');
      return {
        altura: window.innerHeight,
        relogio: caixa(document.querySelector('[data-relogio]')),
        estado: Object.assign(caixa(estado), { texto: estado.textContent.trim(), alinhamento: getComputedStyle(estado).textAlign }),
        primeiro: caixa(document.querySelector('.esp-destaque')),
        locais: caixa(document.querySelector('.esp-locais')),
        botoes: Array.from(document.querySelectorAll('.esp-acoes button')).map((x) => Object.assign({ nome: x.textContent }, caixa(x)))
      };
    });
    assert.deepEqual(m.botoes.map((b) => b.nome), ['Pausar', 'Votar já', 'Sou o espião: adivinhar o local']);
    for (const b of m.botoes) {
      assert.ok(b.b <= m.altura, b.nome + ' fora do ecrã: ' + b.b);
      assert.ok(b.y > m.primeiro.b, b.nome + ' acima de quem começa');
      assert.ok(b.b <= m.locais.y, b.nome + ' abaixo dos locais');
    }
    assert.ok(m.estado.y >= m.relogio.b - 1, 'estado sob o relógio');
    assert.equal(m.estado.texto, 'A correr');
    assert.equal(m.estado.alinhamento, 'center');
    assert.ok(Math.abs(m.estado.cx - m.relogio.cx) < 1);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('explicação: na cena 4 o carimbo não tapa balões; na cena 6 os votos não se sobrepõem nem tocam no selo, a 360 e 390 px', async () => {
  for (const largura of [360, 390]) {
    const { page, erros, contexto } = await nova(largura, 740);
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.click('#ajuda');
      for (let i = 2; i <= 6; i++) {
        await botao(page, 'Seguinte').click();
        if (i !== 4 && i !== 6) continue;
        const d = await page.evaluate(() => {
          const f = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
          const todos = (s) => Array.from(document.querySelectorAll(s)).map((n) => f(n.getBoundingClientRect()));
          return { cena: todos('.esp-cena')[0], carimbo: todos('.esp-carimbo'), baloes: todos('.esp-balao'), votos: todos('.esp-voto'), selo: todos('.esp-selo') };
        });
        const cruza = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
        const onde = largura + ' px, cena ' + i;
        assert.ok(d.cena, onde + ': sem cena');
        if (i === 4) {
          assert.equal(d.carimbo.length, 1, onde);
          assert.ok(d.carimbo[0].b <= d.cena.b, onde + ': carimbo fora da cena');
          for (const b of d.baloes) assert.ok(!cruza(d.carimbo[0], b), onde + ': carimbo tapa um balão');
        } else {
          assert.equal(d.votos.length, 4, onde);
          for (let a = 0; a < d.votos.length; a++) {
            assert.ok(d.votos[a].l >= d.cena.l && d.votos[a].r <= d.cena.r, onde + ': voto fora da cena');
            assert.ok(!cruza(d.votos[a], d.selo[0]), onde + ': voto toca no selo');
            for (let b = a + 1; b < d.votos.length; b++) {
              assert.ok(!cruza(d.votos[a], d.votos[b]), onde + ': votos ' + a + ' e ' + b + ' sobrepostos');
            }
          }
        }
      }
      assert.deepEqual(erros, []);
    } finally {
      await contexto.close();
    }
  }
});

test('capturas de revisão: papel do espião e do grupo, ronda com botões acima dos locais, cenas 4 e 6', async () => {
  const { page, erros, contexto } = await nova(390, 844);
  try {
    await comecar(page, TRES, 3);
    const fotos = { espiao: false, grupo: false };
    for (let i = 0; i < TRES.length; i++) {
      await avancar(page, ATRASO);
      await botao(page, 'Ver o meu papel').click();
      await avancar(page, ATRASO);
      const chave = (await page.locator('[data-segredo]').textContent()).trim() === 'És o espião' ? 'espiao' : 'grupo';
      if (!fotos[chave]) {
        fotos[chave] = true;
        await page.screenshot({ path: path.join(CAPTURAS, 'espiao-papel-' + chave + '.png') });
      }
      await botao(page, 'Já vi, esconder').click();
    }
    assert.equal(await titulo(page), 'Ronda');
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-ronda-botoes.png') });

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('#ajuda');
    for (let i = 2; i <= 6; i++) {
      await botao(page, 'Seguinte').click();
      if (i === 4 || i === 6) {
        await page.waitForTimeout(100);
        await page.locator('.esp-cena').screenshot({ path: path.join(CAPTURAS, 'espiao-cena-' + i + '.png') });
      }
    }
    await page.keyboard.press('Escape');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('capturas: início, papel, ronda, palpite, resultado, explicação 1 a 6 e ronda no tema claro', async () => {
  const { page, erros, contexto } = await nova(390, 844);
  try {
    await page.fill('#nome', 'Ana');
    await botao(page, 'Adicionar').click();
    await page.fill('#nome', 'Bruno');
    await botao(page, 'Adicionar').click();
    await page.fill('#nome', 'Carla');
    await botao(page, 'Adicionar').click();
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-inicio.png') });

    await botao(page, 'Começar').click();
    let fotoPapel = false;
    const papeis = await distribuir(page, TRES, async (onde) => {
      if (onde === 'papel' && !fotoPapel) {
        fotoPapel = true;
        await page.screenshot({ path: path.join(CAPTURAS, 'espiao-papel.png') });
      }
    });
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-ronda.png') });

    await botao(page, 'Sou o espião: adivinhar o local').click();
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-palpite.png') });
    await botao(page, 'Cancelar').click();

    // As cenas usam animações CSS (tempo real): espera-se que acabem antes de cada captura.
    await page.click('#ajuda');
    await page.waitForTimeout(3500);
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-explicacao-1.png') });
    for (let i = 2; i <= 6; i++) {
      await botao(page, 'Seguinte').click();
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(CAPTURAS, 'espiao-explicacao-' + i + '.png') });
    }
    await page.keyboard.press('Escape');

    await page.evaluate(() => {
      window.Suntier.guardarPrefs({ tema: 'claro' });
      window.Suntier.aplicarTema();
    });
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-ronda-claro.png') });
    await page.evaluate(() => {
      window.Suntier.guardarPrefs({ tema: 'neon' });
      window.Suntier.aplicarTema();
    });

    await botao(page, 'Votar já').click();
    await votar(page, TRES, [votosPara(TRES, espiaoDe(papeis))]);
    await page.screenshot({ path: path.join(CAPTURAS, 'espiao-resultado.png') });
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});
