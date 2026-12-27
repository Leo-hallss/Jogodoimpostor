'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const PASTA = path.join(__dirname, '..', 'jogos', 'mafia');
const URL_JOGO = pathToFileURL(path.join(PASTA, 'index.html')).href;
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

// Relógio falso: começa aqui e só avança com page.clock.runFor.
const T0 = new Date('2026-12-27T10:00:00Z');
const NOMES6 = ['Ana', 'Bruno', 'Carla', 'Diogo', 'Eva', 'Filipe'];
const NOMES15 = Array.from({ length: 15 }, (_, i) => ('Pessoa Comprida ' + (i + 1)).padEnd(20, 'ç'));
const PAPEL_POR_TAG = [[/Mafioso/, 'mafioso'], [/Médico/, 'medico'], [/Detetive/, 'detetive'], [/Cidadão/, 'cidadao']];
const ROTULO_PAPEL = { mafioso: 'Mafioso', medico: 'Médico', detetive: 'Detetive', cidadao: 'Cidadão' };

let browser;
let DUPLO = false;   // true: cada botão principal leva um duplo toque e conta-se os renderes
let DUPLOS = [];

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

before(async () => { browser = await abrirBrowser(); });
after(async () => { if (browser) await browser.close(); });

async function nova({ largura = 360, altura = 640, tema } = {}) {
  const contexto = await browser.newContext({ viewport: { width: largura, height: altura }, locale: 'pt-PT' });
  const page = await contexto.newPage();
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push('console: ' + m.text()); });
  page.on('pageerror', (e) => erros.push('pageerror: ' + e.message));
  await page.clock.install({ time: T0 });
  await page.goto(URL_JOGO);
  // A primeira visita abre a explicação sozinha; marca-a como vista e recarrega.
  await page.evaluate(() => {
    if (window.Suntier && typeof Suntier.marcarExplicacaoVista === 'function') Suntier.marcarExplicacaoVista('mafia');
    if (window.Explicacao && typeof Explicacao.aberto === 'function' && Explicacao.aberto()) Explicacao.fechar();
  });
  await page.reload();
  await page.clock.pauseAt(new Date(T0.getTime() + 1000));
  // Conta renders e trocas de ecrã (ecrã, passo e título). Um toque num alvo do mesmo ecrã não é uma troca.
  await page.evaluate(() => {
    const assinatura = () => {
      const e = document.querySelector('[data-ecra]');
      const h = document.querySelector('h1');
      return (e ? e.getAttribute('data-ecra') : '') + '|' + (e ? e.getAttribute('data-passo') || '' : '') + '|' + (h ? h.textContent : '');
    };
    window.__renders = 0;
    window.__trocas = 0;
    window.__assinatura = assinatura();
    new MutationObserver(() => {
      window.__renders++;
      const s = assinatura();
      if (s !== window.__assinatura) { window.__trocas++; window.__assinatura = s; }
    }).observe(document.getElementById('app'), { childList: true });
  });
  if (tema) await page.evaluate((t) => document.documentElement.setAttribute('data-tema', t), tema);
  return { page, erros, contexto };
}

// Cada teste corre no seu próprio contexto (storage e relógio limpos).
function caso(nome, opcoes, fn) {
  test(nome, async () => {
    const { page, erros, contexto } = await nova(opcoes);
    try {
      await fn(page);
      assert.deepEqual(erros, [], 'erros de consola');
    } finally {
      DUPLO = false;
      await contexto.close();
    }
  });
}

/* ---------- Primitivas ---------- */

async function estado(page) {
  return page.evaluate(() => {
    const e = document.querySelector('[data-ecra]');
    if (!e) return null;
    const h = document.querySelector('h1');
    const m = h && h.textContent.match(/Noite (\d+)/);
    return { ecra: e.getAttribute('data-ecra'), passo: e.getAttribute('data-passo'), numero: m ? Number(m[1]) : null };
  });
}

async function esperarEcra(page, ecra) {
  await page.waitForSelector('[data-ecra="' + ecra + '"]', { timeout: 10000 });
}

// Espera o botão ficar ativo (avança o relógio falso) e carrega.
// Com DUPLO, um botão principal leva um duplo toque e regista-se quantos ecrãs foram desenhados.
async function clicar(page, nome) {
  const loc = page.getByRole('button', { name: nome, exact: typeof nome === 'string' }).first();
  await loc.waitFor({ state: 'attached', timeout: 10000 });
  for (let i = 0; i < 120 && !(await loc.isEnabled()); i++) await page.clock.runFor(100);
  if (!(await loc.isEnabled())) throw new Error('botão continua desativado: ' + nome);
  // Depois de mudar de ecrã, os toques são ignorados 400 ms (proteção contra duplo toque).
  for (let i = 0; i < 6 && await page.locator('#app.mf-espera').count(); i++) await page.clock.runFor(100);
  const principal = await loc.evaluate((n) => !!n.parentElement && n.parentElement.classList.contains('mf-barra') && n.parentElement.firstElementChild === n);
  if (DUPLO && principal) {
    await page.evaluate(() => { window.__trocas = 0; });
    await loc.dblclick();
    const trocas = await page.evaluate(() => window.__trocas);
    DUPLOS.push({ nome: String(nome), renders: trocas });
    return;
  }
  await loc.click();
}

