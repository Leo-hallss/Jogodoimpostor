'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const URL_JOGO = pathToFileURL(path.join(__dirname, '..', 'jogos', 'impostor', 'index.html')).href;
const CAPTURAS = path.join(__dirname, 'capturas');
fs.mkdirSync(CAPTURAS, { recursive: true });

const NOMES = [
  'Ana', 'Bruno', 'Carla', 'Duarte', 'Eva', 'Filipe', 'Gil', 'Helena',
  'Inês', 'João', 'Kiko', 'Luísa', 'Mário', 'Nádia', 'Olga'
];

const PASSAR = 'Passe o telemóvel à próxima pessoa';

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
  await page.goto(URL_JOGO);
  // A primeira visita abre a explicação por cima do jogo; marca-a como vista e recarrega para que as partidas comecem sem ela.
  await page.evaluate(() => window.Suntier && window.Suntier.marcarExplicacaoVista('impostor'));
  await page.reload();
  return { page, erros, contexto };
}

async function foto(page, nome) {
  await page.screenshot({ path: path.join(CAPTURAS, nome), fullPage: true });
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

async function semScriptsHtml(page) {
  return page.evaluate(() => {
    const c = document.body.cloneNode(true);
    c.querySelectorAll('script').forEach((s) => s.remove());
    return c.innerHTML;
  });
}

async function semScrollHorizontal(page, quando) {
  const r = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth
  }));
  assert.ok(r.sw <= r.cw, quando + ': scroll horizontal (' + r.sw + ' > ' + r.cw + ')');
}

async function criarCategoria(page, nome, pares, fotoNome) {
  await page.getByRole('button', { name: 'Criar categoria', exact: true }).click();
  await page.getByRole('heading', { name: 'Nova categoria', exact: true }).waitFor();
  if (fotoNome) await foto(page, fotoNome);
  await page.getByLabel('Nome da categoria', { exact: true }).fill(nome);
  for (let i = 0; i < pares.length; i++) {
    if (i >= 3) await page.getByRole('button', { name: 'Adicionar par', exact: true }).click();
    await page.getByLabel('Palavra', { exact: true }).nth(i).fill(pares[i][0]);
    await page.getByLabel('Palavra parecida', { exact: true }).nth(i).fill(pares[i][1]);
  }
  await page.getByRole('button', { name: 'Guardar categoria', exact: true }).click();
  await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
}

// Percorre o ecrã Passar/Palavra de todas as pessoas e devolve as palavras vistas.
// opts.fotos: { passar, palavra, dicas } com nomes de ficheiro; opts.verificar(quando) corre em cada ecrã.
async function percorrerPalavras(page, nomes, opts = {}) {
  const palavras = [];
  for (let i = 0; i < nomes.length; i++) {
    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();
    assert.equal(await nomeNoEcra(page), nomes[i]);
    if (i === 0 && opts.fotos && opts.fotos.passar) await foto(page, opts.fotos.passar);
    if (opts.verificar) await opts.verificar('passar ' + (i + 1));
    if (palavras.length) {
      // O título fixo do ecrã Passar contém "telemóvel", que pode coincidir com a palavra secreta; por isso sai antes de procurar.
      const html = (await semScriptsHtml(page)).toLowerCase().replace(PASSAR.toLowerCase(), '');
      for (const p of palavras) {
        assert.ok(!html.includes(p.toLowerCase()), 'palavra "' + p + '" visível no ecrã Passar');
      }
    }
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    const palavra = (await page.locator('[data-testid="palavra"]').textContent()).trim();
    palavras.push(palavra);
    if (i === 0 && opts.fotos && opts.fotos.palavra) await foto(page, opts.fotos.palavra);
    if (opts.verificar) await opts.verificar('palavra ' + (i + 1));
    await page.getByRole('button', { name: 'Já vi, esconder', exact: true }).click();
  }
  await page.getByRole('heading', { name: 'Dicas', exact: true }).waitFor();
  if (opts.fotos && opts.fotos.dicas) await foto(page, opts.fotos.dicas);
  if (opts.verificar) await opts.verificar('dicas');
  return palavras;
}

