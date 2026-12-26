'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const URL_JOGO = pathToFileURL(path.join(__dirname, '..', 'jogos', 'impostor', 'index.html')).href;
const URL_MENU = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const JOGADORES = ['Ana', 'Bruno', 'Carla'];
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

const PASSAR = 'Passe o telemóvel à próxima pessoa';
const TITULOS = [
  'Juntem-se',
  'Passem o telemóvel',
  'Vejam a palavra em segredo',
  'Digam uma dica',
  'Votem no suspeito',
  'Quem ganha?'
];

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

// marcarVista: false deixa a primeira visita por fazer (a explicação abre sozinha).
async function abrirPagina(largura = 390, altura = 844, marcarVista = true) {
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
  await page.goto(URL_JOGO);
  if (marcarVista) {
    await page.evaluate(() => window.Suntier && window.Suntier.marcarExplicacaoVista('impostor'));
    await page.reload();
  }
  return { page, erros, contexto };
}

async function adicionarJogadores(page, nomes) {
  for (const n of nomes) {
    await page.getByLabel('Nome do jogador', { exact: true }).fill(n);
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
  }
}

async function comecar(page) {
  await page.getByRole('button', { name: 'Começar jogo', exact: true }).click();
}

async function nomeNoEcra(page) {
  return (await page.locator('.nome-grande').textContent()).trim();
}

async function semScrollHorizontal(page, quando) {
  const r = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth
  }));
  assert.ok(r.sw <= r.cw, quando + ': scroll horizontal (' + r.sw + ' > ' + r.cw + ')');
}

// Espera até o botão com este texto estar ativo (o ecrã só o ativa passado um pequeno atraso).
async function botaoAtivo(page, texto) {
  await page.waitForFunction((t) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t);
    return !!b && !b.disabled;
  }, texto);
}

function janela(page) {
  return page.getByRole('dialog');
}

async function abrirAjuda(page) {
  await page.getByRole('button', { name: 'Como se joga', exact: true }).click();
  await janela(page).waitFor();
}

async function fecharComEscape(page) {
  await page.keyboard.press('Escape');
  await janela(page).waitFor({ state: 'detached' });
}

async function passoAtual(page, titulo) {
  await janela(page).getByRole('heading', { name: titulo, exact: true }).waitFor();
}

async function contadorDe(page) {
  return (await janela(page).locator('.explicacao-contador').textContent()).trim();
}