async function nomesAlvos(page) {
  return page.locator('[data-alvo]').evaluateAll((ns) => ns.map((n) => n.getAttribute('data-alvo')));
}

async function textoLer(page) {
  return (await page.locator('[data-ler] .mf-ler-texto').allTextContents()).join(' ');
}

async function lerPapeisNarrador(page) {
  const lista = await page.locator('[data-ecra="narrador-lista"] li.mf-linha-nome').evaluateAll((lis) => lis.map((li) => ({
    nome: li.querySelector('.nome').textContent.trim(),
    tag: li.querySelector('.mf-papel-tag').textContent.trim()
  })));
  const papeis = {};
  for (const { nome, tag } of lista) {
    const p = PAPEL_POR_TAG.find(([re]) => re.test(tag));
    papeis[nome] = p ? p[1] : 'desconhecido';
  }
  return papeis;
}

async function adicionarNomes(page, nomes) {
  for (const n of nomes) {
    await page.fill('#nome', n);
    await page.keyboard.press('Enter');
  }
}

function foto(page, nome) {
  return page.screenshot({ path: path.join(CAPTURAS, 'mafia-' + nome + '.png') });
}

// Monta a partida até à noite 1 (o narrador já começou). Devolve os papéis (lidos pelo narrador) e o que cada pessoa viu.
async function criarJogo(page, nomes, { mafiosos, fotografar = false, repetir = false } = {}) {
  if (!repetir) {
    await adicionarNomes(page, nomes);
    if (mafiosos) await page.locator('[data-mafiosos="' + mafiosos + '"]').click();
    await clicar(page, 'Distribuir papéis');
  }
  const vistos = {};
  const estruturas = [];
  for (let i = 0; i < nomes.length; i++) {
    await esperarEcra(page, 'passar');
    const nome = (await page.locator('h1').innerText()).replace('Passa o telemóvel a ', '').trim();
    await clicar(page, 'Ver o meu papel');
    await esperarEcra(page, 'papel');
    if (fotografar && i === 0) await foto(page, 'papel');
    vistos[nome] = {
      papel: (await page.locator('.mf-papel-nome').innerText()).trim(),
      linha: (await page.locator('.mf-linha-papel').innerText()).trim(),
      botoes: await page.locator('[data-ecra="papel"] button').allInnerTexts(),
      paragrafos: await page.locator('[data-ecra="papel"] section p').count()
    };
    estruturas.push(vistos[nome].botoes.join('|') + '#' + vistos[nome].paragrafos);
    await clicar(page, 'Esconder e passar');
  }
  await esperarEcra(page, 'narrador');
  if (fotografar) await foto(page, 'narrador');
  await clicar(page, 'Sou o narrador');
  await esperarEcra(page, 'narrador-lista');
  const papeis = await lerPapeisNarrador(page);
  await clicar(page, 'Começar a noite 1');
  return { papeis, vistos, estruturas };
}

/* ---------- Políticas de jogo (quem escolhe o quê) ---------- */

// Cidade: a vítima é sempre salva e a votação aponta a um mafioso vivo.
function politica(papeis, opcoes = {}) {
  return {
    papeis,
    ctx: { vitima: null, anterior: null, dia: 0 },
    empateDia1: false,
    escolherVitima: opcoes.escolherVitima || null,
    vitima(alvos) {
      const v = (this.escolherVitima && this.escolherVitima(alvos, papeis)) || alvos.find((n) => n !== this.ctx.anterior) || alvos[0];
      this.ctx.anterior = v;
      return v;
    },
    salvo: opcoes.salvo || ((alvos, ctx) => (alvos.includes(ctx.vitima) ? ctx.vitima : alvos[0])),
    investigado: (alvos) => alvos[0],
    voto: opcoes.voto || ((alvos) => alvos.find((n) => papeis[n] === 'mafioso') || alvos[0])
  };
}

// Máfia: mata sempre alguém que não é da máfia, salva outra pessoa e vota sempre em quem não é da máfia.
function politicaMafia(papeis) {
  return politica(papeis, {
    salvo: (alvos, ctx) => alvos.find((n) => n !== ctx.vitima) || alvos[0],
    voto: (alvos) => alvos.find((n) => papeis[n] !== 'mafioso') || alvos[0]
  });
}

