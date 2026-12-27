// Service worker da GatherPlay. Fica na raiz para cobrir a app toda.
// Pré-guarda os ficheiros da app na instalação. Nos pedidos: rede primeiro,
// com limite de 3 s; se a rede falhar ou demorar, usa a cópia guardada.
// O domínio github.io é partilhado com outros projetos: só mexe em caches "suntiergames-".

const VERSAO = 'v7';
// Prefixo do nome antigo (suntiergames-). Mantém-se para que a cache de quem já usa a app seja a mesma
// e nada se perca. Só se apagam caches com este prefixo.
const PREFIXO = 'suntiergames-';
const CACHE = PREFIXO + VERSAO;
const TEMPO_LIMITE = 3000;

// Caminhos relativos a este ficheiro. Se mudares a app, sobe a VERSAO.
const PRECARGA = [
  "index.html",
  "manifest.webmanifest",
  "app/comum.js",
  "app/estilo.css",
  "app/explicacao.css",
  "app/explicacao.js",
  "app/menu.js",
  "app/moldura.css",
  "app/moldura.js",
  "jogos/lista.js",
  "jogos/impostor/index.html",
  "jogos/impostor/passos.js",
  "jogos/espiao/index.html",
  "jogos/espiao/jogo.js",
  "jogos/espiao/logica.js",
  "jogos/espiao/passos.js",
  "jogos/espiao/estilo.css",
  "jogos/palavra-proibida/index.html",
  "jogos/palavra-proibida/jogo.js",
  "jogos/palavra-proibida/logica.js",
  "jogos/palavra-proibida/cartas.js",
  "jogos/palavra-proibida/passos.js",
  "jogos/palavra-proibida/estilo.css",
  "jogos/quem-sou-eu/index.html",
  "jogos/quem-sou-eu/jogo.js",
  "jogos/quem-sou-eu/logica.js",
  "jogos/quem-sou-eu/palavras.js",
  "jogos/quem-sou-eu/passos.js",
  "jogos/quem-sou-eu/estilo.css",
  "jogos/mafia/index.html",
  "jogos/mafia/jogo.js",
  "jogos/mafia/logica.js",
  "jogos/mafia/passos.js",
  "jogos/mafia/estilo.css",
  "icones/icone.svg",
  "icones/icon-192.png",
  "icones/icon-512.png",
  "icones/icon-maskable-512.png",
  "icones/apple-touch-icon.png"
];

const BASE = new URL('./', self.location).href;

// Chave de cache: sem query nem fragmento; "pasta/" passa a "pasta/index.html".
function chaveDe(url) {
  let caminho = url.pathname;
  if (caminho.endsWith('/')) caminho += 'index.html';
  return new URL(caminho, url.origin).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Se um ficheiro falhar, a instalação falha e a versão antiga continua ativa.
    await Promise.all(PRECARGA.map(async (caminho) => {
      const url = new URL(caminho, BASE).href;
      const resposta = await fetch(new Request(url, { cache: 'reload' }));
      if (!resposta.ok) throw new Error('Não foi possível guardar ' + caminho + ' (' + resposta.status + ')');
      await cache.put(url, resposta);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const nomes = await caches.keys();
    await Promise.all(
      nomes
        .filter((nome) => nome.indexOf(PREFIXO) === 0 && nome !== CACHE)
        .map((nome) => caches.delete(nome))
    );
    await self.clients.claim();
  })());
});

async function respostaDe(pedido, url) {
  const cache = await caches.open(CACHE);
  const chave = chaveDe(url);

  const rede = fetch(pedido).then((resposta) => {
    // Guarda sempre que a rede responde bem, para a próxima vez já vir atualizado.
    if (resposta.ok) cache.put(chave, resposta.clone()).catch(() => {});
    return resposta;
  });
  rede.catch(() => {}); // evita erro não tratado quando a cópia é que responde

  const rapida = await Promise.race([
    rede.catch(() => null),
    new Promise((resolve) => setTimeout(() => resolve(null), TEMPO_LIMITE))
  ]);
  if (rapida && rapida.ok) return rapida;

  const guardada = await cache.match(chave);
  if (guardada) return guardada;
  if (rapida) return rapida;

  try {
    return await rede;
  } catch (e) {
    return new Response('Sem ligação e esta página não está guardada.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' }
    });
  }
}

self.addEventListener('fetch', (event) => {
  const pedido = event.request;
  if (pedido.method !== 'GET') return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;
  // O domínio é partilhado com outros projetos: só trata pedidos dentro da pasta da app.
  if (!url.href.startsWith(BASE)) return;
  event.respondWith(respostaDe(pedido, url));
});
