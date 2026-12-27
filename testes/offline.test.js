'use strict';

// Testes de instalação e uso sem internet: manifest, ícones, lista do sw.js e
// um percurso real com o servidor parado e a rede desligada.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const RAIZ = path.join(__dirname, '..');
const PASTA_APP = '/Jogodoimpostor/';

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.json': 'application/json; charset=utf-8'
};

let browser;

// Servidor estático mínimo: serve a raiz do projeto sob /Jogodoimpostor/.
function iniciarServidor() {
  return new Promise((resolve, reject) => {
    const servidor = http.createServer((pedido, resposta) => {
      let caminho;
      try {
        caminho = decodeURIComponent(new URL(pedido.url, 'http://127.0.0.1').pathname);
      } catch (e) {
        resposta.writeHead(400).end();
        return;
      }
      if (!caminho.startsWith(PASTA_APP)) {
        resposta.writeHead(404).end();
        return;
      }
      let relativo = caminho.slice(PASTA_APP.length);
      if (relativo === '' || relativo.endsWith('/')) relativo += 'index.html';
      const ficheiro = path.normalize(path.join(RAIZ, relativo));
      if (!ficheiro.startsWith(RAIZ + path.sep) || !fs.existsSync(ficheiro) || fs.statSync(ficheiro).isDirectory()) {
        resposta.writeHead(404).end();
        return;
      }
      resposta.writeHead(200, {
        'Content-Type': TIPOS[path.extname(ficheiro)] || 'application/octet-stream',
        'Cache-Control': 'no-cache'
      });
      fs.createReadStream(ficheiro).pipe(resposta);
    });
    servidor.on('error', reject);
    servidor.listen(0, '127.0.0.1', () => resolve(servidor));
  });
}

function fechar(servidor) {
  return new Promise((resolve) => {
    servidor.close(() => resolve());
    servidor.closeAllConnections();
  });
}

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

function lerPng(ficheiro) {
  const dados = fs.readFileSync(ficheiro);
  const assinatura = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(dados.subarray(0, 8).equals(assinatura), `${ficheiro} não é um PNG`);
  return { largura: dados.readUInt32BE(16), altura: dados.readUInt32BE(20) };
}

function listaPrecarga() {
  const sw = fs.readFileSync(path.join(RAIZ, 'sw.js'), 'utf8');
  const cabeca = sw.match(/const PRECARGA = (\[[\s\S]*?\]);/);
  assert.ok(cabeca, 'sw.js tem de declarar const PRECARGA = [...]');
  return JSON.parse(cabeca[1]);
}

function lerManifest() {
  return JSON.parse(fs.readFileSync(path.join(RAIZ, 'manifest.webmanifest'), 'utf8'));
}

before(async () => {
  browser = await abrirBrowser();
});

after(async () => {
  if (browser) await browser.close();
});

test('manifest é válido e tem os campos da app', () => {
  const m = lerManifest();
  assert.equal(m.name, 'GatherPlay');
  assert.equal(m.short_name, 'GatherPlay');
  assert.equal(m.lang, 'pt-PT');
  assert.equal(m.display, 'standalone');
  assert.equal(m.orientation, 'portrait');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.equal(m.background_color, '#0b0718');
  assert.equal(m.theme_color, '#0b0718');

  // Relativos ao manifest: start_url e scope têm de ficar dentro da pasta da app.
  const base = new URL('http://127.0.0.1' + PASTA_APP + 'manifest.webmanifest');
  assert.equal(new URL(m.start_url, base).pathname, PASTA_APP);
  assert.equal(new URL(m.scope, base).pathname, PASTA_APP);
});

