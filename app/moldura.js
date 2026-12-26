/* Moldura comum dos jogos da GatherPlay: barra de topo ("‹ Menu" e "?"),
 * caixa "Sair da partida?", explicação na 1.ª visita e proteção do retroceder.
 *
 * Uso, no fim do script do jogo (depois de desenhar o ecrã):
 *   Moldura.iniciar({ id, nome, cor, passos, emCurso, aoTapar })
 *   Moldura.registarPartida()   // regista o jogo em recentes
 *
 * - cor: cor do jogo; fica em --cor. Opcional: --moldura-acento, --moldura-borda,
 *   --moldura-perigo, --moldura-fundo e --moldura-sobre ajustam a moldura ao tema do jogo.
 * - emCurso(): true se há partida a decorrer (sair pede confirmação).
 * - aoTapar(): tapa os segredos do ecrã e devolve a função que os repõe.
 *
 * Retroceder e sair: o jogo entra no histórico como [menu, jogo, guarda].
 * Se veio do menu (marca em sessionStorage, deixada por app/menu.js), sair recua
 * duas entradas e chega ao menu. Se abriu diretamente, sair recua uma entrada e troca
 * a entrada do jogo pelo menu, para o retroceder não voltar ao jogo.
 * A marca fica em history.state, por isso sobrevive ao recarregar.
 * Scripts clássicos, sem módulos. Funciona em file:// e http.
 */