// Anda pelo jogo até pararEm(estado) ser verdadeiro (sem agir nesse ecrã) ou até ao resultado.
async function jogarAte(page, pol, pararEm) {
  pol.log = pol.log || { manhas: [], dias: [], ultimo: null };
  for (let g = 0; g < 500; g++) {
    const e = await estado(page);
    if (!e) throw new Error('sem ecrã');
    if (e.ecra === 'resultado') break;
    if (pararEm && (await pararEm(e))) return e;
    pol.log.ultimo = e.ecra;
    if (e.ecra === 'noite') {
      const alvos = await nomesAlvos(page);
      if (e.passo === 'mafia') {
        pol.ctx.vitima = pol.vitima(alvos);
        await clicar(page, pol.ctx.vitima);
        await clicar(page, 'Continuar');
      } else if (e.passo === 'medico') {
        if (alvos.length) await clicar(page, pol.salvo(alvos, pol.ctx));
        await clicar(page, 'Continuar');
      } else if (e.passo === 'detetive') {
        if (alvos.length) await clicar(page, pol.investigado(alvos, pol.ctx));
        await clicar(page, 'Continuar');
      } else {
        await clicar(page, 'Ver o que aconteceu');
      }
    } else if (e.ecra === 'manha') {
      pol.log.manhas.push(await textoLer(page));
      const resultado = await page.getByRole('button', { name: 'Ver resultado', exact: true }).count();
      await clicar(page, resultado ? 'Ver resultado' : 'Começar a conversa');
    } else if (e.ecra === 'conversa') {
      await clicar(page, 'Votar já');
    } else if (e.ecra === 'votacao') {
      const alvos = await nomesAlvos(page);
      pol.ctx.dia += 1;
      const escolha = pol.ctx.dia === 1 && pol.empateDia1 ? null : pol.voto(alvos, pol.ctx);
      await clicar(page, escolha === null || escolha === undefined ? 'Ninguém sai (empate)' : escolha);
      await clicar(page, 'Confirmar');
    } else if (e.ecra === 'dia-fim') {
      pol.log.dias.push(await textoLer(page));
      const resultado = await page.getByRole('button', { name: 'Ver resultado', exact: true }).count();
      await clicar(page, resultado ? 'Ver resultado' : /^Começar a noite \d+$/);
    } else {
      throw new Error('ecrã inesperado: ' + e.ecra);
    }
  }
  return estado(page);
}

async function vencedor(page) {
  await esperarEcra(page, 'resultado');
  return page.locator('[data-vencedor]').getAttribute('data-vencedor');
}

// Abre os papéis (narrador), lê a linha de quem está ao nome e volta ao ecrã anterior.
async function linhaDosPapeis(page, nome) {
  await clicar(page, 'Ver papéis');
  await esperarEcra(page, 'papeis');
  const linhas = await page.locator('[data-ecra="papeis"] li.mf-linha-nome').evaluateAll((lis) => lis.map((li) => li.textContent));
  await clicar(page, 'Voltar');
  return linhas.find((t) => t.includes(nome)) || '';
}

async function ateConversa(page) {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis);
  await jogarAte(page, pol, (e) => e.ecra === 'conversa');
  await esperarEcra(page, 'conversa');
  return { papeis, pol };
}

/* ---------- Partidas completas ---------- */

caso('partida completa: vitória da cidade no dia, com história e papéis no resultado', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis);
  await jogarAte(page, pol);
  assert.equal(await vencedor(page), 'cidade');
  assert.ok(pol.log.manhas.every((t) => t.includes('Esta noite ninguém saiu.')), 'a cidade salva sempre a vítima');
  assert.ok(pol.log.dias.some((t) => /Saiu .+\. Era da máfia\./.test(t)), 'o dia diz quem saiu e o papel');
  const historia = await page.locator('.mf-historia li').allTextContents();
  assert.ok(historia.length >= 2, 'resultado com história');
  const todos = await page.locator('[data-ecra="resultado"] li.mf-linha-nome').count();
  assert.equal(todos, NOMES6.length, 'resultado mostra todos os papéis');
});

caso('partida completa: vitória da máfia depois do dia', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6, { mafiosos: 2 });
  const pol = politicaMafia(papeis);
  await jogarAte(page, pol);
  assert.equal(await vencedor(page), 'mafia');
  assert.equal(pol.log.ultimo, 'dia-fim', 'a máfia ganha depois do dia');
});

caso('partida completa: vitória da máfia depois da noite (empate no dia 1)', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6, { mafiosos: 2 });
  const pol = politicaMafia(papeis);
  pol.empateDia1 = true;
  await jogarAte(page, pol);
  assert.equal(await vencedor(page), 'mafia');
  assert.equal(pol.log.ultimo, 'manha', 'a máfia ganha logo depois da noite');
  assert.ok(pol.log.dias.some((t) => t.includes('Ninguém saiu.')), 'empate: ninguém sai');
});