test('abre sozinha na 1.ª visita e não abre na 2.ª', async () => {
  const { page, erros, contexto } = await abrirPagina(390, 844, false);
  try {
    await janela(page).waitFor();
    await passoAtual(page, TITULOS[0]);
    assert.equal(await contadorDe(page), '1 de 6');
    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    assert.equal(await janela(page).count(), 0, 'na 2.ª visita a explicação não pode abrir sozinha');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('o "?" reabre a explicação e Seguinte, Anterior, pontos, Jogar e Escape funcionam', async () => {
  const { page, erros, contexto } = await abrirPagina();
  try {
    await abrirAjuda(page);
    await passoAtual(page, TITULOS[0]);
    assert.equal(await contadorDe(page), '1 de 6');
    assert.ok(await janela(page).getByRole('button', { name: 'Anterior', exact: true }).isDisabled());

    for (let i = 1; i < TITULOS.length; i++) {
      await janela(page).getByRole('button', { name: 'Seguinte', exact: true }).click();
      await passoAtual(page, TITULOS[i]);
      assert.equal(await contadorDe(page), (i + 1) + ' de 6');
    }
    assert.equal(await janela(page).getByRole('button', { name: 'Seguinte', exact: true }).count(), 0, 'no último passo não há Seguinte');
    await janela(page).getByRole('button', { name: 'Anterior', exact: true }).click();
    await passoAtual(page, TITULOS[4]);

    await janela(page).getByRole('button', { name: 'Passo 2: Passem o telemóvel', exact: true }).click();
    await passoAtual(page, TITULOS[1]);

    await janela(page).getByRole('button', { name: 'Passo 6: Quem ganha?', exact: true }).click();
    await janela(page).getByRole('button', { name: 'Jogar', exact: true }).click();
    await janela(page).waitFor({ state: 'detached' });

    await abrirAjuda(page);
    await janela(page).getByRole('button', { name: 'Saltar', exact: true }).click();
    await janela(page).waitFor({ state: 'detached' });

    await abrirAjuda(page);
    await fecharComEscape(page);

    await abrirAjuda(page);
    await janela(page).getByRole('button', { name: 'Fechar explicação', exact: true }).click();
    await janela(page).waitFor({ state: 'detached' });

    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('deslizar no cartão muda de passo', async () => {
  const { page, erros, contexto } = await abrirPagina();
  try {
    await abrirAjuda(page);
    const caixa = await janela(page).boundingBox();
    const x = caixa.x + caixa.width / 2;
    const y = caixa.y + caixa.height * 0.7;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - 120, y, { steps: 10 });
    await page.mouse.up();
    await passoAtual(page, TITULOS[1]);
    assert.equal(await contadorDe(page), '2 de 6');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('o "?" no ecrã da palavra não muda a vez nem revela a palavra', async () => {
  const { page, erros, contexto } = await abrirPagina();
  try {
    await adicionarJogadores(page, ['Ana', 'Bruno', 'Carla']);
    await comecar(page);

    // No ecrã Passar: abrir e fechar não muda a pessoa da vez.
    await abrirAjuda(page);
    await fecharComEscape(page);
    assert.equal(await nomeNoEcra(page), 'Ana');
    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();

    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    const palavra = (await page.locator('[data-testid="palavra"]').textContent()).trim();
    assert.ok(palavra.length > 0);

    // Com a ajuda aberta, a palavra tem de estar tapada, dentro e fora da janela.
    await abrirAjuda(page);
    const tapada = (await page.locator('[data-testid="palavra"]').textContent()).trim();
    assert.notEqual(tapada, palavra, 'a palavra tem de estar tapada com a ajuda aberta');
    const html = await page.evaluate(() => {
      const c = document.body.cloneNode(true);
      c.querySelectorAll('script').forEach((s) => s.remove());
      c.querySelectorAll('[data-testid="palavra"]').forEach((n) => { n.textContent = ''; });
      return c.innerText;
    });
    assert.ok(!html.includes(palavra), 'a palavra não pode aparecer com a ajuda aberta');

    await fecharComEscape(page);
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    assert.equal((await page.locator('[data-testid="palavra"]').textContent()).trim(), palavra);

    // A vez não mudou: quem vê a palavra a seguir é a Ana, e depois o Bruno.
    await botaoAtivo(page, 'Já vi, esconder');
    await page.getByRole('button', { name: 'Já vi, esconder', exact: true }).click();
    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();
    assert.equal(await nomeNoEcra(page), 'Bruno');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('sair a meio da partida pede confirmação dentro da página', async () => {
  const { page, erros, contexto } = await abrirPagina();
  try {
    await adicionarJogadores(page, ['Ana', 'Bruno', 'Carla']);
    await comecar(page);
    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();

    await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
    await page.getByRole('alertdialog').waitFor();
    const tapada = (await page.locator('[data-testid="palavra"]').textContent()).trim();
    assert.equal(tapada, '•••', 'com a confirmação aberta a palavra não pode estar visível');
    assert.ok(page.url().includes('jogos/impostor'), 'ainda na página do jogo');

    await page.getByRole('button', { name: 'Continuar a jogar', exact: true }).click();
    await page.getByRole('alertdialog').waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    assert.notEqual((await page.locator('[data-testid="palavra"]').textContent()).trim(), '•••', 'a palavra volta depois de continuar');

    await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
    await page.getByRole('button', { name: 'Sair para o menu', exact: true }).click();
    await page.waitForURL((u) => !u.toString().includes('jogos/impostor'));
    assert.equal(new URL(page.url()).pathname.endsWith('/index.html'), true);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('sem scroll horizontal a 360 px em todos os passos, e sem erros na consola', async () => {
  const { page, erros, contexto } = await abrirPagina(360, 740);
  try {
    await abrirAjuda(page);
    for (let i = 0; i < TITULOS.length; i++) {
      await passoAtual(page, TITULOS[i]);
      await semScrollHorizontal(page, 'passo ' + (i + 1));
      if (i < TITULOS.length - 1) {
        await janela(page).getByRole('button', { name: 'Seguinte', exact: true }).click();
      }
    }
    await fecharComEscape(page);
    await semScrollHorizontal(page, 'depois de fechar');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('capturas dos seis passos a 390 px', async () => {
  const { page, erros, contexto } = await abrirPagina(390, 844);
  try {
    await abrirAjuda(page);
    for (let i = 0; i < TITULOS.length; i++) {
      await passoAtual(page, TITULOS[i]);
      // Espera que as animações das cenas cheguem ao estado final.
      await page.waitForTimeout(3500);
      await page.screenshot({ path: path.join(CAPTURAS, 'explicacao-' + (i + 1) + '.png') });
      if (i < TITULOS.length - 1) {
        await janela(page).getByRole('button', { name: 'Seguinte', exact: true }).click();
      }
    }
    await fecharComEscape(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

// Abre o jogo a partir do menu, como um utilizador: o retroceder tem de voltar ao menu.
async function abrirDoMenu(largura = 390, altura = 844) {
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
  await page.goto(URL_MENU);
  await page.goto(URL_JOGO);
  await page.evaluate(() => window.Suntier && window.Suntier.marcarExplicacaoVista('impostor'));
  await page.reload();
  return { page, erros, contexto };
}

function estaNoMenu(page) {
  return page.waitForURL((u) => !u.toString().includes('jogos/impostor'));
}

// Joga uma partida completa até ao Resultado. Com 3 jogadores, todos votam no primeiro suspeito da lista: há um vencedor à primeira volta.
async function jogarAteResultado(page) {
  for (let i = 0; i < JOGADORES.length; i++) {
    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();
    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    await page.getByRole('button', { name: 'Já vi, esconder', exact: true }).click();
  }
  await page.getByRole('heading', { name: 'Dicas', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Ir para a votação', exact: true }).click();
  for (let i = 0; i < JOGADORES.length; i++) {
    await page.getByText(PASSAR, { exact: true }).waitFor();
    await botaoAtivo(page, 'Votar');
    await page.getByRole('button', { name: 'Votar', exact: true }).click();
    await page.locator('[data-opcao]').first().click();
    await botaoAtivo(page, 'Confirmar voto');
    await page.getByRole('button', { name: 'Confirmar voto', exact: true }).click();
  }
  await page.getByRole('heading', { name: 'Resultado', exact: true }).waitFor();
}

test('retroceder no ecrã da palavra pede confirmação; Continuar mantém a partida; Sair vai ao menu', async () => {
  const { page, erros, contexto } = await abrirDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    const palavra = (await page.locator('[data-testid="palavra"]').textContent()).trim();

    await page.goBack();
    await page.getByRole('alertdialog').waitFor();
    assert.equal((await page.locator('[data-testid="palavra"]').textContent()).trim(), '•••', 'com a confirmação aberta a palavra está tapada');
    assert.ok(page.url().includes('jogos/impostor'), 'ainda na página do jogo');

    await page.getByRole('button', { name: 'Continuar a jogar', exact: true }).click();
    await page.getByRole('alertdialog').waitFor({ state: 'detached' });
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    assert.equal((await page.locator('[data-testid="palavra"]').textContent()).trim(), palavra, 'a partida mantém-se');

    await page.goBack();
    await page.getByRole('alertdialog').waitFor();
    await page.getByRole('button', { name: 'Sair para o menu', exact: true }).click();
    await estaNoMenu(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('retroceder no início volta ao menu sem confirmar', async () => {
  const { page, erros, contexto } = await abrirDoMenu();
  try {
    await page.goBack();
    await estaNoMenu(page);
    assert.equal(new URL(page.url()).pathname.endsWith('/index.html'), true);
    assert.equal(await page.getByRole('alertdialog').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('retroceder depois do resultado e de duas partidas volta ao menu', async () => {
  const { page, erros, contexto } = await abrirDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await jogarAteResultado(page);

    await page.getByRole('button', { name: 'Mudar jogadores ou categoria', exact: true }).click();
    await comecar(page);
    await jogarAteResultado(page);

    await page.goBack();
    await estaNoMenu(page);
    assert.equal(await page.getByRole('alertdialog').count(), 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('retroceder com a explicação aberta fecha só a explicação', async () => {
  const { page, erros, contexto } = await abrirDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await abrirAjuda(page);

    await page.goBack();
    await janela(page).waitFor({ state: 'detached' });
    assert.equal(await page.getByRole('alertdialog').count(), 0, 'a confirmação não abre por cima da explicação');
    assert.ok(page.url().includes('jogos/impostor'), 'continua no jogo');

    await page.goBack();
    await page.getByRole('alertdialog').waitFor();
    await page.getByRole('button', { name: 'Sair para o menu', exact: true }).click();
    await estaNoMenu(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

// Abre o jogo a partir da lista do menu, como um utilizador (o menu marca a origem).
async function abrirJogoDoMenu(largura = 390, altura = 844) {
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
  await page.goto(URL_MENU);
  await page.evaluate(() => window.Suntier.marcarExplicacaoVista('impostor'));
  await page.locator('[data-ir="jogos"]').first().click();
  await page.locator('a[data-jogo="impostor"]').click();
  await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
  return { page, erros, contexto };
}

// Sai pela caixa "Sair da partida?" e espera chegar ao menu.
async function sairPelaCaixa(page) {
  await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await page.getByRole('button', { name: 'Sair para o menu', exact: true }).click();
  await estaNoMenu(page);
}

// Depois de sair, o retroceder nunca pode voltar a mostrar o jogo.
async function retrocederNaoMostraJogo(page) {
  await page.goBack().catch(() => null);
  await page.waitForTimeout(500);
  assert.ok(!page.url().includes('jogos/impostor'), 'o retroceder mostrou o Impostor: ' + page.url());
}

test('sair a meio da partida pela caixa: o retroceder não mostra o Impostor', async () => {
  const { page, erros, contexto } = await abrirJogoDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await sairPelaCaixa(page);
    await retrocederNaoMostraJogo(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('"‹ Menu" sem partida: o retroceder não mostra o Impostor', async () => {
  const { page, erros, contexto } = await abrirJogoDoMenu();
  try {
    await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
    await estaNoMenu(page);
    await retrocederNaoMostraJogo(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('depois de recarregar o jogo, sair e o retroceder não mostram o Impostor', async () => {
  const { page, erros, contexto } = await abrirJogoDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
    if ((await page.getByRole('alertdialog').count()) > 0) {
      await page.getByRole('button', { name: 'Sair para o menu', exact: true }).click();
    }
    await estaNoMenu(page);
    await retrocederNaoMostraJogo(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('depois de abrir e fechar a caixa 3 vezes, sair e o retroceder não mostram o Impostor', async () => {
  const { page, erros, contexto } = await abrirJogoDoMenu();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    for (let i = 0; i < 3; i++) {
      await page.getByRole('link', { name: 'Voltar ao menu', exact: true }).click();
      await page.getByRole('alertdialog').waitFor();
      await page.getByRole('button', { name: 'Continuar a jogar', exact: true }).click();
      await page.getByRole('alertdialog').waitFor({ state: 'detached' });
    }
    await sairPelaCaixa(page);
    await retrocederNaoMostraJogo(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('aberto diretamente pelo endereço, sair vai para o menu e o retroceder não mostra o Impostor', async () => {
  const { page, erros, contexto } = await abrirPagina();
  try {
    await adicionarJogadores(page, JOGADORES);
    await comecar(page);
    await sairPelaCaixa(page);
    assert.equal(new URL(page.url()).pathname.endsWith('/index.html'), true, 'sair tem de ir para o menu');
    await retrocederNaoMostraJogo(page);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});
