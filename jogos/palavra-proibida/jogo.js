/*
 * Jogo da Palavra Proibida: ecrãs, relógio da vez e pontuação.
 * As regras estão em logica.js (globalThis.LogicaProibida); aqui só se desenha e se ligam os botões.
 * Os nomes ficam só no sessionStorage; as palavras usadas ficam no localStorage, gravadas ao fechar cada vez.
 * Scripts clássicos, sem módulos. Funciona em file:// e http.
 */
(function () {
  'use strict';

  var L = globalThis.LogicaProibida;
  var CHAVE_JOGADORES = 'jogoProibida.jogadores'; // sessionStorage: nunca localStorage
  var CHAVE_USADAS = 'jogoProibida.usadas';       // localStorage: gravado ao fechar cada vez
  var ATRASO_BOTAO_MS = 700;
  var BLOQUEIO_MS = 300;
  var ALERTA_MS = 10000;
  var TICK_MS = 250;
  var EQUIPAS = L.EQUIPAS;
  var app = document.getElementById('app');

  var S = {
    ecra: 'inicio',
    jogadores: [],
    rondas: 3,
    equipas: null,
    partida: null,
    baralho: null,
    ultima: null,
    carta: null,
    vez: null,
    pausado: false,
    bloqueado: false,
    tempoAcabou: false,
    resumoBloqueado: false,
    campo: '',
    erro: '',
    focar: null
  };

  // Relógio por hora de fim: enquanto corre, o tempo restante sai de Date.now(), não de contagem de ticks.
  var relogio = { fim: 0, restante: 0, correr: false, id: null };
  var refRelogio = null;
  var refAviso = null;
  var temporizadorBotao = null;
  var temporizadorResumo = null;

  /* ---------- Utilitários ---------- */

  function el(tag, attrs, filhos) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === 'texto') { n.textContent = v; return; }
        if (k.indexOf('on') === 0) { n.addEventListener(k.slice(2), v); return; }
        if (k === 'classe') { n.className = v; return; }
        if (v === true) { n.setAttribute(k, ''); return; }
        n.setAttribute(k, String(v));
      });
    }
    (filhos || []).forEach(function (f) {
      if (f === null || f === undefined || f === false) return;
      n.appendChild(typeof f === 'string' ? document.createTextNode(f) : f);
    });
    return n;
  }

  function btn(texto, fn, classe, extra) {
    var attrs = { type: 'button', onclick: fn, classe: classe || false };
    if (extra) Object.keys(extra).forEach(function (k) { attrs[k] = extra[k]; });
    return el('button', attrs, [texto]);
  }

  function titulo(texto) {
    return el('h1', { tabindex: '-1' }, [texto]);
  }

  function erroEl() {
    return S.erro ? el('p', { classe: 'erro', role: 'alert' }, [S.erro]) : null;
  }

  function classeEquipa(indice) {
    return indice === 0 ? 'pp-eq-laranja' : 'pp-eq-azul';
  }

  function textoSinal(n) {
    return (n > 0 ? '+' : '') + n;
  }

  function formatar(ms) {
    var s = Math.ceil(ms / 1000);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function soar(nome) {
    try { if (globalThis.Suntier) Suntier.som(nome); } catch (e) { /* som opcional */ }
  }

  function vibrar(ms) {
    try { if (globalThis.Suntier) Suntier.vibrar(ms); } catch (e) { /* vibração opcional */ }
  }

  function manterAcordado(valor) {
    try {
      if (globalThis.Suntier && typeof Suntier.manterAcordado === 'function') Suntier.manterAcordado(valor);
    } catch (e) { /* opcional */ }
  }

  function cartasOk() {
    return Array.isArray(globalThis.CARTAS_PROIBIDA) && globalThis.CARTAS_PROIBIDA.length > 0;
  }

  /* ---------- Armazenamento ---------- */

  function lerJogadores() {
    try {
      var v = JSON.parse(sessionStorage.getItem(CHAVE_JOGADORES) || 'null');
      return Array.isArray(v)
        ? v.filter(function (x) { return typeof x === 'string'; }).slice(0, L.MAX_JOGADORES)
        : [];
    } catch (e) {
      return [];
    }
  }

  function gravarJogadores() {
    try { sessionStorage.setItem(CHAVE_JOGADORES, JSON.stringify(S.jogadores)); } catch (e) { /* continua em memória */ }
  }

  function lerUsadas() {
    try {
      var v = JSON.parse(localStorage.getItem(CHAVE_USADAS) || 'null');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) {
      return [];
    }
  }

  function gravarUsadas(lista) {
    try { localStorage.setItem(CHAVE_USADAS, JSON.stringify(lista)); } catch (e) { /* continua em memória */ }
  }

  /* ---------- Relógio ---------- */

  function tempoRestante() {
    return relogio.correr ? Math.max(0, relogio.fim - Date.now()) : relogio.restante;
  }

  function pararTick() {
    if (relogio.id !== null) {
      clearInterval(relogio.id);
      relogio.id = null;
    }
  }

  function arrancar() {
    if (relogio.correr || relogio.restante <= 0) return;
    relogio.fim = Date.now() + relogio.restante;
    relogio.correr = true;
    pararTick();
    relogio.id = setInterval(tick, TICK_MS);
    tick();
  }

  // Devolve true se o relógio estava a correr (para saber se deve retomar).
  function parar() {
    if (!relogio.correr) return false;
    relogio.restante = Math.max(0, relogio.fim - Date.now());
    relogio.correr = false;
    pararTick();
    return true;
  }

  function tick() {
    var ms = tempoRestante();
    var emAlerta = ms > 0 && ms <= ALERTA_MS;
    if (refRelogio && refRelogio.isConnected) {
      refRelogio.textContent = formatar(ms);
      refRelogio.classList.toggle('alerta', emAlerta);
    }
    if (refAviso && refAviso.isConnected) refAviso.hidden = !emAlerta;
    if (relogio.correr && ms <= 0) fimDoTempo();
  }

  function fimDoTempo() {
    parar();
    relogio.restante = 0;
    S.tempoAcabou = true;
    S.pausado = false;
    manterAcordado(false);
    S.ecra = 'resumo';
    S.focar = 'h1';
    bloquearResumo();
    soar('erro');
    vibrar(400);
    desenhar();
  }

  /* ---------- Espera do resumo após o fim do tempo ---------- */

  // Só o fim do tempo bloqueia o resumo; as correções não. O temporizador não se perde se o ecrã for redesenhado.
  function bloquearResumo() {
    cancelarEsperaResumo();
    S.resumoBloqueado = true;
    temporizadorResumo = setTimeout(function () {
      temporizadorResumo = null;
      S.resumoBloqueado = false;
      app.querySelectorAll('[data-atraso-resumo]').forEach(function (b) { b.disabled = false; });
    }, ATRASO_BOTAO_MS);
  }

  function cancelarEsperaResumo() {
    if (temporizadorResumo !== null) {
      clearTimeout(temporizadorResumo);
      temporizadorResumo = null;
    }
    S.resumoBloqueado = false;
  }

  /* ---------- Moldura: tapar e repor ---------- */

  function emCurso() {
    return !!S.partida && S.ecra !== 'inicio' && S.ecra !== 'resultado';
  }

  // Tapa a palavra e as proibidas e pausa o relógio. Devolve a função que repõe; se já estava em pausa, fica em pausa.
  function aoTapar() {
    var reposicoes = [];
    app.querySelectorAll('[data-tapar]').forEach(function (n) {
      var original = n.textContent;
      n.textContent = '•••';
      reposicoes.push(function () {
        if (n.isConnected) n.textContent = original;
      });
    });
    var correu = parar();
    return function () {
      reposicoes.forEach(function (f) { f(); });
      if (correu && S.ecra === 'jogar' && !S.pausado && !S.tempoAcabou) arrancar();
    };
  }

  /* ---------- Desenho ---------- */

  function desenhar() {
    if (S.ecra !== 'jogar') parar();
    if (S.ecra !== 'resumo') cancelarEsperaResumo();
    var conteudo;
    switch (S.ecra) {
      case 'equipas': conteudo = S.equipas ? ecraEquipas() : ecraInicio(); break;
      case 'vez': conteudo = ecraVez(); break;
      case 'jogar': conteudo = ecraJogar(); break;
      case 'resumo': conteudo = ecraResumo(); break;
      case 'resultado': conteudo = ecraResultado(); break;
      default:
        S.ecra = 'inicio';
        conteudo = ecraInicio();
    }
    app.replaceChildren(conteudo);
    refRelogio = app.querySelector('[data-relogio]');
    refAviso = app.querySelector('[data-aviso]');
    if (temporizadorBotao) {
      clearTimeout(temporizadorBotao);
      temporizadorBotao = null;
    }
    var principal = app.querySelector('[data-atraso]');
    if (principal) {
      temporizadorBotao = setTimeout(function () {
        temporizadorBotao = null;
        principal.disabled = false;
      }, ATRASO_BOTAO_MS);
    }
    if (S.ecra === 'jogar') tick();
    if (S.focar) {
      var alvo = app.querySelector(S.focar);
      S.focar = null;
      if (alvo) alvo.focus();
    }
  }

  function ir(ecra) {
    S.ecra = ecra;
    S.erro = '';
    S.focar = 'h1';
    desenhar();
  }

  /* ---------- Início ---------- */

  function ecraInicio() {
    var n = S.jogadores.length;
    var falta = L.MIN_JOGADORES - n;
    var resumo = falta > 0
      ? 'Faltam ' + falta + (falta === 1 ? ' jogador' : ' jogadores') + ' (mínimo 4).'
      : n + ' jogadores (máximo 20).';

    var lista = n
      ? el('ol', { classe: 'pp-nomes', 'aria-label': 'Jogadores' }, S.jogadores.map(function (nome, i) {
          return el('li', {}, [
            el('span', { classe: 'nome' }, [nome]),
            btn('Remover', function () { remover(i); }, 'botao-secundario pp-pequeno', { 'aria-label': 'Remover ' + nome })
          ]);
        }))
      : el('p', { classe: 'ajuda' }, ['Ainda sem jogadores.']);

    return el('div', { classe: 'pagina', 'data-ecra': 'inicio' }, [
      titulo('Palavra Proibida'),
      el('p', { classe: 'ajuda' }, ['Uma pessoa dá pistas sem dizer as palavras proibidas. A equipa adversária vigia e toca em Erro se ouvir alguma.']),
      el('form', {
        classe: 'pp-linha',
        onsubmit: function (ev) { ev.preventDefault(); adicionar(S.campo); }
      }, [
        el('input', {
          id: 'nome',
          type: 'text',
          maxlength: '20',
          autocomplete: 'off',
          placeholder: 'Nome',
          value: S.campo,
          'aria-label': 'Nome do jogador',
          oninput: function (ev) { S.campo = ev.target.value; }
        }),
        el('button', { type: 'submit', classe: 'botao-secundario pp-pequeno' }, ['Adicionar'])
      ]),
      erroEl(),
      lista,
      el('p', { classe: 'ajuda' }, [resumo]),
      el('h2', { classe: 'rotulo' }, ['Rondas']),
      el('div', { classe: 'pp-rondas' }, L.RONDAS.map(function (r) {
        return btn(r + ' rondas', function () {
          S.rondas = r;
          S.focar = '[data-rondas="' + r + '"]';
          desenhar();
        }, 'botao-secundario', { 'aria-pressed': String(S.rondas === r), 'data-rondas': String(r) });
      })),
      btn('Sortear equipas', sortearEquipas, 'botao')
    ]);
  }

  function adicionar(bruto) {
    var nome = String(bruto === null || bruto === undefined ? '' : bruto).replace(/\s+/g, ' ').trim();
    S.focar = '#nome';
    if (!nome) {
      S.erro = 'Escreve um nome.';
      desenhar();
      return;
    }
    if (nome.length > L.MAX_NOME) {
      S.erro = 'O nome tem no máximo ' + L.MAX_NOME + ' caracteres.';
      desenhar();
      return;
    }
    if (S.jogadores.length >= L.MAX_JOGADORES) {
      S.erro = 'No máximo ' + L.MAX_JOGADORES + ' jogadores.';
      desenhar();
      return;
    }
    var repetido = S.jogadores.some(function (x) { return x.toLowerCase() === nome.toLowerCase(); });
    if (repetido) {
      S.erro = '"' + nome + '" já está na lista.';
      desenhar();
      return;
    }
    S.jogadores.push(nome);
    S.campo = '';
    S.erro = '';
    gravarJogadores();
    desenhar();
  }

  function remover(indice) {
    S.jogadores.splice(indice, 1);
    S.erro = '';
    gravarJogadores();
    S.focar = '#nome';
    desenhar();
  }

  function sortearEquipas() {
    var v = L.validarNomes(S.jogadores);
    if (!v.ok) {
      S.erro = v.erros[0];
      desenhar();
      return;
    }
    S.equipas = L.sortearEquipas(S.jogadores);
    ir('equipas');
  }

  /* ---------- Equipas ---------- */

  function ecraEquipas() {
    var v = L.validarEquipas(S.equipas);
    var colunas = S.equipas.map(function (eq, i) {
      var nome = EQUIPAS[i];
      var outra = EQUIPAS[1 - i];
      return el('section', { classe: 'pp-coluna ' + classeEquipa(i), 'aria-label': 'Equipa ' + nome }, [
        el('h2', { classe: 'pp-eq-titulo' }, ['Equipa ' + nome + ' (' + eq.length + ')']),
        el('ul', { classe: 'pp-lista-nomes' }, eq.map(function (pessoa) {
          return el('li', {}, [
            btn(pessoa, function () { mover(pessoa, i); }, 'pp-nome-btn', {
              'aria-label': 'Mover ' + pessoa + ' para a equipa ' + outra
            })
          ]);
        }))
      ]);
    });

    return el('div', { classe: 'pagina', 'data-ecra': 'equipas' }, [
      titulo('Equipas'),
      el('p', { classe: 'ajuda' }, ['Toquem num nome para o passar para a outra equipa.']),
      el('div', { classe: 'pp-colunas' }, colunas),
      erroEl(),
      v.ok ? null : el('p', { classe: 'pp-razao', role: 'status', 'data-razao': '' }, ['Não dá para começar: ' + v.erros[0]]),
      el('div', { classe: 'pp-acoes' }, [
        btn('Sortear outra vez', function () {
          S.equipas = L.sortearEquipas(S.jogadores);
          ir('equipas');
        }, 'botao-secundario'),
        btn('Começar', comecarPartida, 'botao', { disabled: !v.ok })
      ])
    ]);
  }

  function mover(pessoa, de) {
    var para = 1 - de;
    var novas = [S.equipas[0].slice(), S.equipas[1].slice()];
    novas[de] = novas[de].filter(function (x) { return x !== pessoa; });
    novas[para] = novas[para].concat([pessoa]);
    S.equipas = novas;
    S.erro = '';
    S.focar = null;
    desenhar();
  }

  function novaPartida(equipas, rondas) {
    S.partida = L.criarPartida({ equipas: equipas, rondas: rondas });
    S.baralho = L.baralho({ cartas: globalThis.CARTAS_PROIBIDA, usadas: lerUsadas() });
    S.ultima = { equipas: [equipas[0].slice(), equipas[1].slice()], rondas: rondas };
    S.vez = null;
    S.carta = null;
    S.pausado = false;
    S.bloqueado = false;
    S.tempoAcabou = false;
    Moldura.registarPartida();
  }

  function comecarPartida() {
    var v = L.validarEquipas(S.equipas);
    if (!v.ok) {
      S.erro = v.erros[0];
      desenhar();
      return;
    }
    if (!cartasOk()) {
      S.erro = 'As palavras ainda não carregaram. Atualiza a página.';
      desenhar();
      return;
    }
    try {
      novaPartida(S.equipas, S.rondas);
    } catch (e) {
      S.erro = e.message;
      desenhar();
      return;
    }
    ir('vez');
  }

  /* ---------- Preparar a vez ---------- */

  function ecraVez() {
    var v = L.vezAtual(S.partida);
    var nome = EQUIPAS[v.equipa];
    var p = S.partida.pontos;
    var rotulo = v.desempate ? 'Desempate' : 'Ronda ' + v.ronda + ' de ' + S.partida.rondas;
    return el('div', { classe: 'pagina', 'data-ecra': 'vez' }, [
      titulo(rotulo),
      el('p', { classe: 'pp-tag ' + classeEquipa(v.equipa), 'data-equipa': nome }, ['Equipa ' + nome]),
      el('p', { classe: 'pp-frase' }, ['Dá as pistas: ', el('b', {}, [v.pista])]),
      el('p', { classe: 'pp-frase' }, ['Vigia: ' + v.vigia + ', da equipa adversária, vê o ecrã e toca em Erro']),
      el('p', { classe: 'pp-placar', 'data-placar': '' }, ['Pontuação: Laranja ' + p[0] + ' · Azul ' + p[1]]),
      el('p', { classe: 'ajuda' }, ['A palavra só aparece quando começarem.']),
      btn('Começar os 60 segundos', comecarVez, 'botao', { disabled: true, 'data-atraso': true })
    ]);
  }

  function comecarVez() {
    if (S.ecra !== 'vez') return;
    S.vez = L.novaVez();
    S.carta = S.baralho.tirar();
    S.pausado = false;
    S.bloqueado = false;
    S.tempoAcabou = false;
    relogio.restante = L.SEGUNDOS * 1000;
    relogio.correr = false;
    S.ecra = 'jogar';
    manterAcordado(true);
    arrancar();
    desenhar();
  }

  /* ---------- Jogar ---------- */

  function ecraJogar() {
    var v = L.vezAtual(S.partida);
    var pausado = S.pausado;
    var pode = !pausado && !S.bloqueado;
    var restam = L.MAX_PASSAR - S.vez.passagens;
    return el('div', { classe: 'pagina pp-jogar', 'data-ecra': 'jogar' }, [
      el('div', { classe: 'pp-topo-jogo' }, [
        el('p', { classe: 'pp-relogio', 'data-relogio': '' }, [formatar(tempoRestante())]),
        btn(pausado ? 'Continuar' : 'Pausar', alternarPausa, 'botao-secundario pp-pausa', {
          'aria-pressed': String(pausado),
          'data-pausa': ''
        })
      ]),
      el('div', { classe: 'pp-linha-vez' }, [
        el('span', { classe: 'pp-tag ' + classeEquipa(v.equipa) }, ['Equipa ' + EQUIPAS[v.equipa]]),
        el('span', { 'data-pontos-vez': '' }, [textoSinal(L.pontosDaVez(S.vez)) + ' nesta vez']),
        el('span', { classe: 'pp-aviso', 'data-aviso': '', hidden: true }, ['Últimos 10 s'])
      ]),
      el('h1', { tabindex: '-1', classe: 'pp-palavra', 'data-tapar': '' }, [pausado ? '•••' : S.carta.p]),
      el('ul', { classe: 'pp-proibidas', 'aria-label': 'Palavras proibidas' }, S.carta.x.map(function (w) {
        return el('li', { 'data-tapar': '' }, [pausado ? '•••' : w]);
      })),
      el('div', { classe: 'pp-respostas' }, [
        btn('Acertou', function () { responder('certo'); }, 'botao pp-acertou', { disabled: !pode, 'data-resposta': 'certo' }),
        btn('Erro', function () { responder('erro'); }, 'botao pp-erro', { disabled: !pode, 'data-resposta': 'erro' })
      ]),
      btn('Passar (' + restam + (restam === 1 ? ' resta' : ' restam') + ')', function () { responder('passar'); },
        'botao-secundario pp-passar', { disabled: !pode || restam <= 0, 'data-resposta': 'passar' })
    ]);
  }

  function responder(resultado) {
    if (S.ecra !== 'jogar' || S.pausado || S.bloqueado || !S.carta) return;
    try {
      S.vez = L.jogar(S.vez, S.carta, resultado);
    } catch (e) {
      return;
    }
    S.bloqueado = true;
    setTimeout(desbloquear, BLOQUEIO_MS);
    if (resultado === 'certo') { soar('certo'); vibrar(40); }
    else if (resultado === 'erro') { soar('erro'); vibrar(120); }
    else soar('toque');
    S.carta = S.baralho.tirar();
    desenhar();
  }

  // Passado o bloqueio de 300 ms, os botões voltam a responder (sem refazer o ecrã).
  function desbloquear() {
    S.bloqueado = false;
    if (S.ecra !== 'jogar') return;
    app.querySelectorAll('[data-resposta]').forEach(function (b) {
      var r = b.getAttribute('data-resposta');
      b.disabled = S.pausado || (r === 'passar' && S.vez.passagens >= L.MAX_PASSAR);
    });
  }

  function alternarPausa() {
    if (S.ecra !== 'jogar' || S.tempoAcabou) return;
    if (S.pausado) {
      S.pausado = false;
      arrancar();
      manterAcordado(true);
    } else {
      S.pausado = true;
      parar();
      manterAcordado(false);
    }
    desenhar();
  }

  /* ---------- Resumo da vez ---------- */

  function ecraResumo() {
    var v = L.vezAtual(S.partida);
    var jogadas = S.vez.jogadas;
    var total = L.pontosDaVez(S.vez);
    var opcoes = [['Acertou', 'certo'], ['Erro', 'erro'], ['Passou', 'passar']];
    var espera = S.resumoBloqueado;
    var linhas = jogadas.map(function (j, i) {
      return el('li', { classe: 'pp-linha-resumo' }, [
        el('p', { classe: 'pp-linha-palavra' }, [j.p]),
        el('div', { classe: 'pp-escolhas', role: 'group', 'aria-label': 'Resultado de ' + j.p },
          opcoes.map(function (par) {
            return btn(par[0], function () { mudarResultado(i, par[1]); }, 'botao-secundario pp-escolha', {
              'aria-pressed': String(j.resultado === par[1]),
              disabled: espera,
              'data-atraso-resumo': true
            });
          }))
      ]);
    });
    var meio = S.carta
      ? el('p', { classe: 'pp-meio', 'data-meio': '' }, [
          'A carta "' + S.carta.p + '" ficou a meio quando acabou o tempo. Não conta, mas já foi vista e fica como usada.'
        ])
      : null;
    return el('div', { classe: 'pagina', 'data-ecra': 'resumo' }, [
      titulo('Resumo da vez'),
      el('p', { classe: 'pp-tag ' + classeEquipa(v.equipa) }, ['Equipa ' + EQUIPAS[v.equipa]]),
      erroEl(),
      el('ul', { classe: 'pp-lista-resumo', 'aria-label': 'Cartas desta vez' },
        linhas.length ? linhas : [el('li', { classe: 'ajuda' }, ['Nenhuma carta respondida.'])]),
      meio,
      el('p', { classe: 'pp-total', 'data-total': '' }, ['Total da vez: ' + textoSinal(total)]),
      btn('Confirmar e continuar', confirmarVez, 'botao', { disabled: espera, 'data-atraso-resumo': true })
    ]);
  }

  function mudarResultado(indice, resultado) {
    if (S.resumoBloqueado) return;
    try {
      S.vez = L.corrigir(S.vez, indice, resultado);
      S.erro = '';
    } catch (e) {
      S.erro = 'Já há ' + L.MAX_PASSAR + ' passagens nesta vez, por isso esta carta não pode passar. Muda primeiro outra para Acertou ou Erro.';
    }
    S.focar = null;
    desenhar();
  }

  function confirmarVez() {
    if (S.resumoBloqueado) return;
    try {
      S.partida = L.fecharVez(S.partida, S.vez);
    } catch (e) {
      S.erro = e.message;
      desenhar();
      return;
    }
    gravarUsadas(S.baralho.usadas());
    S.vez = null;
    S.carta = null;
    S.tempoAcabou = false;
    S.pausado = false;
    ir(L.estado(S.partida).fim ? 'resultado' : 'vez');
  }

  /* ---------- Resultado ---------- */

  function ecraResultado() {
    var p = S.partida;
    var e = L.estado(p);
    var vencedor = e.vencedor === null ? null : EQUIPAS[e.vencedor];
    var maxRonda = 0;
    p.historico.forEach(function (h) { if (h.ronda > maxRonda) maxRonda = h.ronda; });
    var linhas = [];
    for (var r = 1; r <= maxRonda; r++) {
      var pts = [0, 0];
      p.historico.forEach(function (h) { if (h.ronda === r) pts[h.equipa] += h.pontos; });
      linhas.push(el('tr', {}, [
        el('th', { scope: 'row' }, [r > p.rondas ? 'Desempate ' + (r - p.rondas) : 'Ronda ' + r]),
        el('td', {}, [textoSinal(pts[0])]),
        el('td', {}, [textoSinal(pts[1])])
      ]));
    }
    return el('div', { classe: 'pagina', 'data-ecra': 'resultado' }, [
      titulo('Resultado'),
      el('p', { classe: 'pp-vencedor', 'data-vencedor': vencedor || 'Empate' },
        [vencedor ? 'Ganha a equipa ' + vencedor : 'Empate']),
      el('p', { classe: 'pp-placar-final', 'data-placar-final': '' },
        ['Laranja ' + p.pontos[0] + ' · Azul ' + p.pontos[1]]),
      el('table', { classe: 'pp-tabela' }, [
        el('caption', { classe: 'ajuda' }, ['Pontos por ronda']),
        el('thead', {}, [el('tr', {}, [
          el('th', { scope: 'col' }, ['Ronda']),
          el('th', { scope: 'col' }, ['Laranja']),
          el('th', { scope: 'col' }, ['Azul'])
        ])]),
        el('tbody', {}, linhas)
      ]),
      erroEl(),
      btn('Jogar outra vez', jogarOutraVez, 'botao'),
      btn('Mudar equipas ou rondas', mudarConfiguracao, 'botao-secundario')
    ]);
  }

  function jogarOutraVez() {
    try {
      novaPartida(S.ultima.equipas, S.ultima.rondas);
    } catch (e) {
      S.erro = e.message;
      desenhar();
      return;
    }
    ir('vez');
  }

  function mudarConfiguracao() {
    S.rondas = S.ultima ? S.ultima.rondas : S.rondas;
    S.partida = null;
    S.baralho = null;
    S.vez = null;
    S.carta = null;
    ir('inicio');
  }

  /* ---------- Ciclo de vida ---------- */

  function emCursoOuNada() {
    return emCurso();
  }

  function iniciar() {
    S.jogadores = lerJogadores();
    desenhar();
    Moldura.iniciar({
      id: 'palavra-proibida',
      nome: 'Palavra Proibida',
      cor: '#ff9f1c',
      passos: globalThis.PASSOS_PROIBIDA || [],
      emCurso: emCursoOuNada,
      aoTapar: aoTapar
    });
    // Voltar pela bfcache: a página volta ao início, com os nomes da sessão.
    window.addEventListener('pageshow', function (ev) {
      if (!ev.persisted) return;
      parar();
      manterAcordado(false);
      S.partida = null;
      S.baralho = null;
      S.equipas = null;
      S.vez = null;
      S.carta = null;
      S.pausado = false;
      S.bloqueado = false;
      S.tempoAcabou = false;
      S.erro = '';
      S.jogadores = lerJogadores();
      S.ecra = 'inicio';
      desenhar();
    });
  }

  iniciar();
})();
