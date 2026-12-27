'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const URL_MENU = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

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

// Como a Máfia já está pronta, os testes de "em breve" usam este jogo fictício.
const JOGO_BREVE_TESTE = { id: 'teste-breve', nome: 'Jogo Fictício', frase: 'Só para testar o estado em breve.', icone: '🧪', cor: '#888888', jogadores: '2 a 4', tipo: 'grupo', estado: 'breve' };

// Acrescenta o jogo fictício quando jogos/lista.js define SUNTIER_JOGOS (o menu lê essa lista).
function injetarBreve(jogo) {
  let lista;
  Object.defineProperty(window, 'SUNTIER_JOGOS', {
    configurable: true,
    get() { return lista; },
    set(valor) { lista = Array.isArray(valor) ? valor.concat([jogo]) : valor; }
  });
}

async function nova({ largura = 390, altura = 844, hash = '', comBreve = false } = {}) {
  const contexto = await browser.newContext({
    viewport: { width: largura, height: altura },
    locale: 'pt-PT'
  });
  if (comBreve) await contexto.addInitScript(injetarBreve, JOGO_BREVE_TESTE);
  const page = await contexto.newPage();
  const erros = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') erros.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => erros.push('pageerror: ' + err.message));
  await page.goto(URL_MENU + hash);
  return { page, erros, contexto };
}

function tela(page, nome) {
  return page.locator(`[data-tela="${nome}"]`);
}

async function ecraAtivo(page) {
  return page.locator('.tela.ativa').getAttribute('data-tela');
}

function cartao(page, nome) {
  return page.locator('article.jogo', { hasText: nome });
}

async function foto(page, nome) {
  await page.screenshot({ path: path.join(CAPTURAS, nome), fullPage: true });
}

