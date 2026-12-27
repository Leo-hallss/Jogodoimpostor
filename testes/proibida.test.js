'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const PASTA = path.join(__dirname, '..', 'jogos', 'palavra-proibida');
const URL_JOGO = pathToFileURL(path.join(PASTA, 'index.html')).href;
const CARTAS_EXISTEM = fs.existsSync(path.join(PASTA, 'cartas.js'));
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

// Relógio falso: começa aqui e só avança com page.clock.runFor.
const T0 = new Date('2026-12-27T10:00:00Z');
const ATRASO = 700;
const BLOQUEIO = 300;
const SEGUNDOS = 60000;
const QUATRO = ['Ana', 'Bruno', 'Carla', 'Duarte'];
const VINTE = Array.from({ length: 20 }, (_, i) => 'Jogador ' + (i + 1));

// Cartas de teste: injetadas com addInitScript, só nestes testes. Cada carta tem 5 proibidas.
const CARTAS_TESTE = [
  ['Praia', 'Areia', 'Mar', 'Sol', 'Verão', 'Toalha'],
  ['Hospital', 'Médico', 'Doente', 'Enfermeira', 'Seringa', 'Urgência'],
  ['Cozinha', 'Fogão', 'Panela', 'Comer', 'Frigorífico', 'Forno'],
  ['Cinema', 'Filme', 'Pipocas', 'Ecrã', 'Bilhete', 'Sala'],
  ['Escola', 'Professor', 'Aula', 'Caderno', 'Recreio', 'Quadro'],
  ['Montanha', 'Neve', 'Altitude', 'Pico', 'Escalada', 'Frio'],
  ['Avião', 'Voar', 'Asas', 'Piloto', 'Aeroporto', 'Bagagem'],
  ['Floresta', 'Árvores', 'Animais', 'Verde', 'Lenhador', 'Musgo'],
  ['Circo', 'Palhaço', 'Trapézio', 'Tenda', 'Magia', 'Leão'],
  ['Futebol', 'Bola', 'Golo', 'Relvado', 'Baliza', 'Árbitro'],
  ['Parque de diversões', 'Carrossel', 'Roda', 'Algodão', 'Bilhetes', 'Montanha-russa'],
  ['Supermercado', 'Carrinho', 'Compras', 'Caixa', 'Talho', 'Prateleiras']
].map(([p, ...x]) => ({ p, x }));

// Palavras compridas, para testar o ecrã de jogo no pior caso.
const CARTAS_LONGAS = [
  { p: 'Parque de diversões e algodão-doce', x: ['Montanha-russa', 'Carrossel', 'Algodão-doce', 'Bilhetes de entrada', 'Autocarro turístico'] },
  { p: 'Supermercado de bairro com talho', x: ['Carrinho de compras', 'Prateleiras', 'Caixa registadora', 'Talho municipal', 'Frescos'] }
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

// Sem cartas.js no disco, o browser acusa o ficheiro em falta; isso não é erro do jogo.
function errosReais(erros) {
  return CARTAS_EXISTEM ? erros : erros.filter((e) => !/Failed to load resource|ERR_FILE_NOT_FOUND/.test(e));
}

async function nova(largura = 390, altura = 844, cartas = CARTAS_TESTE) {
  const contexto = await browser.newContext({
    viewport: { width: largura, height: altura },
    locale: 'pt-PT'
  });
  await contexto.addInitScript((c) => { window.CARTAS_PROIBIDA = c; }, cartas);
  const page = await contexto.newPage();
  const erros = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') erros.push('console: ' + msg.text());
  });
  page.on('pageerror', (err) => erros.push('pageerror: ' + err.message));
  await page.clock.install({ time: T0 });
  await page.goto(URL_JOGO);
  // A primeira visita abre a explicação sozinha; marca-a como vista e recarrega.
  await page.evaluate(() => window.Suntier && window.Suntier.marcarExplicacaoVista('palavra-proibida'));
  await page.reload();
  await page.clock.pauseAt(new Date(T0.getTime() + 1000));
  return { page, erros, contexto };
}

const bt = (page, nome) => page.getByRole('button', { name: nome, exact: true });
const avancar = (page, ms) => page.clock.runFor(ms);

async function titulo(page) {
  return (await page.locator('h1').first().textContent()).trim();
}