test('ícones do manifest existem e têm o tamanho declarado', () => {
  const m = lerManifest();
  const tamanhos = m.icons.map((i) => i.sizes);
  assert.ok(tamanhos.includes('192x192'), 'falta ícone 192');
  assert.ok(tamanhos.includes('512x512'), 'falta ícone 512');
  const maskable = m.icons.filter((i) => (i.purpose || '').split(' ').includes('maskable'));
  assert.equal(maskable.length, 1, 'falta um ícone maskable');

  for (const icone of m.icons) {
    assert.equal(icone.type, 'image/png');
    const ficheiro = path.join(RAIZ, icone.src);
    assert.ok(fs.existsSync(ficheiro), `${icone.src} não existe`);
    const [l, a] = icone.sizes.split('x').map(Number);
    assert.deepEqual(lerPng(ficheiro), { largura: l, altura: a }, `${icone.src} com tamanho diferente do declarado`);
  }
});

test('index.html liga o manifest, o favicon e o apple-touch-icon (180)', () => {
  const html = fs.readFileSync(path.join(RAIZ, 'index.html'), 'utf8');
  assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/);
  const favicon = html.match(/<link rel="icon" href="([^"]+)"/);
  assert.ok(favicon, 'falta o favicon');
  assert.ok(fs.existsSync(path.join(RAIZ, favicon[1])), 'o favicon não existe');
  const apple = html.match(/<link rel="apple-touch-icon" href="([^"]+)"/);
  assert.ok(apple, 'falta o apple-touch-icon');
  assert.deepEqual(lerPng(path.join(RAIZ, apple[1])), { largura: 180, altura: 180 });
});

test('todos os ficheiros da lista do sw.js existem no disco', () => {
  const lista = listaPrecarga();
  for (const caminho of ['index.html', 'manifest.webmanifest', 'app/menu.js', 'jogos/lista.js', 'jogos/impostor/index.html', 'jogos/impostor/passos.js', 'jogos/espiao/index.html', 'jogos/espiao/jogo.js', 'jogos/espiao/logica.js', 'jogos/espiao/passos.js', 'jogos/espiao/estilo.css', 'jogos/quem-sou-eu/index.html', 'jogos/quem-sou-eu/jogo.js', 'jogos/quem-sou-eu/logica.js', 'jogos/quem-sou-eu/palavras.js', 'jogos/quem-sou-eu/passos.js', 'jogos/quem-sou-eu/estilo.css', 'jogos/mafia/index.html', 'jogos/mafia/jogo.js', 'jogos/mafia/logica.js', 'jogos/mafia/passos.js', 'jogos/mafia/estilo.css']) {
    assert.ok(lista.includes(caminho), `${caminho} tem de estar na lista do sw.js`);
  }
  for (const caminho of lista) {
    assert.ok(fs.existsSync(path.join(RAIZ, caminho)), `${caminho} está na lista do sw.js mas não existe`);
  }
  for (const icone of lerManifest().icons) {
    assert.ok(lista.includes(icone.src), `${icone.src} tem de estar na lista do sw.js`);
  }
});