test('navegação entre ecrãs e retroceder', async () => {
  const { page, erros, contexto } = await nova();
  try {
    assert.equal(await ecraAtivo(page), 'inicio');

    await page.getByRole('button', { name: 'Ver Jogos', exact: true }).click();
    assert.equal(await ecraAtivo(page), 'jogos');
    assert.equal(await page.evaluate(() => location.hash), '#jogos');

    await tela(page, 'jogos').locator('[data-voltar]').click();
    assert.equal(await ecraAtivo(page), 'inicio');

    await page.getByRole('button', { name: 'Ver Jogos', exact: true }).click();
    await page.goBack();
    assert.equal(await ecraAtivo(page), 'inicio', 'retroceder do navegador deve voltar ao início');

    await page.getByRole('button', { name: 'Definições', exact: true }).click();
    assert.equal(await ecraAtivo(page), 'definicoes');
    await tela(page, 'definicoes').locator('[data-voltar]').click();
    assert.equal(await ecraAtivo(page), 'inicio');

    await page.getByRole('button', { name: 'Definições', exact: true }).click();
    await page.goBack();
    assert.equal(await ecraAtivo(page), 'inicio', 'retroceder a partir de Definições deve voltar ao início');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('favorito persiste ao recarregar', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos' });
  try {
    const estrela = page.locator('[data-favorito="impostor"]');
    assert.equal(await estrela.getAttribute('aria-pressed'), 'false');

    await estrela.click();
    assert.equal(await estrela.getAttribute('aria-pressed'), 'true');

    await page.reload();
    assert.equal(await ecraAtivo(page), 'jogos');
    assert.equal(await page.locator('[data-favorito="impostor"]').getAttribute('aria-pressed'), 'true');

    await page.locator('[data-favorito="impostor"]').click();
    await page.reload();
    assert.equal(await page.locator('[data-favorito="impostor"]').getAttribute('aria-pressed'), 'false');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('filtros: só tipos existentes, favoritos e mensagem vazia', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos' });
  try {
    const filtros = page.locator('[data-filtro]');
    assert.deepEqual(await filtros.allTextContents(), ['Todos', 'Favoritos', 'Em grupo']);

    const cartoes = page.locator('article.jogo');
    assert.equal(await cartoes.count(), 5);
    assert.equal(await page.locator('[data-filtro="todos"]').getAttribute('aria-pressed'), 'true');

    await page.locator('[data-filtro="favoritos"]').click();
    assert.equal(await cartoes.count(), 0);
    const aviso = page.locator('#aviso-vazio');
    assert.equal(await aviso.isVisible(), true);
    assert.match(await aviso.textContent(), /Ainda não tens favoritos/);

    await page.locator('[data-filtro="todos"]').click();
    await page.locator('[data-favorito="impostor"]').click();
    await page.locator('[data-filtro="favoritos"]').click();
    assert.equal(await cartoes.count(), 1);
    assert.match(await cartoes.first().textContent(), /Impostor/);
    assert.equal(await aviso.isHidden(), true);

    await page.locator('[data-filtro="tipo:grupo"]').click();
    assert.equal(await cartoes.count(), 5);
    assert.equal(await page.locator('[data-filtro="tipo:grupo"]').getAttribute('aria-pressed'), 'true');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('recentes: sem repetidos e limite de cinco, mais recente primeiro', async () => {
  const { page, erros, contexto } = await nova({ hash: '#inicio' });
  try {
    assert.equal(await page.locator('#faixa-recentes').isHidden(), true, 'sem recentes a faixa não aparece');

    const ordem = await page.evaluate(() => {
      const S = window.Suntier;
      S.registarJogo('a');
      S.registarJogo('b');
      S.registarJogo('a');
      const dois = S.recentes();
      ['c', 'd', 'e', 'f', 'g'].forEach((id) => S.registarJogo(id));
      return { dois, cinco: S.recentes() };
    });
    assert.deepEqual(ordem.dois, ['a', 'b']);
    assert.deepEqual(ordem.cinco, ['g', 'f', 'e', 'd', 'c']);

    await page.evaluate(() => window.localStorage.removeItem('suntier.recentes'));
    await page.reload(); // a página guarda os próprios valores; recarregar limpa a memória desta página

    // Clicar num jogo não o regista: quem regista é a página do jogo.
    // Impede-se só a navegação, para o clique ficar no menu.
    await page.goto(URL_MENU + '#jogos');
    await page.evaluate(() => {
      document.querySelector('a[data-jogo="impostor"]')
        .addEventListener('click', (e) => e.preventDefault());
    });
    await page.locator('a[data-jogo="impostor"]').click();
    assert.deepEqual(
      await page.evaluate(() => window.Suntier.recentes()),
      [],
      'clicar num jogo não o põe nos recentes'
    );

    // Semeia os recentes com registarJogo (o Impostor duas vezes: aparece uma só vez).
    await page.evaluate(() => {
      window.Suntier.registarJogo('impostor');
      window.Suntier.registarJogo('impostor');
    });
    await page.goto('about:blank');
    await page.goto(URL_MENU + '#inicio');
    assert.equal(await page.locator('#faixa-recentes').isVisible(), true);
    assert.equal(await page.locator('#lista-recentes .chip').count(), 1, 'o Impostor não se repete');
    assert.deepEqual(
      await page.evaluate(() => window.Suntier.recentes()),
      ['impostor']
    );

    // Cada chip usa a cor do seu jogo (#b14cff = rgb(177, 76, 255)).
    const corChip = await page.locator('#lista-recentes .chip-icone').evaluate(
      (el) => getComputedStyle(el).backgroundColor
    );
    assert.equal(corChip, 'rgb(177, 76, 255)', 'o chip do Impostor usa a cor do Impostor');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('definições persistem e mudam o tema', async () => {
  const { page, erros, contexto } = await nova({ hash: '#definicoes' });
  try {
    const som = page.locator('#interruptor-som');
    assert.equal(await som.getAttribute('aria-checked'), 'true');
    await som.click();
    assert.equal(await som.getAttribute('aria-checked'), 'false');

    assert.equal(await page.locator('html').getAttribute('data-tema'), 'neon');
    await page.locator('[data-tema-escolha="claro"]').click();
    assert.equal(await page.locator('html').getAttribute('data-tema'), 'claro');
    assert.equal(await page.locator('[data-tema-escolha="claro"]').getAttribute('aria-pressed'), 'true');

    await page.reload();
    assert.equal(await page.locator('html').getAttribute('data-tema'), 'claro', 'o tema persiste');
    assert.equal(await page.locator('#interruptor-som').getAttribute('aria-checked'), 'false', 'o som persiste');
    assert.equal(await page.locator('#interruptor-vibracao').getAttribute('aria-checked'), 'true');

    const prefs = await page.evaluate(() => window.Suntier.prefs());
    assert.deepEqual(prefs, { som: false, vibracao: true, tema: 'claro' });

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('jogo em breve não abre', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos', comBreve: true });
  try {
    const antes = page.url();
    const breve = cartao(page, 'Jogo Fictício');
    assert.equal(await breve.locator('a').count(), 0, 'o cartão em breve não tem ligação');
    assert.equal(await breve.locator('.etiqueta-breve').textContent(), 'Em breve');

    await breve.locator('h2').click();
    await page.waitForTimeout(300);
    assert.equal(page.url(), antes, 'clicar num jogo em breve não navega');
    assert.equal(await ecraAtivo(page), 'jogos');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('clicar no Impostor vai para jogos/impostor/index.html', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos' });
  try {
    await page.locator('a[data-jogo="impostor"]').click();
    await page.waitForURL(/jogos\/impostor\/index\.html$/);
    assert.match(page.url(), /jogos\/impostor\/index\.html$/);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('clicar na Máfia vai para jogos/mafia/index.html', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos' });
  try {
    await page.locator('a[data-jogo="mafia"]').click();
    await page.waitForURL(/jogos\/mafia\/index\.html$/);
    assert.match(page.url(), /jogos\/mafia\/index\.html$/);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('sem scroll horizontal a 360 px em todos os ecrãs e temas', async () => {
  for (const tema of ['neon', 'claro']) {
    for (const hash of ['#inicio', '#jogos', '#definicoes']) {
      const { page, contexto } = await nova({ largura: 360, altura: 740, hash });
      try {
        await page.evaluate((t) => window.Suntier.guardarPrefs({ tema: t }), tema);
        await page.goto(URL_MENU + hash);
        const medidas = await page.evaluate(() => ({
          larguraJanela: document.documentElement.clientWidth,
          larguraConteudo: document.documentElement.scrollWidth
        }));
        assert.ok(
          medidas.larguraConteudo <= medidas.larguraJanela,
          `${hash} (${tema}): conteúdo com ${medidas.larguraConteudo} px numa janela de ${medidas.larguraJanela} px`
        );
      } finally {
        await contexto.close();
      }
    }
  }
});

test('sem erros na consola numa passagem completa', async () => {
  const { page, erros, contexto } = await nova({ hash: '#inicio', comBreve: true });
  try {
    await page.getByRole('button', { name: 'Ver Jogos', exact: true }).click();
    await page.locator('[data-favorito="impostor"]').click();
    await page.locator('[data-filtro="favoritos"]').click();
    await page.locator('[data-filtro="todos"]').click();
    await page.locator('[data-filtro="tipo:grupo"]').click();
    await cartao(page, 'Jogo Fictício').locator('h2').click();
    await page.locator('[data-tela="jogos"] [data-voltar]').click();
    await page.getByRole('button', { name: 'Definições', exact: true }).click();
    await page.locator('#interruptor-vibracao').click();
    await page.locator('[data-tema-escolha="claro"]').click();
    await page.locator('[data-tema-escolha="neon"]').click();
    await page.locator('[data-tela="definicoes"] [data-voltar]').click();
    await page.goBack();
    await page.reload();
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('se o localStorage falhar ao gravar, vale o último valor desta página', async () => {
  const { page, erros, contexto } = await nova({ hash: '#definicoes' });
  try {
    // Simula quota cheia ou armazenamento bloqueado: a escrita lança erro, a leitura continua a funcionar.
    await page.evaluate(() => {
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    });

    await page.locator('[data-tema-escolha="claro"]').click();
    assert.equal(await page.locator('html').getAttribute('data-tema'), 'claro', 'o tema muda mesmo sem gravar');
    assert.equal(await page.evaluate(() => window.Suntier.prefs().tema), 'claro');

    await page.locator('#interruptor-som').click();
    assert.equal(await page.locator('#interruptor-som').getAttribute('aria-checked'), 'false');
    assert.deepEqual(
      await page.evaluate(() => window.Suntier.prefs()),
      { som: false, vibracao: true, tema: 'claro' }
    );

    await page.evaluate(() => window.Suntier.alternarFavorito('impostor'));
    assert.deepEqual(await page.evaluate(() => window.Suntier.favoritos()), ['impostor']);

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('depois de gravar com sucesso, lê o que estiver no localStorage', async () => {
  const { page, erros, contexto } = await nova({ hash: '#definicoes' });
  try {
    await page.locator('[data-tema-escolha="claro"]').click();
    assert.equal(await page.evaluate(() => window.Suntier.prefs().tema), 'claro');

    // Outra página escreve diretamente no localStorage: é este valor que tem de se ler.
    await page.evaluate(() => {
      window.localStorage.setItem('suntier.prefs', JSON.stringify({ som: false, vibracao: false, tema: 'neon' }));
    });
    assert.deepEqual(
      await page.evaluate(() => window.Suntier.prefs()),
      { som: false, vibracao: false, tema: 'neon' }
    );

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('voltar pela bfcache reaplica o tema e redesenha o ecrã atual', async () => {
  const { page, erros, contexto } = await nova({ hash: '#jogos' });
  try {
    assert.equal(await page.locator('html').getAttribute('data-tema'), 'neon');
    assert.equal(await page.locator('[data-favorito="impostor"]').getAttribute('aria-pressed'), 'false');

    // Outra página mudou o tema e o favorito; esta volta da bfcache com dados antigos.
    await page.evaluate(() => {
      localStorage.setItem('suntier.prefs', JSON.stringify({ som: true, vibracao: true, tema: 'claro' }));
      localStorage.setItem('suntier.favoritos', JSON.stringify(['impostor']));
      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
    });

    assert.equal(await page.locator('html').getAttribute('data-tema'), 'claro', 'o tema é reaplicado');
    assert.equal(await ecraAtivo(page), 'jogos', 'o ecrã atual mantém-se');
    assert.equal(await page.locator('[data-favorito="impostor"]').getAttribute('aria-pressed'), 'true', 'o ecrã é redesenhado');

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('capturas dos ecrãs para revisão visual', async () => {
  const { page, erros, contexto } = await nova({ hash: '#inicio' });
  try {
    await page.evaluate(() => window.Suntier.registarJogo('impostor'));
    await page.goto(URL_MENU + '#inicio');
    await foto(page, 'menu-inicio.png');

    await page.goto(URL_MENU + '#jogos');
    await page.locator('[data-favorito="impostor"]').click();
    await foto(page, 'menu-lista.png');

    await page.goto(URL_MENU + '#definicoes');
    await foto(page, 'menu-definicoes.png');

    await page.evaluate(() => window.Suntier.guardarPrefs({ tema: 'claro' }));
    await page.goto(URL_MENU + '#jogos');
    await foto(page, 'menu-lista-claro.png');
    await page.evaluate(() => window.Suntier.guardarPrefs({ tema: 'neon' }));

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('o menu apaga a chave antiga dos nomes sem a usar', async () => {
  const { page, erros, contexto } = await nova({ hash: '#inicio' });
  try {
    await page.evaluate(() => localStorage.setItem('jogoImpostor.jogadores', JSON.stringify(['Velha'])));
    await page.reload();
    assert.equal(await page.evaluate(() => localStorage.getItem('jogoImpostor.jogadores')), null);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('apagar dados: cancelar e Escape não apagam; apagar tudo só limpa as chaves desta app', async () => {
  const { page, erros, contexto } = await nova({ hash: '#definicoes' });
  try {
    await page.evaluate(() => {
      localStorage.setItem('suntier.favoritos', JSON.stringify(['impostor']));
      localStorage.setItem('suntier.prefs', JSON.stringify({ som: true, vibracao: true, tema: 'claro' }));
      localStorage.setItem('jogoImpostor.categorias', JSON.stringify([]));
      localStorage.setItem('jogoEspiao.partida', JSON.stringify({ x: 1 }));
      localStorage.setItem('jogoProibida.partida', JSON.stringify({ x: 1 }));
      localStorage.setItem('jogoQuemSou.usadas', JSON.stringify(['Ana']));
      localStorage.setItem('outraApp.x', 'fica');
      sessionStorage.setItem('jogoImpostor.jogadores', JSON.stringify(['Ana']));
    });
    await page.reload();

    const caixa = page.getByRole('alertdialog');
    const abrir = page.getByRole('button', { name: 'Apagar dados deste telemóvel', exact: true });
    const existe = (chave) => page.evaluate(
      (c) => localStorage.getItem(c) !== null || sessionStorage.getItem(c) !== null,
      chave
    );

    await abrir.click();
    await caixa.waitFor({ state: 'visible' });
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Tab');
      assert.equal(
        await page.evaluate(() => !!document.activeElement.closest('[role="alertdialog"]')),
        true,
        'o foco fica preso na caixa'
      );
    }
    await page.keyboard.press('Escape');
    await caixa.waitFor({ state: 'hidden' });
    assert.equal(await existe('suntier.favoritos'), true, 'Escape não apaga nada');

    await abrir.click();
    await caixa.waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await caixa.waitFor({ state: 'hidden' });
    assert.equal(await existe('suntier.favoritos'), true, 'cancelar não apaga nada');
    assert.equal(await existe('jogoImpostor.jogadores'), true, 'cancelar não apaga os nomes');

    await abrir.click();
    await caixa.waitFor({ state: 'visible' });
    await page.getByRole('button', { name: 'Apagar tudo', exact: true }).click();
    await caixa.waitFor({ state: 'hidden' });
    for (const chave of ['suntier.favoritos', 'suntier.prefs', 'jogoImpostor.categorias', 'jogoEspiao.partida', 'jogoProibida.partida', 'jogoQuemSou.usadas', 'jogoImpostor.jogadores']) {
      assert.equal(await existe(chave), false, chave + ' tem de ser apagada');
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('outraApp.x')), 'fica', 'uma chave alheia fica');
    assert.equal(await page.evaluate(() => document.documentElement.getAttribute('data-tema')), 'neon', 'o tema volta ao omisso');
    assert.equal(await page.locator('#estado-apagar').textContent(), 'Dados apagados deste telemóvel.');
    assert.equal(await page.locator('#estado-apagar').isVisible(), true);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

// Simula navigator.wakeLock: conta pedidos e largadas, e deixa a página perder o ecrã ou segurar um pedido.
function instalarSimuladorEcra() {
  const est = { pedidos: 0, soltos: 0, vivos: [], pendentes: [], segurar: false };
  window.__ecra = est;
  Object.defineProperty(est, 'ativo', { get() { return est.vivos.length > 0; } });
  function sentinela() {
    const s = new EventTarget();
    s.liberto = false;
    s.release = function () {
      if (!s.liberto) {
        s.liberto = true;
        est.soltos += 1;
        est.vivos = est.vivos.filter((x) => x !== s);
        s.dispatchEvent(new Event('release'));
      }
      return Promise.resolve();
    };
    return s;
  }
  // O sistema larga o ecrã sozinho (ex.: página escondida).
  est.perder = function () {
    est.vivos.slice().forEach((s) => {
      s.liberto = true;
      est.vivos = est.vivos.filter((x) => x !== s);
      s.dispatchEvent(new Event('release'));
    });
  };
  est.entregarPendentes = function () { est.pendentes.splice(0).forEach((f) => f()); };
  Object.defineProperty(navigator, 'wakeLock', {
    configurable: true,
    value: {
      request() {
        est.pedidos += 1;
        return new Promise((resolve) => {
          const entregar = () => {
            const s = sentinela();
            est.vivos.push(s);
            resolve(s);
          };
          if (est.segurar) est.pendentes.push(entregar); else entregar();
        });
      }
    }
  });
}

async function estadoEcra(page) {
  return page.evaluate(() => ({ pedidos: __ecra.pedidos, soltos: __ecra.soltos, ativo: __ecra.ativo }));
}

test('manterAcordado: pede ao ligar, não duplica pedidos e larga ao desligar', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await page.evaluate(instalarSimuladorEcra);
    await page.evaluate(() => {
      window.Suntier.manterAcordado(true);
      window.Suntier.manterAcordado(true);
      window.Suntier.manterAcordado(true);
    });
    await page.waitForTimeout(30);
    assert.deepEqual(await estadoEcra(page), { pedidos: 1, soltos: 0, ativo: true });
    await page.evaluate(() => window.Suntier.manterAcordado(false));
    assert.deepEqual(await estadoEcra(page), { pedidos: 1, soltos: 1, ativo: false });
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('manterAcordado: volta a pedir ao regressar à página, se ainda estiver ligado', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await page.evaluate(instalarSimuladorEcra);
    await page.evaluate(() => window.Suntier.manterAcordado(true));
    await page.evaluate(() => __ecra.perder());
    assert.deepEqual(await estadoEcra(page), { pedidos: 1, soltos: 0, ativo: false });
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(30);
    assert.deepEqual(await estadoEcra(page), { pedidos: 2, soltos: 0, ativo: true });
    await page.evaluate(() => window.Suntier.manterAcordado(false));
    assert.deepEqual(await estadoEcra(page), { pedidos: 2, soltos: 1, ativo: false });
    // Desligado: voltar a ficar visível não pede nada.
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await page.waitForTimeout(30);
    assert.equal((await estadoEcra(page)).pedidos, 2);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('manterAcordado: desligar durante um pedido pendente larga o ecrã ao chegar; ligar de novo não duplica', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await page.evaluate(instalarSimuladorEcra);
    await page.evaluate(() => { __ecra.segurar = true; window.Suntier.manterAcordado(true); window.Suntier.manterAcordado(false); });
    assert.deepEqual(await estadoEcra(page), { pedidos: 1, soltos: 0, ativo: false });
    await page.evaluate(() => __ecra.entregarPendentes());
    await page.waitForTimeout(30);
    assert.deepEqual(await estadoEcra(page), { pedidos: 1, soltos: 1, ativo: false });

    await page.evaluate(() => { window.Suntier.manterAcordado(true); window.Suntier.manterAcordado(false); window.Suntier.manterAcordado(true); });
    assert.equal((await estadoEcra(page)).pedidos, 2);
    await page.evaluate(() => __ecra.entregarPendentes());
    await page.waitForTimeout(30);
    assert.deepEqual(await estadoEcra(page), { pedidos: 2, soltos: 1, ativo: true });
    await page.evaluate(() => window.Suntier.manterAcordado(false));
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('manterAcordado: sem a API, ou com pedido recusado, não dá erro', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await page.evaluate(() => Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined }));
    await page.evaluate(() => { window.Suntier.manterAcordado(true); window.Suntier.manterAcordado(false); });
    await page.evaluate(() => Object.defineProperty(navigator, 'wakeLock', {
      configurable: true,
      value: { request() { return Promise.reject(new Error('negado')); } }
    }));
    await page.evaluate(() => window.Suntier.manterAcordado(true));
    await page.waitForTimeout(30);
    await page.evaluate(() => window.Suntier.manterAcordado(false));
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});