async function relogio(page) {
  return (await page.locator('[data-relogio]').textContent()).trim();
}

async function pontosVez(page) {
  return (await page.locator('[data-pontos-vez]').textContent()).trim();
}

async function palavraAtual(page) {
  return (await page.locator('h1.pp-palavra').textContent()).trim();
}

async function proibidasAtuais(page) {
  return (await page.locator('ul.pp-proibidas li').allTextContents()).map((s) => s.trim());
}

async function totalResumo(page) {
  const t = await page.locator('[data-total]').textContent();
  return parseInt(t.replace('Total da vez:', '').trim(), 10);
}

async function lerPlacar(page) {
  const t = await page.locator('[data-placar]').textContent();
  const m = t.match(/Laranja (-?\d+) · Azul (-?\d+)/);
  assert.ok(m, 'placar com formato esperado: ' + t);
  return [Number(m[1]), Number(m[2])];
}

async function semScroll(page, onde) {
  const r = await page.evaluate(() => ({
    s: document.documentElement.scrollWidth,
    c: document.documentElement.clientWidth
  }));
  assert.ok(r.s <= r.c, onde + ': scrollWidth ' + r.s + ' > clientWidth ' + r.c);
}

// Ecrã de jogo: sem scroll vertical nem horizontal, e o botão Passar dentro do ecrã.
async function caberNoEcra(page, onde) {
  const r = await page.evaluate(() => ({
    sh: document.documentElement.scrollHeight,
    ch: document.documentElement.clientHeight,
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
    fundo: document.querySelector('[data-resposta="passar"]').getBoundingClientRect().bottom
  }));
  assert.ok(r.sh <= r.ch, onde + ': a página tem ' + r.sh + 'px e o ecrã ' + r.ch + 'px');
  assert.ok(r.sw <= r.cw, onde + ': scroll horizontal ' + r.sw + ' > ' + r.cw);
  assert.ok(r.fundo <= r.ch, onde + ': o botão Passar sai do ecrã');
}

// Adiciona os nomes e sorteia as equipas (fica no ecrã Equipas).
async function configurar(page, nomes, rondas = 3) {
  if (rondas !== 3) await bt(page, rondas + ' rondas').click();
  for (const n of nomes) {
    await page.fill('#nome', n);
    await bt(page, 'Adicionar').click();
  }
  await bt(page, 'Sortear equipas').click();
}

// Passa do ecrã Vez para a palavra: espera os 700 ms do botão e começa os 60 segundos.
async function comecarVez(page) {
  await avancar(page, ATRASO);
  await bt(page, 'Começar os 60 segundos').click();
}

async function jogar(page, resultado) {
  await page.locator(`[data-resposta="${resultado}"]`).click();
  await avancar(page, BLOQUEIO);
}

// Fim do tempo: o resumo abre com as escolhas bloqueadas 700 ms; esperamos esse tempo para o resto dos testes.
async function fecharVez(page) {
  await avancar(page, SEGUNDOS);
  assert.equal(await titulo(page), 'Resumo da vez');
  await avancar(page, ATRASO);
}

async function confirmar(page) {
  await bt(page, 'Confirmar e continuar').click();
}

// Uma vez inteira com estas respostas; deixa acabar o tempo e confirma. Devolve a equipa e o total.
async function vezCompleta(page, respostas) {
  const equipa = await page.locator('[data-equipa]').getAttribute('data-equipa');
  await comecarVez(page);
  for (const r of respostas) await jogar(page, r);
  await fecharVez(page);
  const total = await totalResumo(page);
  await confirmar(page);
  return { equipa, total };
}

// Partida em que a vez k dá k+1 certos: as somas das duas equipas nunca empatam.
async function jogarPartida(page, nomes, rondas) {
  await configurar(page, nomes, rondas);
  await bt(page, 'Começar').click();
  const esperado = [0, 0];
  for (let k = 0; k < rondas * 2; k++) {
    assert.equal(await titulo(page), 'Ronda ' + (Math.floor(k / 2) + 1) + ' de ' + rondas);
    const { equipa, total } = await vezCompleta(page, Array(k + 1).fill('certo'));
    assert.equal(total, k + 1, 'total da vez ' + (k + 1));
    esperado[equipa === 'Laranja' ? 0 : 1] += total;
  }
  assert.equal(await titulo(page), 'Resultado');
  assert.equal(
    await page.locator('[data-placar-final]').textContent(),
    'Laranja ' + esperado[0] + ' · Azul ' + esperado[1]
  );
  const vencedor = esperado[0] > esperado[1] ? 'Laranja' : 'Azul';
  assert.equal(await page.locator('[data-vencedor]').getAttribute('data-vencedor'), vencedor);
  return esperado;
}

