// Base comum da app GatherPlay. Scripts clássicos, sem dependências.
// Expõe window.Suntier. Guarda tudo no localStorage com prefixo "suntier."
// e, se o localStorage falhar, continua em memória.
(function () {
  'use strict';

  // "suntier." e window.Suntier vêm do nome antigo da app. Mantêm-se de propósito:
  // é aqui que estão os favoritos e as definições de quem já usa a app.
  var PREFIXO = 'suntier.';
  var MAX_RECENTES = 5;
  var PREFS_OMISSAO = { som: true, vibracao: true, tema: 'neon' };
  var memoria = {};

  // memoria guarda o JSON do último valor gravado nesta página.
  // Se o localStorage falhou ao gravar, é esse valor que vale, não o antigo.
  function ler(chave, omissao) {
    if (Object.prototype.hasOwnProperty.call(memoria, chave)) {
      try {
        return JSON.parse(memoria[chave]);
      } catch (e) {
        return omissao;
      }
    }
    try {
      var bruto = window.localStorage.getItem(PREFIXO + chave);
      if (bruto === null) return omissao;
      return JSON.parse(bruto);
    } catch (e) {
      return omissao;
    }
  }

  function gravar(chave, valor) {
    var bruto = JSON.stringify(valor);
    try {
      window.localStorage.setItem(PREFIXO + chave, bruto);
      // Gravou: o localStorage é a fonte. Sem isto, valores escritos por outra página ficavam tapados.
      delete memoria[chave];
    } catch (e) {
      // Sem armazenamento persistente: fica só em memória desta página.
      memoria[chave] = bruto;
    }
  }

  function prefs() {
    var guardadas = ler('prefs', {});
    var resultado = {};
    Object.keys(PREFS_OMISSAO).forEach(function (k) {
      resultado[k] = (guardadas && typeof guardadas[k] === typeof PREFS_OMISSAO[k])
        ? guardadas[k]
        : PREFS_OMISSAO[k];
    });
    if (resultado.tema !== 'neon' && resultado.tema !== 'claro') resultado.tema = 'neon';
    return resultado;
  }

  function aplicarTema() {
    var tema = prefs().tema === 'claro' ? 'claro' : 'neon';
    document.documentElement.setAttribute('data-tema', tema);
    var cor = tema === 'claro' ? '#f6f3ff' : '#0b0718';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', cor);
  }

  function guardarPrefs(parcial) {
    var atuais = prefs();
    Object.keys(parcial || {}).forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(PREFS_OMISSAO, k)) atuais[k] = parcial[k];
    });
    gravar('prefs', atuais);
    aplicarTema();
    return atuais;
  }

  function favoritos() {
    var lista = ler('favoritos', []);
    return Array.isArray(lista) ? lista.filter(function (id) { return typeof id === 'string'; }) : [];
  }

  // Devolve true se o jogo ficou favorito, false se deixou de o ser.
  function alternarFavorito(id) {
    var lista = favoritos();
    var posicao = lista.indexOf(id);
    if (posicao === -1) {
      lista.push(id);
      gravar('favoritos', lista);
      return true;
    }
    lista.splice(posicao, 1);
    gravar('favoritos', lista);
    return false;
  }

  function recentes() {
    var lista = ler('recentes', []);
    return Array.isArray(lista) ? lista.filter(function (id) { return typeof id === 'string'; }) : [];
  }

  // Mais recente primeiro, sem repetidos, no máximo MAX_RECENTES.
  function registarJogo(id) {
    if (typeof id !== 'string' || !id) return recentes();
    var lista = recentes().filter(function (x) { return x !== id; });
    lista.unshift(id);
    lista = lista.slice(0, MAX_RECENTES);
    gravar('recentes', lista);
    return lista;
  }

  function explicacoesVistas() {
    var mapa = ler('explicacoes', {});
    return (mapa && typeof mapa === 'object' && !Array.isArray(mapa)) ? mapa : {};
  }

  function explicacaoVista(id) {
    return explicacoesVistas()[id] === true;
  }

  function marcarExplicacaoVista(id) {
    var mapa = explicacoesVistas();
    mapa[id] = true;
    gravar('explicacoes', mapa);
  }

  // Web Audio, sem ficheiros. Nunca lança erro.
  var contexto = null;

  function obterContexto() {
    try {
      if (!contexto) {
        var Classe = window.AudioContext || window.webkitAudioContext;
        if (!Classe) return null;
        contexto = new Classe();
      }
      if (contexto.state === 'suspended' && contexto.resume) contexto.resume();
      return contexto;
    } catch (e) {
      return null;
    }
  }

  function tocarNota(ctx, frequencia, inicio, duracao, tipo, volume) {
    var osc = ctx.createOscillator();
    var ganho = ctx.createGain();
    osc.type = tipo;
    osc.frequency.setValueAtTime(frequencia, ctx.currentTime + inicio);
    ganho.gain.setValueAtTime(0.0001, ctx.currentTime + inicio);
    ganho.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + inicio + 0.01);
    ganho.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + inicio + duracao);
    osc.connect(ganho);
    ganho.connect(ctx.destination);
    osc.start(ctx.currentTime + inicio);
    osc.stop(ctx.currentTime + inicio + duracao + 0.02);
  }

  var SONS = {
    toque: [[880, 0, 0.08, 'sine', 0.15]],
    certo: [[523, 0, 0.12, 'triangle', 0.15], [784, 0.1, 0.18, 'triangle', 0.15]],
    erro: [[220, 0, 0.18, 'sawtooth', 0.08], [165, 0.14, 0.22, 'sawtooth', 0.08]]
  };

  function som(nome) {
    try {
      if (!prefs().som) return;
      var notas = SONS[nome];
      var ctx = obterContexto();
      if (!notas || !ctx) return;
      notas.forEach(function (n) { tocarNota(ctx, n[0], n[1], n[2], n[3], n[4]); });
    } catch (e) {
      // Som indisponível: ignora.
    }
  }

  function vibrar(ms) {
    try {
      if (!prefs().vibracao) return;
      if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
    } catch (e) {
      // Vibração indisponível: ignora.
    }
  }

  // Nomes dos jogadores: a versão antiga guardava-os no localStorage. Apaga-se essa chave sem a ler.
  // Agora ficam só no sessionStorage (ver jogos/impostor).
  var CHAVE_NOMES_ANTIGA = 'jogoImpostor.jogadores';

  function limparChaveAntiga() {
    try {
      window.localStorage.removeItem(CHAVE_NOMES_ANTIGA);
    } catch (e) {
      // Sem localStorage: não há nada a apagar.
    }
  }

  // Só se apagam chaves desta app. O domínio github.io é partilhado, por isso nunca se usa clear().
  var PREFIXOS_APP = ['suntier.', 'jogoImpostor.', 'jogoEspiao.', 'jogoProibida.', 'jogoQuemSou.', 'jogoMafia.'];

  function apagarChavesDaApp(nomeArmazenamento) {
    try {
      var armazenamento = window[nomeArmazenamento];
      var chaves = [];
      for (var i = 0; i < armazenamento.length; i++) {
        var chave = armazenamento.key(i);
        if (chave !== null && PREFIXOS_APP.some(function (p) { return chave.indexOf(p) === 0; })) {
          chaves.push(chave);
        }
      }
      chaves.forEach(function (c) { armazenamento.removeItem(c); });
    } catch (e) {
      // Armazenamento indisponível: nada a apagar.
    }
  }

  // Apaga os dados desta app (localStorage e sessionStorage) e a memória desta página. Volta a aplicar o tema.
  function apagarDados() {
    apagarChavesDaApp('localStorage');
    apagarChavesDaApp('sessionStorage');
    Object.keys(memoria).forEach(function (k) { delete memoria[k]; });
    aplicarTema();
    return true;
  }

  // Ecrã sempre ligado (Screen Wake Lock). Pede ao ligar e larga ao desligar.
  // Ao voltar a página a estar visível, pede outra vez se ainda estiver ligado (o sistema larga o ecrã ao esconder a página).
  // Falhas e a falta da API são ignoradas. Não duplica pedidos: se já há um pedido pendente ou um ecrã preso, não faz nada.
  var ecraPreso = null;      // WakeLockSentinel atual
  var ecraPendente = false;  // há um pedido à espera de resposta
  var ecraDesejado = false;  // quem chamou pediu o ecrã ligado

  function soltarEcra(sentinela) {
    try {
      if (sentinela && typeof sentinela.release === 'function') {
        var p = sentinela.release();
        if (p && p.catch) p.catch(function () {});
      }
    } catch (e) {
      // Já largado: ignora.
    }
  }

  function pedirEcra() {
    if (!ecraDesejado || ecraPreso || ecraPendente) return;
    try {
      if (!navigator.wakeLock || typeof navigator.wakeLock.request !== 'function') return;
      ecraPendente = true;
      navigator.wakeLock.request('screen').then(function (sentinela) {
        ecraPendente = false;
        // Se entretanto se desligou, larga logo o que acabou de chegar.
        if (!ecraDesejado) { soltarEcra(sentinela); return; }
        ecraPreso = sentinela;
        sentinela.addEventListener('release', function () {
          if (ecraPreso === sentinela) ecraPreso = null;
        });
      }).catch(function () {
        ecraPendente = false;
      });
    } catch (e) {
      ecraPendente = false;
    }
  }

  function manterAcordado(ligar) {
    ecraDesejado = !!ligar;
    if (!ecraDesejado) {
      var atual = ecraPreso;
      ecraPreso = null;
      soltarEcra(atual);
      return;
    }
    pedirEcra();
  }

  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') pedirEcra();
    });
  }

  window.Suntier = {
    prefs: prefs,
    guardarPrefs: guardarPrefs,
    aplicarTema: aplicarTema,
    favoritos: favoritos,
    alternarFavorito: alternarFavorito,
    recentes: recentes,
    registarJogo: registarJogo,
    explicacaoVista: explicacaoVista,
    marcarExplicacaoVista: marcarExplicacaoVista,
    som: som,
    vibrar: vibrar,
    apagarDados: apagarDados,
    manterAcordado: manterAcordado
  };

  // Regista o service worker (sw.js na raiz da app). O caminho sai do endereço
  // deste script (app/comum.js), por isso funciona em qualquer pasta.
  // Só em http(s): em file:// não faz nada.
  function registarServiceWorker() {
    try {
      if (!('serviceWorker' in navigator)) return;
      if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
      var script = document.currentScript || document.querySelector('script[src*="comum.js"]');
      if (!script || !script.src) return;
      var urlSw = new URL('../sw.js', script.src);
      navigator.serviceWorker.register(urlSw.href, { scope: new URL('./', urlSw).href })
        .catch(function () { /* sem offline: a app funciona igual online */ });
    } catch (e) {
      // Sem service worker: ignora.
    }
  }

  limparChaveAntiga();
  aplicarTema();
  registarServiceWorker();
})();