(function (raiz) {
  'use strict';

  var CHAVE_ORIGEM = 'suntier.origem';
  var MENU = '../../index.html';
  var PLANO_B_MS = 800;

  var config = null;
  var origemMenu = false;
  var saindo = false;
  var inertes = [];
  var reporSegredos = null;

  var barra = null;
  var botaoVoltar = null;
  var botaoAjuda = null;
  var caixa = null;
  var botaoFicar = null;
  var botaoSair = null;

  var HTML_BARRA = '<a id="voltar" href="' + MENU + '" aria-label="Voltar ao menu">‹ Menu</a>' +
    '<button type="button" id="ajuda" aria-label="Como se joga">?</button>';

  var HTML_SAIDA =
    '<div class="caixa-saida" role="alertdialog" aria-modal="true" aria-labelledby="saida-titulo" aria-describedby="saida-texto">' +
      '<h2 id="saida-titulo">Sair da partida?</h2>' +
      '<p id="saida-texto" class="ajuda">A partida em curso perde-se.</p>' +
      '<div class="acoes">' +
        '<button type="button" id="saida-ficar" class="secundario">Continuar a jogar</button>' +
        '<button type="button" id="saida-sair" class="perigo">Sair para o menu</button>' +
      '</div>' +
    '</div>';

  // Lê e apaga a marca deixada pelo menu. Sem sessionStorage, conta como aberto diretamente.
  function lerMarcaDoMenu() {
    var valor = null;
    try {
      valor = sessionStorage.getItem(CHAVE_ORIGEM);
      sessionStorage.removeItem(CHAVE_ORIGEM);
    } catch (e) {
      // sem sessionStorage: ignora
    }
    return valor === 'menu';
  }

  // Estado desta entrada do histórico (só conta se for deste jogo).
  function estadoDaEntrada() {
    var s = history.state;
    return s && s.suntierJogo === config.id ? s : null;
  }

  function criarDom() {
    barra = document.createElement('header');
    barra.id = 'barra';
    barra.innerHTML = HTML_BARRA;
    document.body.insertBefore(barra, document.body.firstChild);

    caixa = document.createElement('div');
    caixa.id = 'saida';
    caixa.hidden = true;
    caixa.innerHTML = HTML_SAIDA;
    document.body.appendChild(caixa);

    botaoVoltar = document.getElementById('voltar');
    botaoAjuda = document.getElementById('ajuda');
    botaoFicar = document.getElementById('saida-ficar');
    botaoSair = document.getElementById('saida-sair');
  }

  function emCurso() {
    return typeof config.emCurso === 'function' ? !!config.emCurso() : false;
  }

  // Tapa os segredos enquanto um painel cobre o ecrã. Devolve sempre uma função para repor.
  function tapar() {
    if (typeof config.aoTapar !== 'function') return function () {};
    var repor = config.aoTapar();
    return typeof repor === 'function' ? repor : function () {};
  }

  // Enquanto a caixa de saída está aberta, o resto da página fica inerte. Só mexe no que mudou.
  function fundoInerte(valor) {
    if (valor) {
      Array.prototype.forEach.call(document.body.children, function (n) {
        if (n === caixa || n.tagName === 'SCRIPT' || n.inert) return;
        n.inert = true;
        inertes.push(n);
      });
    } else {
      inertes.forEach(function (n) { n.inert = false; });
      inertes = [];
    }
  }

  // A ajuda nunca muda o estado da partida: só mostra texto genérico, com os segredos tapados.
  function abrirAjuda() {
    if (!raiz.Explicacao || Explicacao.aberto() || !caixa.hidden) return;
    var repor = tapar();
    var abriu = Explicacao.abrir({
      id: config.id,
      nome: config.nome,
      cor: config.cor,
      passos: config.passos || [],
      aoFechar: repor
    });
    if (!abriu) repor();
  }

  function abrirSaida() {
    if (!caixa.hidden) return;
    reporSegredos = tapar();
    caixa.hidden = false;
    fundoInerte(true);
    botaoFicar.focus();
  }

  function fecharSaida() {
    caixa.hidden = true;
    fundoInerte(false);
    if (reporSegredos) {
      reporSegredos();
      reporSegredos = null;
    }
    botaoVoltar.focus();
  }

  // Aberto diretamente: a entrada do jogo fica por baixo da guarda. Recua até ela e troca-a pelo menu,
  // para o retroceder não voltar ao jogo. Sem guarda, basta substituir a página.
  function sairAbrindoDiretamente() {
    if (!(history.state && history.state.guarda)) {
      location.replace(MENU);
      return;
    }
    var planoB = setTimeout(function () { location.replace(MENU); }, PLANO_B_MS);
    raiz.addEventListener('popstate', function () {
      clearTimeout(planoB);
      location.replace(MENU);
    }, { once: true });
    try {
      history.back();
    } catch (e) {
      clearTimeout(planoB);
      location.replace(MENU);
    }
  }

  // Sai para o menu. Se veio do menu, recua até ele; se abriu diretamente, ver sairAbrindoDiretamente.
  function sair() {
    saindo = true;
    if (!origemMenu) {
      sairAbrindoDiretamente();
      return;
    }
    // Entradas a recuar: a do jogo e, se estiver no topo, a guarda por cima dela.
    var recuar = (history.state && history.state.guarda) ? 2 : 1;
    // Plano B: se o recuo não sair desta página, substitui pelo menu.
    // Se o recuo sair (pagehide), o temporizador é cancelado.
    var planoB = setTimeout(function () { location.replace(MENU); }, PLANO_B_MS);
    raiz.addEventListener('pagehide', function () { clearTimeout(planoB); }, { once: true });
    try {
      history.go(-recuar);
    } catch (e) {
      location.replace(MENU);
    }
  }

  // A guarda é uma entrada do histórico por cima da entrada do jogo: é ela que o retroceder apanha.
  function armarGuarda() {
    try {
      history.pushState({ suntierJogo: config.id, guarda: true, origemMenu: origemMenu }, '', location.href);
    } catch (e) {
      // sem histórico: ignora
    }
  }

  function aoRetroceder(ev) {
    if (saindo) return;
    // Avançar até à guarda não é retroceder.
    if (ev.state && ev.state.guarda && ev.state.suntierJogo === config.id) return;
    var explicacaoAberta = !!(raiz.Explicacao && Explicacao.aberto());
    var saidaAberta = !caixa.hidden;
    var curso = emCurso();
    // Volta a pôr a guarda no topo, para o retroceder seguinte também ser apanhado.
    if (explicacaoAberta || saidaAberta || curso) armarGuarda();
    if (explicacaoAberta) { Explicacao.fechar(); return; }
    if (saidaAberta) return;
    if (curso) { abrirSaida(); return; }
    history.back();
  }

  function registarPartida() {
    try {
      if (raiz.Suntier && config) Suntier.registarJogo(config.id);
    } catch (e) {
      // O histórico de recentes é opcional: a partida continua mesmo que não grave.
    }
  }

  function iniciar(opcoes) {
    config = opcoes || {};
    if (!config.id) return;

    var marca = lerMarcaDoMenu();
    var estado = estadoDaEntrada();
    origemMenu = marca || !!(estado && estado.origemMenu);

    if (config.cor) document.documentElement.style.setProperty('--cor', config.cor);

    criarDom();

    // Recarregar mantém a guarda no topo: não se acrescenta outra.
    if (!(estado && estado.guarda)) {
      try {
        history.replaceState({ suntierJogo: config.id, guarda: false, origemMenu: origemMenu }, '', location.href);
      } catch (e) {
        // sem histórico: ignora
      }
      armarGuarda();
    }

    botaoVoltar.addEventListener('click', function (ev) {
      if (ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.shiftKey) return; // nova aba: deixa o browser tratar
      ev.preventDefault();
      if (emCurso()) abrirSaida();
      else sair();
    });
    botaoAjuda.addEventListener('click', abrirAjuda);
    botaoFicar.addEventListener('click', fecharSaida);
    botaoSair.addEventListener('click', sair);
    caixa.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        fecharSaida();
        return;
      }
      if (ev.key !== 'Tab') return;
      if (ev.shiftKey && document.activeElement === botaoFicar) {
        ev.preventDefault();
        botaoSair.focus();
      } else if (!ev.shiftKey && document.activeElement === botaoSair) {
        ev.preventDefault();
        botaoFicar.focus();
      }
    });

    raiz.addEventListener('popstate', aoRetroceder);

    // Voltar pela bfcache: a página volta com a caixa e o estado de quando saiu. Repõe o normal.
    raiz.addEventListener('pageshow', function (ev) {
      if (!ev.persisted) return;
      saindo = false;
      if (!caixa.hidden) fecharSaida();
    });

    // Primeira visita: a explicação abre sozinha uma vez.
    if (raiz.Suntier && raiz.Explicacao && !Suntier.explicacaoVista(config.id)) {
      Suntier.marcarExplicacaoVista(config.id);
      abrirAjuda();
    }
  }

  raiz.Moldura = {
    iniciar: iniciar,
    registarPartida: registarPartida
  };
})(window);
