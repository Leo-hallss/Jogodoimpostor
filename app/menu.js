// Menu da app GatherPlay: Início, Ver Jogos e Definições.
// A navegação usa location.hash e o histórico do browser, por isso o botão
// retroceder do telemóvel volta ao ecrã anterior da app.
(function () {
  'use strict';

  var TELAS = ['inicio', 'jogos', 'definicoes'];
  var TITULOS = { inicio: 'GatherPlay', jogos: 'Ver Jogos', definicoes: 'Definições' };
  var NOMES_TIPO = { grupo: 'Em grupo', sozinho: 'Sozinho', online: 'Online' };
  var filtroAtual = 'todos';

  function jogos() {
    return Array.isArray(window.SUNTIER_JOGOS) ? window.SUNTIER_JOGOS : [];
  }

  function jogoPorId(id) {
    return jogos().filter(function (j) { return j.id === id; })[0] || null;
  }

  function el(id) {
    return document.getElementById(id);
  }

  // Marca que o jogo foi aberto a partir do menu (lida por app/moldura.js). Sem sessionStorage, ignora.
  function marcarOrigemMenu() {
    try {
      sessionStorage.setItem('suntier.origem', 'menu');
    } catch (e) {
      // sem sessionStorage: o jogo trata-se como aberto diretamente
    }
  }

  function telaDoHash() {
    var h = location.hash.replace('#', '');
    return TELAS.indexOf(h) >= 0 ? h : 'inicio';
  }

  function mostrar(tela) {
    var ativa = null;
    document.querySelectorAll('.tela').forEach(function (s) {
      var e = s.dataset.tela === tela;
      s.classList.toggle('ativa', e);
      if (e) ativa = s;
    });
    document.title = TITULOS[tela] + (tela === 'inicio' ? '' : ' · GatherPlay');
    if (tela === 'inicio') renderRecentes();
    if (tela === 'jogos') renderJogos();
    if (tela === 'definicoes') renderDefinicoes();
    window.scrollTo(0, 0);
    var titulo = ativa && ativa.querySelector('h1');
    if (titulo) titulo.focus({ preventScroll: true });
  }

  function ir(tela) {
    if (location.hash !== '#' + tela) {
      var n = (history.state && history.state.suntier) ? history.state.n : 0;
      history.pushState({ suntier: true, n: n + 1 }, '', '#' + tela);
    }
    mostrar(tela);
  }

  function voltar() {
    if (history.state && history.state.suntier && history.state.n > 0) {
      history.back();
    } else {
      history.replaceState({ suntier: true, n: 0 }, '', '#inicio');
      mostrar('inicio');
    }
  }

  // Início: recentes

  function renderRecentes() {
    var faixa = el('faixa-recentes');
    var lista = el('lista-recentes');
    var ids = window.Suntier.recentes().filter(function (id) {
      var j = jogoPorId(id);
      return j && j.estado === 'pronto';
    });
    lista.textContent = '';
    faixa.hidden = ids.length === 0;
    ids.forEach(function (id) {
      var j = jogoPorId(id);
      var a = document.createElement('a');
      a.className = 'chip';
      a.href = 'jogos/' + j.id + '/index.html';
      a.dataset.jogo = j.id;
      a.style.setProperty('--cor', j.cor);
      var icone = document.createElement('span');
      icone.className = 'chip-icone';
      icone.setAttribute('aria-hidden', 'true');
      icone.textContent = j.icone;
      a.appendChild(icone);
      a.appendChild(document.createTextNode(j.nome));
      lista.appendChild(a);
    });
  }

  // Ver Jogos

  function tiposPresentes() {
    var vistos = [];
    jogos().forEach(function (j) {
      if (vistos.indexOf(j.tipo) === -1) vistos.push(j.tipo);
    });
    return vistos;
  }

  function opcoesFiltro() {
    var opcoes = [
      { id: 'todos', rotulo: 'Todos' },
      { id: 'favoritos', rotulo: 'Favoritos' }
    ];
    tiposPresentes().forEach(function (t) {
      opcoes.push({ id: 'tipo:' + t, rotulo: NOMES_TIPO[t] || t });
    });
    return opcoes;
  }

  function renderFiltros() {
    var caixa = el('filtros');
    caixa.textContent = '';
    opcoesFiltro().forEach(function (o) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'filtro';
      b.dataset.filtro = o.id;
      b.setAttribute('aria-pressed', String(o.id === filtroAtual));
      b.textContent = o.rotulo;
      caixa.appendChild(b);
    });
  }

  function jogosFiltrados() {
    var favs = window.Suntier.favoritos();
    return jogos().filter(function (j) {
      if (filtroAtual === 'favoritos') return favs.indexOf(j.id) !== -1;
      if (filtroAtual.indexOf('tipo:') === 0) return j.tipo === filtroAtual.slice(5);
      return true;
    });
  }

  function criarCartao(j, favorito) {
    var pronto = j.estado === 'pronto';
    var artigo = document.createElement('article');
    artigo.className = 'cartao jogo' + (pronto ? '' : ' breve');
    artigo.style.setProperty('--cor', j.cor);

    var estrela = document.createElement('button');
    estrela.type = 'button';
    estrela.className = 'botao-favorito botao-icone';
    estrela.dataset.favorito = j.id;
    estrela.setAttribute('aria-pressed', String(favorito));
    estrela.setAttribute('aria-label', 'Favorito: ' + j.nome);
    estrela.textContent = favorito ? '★' : '☆';
    artigo.appendChild(estrela);

    var conteudo = document.createElement(pronto ? 'a' : 'div');
    conteudo.className = 'jogo-ligacao';
    if (pronto) {
      conteudo.href = 'jogos/' + j.id + '/index.html';
      conteudo.dataset.jogo = j.id;
    }

    var icone = document.createElement('span');
    icone.className = 'jogo-icone';
    icone.setAttribute('aria-hidden', 'true');
    icone.textContent = j.icone;
    conteudo.appendChild(icone);

    var texto = document.createElement('span');
    texto.className = 'jogo-texto';

    var nome = document.createElement('h2');
    nome.className = 'jogo-nome';
    nome.textContent = j.nome;
    texto.appendChild(nome);

    var frase = document.createElement('p');
    frase.className = 'jogo-frase';
    frase.textContent = j.frase;
    texto.appendChild(frase);

    var meta = document.createElement('span');
    meta.className = 'jogo-meta';
    var jogadores = document.createElement('span');
    jogadores.className = 'etiqueta';
    jogadores.textContent = j.jogadores + ' jogadores';
    meta.appendChild(jogadores);
    if (!pronto) {
      var breve = document.createElement('span');
      breve.className = 'etiqueta etiqueta-breve';
      breve.textContent = 'Em breve';
      meta.appendChild(breve);
    }
    texto.appendChild(meta);

    conteudo.appendChild(texto);
    artigo.appendChild(conteudo);
    return artigo;
  }

  function renderJogos() {
    renderFiltros();
    var caixa = el('grelha-jogos');
    var aviso = el('aviso-vazio');
    var favs = window.Suntier.favoritos();
    var lista = jogosFiltrados();
    caixa.textContent = '';
    if (lista.length === 0) {
      aviso.textContent = filtroAtual === 'favoritos'
        ? 'Ainda não tens favoritos. Toca na ☆ de um jogo para o guardar aqui.'
        : 'Não há jogos neste filtro.';
      aviso.hidden = false;
      return;
    }
    aviso.hidden = true;
    lista.forEach(function (j) {
      caixa.appendChild(criarCartao(j, favs.indexOf(j.id) !== -1));
    });
  }

  function alternarFavoritoUI(id) {
    var ficou = window.Suntier.alternarFavorito(id);
    window.Suntier.som('toque');
    window.Suntier.vibrar(8);
    renderJogos();
    var botao = document.querySelector('[data-favorito="' + id + '"]');
    if (botao) botao.focus({ preventScroll: true });
    return ficou;
  }

  // Definições

  function renderDefinicoes() {
    var p = window.Suntier.prefs();
    var som = el('interruptor-som');
    var vibracao = el('interruptor-vibracao');
    som.setAttribute('aria-checked', String(p.som));
    vibracao.setAttribute('aria-checked', String(p.vibracao));
    document.querySelectorAll('[data-tema-escolha]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.temaEscolha === p.tema));
    });
  }

  // Apagar dados: caixa de confirmação (alertdialog) com foco preso, Escape e Cancelar.
  var gatilhoApagar = null;

  function abrirConfirmacao(gatilho) {
    gatilhoApagar = gatilho;
    el('sobreposicao-apagar').hidden = false;
    document.querySelector('main').setAttribute('inert', '');
    el('cancelar-apagar').focus();
  }

  function fecharConfirmacao() {
    el('sobreposicao-apagar').hidden = true;
    document.querySelector('main').removeAttribute('inert');
    if (gatilhoApagar) gatilhoApagar.focus();
    gatilhoApagar = null;
  }

  function apagarTudo() {
    window.Suntier.apagarDados();
    fecharConfirmacao();
    var estado = el('estado-apagar');
    estado.textContent = 'Dados apagados deste telemóvel.';
    estado.hidden = false;
    renderDefinicoes();
  }

  function botoesDaCaixa() {
    return Array.prototype.slice.call(el('caixa-apagar').querySelectorAll('button'));
  }

  el('sobreposicao-apagar').addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      ev.preventDefault();
      fecharConfirmacao();
      return;
    }
    if (ev.key !== 'Tab') return;
    var botoes = botoesDaCaixa();
    var primeiro = botoes[0];
    var ultimo = botoes[botoes.length - 1];
    if (ev.shiftKey && document.activeElement === primeiro) {
      ev.preventDefault();
      ultimo.focus();
    } else if (!ev.shiftKey && document.activeElement === ultimo) {
      ev.preventDefault();
      primeiro.focus();
    }
  });

  // Foco preso: se algo fora da caixa ficar com o foco enquanto está aberta, volta para Cancelar.
  document.addEventListener('focusin', function (ev) {
    var sobreposicao = el('sobreposicao-apagar');
    if (!sobreposicao.hidden && !sobreposicao.contains(ev.target)) el('cancelar-apagar').focus();
  });

  // Eventos

  document.addEventListener('click', function (ev) {
    var alvo = ev.target;
    if (!(alvo instanceof Element)) return;

    // Abrir um jogo a partir da lista ou dos recentes (clique normal, não nova aba).
    var jogoLigado = alvo.closest('a[data-jogo]');
    if (jogoLigado && ev.button === 0 && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) marcarOrigemMenu();

    var ir_ = alvo.closest('[data-ir]');
    if (ir_) { ir(ir_.dataset.ir); return; }

    if (alvo.closest('[data-apagar-abrir]')) { abrirConfirmacao(alvo.closest('[data-apagar-abrir]')); return; }
    if (alvo.closest('[data-apagar-cancelar]')) { fecharConfirmacao(); return; }
    if (alvo.closest('[data-apagar-confirmar]')) { apagarTudo(); return; }

    if (alvo.closest('[data-voltar]')) { voltar(); return; }

    var filtro = alvo.closest('[data-filtro]');
    if (filtro) {
      filtroAtual = filtro.dataset.filtro;
      renderJogos();
      return;
    }

    var favorito = alvo.closest('[data-favorito]');
    if (favorito) { alternarFavoritoUI(favorito.dataset.favorito); return; }

    var interruptor = alvo.closest('[data-interruptor]');
    if (interruptor) {
      var chave = interruptor.dataset.interruptor;
      var atual = window.Suntier.prefs()[chave];
      var parcial = {};
      parcial[chave] = !atual;
      window.Suntier.guardarPrefs(parcial);
      renderDefinicoes();
      return;
    }

    var tema = alvo.closest('[data-tema-escolha]');
    if (tema) {
      window.Suntier.guardarPrefs({ tema: tema.dataset.temaEscolha });
      renderDefinicoes();
      return;
    }
  });

  window.addEventListener('popstate', function () {
    mostrar(telaDoHash());
  });

  // Voltar pela bfcache: a página volta com o estado de quando saiu.
  // Reaplica o tema (pode ter mudado noutra página) e redesenha o ecrã atual.
  window.addEventListener('pageshow', function (ev) {
    if (ev.persisted) {
      window.Suntier.aplicarTema();
      mostrar(telaDoHash());
    }
  });

  // Arranque
  if (!history.state || !history.state.suntier) {
    history.replaceState({ suntier: true, n: 0 }, '', '#' + telaDoHash());
  }
  mostrar(telaDoHash());
})();