caso('partida completa de 15 jogadores, nomes de 20 caracteres, 5 mafiosos, até ao fim', {}, async (page) => {
  assert.ok(NOMES15.every((n) => n.length === 20), 'nomes de teste com 20 caracteres');
  const { papeis } = await criarJogo(page, NOMES15, { mafiosos: 5 });
  assert.equal(Object.values(papeis).filter((p) => p === 'mafioso').length, 5, '5 mafiosos');
  const pol = politica(papeis);
  await jogarAte(page, pol, (e) => e.ecra === 'votacao');
  const confirmar = await page.getByRole('button', { name: 'Confirmar', exact: true }).boundingBox();
  assert.ok(confirmar && confirmar.y + confirmar.height <= 640, 'Confirmar visível em 360x640 com 15');
  await foto(page, 'votacao-15');
  await jogarAte(page, pol);
  assert.equal(await vencedor(page), 'cidade');
});

/* ---------- Papéis e distribuição ---------- */

caso('cada pessoa vê o seu papel; parceiros certos; ecrã de papel igual para todos', {}, async (page) => {
  const { papeis, vistos, estruturas } = await criarJogo(page, NOMES6);
  const nomesMafia = Object.keys(papeis).filter((n) => papeis[n] === 'mafioso');
  for (const nome of NOMES6) {
    assert.equal(vistos[nome].papel, ROTULO_PAPEL[papeis[nome]], 'papel de ' + nome);
    if (papeis[nome] === 'mafioso') {
      const outros = nomesMafia.filter((n) => n !== nome);
      const esperado = outros.length ? 'Parceiros: ' + outros.join(', ') : 'És o único mafioso.';
      assert.equal(vistos[nome].linha, esperado, 'parceiros de ' + nome);
    } else {
      assert.equal(vistos[nome].linha, '', 'quem não é mafioso não vê parceiros');
    }
  }
  assert.equal(new Set(estruturas).size, 1, 'mesma estrutura e botões para todos os papéis');
  assert.deepEqual(vistos[NOMES6[0]].botoes, ['Esconder e passar']);
  assert.ok(new Set(Object.values(papeis)).has('medico') && new Set(Object.values(papeis)).has('detetive'), 'há médico e detetive');
});

/* ---------- Noite: médico e detetive ---------- */

caso('médico já fora: frase lida na mesma e Continuar só ao fim de 4 s', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis, {
    escolherVitima: (alvos, p) => alvos.find((n) => p[n] === 'medico'),
    salvo: (alvos, ctx) => alvos.find((n) => n !== ctx.vitima) || alvos[0],
    voto: (alvos) => alvos.find((n) => papeis[n] === 'cidadao') || alvos[0]
  });
  await jogarAte(page, pol, (e) => e.ecra === 'noite' && e.numero === 2 && e.passo === 'medico');
  const privado = await page.locator('[data-ecra="noite"] .mf-privado-texto').allTextContents();
  assert.ok(privado.includes('O médico já saiu. Lê na mesma e espera uns segundos.'), 'frase do médico já saído');
  assert.ok((await textoLer(page)).includes('Máfia, fecha os olhos. Médico, abre os olhos e escolhe quem queres salvar.'), 'leitura igual');
  const botao = page.getByRole('button', { name: 'Continuar', exact: true });
  await page.clock.runFor(3000);
  assert.equal(await botao.isDisabled(), true, 'ainda bloqueado aos 3 s');
  await page.clock.runFor(1200);
  assert.equal(await botao.isEnabled(), true, 'ativo depois de 4 s');
});

caso('detetive já fora: frase lida na mesma e Continuar só ao fim de 4 s', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis, {
    escolherVitima: (alvos, p) => alvos.find((n) => p[n] === 'detetive'),
    salvo: (alvos, ctx) => alvos.find((n) => n !== ctx.vitima) || alvos[0],
    voto: (alvos) => alvos.find((n) => papeis[n] === 'cidadao') || alvos[0]
  });
  await jogarAte(page, pol, (e) => e.ecra === 'noite' && e.numero === 2 && e.passo === 'detetive');
  const privado = await page.locator('[data-ecra="noite"] .mf-privado-texto').allTextContents();
  assert.ok(privado.includes('O detetive já saiu. Lê na mesma e espera uns segundos.'), 'frase do detetive já saído');
  const botao = page.getByRole('button', { name: 'Continuar', exact: true });
  await page.clock.runFor(3000);
  assert.equal(await botao.isDisabled(), true, 'ainda bloqueado aos 3 s');
  await page.clock.runFor(1200);
  assert.equal(await botao.isEnabled(), true, 'ativo depois de 4 s');
});