// Votação até aparecer o Resultado. escolha(votante, opcoes, quantos, ronda) devolve os nomes a marcar.
// Devolve o nº de rondas feitas (1 ou 2).
async function votarAteResultado(page, nomes, escolha, opts = {}) {
  for (let ronda = 1; ronda <= 3; ronda++) {
    for (const votante of nomes) {
      await page.getByText(PASSAR, { exact: true }).waitFor();
      assert.equal(await nomeNoEcra(page), votante);
      if (ronda === 2 && votante === nomes[0]) {
        await page.getByRole('heading', { name: 'Segunda volta', exact: true }).waitFor();
      }
      if (opts.verificar) await opts.verificar('passe votação ' + votante);
      await page.getByRole('button', { name: 'Votar', exact: true }).click();
      const q = Number(await page.locator('[data-ecra="votar"]').getAttribute('data-quantos'));
      const opcoes = await page.locator('[data-opcao]').evaluateAll((els) => els.map((e) => e.getAttribute('data-opcao')));
      assert.ok(!opcoes.includes(votante), votante + ' não se pode votar a si próprio');
      if (ronda === 1 && votante === nomes[0] && opts.fotos && opts.fotos.votar) await foto(page, opts.fotos.votar);
      if (opts.verificar) await opts.verificar('votar ' + votante);
      for (const e of escolha(votante, opcoes, q, ronda)) {
        await page.getByRole('button', { name: e, exact: true }).click();
      }
      await page.getByRole('button', { name: 'Confirmar voto', exact: true }).click();
    }
    if ((await page.getByRole('heading', { name: 'Resultado', exact: true }).count()) > 0) return ronda;
  }
  throw new Error('A votação não chegou ao resultado');
}

async function lerResultado(page) {
  const texto = await page.locator('[data-ecra="resultado"]').innerText();
  const linhas = texto.split('\n').map((s) => s.trim()).filter(Boolean);
  const campo = (prefixo) => {
    const l = linhas.find((x) => x.startsWith(prefixo));
    return l ? l.slice(prefixo.length) : null;
  };
  const vencedor = linhas.find((x) => x.startsWith('Ganh'));
  return {
    vencedor,
    ganhouGrupo: vencedor === 'Ganhou o grupo!',
    impostores: campo('Impostor(es): ').split(' e '),
    acusados: campo('Acusados: '),
    palavraGrupo: campo('Palavra do grupo: '),
    palavraImpostor: campo('Palavra do impostor: ')
  };
}

function verificarResultado(r, n) {
  assert.ok(r.vencedor, 'vencedor em falta no resultado');
  assert.equal(r.impostores.length, n <= 7 ? 1 : 2, 'nº de impostores no resultado');
  assert.ok(r.palavraGrupo && r.palavraImpostor && r.palavraGrupo !== r.palavraImpostor);
  if (r.acusados && !r.acusados.startsWith('ninguém')) {
    const acusados = r.acusados.split(' e ').sort().join('|');
    const impostores = r.impostores.slice().sort().join('|');
    assert.equal(r.ganhouGrupo, acusados === impostores, 'vencedor não coincide com os acusados');
  } else {
    assert.equal(r.ganhouGrupo, false, 'sem acusados não pode ganhar o grupo');
  }
}

function escolhaPadrao(votante, opcoes, q) {
  return opcoes.slice(0, q);
}

async function jogoCompleto(n, opts = {}) {
  const { page, erros, contexto } = await nova(opts.largura, opts.altura);
  try {
    const nomes = NOMES.slice(0, n);
    await adicionarJogadores(page, nomes);
    if (opts.fotos && opts.fotos.inicio) await foto(page, opts.fotos.inicio);
    if (opts.verificar) await opts.verificar('início');
    await comecar(page);
    await percorrerPalavras(page, nomes, opts);
    await page.getByRole('button', { name: 'Ir para a votação', exact: true }).click();
    const rondas = await votarAteResultado(page, nomes, opts.escolha || escolhaPadrao, opts);
    if (opts.fotos && opts.fotos.resultado) await foto(page, opts.fotos.resultado);
    if (opts.verificar) await opts.verificar('resultado');
    const r = await lerResultado(page);
    verificarResultado(r, n);
    await page.getByRole('button', { name: 'Jogar outra vez', exact: true }).click();
    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();
    assert.equal(await nomeNoEcra(page), nomes[0]);
    assert.deepEqual(erros, []);
    return { r, rondas };
  } finally {
    await contexto.close();
  }
}

test('partida completa com 3 jogadores', async () => {
  await jogoCompleto(3);
});

test('partida completa com 7 jogadores', async () => {
  await jogoCompleto(7);
});

test('partida completa com 8 jogadores (2 impostores)', async () => {
  await jogoCompleto(8);
});

test('partida completa com 15 jogadores a 390 px, com capturas', async () => {
  await jogoCompleto(15, {
    largura: 390,
    altura: 844,
    fotos: {
      inicio: '01-inicio.png',
      passar: '03-passar.png',
      palavra: '04-palavra.png',
      dicas: '05-dicas.png',
      votar: '06-votacao-15.png',
      resultado: '07-resultado.png'
    }
  });
});