test('abre o menu, Ver Jogos e o Impostor sem rede', async () => {
  const servidor = await iniciarServidor();
  const { port } = servidor.address();
  const base = `http://127.0.0.1:${port}${PASTA_APP}`;
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'pt-PT',
    serviceWorkers: 'allow'
  });
  let servidorFechado = false;
  try {
    // 1. Visita o menu com rede e espera pelo service worker ativo.
    const pagina = await contexto.newPage();
    await pagina.goto(base);
    await pagina.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
    const ativo = await pagina.evaluate(() => navigator.serviceWorker.ready.then((r) => r.active.state));
    assert.equal(ativo, 'activated');
    const nomesCache = await pagina.evaluate(() => window.caches.keys());
    assert.ok(nomesCache.some((n) => n.indexOf('suntiergames-') === 0), 'o cache da app tem de existir');

    await pagina.getByRole('button', { name: 'Ver Jogos', exact: true }).click();
    await pagina.close();

    // 2. Desliga a rede de verdade: fecha o servidor e corta a rede do contexto.
    await fechar(servidor);
    servidorFechado = true;
    await contexto.setOffline(true);

    // 3. Menu, sem internet.
    const menu = await contexto.newPage();
    const erros = [];
    menu.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
    menu.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
    menu.on('response', (r) => { if (r.status() >= 400) erros.push('resposta ' + r.status() + ': ' + r.url()); });
    menu.on('requestfailed', (r) => erros.push('falhou: ' + r.url()));
    const respostaMenu = await menu.goto(base);
    assert.equal(respostaMenu.status(), 200, 'o menu tem de abrir sem rede');
    assert.equal(await menu.locator('.tela.ativa').getAttribute('data-tela'), 'inicio');
    assert.equal(await menu.locator('h1').first().textContent(), 'GatherPlay');

    // 4. Ver Jogos, sem internet.
    await menu.getByRole('button', { name: 'Ver Jogos', exact: true }).click();
    assert.equal(await menu.locator('.tela.ativa').getAttribute('data-tela'), 'jogos');
    assert.equal(await menu.locator('article.jogo').count(), 5, 'a lista de jogos tem de aparecer sem rede');

    // 5. Impostor, direto, nunca visitado antes nesta sessão.
    const respostaImpostor = await menu.goto(base + 'jogos/impostor/index.html');
    assert.equal(respostaImpostor.status(), 200, 'o Impostor tem de abrir sem rede');
    assert.match(await menu.title(), /Impostor/);

    // 5b. Espião, nunca visitado nesta sessão: abre só porque está na pré-carga.
    const respostaEspiao = await menu.goto(base + 'jogos/espiao/index.html');
    assert.equal(respostaEspiao.status(), 200, 'o Espião tem de abrir sem rede');
    assert.match(await menu.title(), /Espião/);

    // 5c. Palavra Proibida, nunca visitada nesta sessão: abre só porque está na pré-carga.
    const respostaProibida = await menu.goto(base + 'jogos/palavra-proibida/index.html');
    assert.equal(respostaProibida.status(), 200, 'a Palavra Proibida tem de abrir sem rede');
    assert.match(await menu.title(), /Proibida/);

    // 5d. Quem Sou Eu, nunca visitado nesta sessão: abre só porque está na pré-carga.
    const respostaQuemSou = await menu.goto(base + 'jogos/quem-sou-eu/index.html');
    assert.equal(respostaQuemSou.status(), 200, 'o Quem Sou Eu tem de abrir sem rede');
    assert.match(await menu.title(), /Quem Sou Eu/);

    // 5e. Máfia, nunca visitada nesta sessão: abre só porque está na pré-carga.
    const respostaMafia = await menu.goto(base + 'jogos/mafia/index.html');
    assert.equal(respostaMafia.status(), 200, 'a Máfia tem de abrir sem rede');
    assert.match(await menu.title(), /Máfia/);

    // 6. Endereço terminado em "/" também abre sem rede.
    const respostaPasta = await menu.goto(base + 'jogos/impostor/');
    assert.equal(respostaPasta.status(), 200, 'um endereço terminado em "/" abre sem rede');
    assert.match(await menu.title(), /Impostor/);

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
    if (!servidorFechado) await fechar(servidor);
  }
});

test('nenhum ficheiro visível ainda diz o nome antigo', () => {
  const antigo = 'Suntier' + 'Games';
  const extensoes = ['.html', '.js', '.css', '.md', '.webmanifest', '.json'];
  function recolher(pasta) {
    const saida = [];
    for (const nome of fs.readdirSync(pasta)) {
      const caminho = path.join(pasta, nome);
      if (fs.statSync(caminho).isDirectory()) saida.push(...recolher(caminho));
      else if (extensoes.includes(path.extname(nome))) saida.push(caminho);
    }
    return saida;
  }
  const ficheiros = [
    path.join(RAIZ, 'index.html'),
    path.join(RAIZ, 'LEIA-ME.md'),
    path.join(RAIZ, 'manifest.webmanifest'),
    path.join(RAIZ, 'sw.js'),
    ...recolher(path.join(RAIZ, 'app')),
    ...recolher(path.join(RAIZ, 'jogos'))
  ];
  const culpados = ficheiros.filter((f) => fs.readFileSync(f, 'utf8').includes(antigo));
  assert.deepEqual(culpados.map((f) => path.relative(RAIZ, f)), []);
});