caso('médico não pode repetir; salvar o atacado dá ninguém saiu; a leitura não revela a vítima', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis, { voto: (alvos) => alvos.find((n) => papeis[n] === 'cidadao') || alvos[0] });
  await jogarAte(page, pol, (e) => e.ecra === 'manha');
  const vitima = pol.ctx.vitima;
  const leitura = await textoLer(page);
  assert.equal(leitura, 'Esta noite ninguém saiu.', 'salvo -> ninguém saiu');
  assert.ok(!leitura.includes(vitima), 'a leitura em voz alta não revela a vítima');
  await clicar(page, 'Começar a conversa');
  await clicar(page, 'Votar já');
  await clicar(page, 'Ninguém sai (empate)');
  await clicar(page, 'Confirmar');
  await clicar(page, /^Começar a noite \d+$/);
  await jogarAte(page, pol, (e) => e.ecra === 'noite' && e.numero === 2 && e.passo === 'medico');
  const alvos = await nomesAlvos(page);
  assert.ok(!alvos.includes(vitima), 'não pode salvar a mesma pessoa duas noites seguidas');
  const privado = await page.locator('[data-ecra="noite"] .mf-privado-texto').allTextContents();
  assert.ok(privado.includes('Não pode ser salvo outra vez: ' + vitima + '.'), 'aviso de repetição');
});

caso('detetive: resposta certa para mafioso e para inocente', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis);
  await jogarAte(page, pol, (e) => e.ecra === 'noite' && e.numero === 1 && e.passo === 'detetive');
  const alvos = await nomesAlvos(page);
  const mafioso = alvos.find((n) => papeis[n] === 'mafioso');
  const inocente = alvos.find((n) => papeis[n] !== 'mafioso');
  assert.ok(mafioso && inocente, 'há mafioso e inocente entre os alvos');
  await clicar(page, mafioso);
  assert.equal(await page.locator('[data-resposta]').innerText(), 'É da máfia: polegar para cima');
  await clicar(page, inocente);
  assert.equal(await page.locator('[data-resposta]').innerText(), 'Não é da máfia: polegar para baixo');
});

/* ---------- Conversa, tempo e votação ---------- */

caso('tempo a acabar: votação com bloqueio de 700 ms e a escolha ainda por fazer', {}, async (page) => {
  await ateConversa(page);
  await page.clock.runFor(180000 + 300);
  await esperarEcra(page, 'votacao');
  const todos = await page.locator('#app button').evaluateAll((bs) => bs.every((b) => b.disabled));
  assert.equal(todos, true, 'todos os botões bloqueados logo no fim do tempo');
  await page.clock.runFor(750);
  assert.equal(await page.getByRole('button', { name: 'Confirmar', exact: true }).isDisabled(), true, 'sem escolha, Confirmar continua bloqueado');
  assert.equal(await page.locator('#app button[data-alvo]').first().isEnabled(), true, 'as pessoas podem ser escolhidas');
});

caso('conversa: pausa mantém o tempo, Votar já, e documento escondido pausa', {}, async (page) => {
  await ateConversa(page);
  const relogio = page.locator('[data-relogio]');
  await clicar(page, 'Pausar');
  const parado = await relogio.innerText();
  await page.clock.runFor(60000);
  assert.equal(await relogio.innerText(), parado, 'em pausa o tempo não corre');
  await clicar(page, 'Continuar');
  await page.clock.runFor(2000);
  assert.notEqual(await relogio.innerText(), parado, 'retomado corre');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const aoEsconder = await relogio.innerText();
  await page.clock.runFor(5000);
  assert.equal(await relogio.innerText(), aoEsconder, 'documento escondido pausa a conversa');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
  });
  await clicar(page, 'Votar já');
  await esperarEcra(page, 'votacao');
});

caso('conversa não mostra papéis nem o resumo no texto visível; "Ver papéis" pede confirmação', {}, async (page) => {
  await ateConversa(page);
  const texto = await page.locator('[data-ecra="conversa"]').innerText();
  assert.ok(!/Mafioso|Médico|Detetive|Cidadão|A máfia escolheu|O médico|O detetive/.test(texto), 'sem papéis nem resumo');
  await clicar(page, 'Ver papéis');
  const aviso = page.locator('section.mf-aviso-papeis');
  await aviso.waitFor();
  assert.ok((await aviso.innerText()).includes('Só o narrador pode ver'));
  assert.equal((await estado(page)).ecra, 'conversa', 'a confirmação fica na conversa');
  await clicar(page, 'Cancelar');
  assert.equal(await page.locator('section.mf-aviso-papeis').count(), 0);
});

/* ---------- Voltar atrás ---------- */