test('sem scroll horizontal a 360 px durante uma partida de 15 jogadores', async () => {
  const { page, erros, contexto } = await nova(360, 740);
  try {
    const nomes = NOMES.slice(0, 15);
    await adicionarJogadores(page, nomes);
    await semScrollHorizontal(page, 'início');
    await comecar(page);
    await percorrerPalavras(page, nomes, { verificar: (q) => semScrollHorizontal(page, q) });
    await page.getByRole('button', { name: 'Ir para a votação', exact: true }).click();
    await votarAteResultado(page, nomes, escolhaPadrao, { verificar: (q) => semScrollHorizontal(page, q) });
    await semScrollHorizontal(page, 'resultado');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('empate na fronteira leva a segunda volta e o resultado fecha', async () => {
  const { page, erros, contexto } = await nova();
  try {
    const nomes = ['Ana', 'Bruno', 'Carla'];
    await adicionarJogadores(page, nomes);
    await comecar(page);
    await percorrerPalavras(page, nomes);
    await page.getByRole('button', { name: 'Ir para a votação', exact: true }).click();
    // Primeira volta: um voto cada, os três empatados. Segunda volta: Ana fica com dois votos.
    const esc1 = { Ana: ['Bruno'], Bruno: ['Carla'], Carla: ['Ana'] };
    const esc2 = { Ana: ['Bruno'], Bruno: ['Ana'], Carla: ['Ana'] };
    const rondas = await votarAteResultado(page, nomes, (v, ops, q, ronda) => (ronda === 1 ? esc1[v] : esc2[v]));
    assert.equal(rondas, 2, 'tem de haver segunda volta');
    const r = await lerResultado(page);
    verificarResultado(r, 3);
    const contagem = await page.locator('[data-ecra="resultado"]').innerText();
    assert.ok(contagem.includes('Segunda volta'), 'o resultado mostra a segunda volta');
    assert.ok(r.acusados && r.acusados.includes('Ana'), 'Ana é a acusada na segunda volta');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('criar uma categoria, jogar com ela e mantê-la depois de recarregar', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await criarCategoria(page, 'Tasca do Bairro', [
      ['Sardinhas', 'Carapau'],
      ['Caldeirada', 'Açorda'],
      ['Tripas', 'Feijoada']
    ], '02-criar-categoria.png');
    await page.getByLabel('Categoria', { exact: true }).selectOption({ label: 'Tasca do Bairro' });
    const nomes = NOMES.slice(0, 3);
    await adicionarJogadores(page, nomes);
    await comecar(page);
    const palavras = await percorrerPalavras(page, nomes);
    const do_par = ['Sardinhas', 'Carapau', 'Caldeirada', 'Açorda', 'Tripas', 'Feijoada'];
    assert.ok(palavras.every((p) => do_par.includes(p)), 'palavras devem vir da categoria criada');

    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    const opcoes = await page.getByLabel('Categoria', { exact: true }).locator('option').allTextContents();
    assert.ok(opcoes.includes('Tasca do Bairro'), 'a categoria tem de persistir após recarregar');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('apagar categoria pede confirmação dentro da página', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await criarCategoria(page, 'Efémera', [['Sol', 'Lua'], ['Mar', 'Rio'], ['Pão', 'Bolo']]);
    await page.getByRole('button', { name: 'Apagar Efémera', exact: true }).click();
    await page.getByText('Não se pode desfazer.').waitFor();
    await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    assert.equal(await page.getByRole('button', { name: 'Apagar Efémera', exact: true }).count(), 1);
    await page.getByRole('button', { name: 'Apagar Efémera', exact: true }).click();
    await page.getByRole('button', { name: 'Sim, apagar', exact: true }).click();
    const opcoes = await page.getByLabel('Categoria', { exact: true }).locator('option').allTextContents();
    assert.ok(!opcoes.includes('Efémera'));
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('recarregar a meio da palavra volta ao início sem mostrar a palavra', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await adicionarJogadores(page, ['Ana', 'Bruno', 'Carla']);
    await comecar(page);
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    assert.equal(await page.locator('[data-testid="palavra"]').count(), 0);
    assert.equal(await page.getByRole('button', { name: 'Começar jogo', exact: true }).count(), 1);
    // Os nomes mantêm-se ao recarregar (sessionStorage, enquanto o separador estiver aberto).
    assert.equal(await page.getByRole('list', { name: 'Jogadores' }).locator('li').count(), 3);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('validação de nomes na interface: vazio, repetido e limite de 15', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await adicionarJogadores(page, ['Ana']);
    await page.getByLabel('Nome do jogador', { exact: true }).fill('ana');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    assert.match(await page.getByRole('alert').textContent(), /já está na lista/);
    await page.getByLabel('Nome do jogador', { exact: true }).fill('   ');
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    assert.match(await page.getByRole('alert').textContent(), /Escreve um nome/);
    await page.getByLabel('Nome do jogador', { exact: true }).fill('A'.repeat(21));
    await page.getByRole('button', { name: 'Adicionar', exact: true }).click();
    assert.match(await page.getByRole('alert').textContent(), /20 caracteres/);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

// Espera até o botão com este texto estar ativo (o ecrã só o ativa passado um pequeno atraso).
async function botaoAtivo(page, texto) {
  await page.waitForFunction((t) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t);
    return !!b && !b.disabled;
  }, texto);
}

test('duplo toque em "Já vi, esconder" não abre a palavra da pessoa seguinte', async () => {
  const { page, erros, contexto } = await nova();
  try {
    await adicionarJogadores(page, ['Ana', 'Bruno', 'Carla']);
    await comecar(page);
    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    await botaoAtivo(page, 'Já vi, esconder');

    // Dois cliques rápidos no mesmo ponto (centro de "Já vi, esconder", que também fica sobre "Descobrir a palavra").
    const caixa = await page.getByRole('button', { name: 'Já vi, esconder', exact: true }).boundingBox();
    const x = caixa.x + caixa.width / 2;
    const y = caixa.y + caixa.height / 2;
    await page.mouse.click(x, y);
    await page.waitForTimeout(100);
    await page.mouse.click(x, y);

    await page.getByRole('heading', { name: PASSAR, exact: true }).waitFor();
    assert.equal(await nomeNoEcra(page), 'Bruno');
    await page.waitForTimeout(200);
    assert.equal(await page.getByRole('heading', { name: PASSAR, exact: true }).count(), 1, 'continua no ecrã Passar');
    assert.equal(await nomeNoEcra(page), 'Bruno');
    assert.equal(await page.locator('[data-testid="palavra"]').count(), 0, 'nenhuma palavra visível no ecrã Passar');

    // Depois de ativo, o botão abre a palavra da segunda pessoa.
    await botaoAtivo(page, 'Descobrir a palavra');
    await page.getByRole('button', { name: 'Descobrir a palavra', exact: true }).click();
    await page.getByRole('heading', { name: 'A tua palavra', exact: true }).waitFor();
    assert.ok((await page.locator('[data-testid="palavra"]').textContent()).trim().length > 0);
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});

test('nomes: somem num separador novo, mantêm-se ao recarregar e a chave antiga é apagada', async () => {
  const contexto = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'pt-PT'
  });
  const erros = [];
  try {
    const page = await contexto.newPage();
    page.on('pageerror', (err) => erros.push('pageerror: ' + err.message));
    await page.goto(URL_JOGO);
    await page.evaluate(() => {
      window.Suntier.marcarExplicacaoVista('impostor');
      // Versão antiga: nomes no localStorage. Ao carregar tem de desaparecer sem aparecer no ecrã.
      localStorage.setItem('jogoImpostor.jogadores', JSON.stringify(['Velha']));
    });
    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('jogoImpostor.jogadores')), null, 'a chave antiga tem de ser apagada');
    assert.equal(await page.getByText('Velha', { exact: true }).count(), 0, 'a chave antiga não é usada');

    await adicionarJogadores(page, ['Ana', 'Bruno', 'Carla']);
    await page.reload();
    await page.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    assert.equal(await page.getByRole('list', { name: 'Jogadores' }).locator('li').count(), 3, 'os nomes mantêm-se ao recarregar');
    assert.equal(await page.evaluate(() => localStorage.getItem('jogoImpostor.jogadores')), null, 'os nomes não vão para o localStorage');

    // Separador novo do mesmo contexto: o sessionStorage é próprio de cada separador, por isso começa sem nomes.
    const outro = await contexto.newPage();
    await outro.goto(URL_JOGO);
    await outro.getByRole('heading', { name: 'Jogo do Impostor', exact: true }).waitFor();
    assert.equal(await outro.getByRole('list', { name: 'Jogadores' }).locator('li').count(), 0, 'um separador novo começa sem nomes');
    assert.deepEqual(erros, []);
  } finally {
    await contexto.close();
  }
});