/* ---------- Partida ---------- */

test('partida completa de 3 rondas com 4 jogadores: pontos e vencedor conferidos', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await jogarPartida(page, QUATRO, 3);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('partida completa de 3 rondas com 20 jogadores: pontos e vencedor conferidos', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await jogarPartida(page, VINTE, 3);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('correção no resumo muda o total e a pontuação da equipa', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await jogar(page, 'certo');
    await jogar(page, 'certo');
    await jogar(page, 'erro');
    await fecharVez(page);
    assert.equal(await totalResumo(page), 1);
    await page.locator('li.pp-linha-resumo').nth(2).getByRole('button', { name: 'Acertou', exact: true }).click();
    assert.equal(await totalResumo(page), 3);
    await confirmar(page);
    const [a, b] = await lerPlacar(page);
    assert.equal(a + b, 3);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('três passagens por vez; a quarta não passa e diz porquê', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    for (let i = 0; i < 3; i++) await jogar(page, 'passar');
    assert.equal(await page.locator('[data-resposta="passar"]').isDisabled(), true);
    assert.equal(await bt(page, 'Passar (0 restam)').count(), 1);
    await jogar(page, 'certo');
    await fecharVez(page);
    const quarta = page.locator('li.pp-linha-resumo').nth(3);
    await quarta.getByRole('button', { name: 'Passou', exact: true }).click();
    assert.match(await page.getByRole('alert').textContent(), /3 passagens/);
    assert.match(await page.getByRole('alert').textContent(), /Muda primeiro outra para Acertou ou Erro\./);
    assert.equal(await quarta.getByRole('button', { name: 'Acertou', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await totalResumo(page), 1);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('a carta que ficou a meio não conta, diz isso e fica como usada', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await jogar(page, 'certo');
    await jogar(page, 'certo');
    const meio = await palavraAtual(page);
    await fecharVez(page);
    assert.equal(await totalResumo(page), 2);
    assert.ok((await page.locator('[data-meio]').textContent()).includes(meio));
    assert.equal(await page.locator('li.pp-linha-resumo').count(), 2);
    await confirmar(page);
    const usadas = JSON.parse(await page.evaluate(() => localStorage.getItem('jogoProibida.usadas')));
    assert.ok(usadas.includes(meio), 'a carta a meio fica nas usadas');
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('pausa esconde a carta e para o relógio; continuar repõe tudo', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await avancar(page, 5000);
    await page.locator('[data-pausa]').click();
    assert.equal(await palavraAtual(page), '•••');
    assert.deepEqual(await proibidasAtuais(page), ['•••', '•••', '•••', '•••', '•••']);
    assert.equal(await page.locator('[data-resposta="certo"]').isDisabled(), true);
    const parado = await relogio(page);
    await avancar(page, 5000);
    assert.equal(await relogio(page), parado);
    await bt(page, 'Continuar').click();
    assert.notEqual(await palavraAtual(page), '•••');
    await avancar(page, 1000);
    assert.notEqual(await relogio(page), parado);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('"?" tapa a palavra e pausa o relógio; fechar repõe e volta a correr', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await avancar(page, 3000);
    await page.getByRole('button', { name: 'Como se joga', exact: true }).click();
    assert.equal(await palavraAtual(page), '•••');
    const parado = await relogio(page);
    await avancar(page, 5000);
    assert.equal(await relogio(page), parado);
    await bt(page, 'Fechar explicação').click();
    assert.notEqual(await palavraAtual(page), '•••');
    await avancar(page, 1000);
    assert.notEqual(await relogio(page), parado);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('duplo toque conta uma só carta; o botão só ativa após 700 ms; aviso nos últimos 10 s', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await page.clock.runFor(100);
    assert.equal(await bt(page, 'Começar os 60 segundos').isDisabled(), true);
    await avancar(page, ATRASO);
    assert.equal(await bt(page, 'Começar os 60 segundos').isDisabled(), false);
    await bt(page, 'Começar os 60 segundos').click();
    await page.locator('[data-resposta="certo"]').dblclick();
    assert.equal(await pontosVez(page), '+1 nesta vez');
    await avancar(page, BLOQUEIO);
    assert.equal(await pontosVez(page), '+1 nesta vez');
    await avancar(page, 49000);
    assert.equal(await page.locator('[data-aviso]').isVisible(), false);
    await avancar(page, 2000);
    assert.equal(await page.locator('[data-aviso]').isVisible(), true);
    assert.equal(await relogio(page), '0:09');
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('trocar pessoas de equipa; equipa com menos de 2 bloqueia Começar e diz porquê', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    const laranja = page.locator('[aria-label="Equipa Laranja"] .pp-nome-btn');
    const azul = page.locator('[aria-label="Equipa Azul"] .pp-nome-btn');
    assert.equal(await laranja.count(), 2);
    assert.equal(await azul.count(), 2);
    const nome = (await laranja.first().textContent()).trim();
    await page.getByRole('button', { name: 'Mover ' + nome + ' para a equipa Azul', exact: true }).click();
    assert.equal(await laranja.count(), 1);
    assert.equal(await azul.count(), 3);
    assert.ok((await azul.allTextContents()).map((s) => s.trim()).includes(nome));
    assert.equal(await bt(page, 'Começar').isDisabled(), true);
    assert.match(await page.locator('[data-razao]').textContent(), /pelo menos 2/);
    await page.getByRole('button', { name: 'Mover ' + nome + ' para a equipa Laranja', exact: true }).click();
    assert.equal(await bt(page, 'Começar').isDisabled(), false);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('empate no fim das rondas vai a desempate; a primeira vez a mais decide', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    for (let k = 0; k < 6; k++) await vezCompleta(page, []);
    assert.equal(await titulo(page), 'Desempate');
    const sete = await vezCompleta(page, ['certo']);
    assert.equal(sete.total, 1);
    assert.equal(await titulo(page), 'Desempate');
    const oito = await vezCompleta(page, []);
    assert.equal(oito.total, 0);
    assert.equal(await titulo(page), 'Resultado');
    assert.equal(await page.locator('[data-vencedor]').getAttribute('data-vencedor'), sete.equipa);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('pontuação negativa: erros tiram pontos e o placar mostra o sinal', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    const r = await vezCompleta(page, ['erro', 'erro']);
    assert.equal(r.total, -2);
    const [a, b] = await lerPlacar(page);
    assert.equal(r.equipa === 'Laranja' ? a : b, -2);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('nomes ficam só no sessionStorage, nunca no localStorage', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    const dados = await page.evaluate(() => ({
      local: Object.keys(localStorage).map((k) => k + '=' + localStorage.getItem(k)).join('|'),
      sessao: sessionStorage.getItem('jogoProibida.jogadores')
    }));
    assert.equal(dados.local.includes('Ana'), false);
    assert.equal(dados.local.includes('Duarte'), false);
    assert.ok(dados.sessao.includes('Ana'));
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('cartas usadas não voltam na partida seguinte', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    const primeira = await palavraAtual(page);
    await jogar(page, 'certo');
    await fecharVez(page);
    await confirmar(page);
    const usadasAntes = JSON.parse(await page.evaluate(() => localStorage.getItem('jogoProibida.usadas')));
    assert.ok(usadasAntes.includes(primeira));
    await page.reload();
    await avancar(page, 1000);
    await bt(page, 'Sortear equipas').click();
    await bt(page, 'Começar').click();
    await comecarVez(page);
    const segunda = await palavraAtual(page);
    assert.equal(usadasAntes.includes(segunda), false, 'a palavra "' + segunda + '" já tinha sido usada');
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('tudo cabe em 360x640 e 390x844 no ecrã de jogo, com palavras compridas, sem deslizar', async () => {
  for (const [largura, altura] of [[360, 640], [390, 844]]) {
    const { page, erros, contexto } = await nova(largura, altura, CARTAS_LONGAS);
    try {
      await configurar(page, QUATRO);
      await bt(page, 'Começar').click();
      await comecarVez(page);
      await caberNoEcra(page, largura + 'x' + altura);
      await semScroll(page, largura + 'x' + altura);
      assert.deepEqual(errosReais(erros), []);
    } finally {
      await contexto.close();
    }
  }
});

test('jogar outra vez mantém as equipas e dá cartas novas; mudar equipas volta ao início', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await jogarPartida(page, QUATRO, 3);
    await bt(page, 'Jogar outra vez').click();
    assert.equal(await titulo(page), 'Ronda 1 de 3');
    assert.equal(await page.locator('[data-placar]').textContent(), 'Pontuação: Laranja 0 · Azul 0');
    await comecarVez(page);
    await jogar(page, 'certo');
    await fecharVez(page);
    await confirmar(page);
    assert.equal(await titulo(page), 'Ronda 1 de 3');
    for (let k = 1; k < 6; k++) await vezCompleta(page, []);
    assert.equal(await titulo(page), 'Resultado');
    // Mudar equipas ou rondas: volta ao início com os nomes da sessão.
    await bt(page, 'Mudar equipas ou rondas').click();
    assert.equal(await titulo(page), 'Palavra Proibida');
    assert.equal(await page.locator('ol[aria-label="Jogadores"] li').count(), 4);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('capturas de cada ecrã, explicação 1 a 6 e imagem de conjunto', async () => {
  const { page, erros, contexto } = await nova(390, 844);
  const fotos = [];
  const foto = async (nome) => {
    const f = path.join(CAPTURAS, nome);
    await page.screenshot({ path: f });
    fotos.push(f);
    await semScroll(page, nome);
  };
  try {
    for (const n of QUATRO) {
      await page.fill('#nome', n);
      await bt(page, 'Adicionar').click();
    }
    await foto('proibida-1-inicio.png');
    await bt(page, 'Sortear equipas').click();
    await foto('proibida-2-equipas.png');
    await bt(page, 'Começar').click();
    await foto('proibida-3-vez.png');
    await comecarVez(page);
    await page.evaluate(() => window.Suntier.guardarPrefs({ tema: 'claro' }));
    await jogar(page, 'certo');
    await jogar(page, 'certo');
    await foto('proibida-4-jogar-claro.png');
    await fecharVez(page);
    await foto('proibida-5-resumo.png');
    await confirmar(page);
    for (let k = 1; k < 6; k++) await vezCompleta(page, []);
    assert.equal(await titulo(page), 'Resultado');
    await foto('proibida-6-resultado.png');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByRole('button', { name: 'Como se joga', exact: true }).click();
    for (let k = 1; k <= 6; k++) {
      await page.locator('.explicacao-ponto').nth(k - 1).click();
      const cabe = await page.evaluate(() => Array.from(document.querySelectorAll('.explicacao-cena *'))
        .every((n) => n.getBoundingClientRect().right <= window.innerWidth + 1 && n.getBoundingClientRect().left >= -1));
      assert.ok(cabe, 'explicação ' + k + ': elementos fora do ecrã');
      const animacoes = await page.evaluate(() => document.getAnimations()
        .filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pp-cena')).length);
      assert.equal(animacoes, 0, 'explicação ' + k + ': com reduced-motion não deve animar');
      await foto('proibida-explicacao-' + k + '.png');
    }
    assert.deepEqual(errosReais(erros), []);

    await page.evaluate((arr) => {
      document.body.innerHTML = '';
      document.body.style.cssText = 'background:#fff;margin:0';
      const g = document.createElement('div');
      g.style.cssText = 'display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px;font:12px sans-serif';
      arr.forEach((src) => {
        const i = document.createElement('img');
        i.src = src;
        i.style.cssText = 'width:100%;border:1px solid #888';
        g.appendChild(i);
      });
      document.body.appendChild(g);
    }, fotos.map((f) => pathToFileURL(f).href));
    await page.waitForFunction(() => Array.from(document.images).every((i) => i.complete));
    await page.screenshot({ path: path.join(CAPTURAS, 'proibida-conjunto.png'), fullPage: true });
  } finally {
    await contexto.close();
  }
});

/* ---------- Resumo: espera de 700 ms após o fim do tempo ---------- */

test('fim do tempo: toque logo a seguir não confirma nem muda nada; depois de 700 ms funciona', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await jogar(page, 'certo');
    const usadasAntes = await page.evaluate(() => localStorage.getItem('jogoProibida.usadas'));
    await avancar(page, SEGUNDOS);
    assert.equal(await titulo(page), 'Resumo da vez');
    const confirmarBtn = bt(page, 'Confirmar e continuar');
    const primeira = page.locator('li.pp-linha-resumo').first();
    const acertou = primeira.getByRole('button', { name: 'Acertou', exact: true });
    const erro = primeira.getByRole('button', { name: 'Erro', exact: true });
    assert.equal(await confirmarBtn.isDisabled(), true);
    assert.equal(await acertou.isDisabled(), true);
    assert.equal(await erro.isDisabled(), true);
    // Toque imediato: com o botão desativado o clique não dispara nada.
    await acertou.click({ force: true });
    await erro.click({ force: true });
    await confirmarBtn.click({ force: true });
    assert.equal(await titulo(page), 'Resumo da vez');
    assert.equal(await totalResumo(page), 1);
    assert.equal(await acertou.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => localStorage.getItem('jogoProibida.usadas')), usadasAntes);
    // Depois de 700 ms, as escolhas e a confirmação ficam ativas.
    await avancar(page, ATRASO);
    assert.equal(await confirmarBtn.isDisabled(), false);
    assert.equal(await erro.isDisabled(), false);
    await erro.click();
    assert.equal(await totalResumo(page), -1);
    await confirmarBtn.click();
    const [a, b] = await lerPlacar(page);
    assert.equal(a + b, -1);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

test('correções no resumo não voltam a bloquear as escolhas', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await configurar(page, QUATRO);
    await bt(page, 'Começar').click();
    await comecarVez(page);
    await jogar(page, 'certo');
    await fecharVez(page);
    const primeira = page.locator('li.pp-linha-resumo').first();
    await primeira.getByRole('button', { name: 'Erro', exact: true }).click();
    assert.equal(await totalResumo(page), -1);
    assert.equal(await primeira.getByRole('button', { name: 'Acertou', exact: true }).isDisabled(), false);
    await primeira.getByRole('button', { name: 'Acertou', exact: true }).click();
    assert.equal(await totalResumo(page), 1);
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});

/* ---------- Explicação: margens e animação das cenas ---------- */

// Confirma que nenhum elemento da cena visível fica a menos de 10 px da borda do cartão da cena.
async function margemDasCenas(page, onde) {
  const falhas = await page.evaluate(() => {
    const cena = Array.from(document.querySelectorAll('.pp-cena')).find((c) => c.getClientRects().length > 0);
    if (!cena) return ['sem cena visível'];
    const r = cena.getBoundingClientRect();
    const m = 10 - 0.5;
    return Array.from(cena.querySelectorAll('*')).filter((n) => {
      const b = n.getBoundingClientRect();
      if (b.width === 0 && b.height === 0) return false;
      return b.left < r.left + m || b.right > r.right - m || b.top < r.top + m || b.bottom > r.bottom - m;
    }).map((n) => n.className || n.tagName);
  });
  assert.deepEqual(falhas, [], onde + ': elementos a menos de 10 px da borda');
}

test('cenas da explicação: pelo menos 10 px de margem a 360 e 390 px', async () => {
  for (const [largura, altura] of [[360, 640], [390, 844]]) {
    const { page, erros, contexto } = await nova(largura, altura);
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.getByRole('button', { name: 'Como se joga', exact: true }).click();
      for (let k = 1; k <= 6; k++) {
        await page.locator('.explicacao-ponto').nth(k - 1).click();
        await margemDasCenas(page, largura + 'px, cena ' + k);
      }
      assert.deepEqual(errosReais(erros), []);
    } finally {
      await contexto.close();
    }
  }
});

test('cada uma das 6 cenas da explicação tem animação (com movimento normal)', async () => {
  const { page, erros, contexto } = await nova(390, 844);
  try {
    await page.getByRole('button', { name: 'Como se joga', exact: true }).click();
    for (let k = 1; k <= 6; k++) {
      await page.locator('.explicacao-ponto').nth(k - 1).click();
      const n = await page.evaluate(() => document.getAnimations()
        .filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pp-cena')).length);
      assert.ok(n > 0, 'cena ' + k + ' não tem animação');
    }
    assert.deepEqual(errosReais(erros), []);
  } finally {
    await contexto.close();
  }
});