caso('voltar atrás: ausente no primeiro passo; volta a cada passo; após a manhã e após o dia a pessoa volta a estar viva', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  assert.equal(await page.getByRole('button', { name: 'Voltar atrás', exact: true }).count(), 0, 'ausente no primeiro passo da noite 1');
  const pol = politica(papeis, { voto: (alvos) => alvos.find((n) => papeis[n] === 'cidadao') || alvos[0] });
  await jogarAte(page, pol, (e) => e.ecra === 'noite' && e.passo === 'medico');
  await clicar(page, 'Voltar atrás');
  assert.equal((await estado(page)).passo, 'mafia', 'do médico volta ao passo da máfia');
  await jogarAte(page, pol, (e) => e.ecra === 'manha');
  const vitima = pol.ctx.vitima;
  await clicar(page, 'Voltar atrás');
  assert.equal((await estado(page)).passo, 'amanhecer', 'da manhã volta ao amanhecer');
  assert.ok(!(await linhaDosPapeis(page, vitima)).includes('(saiu)'), 'após a manhã a vítima volta a estar viva');
  await clicar(page, 'Ver o que aconteceu');
  await esperarEcra(page, 'manha');
  await clicar(page, 'Começar a conversa');
  await clicar(page, 'Votar já');
  const alvos = await nomesAlvos(page);
  const condenado = alvos.find((n) => n !== vitima && pol.papeis[n] === 'cidadao');
  await clicar(page, condenado);
  await clicar(page, 'Confirmar');
  await esperarEcra(page, 'dia-fim');
  await clicar(page, 'Voltar atrás');
  await esperarEcra(page, 'votacao');
  assert.ok(!(await linhaDosPapeis(page, condenado)).includes('(saiu)'), 'após o dia a pessoa volta a estar viva');
});

caso('voltar atrás na conversa pede a confirmação do narrador, sem abrir o resumo', {}, async (page) => {
  await ateConversa(page);
  await clicar(page, 'Voltar atrás');
  const aviso = page.locator('section.mf-aviso-papeis');
  await aviso.waitFor();
  assert.ok((await aviso.innerText()).includes('Só o narrador pode ver'));
  assert.equal((await estado(page)).ecra, 'conversa', 'ainda na conversa');
  await clicar(page, 'Cancelar');
  assert.equal(await page.locator('section.mf-aviso-papeis').count(), 0);
  await clicar(page, 'Voltar atrás');
  await clicar(page, 'Sou o narrador');
  await esperarEcra(page, 'manha');
});

/* ---------- Duplo toque ---------- */

caso('duplo toque em cada botão principal nunca salta um ecrã', {}, async (page) => {
  DUPLO = true;
  DUPLOS = [];
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis);
  await jogarAte(page, pol);
  assert.equal(await vencedor(page), 'cidade');
  assert.ok(DUPLOS.length >= 20, 'houve duplos toques: ' + DUPLOS.length);
  const saltos = DUPLOS.filter((d) => d.renders !== 1);
  assert.deepEqual(saltos, [], 'nenhum duplo toque provoca mais de um ecrã');
});

caso('logo após mudar de ecrã, um toque perdido não escolhe ninguém; passados 400 ms já escolhe', {}, async (page) => {
  await criarJogo(page, NOMES6);
  await esperarEcra(page, 'narrador-lista').catch(() => {});
  if ((await estado(page)).ecra === 'narrador-lista') await clicar(page, 'Começar a noite 1');
  await esperarEcra(page, 'noite');
  const alvo = page.locator('[data-alvo]').first();
  await alvo.evaluate((n) => n.scrollIntoView({ block: 'center' }));
  const c = await alvo.boundingBox();
  const tocar = () => page.mouse.click(c.x + c.width / 2, c.y + c.height / 2);
  assert.equal(await page.locator('#app.mf-espera').count(), 1, 'proteção ligada ao entrar no ecrã');
  await tocar();
  assert.equal(await page.locator('[data-alvo][aria-pressed="true"]').count(), 0, 'toque perdido ignorado');
  await page.clock.runFor(450);
  await tocar();
  assert.equal(await page.locator('[data-alvo][aria-pressed="true"]').count(), 1, 'depois já escolhe');
});

/* ---------- Moldura ---------- */

caso('"?" a meio tapa segredos e repõe; na conversa pausa o relógio e repõe; retroceder pede confirmação', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const visibilidade = () => page.locator('[data-tapar]').first().evaluate((n) => getComputedStyle(n).visibility);
  await page.locator('#ajuda').click();
  assert.equal(await visibilidade(), 'hidden', 'segredos tapados com a ajuda aberta');
  await page.keyboard.press('Escape');
  await page.clock.runFor(200);
  assert.notEqual(await visibilidade(), 'hidden', 'segredos repostos ao fechar a ajuda');

  await jogarAte(page, politica(papeis), (e) => e.ecra === 'conversa');
  await esperarEcra(page, 'conversa');
  const relogio = page.locator('[data-relogio]');
  await page.clock.runFor(2000);
  await page.locator('#ajuda').click();
  const pausado = await relogio.innerText();
  await page.clock.runFor(5000);
  assert.equal(await relogio.innerText(), pausado, 'pausado com a ajuda aberta');
  await page.keyboard.press('Escape');
  await page.clock.runFor(2000);
  assert.notEqual(await relogio.innerText(), pausado, 'relógio retomado ao fechar a ajuda');
  await page.goBack().catch(() => {});
  await page.clock.runFor(300);
  const dialogo = await page.locator('[role="alertdialog"]').first().isVisible().catch(() => false);
  assert.equal(dialogo, true, 'retroceder pede confirmação');
  assert.equal((await estado(page)).ecra, 'conversa', 'não saiu do jogo');
});

/* ---------- Mafiosos sugeridos, nomes e recomeço ---------- */

caso('mafiosos sugeridos: 1 até 9 jogadores, 2 a partir de 10; escolha manual mantém-se e ajusta-se ao máximo', {}, async (page) => {
  const pressionado = () => page.locator('[data-mafiosos][aria-pressed="true"]').innerText();
  await adicionarNomes(page, NOMES6.slice(0, 3));
  await adicionarNomes(page, NOMES15.slice(0, 6));
  assert.equal(await pressionado(), '1', '9 jogadores: 1 sugerido');
  await adicionarNomes(page, [NOMES15[6]]);
  assert.equal(await pressionado(), '2', '10 jogadores: 2 sugeridos');
  await page.locator('[data-mafiosos="3"]').click();
  await adicionarNomes(page, [NOMES15[7]]);
  assert.equal(await pressionado(), '3', 'escolha manual mantém-se');
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: /^Remover / }).first().click();
  assert.equal(await pressionado(), '2', 'com 6 jogadores ajusta-se ao máximo de 2');
});

caso('nomes só em sessionStorage; papéis em lado nenhum; jogar outra vez; mudar jogadores', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  assert.deepEqual(JSON.parse(await page.evaluate(() => sessionStorage.getItem('jogoMafia.jogadores'))), NOMES6);
  const local = await page.evaluate(() => JSON.stringify(localStorage));
  assert.ok(!local.includes('Ana') && !local.includes('Bruno'), 'nomes não vão para localStorage');
  const storage = await page.evaluate(() => JSON.stringify({ l: localStorage, s: sessionStorage }));
  assert.ok(!/Mafioso|Médico|Detetive|Cidadão|mafioso|cidadao|medico|detetive/.test(storage), 'papéis não ficam guardados');
  await jogarAte(page, politica(papeis));
  assert.equal(await vencedor(page), 'cidade');
  await clicar(page, 'Jogar outra vez');
  const repetido = await criarJogo(page, NOMES6, { repetir: true });
  assert.ok(NOMES6.every((n) => n in repetido.papeis), 'jogar outra vez usa os mesmos nomes');
  await jogarAte(page, politica(repetido.papeis));
  await vencedor(page);
  await clicar(page, 'Mudar jogadores');
  await esperarEcra(page, 'inicio');
  assert.equal(await page.locator('[data-ecra="inicio"] .mf-linha-nome').count(), NOMES6.length, 'mudar jogadores mantém a lista');
});

/* ---------- Ecrãs pequenos e temas ---------- */

async function medirEcra(page) {
  return page.evaluate(() => {
    const nomes = Array.from(document.querySelectorAll('#app .mf-linha-nome .nome'));
    const cortados = nomes.filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent);
    const principal = document.querySelector('#app .mf-barra > button').getBoundingClientRect();
    return {
      scroll: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      cortados,
      principalVisivel: principal.top >= 0 && principal.bottom <= innerHeight
    };
  });
}

for (const [largura, altura] of [[320, 568], [360, 640], [390, 844]]) {
  for (const tema of ['escuro', 'claro']) {
    caso('ecrã ' + largura + 'x' + altura + ' tema ' + tema + ': sem scroll horizontal, nomes sem corte, botão principal visível', { largura, altura, tema }, async (page) => {
      await adicionarNomes(page, NOMES15);
      const inicio = await medirEcra(page);
      assert.equal(inicio.scroll, false, 'inicio sem scroll horizontal');
      assert.deepEqual(inicio.cortados, [], 'inicio sem nomes cortados');
      assert.equal(inicio.principalVisivel, true, 'inicio com botão principal visível');
      for (const nome of NOMES15) await page.getByRole('button', { name: 'Remover ' + nome, exact: true }).click();
      await adicionarNomes(page, NOMES6);
      await clicar(page, 'Distribuir papéis');
      await esperarEcra(page, 'passar');
      await clicar(page, 'Ver o meu papel');
      await clicar(page, 'Esconder e passar');
      for (let i = 1; i < NOMES6.length; i++) {
        await esperarEcra(page, 'passar');
        await clicar(page, 'Ver o meu papel');
        await clicar(page, 'Esconder e passar');
      }
      await clicar(page, 'Sou o narrador');
      await clicar(page, 'Começar a noite 1');
      await esperarEcra(page, 'noite');
      const noite = await medirEcra(page);
      assert.equal(noite.scroll, false, 'noite sem scroll horizontal');
      assert.equal(noite.principalVisivel, true, 'noite com botão principal visível');
    });
  }
}

// Contraste calculado a partir das cores de cada texto e do fundo que lhe fica por baixo.
async function medirContrastes(page, seletores) {
  return page.evaluate((sels) => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g); return m ? m.map(Number) : null; };
    const fundo = (n) => {
      for (let x = n; x; x = x.parentElement) {
        const c = rgb(getComputedStyle(x).backgroundColor);
        if (c && (c.length === 3 || c[3] > 0.9)) return c.slice(0, 3);
      }
      return [255, 255, 255];
    };
    return sels.map((s) => {
      const n = document.querySelector(s);
      if (!n) return { s, ausente: true };
      return { s, cor: rgb(getComputedStyle(n).color).slice(0, 3), fundo: fundo(n) };
    });
  }, seletores);
}

function razaoContraste(a, b) {
  const lum = (c) => {
    const v = c.map((x) => { const y = x / 255; return y <= 0.03928 ? y / 12.92 : Math.pow((y + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const l1 = lum(a);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

for (const tema of ['escuro', 'claro']) {
  caso('contraste >= 4,5 nos textos principais (tema ' + tema + ')', { tema }, async (page) => {
    await adicionarNomes(page, NOMES6);
    const seletores = ['h1', '.ajuda', '.mf-aviso-narrador', 'h2', '#app .mf-linha-nome .nome', '.mf-barra > button'];
    const medidas = await medirContrastes(page, seletores);
    for (const m of medidas) {
      assert.ok(!m.ausente, 'existe ' + m.s);
      assert.ok(razaoContraste(m.cor, m.fundo) >= 4.5, m.s + ' com contraste ' + razaoContraste(m.cor, m.fundo).toFixed(2));
    }
  });
}

/* ---------- Textos do resumo ---------- */

caso('resumo privado: o médico escolheu salvar outra pessoa; o fim do dia diz o papel de quem saiu', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6, { mafiosos: 2 });
  const pol = politicaMafia(papeis);
  await jogarAte(page, pol, (e) => e.ecra === 'manha');
  const privado = await page.locator('[data-ecra="manha"] .mf-privado-texto').allTextContents();
  assert.ok(privado.some((t) => /^O médico escolheu salvar .+\.$/.test(t)), 'frase de quem foi salvo, sem ser o atacado');
  await jogarAte(page, pol);
  assert.ok(pol.log.dias.some((t) => /^Saiu .+\. (Era o médico|Era o detetive|Era da máfia|Era cidadão)\.$/.test(t)), 'frase "Era ..." no fim do dia');
});

caso('resumo privado: o médico salvou quem foi atacado', {}, async (page) => {
  const { papeis } = await criarJogo(page, NOMES6);
  const pol = politica(papeis);
  await jogarAte(page, pol, (e) => e.ecra === 'manha');
  const privado = await page.locator('[data-ecra="manha"] .mf-privado-texto').allTextContents();
  assert.ok(privado.includes('O médico salvou ' + pol.ctx.vitima + ' do ataque.'), 'salvou o atacado');
  assert.ok(privado.includes('A máfia escolheu ' + pol.ctx.vitima + '.'), 'a máfia escolheu a vítima');
});

/* ---------- Capturas ---------- */

caso('capturas: inicio, papel, narrador, noite, manhã, conversa, votação, fim do dia, resultado, mais noite e tema claro', {}, async (page) => {
  await foto(page, 'inicio');
  const { papeis } = await criarJogo(page, NOMES6, { mafiosos: 2, fotografar: true });
  const feitas = new Set();
  const captar = async (e) => {
    const chave = e.ecra === 'noite' ? (e.numero === 2 && e.passo === 'mafia' ? 'mais-noite' : 'noite-' + e.passo) : e.ecra;
    if (!feitas.has(chave)) { feitas.add(chave); await foto(page, chave); }
    if (e.ecra === 'votacao' && !feitas.has('claro')) {
      feitas.add('claro');
      await page.evaluate(() => document.documentElement.setAttribute('data-tema', 'claro'));
      await foto(page, 'votacao-claro');
    }
    return false;
  };
  await jogarAte(page, politica(papeis), captar);
  await foto(page, 'resultado');
  assert.ok(feitas.has('noite-amanhecer') && feitas.has('mais-noite'), 'capturadas as quatro fases da noite e a noite seguinte');
});
