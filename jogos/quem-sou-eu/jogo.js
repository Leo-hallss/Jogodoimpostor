/*
 * Jogo do Quem Sou Eu: ecrãs, sensor de inclinação, relógio da vez e pontuação.
 * As regras estão em logica.js (globalThis.LogicaQuemSou); aqui só se desenha e se ligam o sensor e os botões.
 * Os nomes ficam só no sessionStorage; as palavras usadas e os temas ligados ficam no localStorage.
 * Scripts clássicos, sem módulos. Funciona em file:// e http.
 */
(function () {
  'use strict';

  var L = globalThis.LogicaQuemSou;
  var CHAVE_JOGADORES = 'jogoQuemSou.jogadores'; // sessionStorage: nunca localStorage
  var CHAVE_USADAS = 'jogoQuemSou.usadas';       // localStorage: gravado ao fechar cada vez
  var CHAVE_TEMAS = 'jogoQuemSou.temas';         // localStorage: temas ligados
  var ATRASO_BOTAO_MS = 700;
  var BLOQUEIO_MS = 300;
  var SINAL_BOTOES_MS = 500;
  var PRAZO_SENSOR_MS = 1500;
  var VERTICAL_MS = 1000;
  var ALERTA_MS = 10000;
  var TICK_MS = 250;
  var LINHA = 1.1;
  var TAMANHOS = [];
  for (var tamanho = 240; tamanho >= 16; tamanho -= 2) TAMANHOS.push(tamanho);
  var FRASE_SEM_SENSOR = 'O sensor de movimento não está disponível: usem os botões.';
  var FRASE_IPHONE = 'Para o ligar, é preciso fechar a app e aceitar a autorização da próxima vez.';
  var app = document.getElementById('app');

  var S = {
    ecra: 'inicio',
    jogadores: [],
    temas: [],
    rondas: 1,
    partida: null,
    baralho: null,
    vez: null,
    carta: null,
    fase: '',
    sinal: null,
    contagem: 3,
    pausado: false,
    pausaFase: '',
    bloqueado: false,
    tempoAcabou: false,
    resumoBloqueado: false,
    sensorAtivo: false,
    aguardaSensor: false,
    semSensor: false,
    avisoSensor: '',
    detetor: null,
    verticalDesde: 0,
    rotacao: 0,
    geracao: 0,
    preparando: false,
    campo: '',
    erro: '',
    erroOnde: null,
    focar: null
  };

  var relogio = { fim: 0, restante: 0, correr: false, id: null };
  var refRelogio = null;
  var tm = { contagem: null, sinal: null, sensor: null, bloqueio: null };
  var temporizadorBotao = null;
  var observadorCaixa = null;
  var ultimaMedida = '';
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

  function erro(onde, texto) {
    S.erro = texto;
    S.erroOnde = onde || null;
  }

  function erroEl(onde) {
    var mostra = S.erro && S.erroOnde === (onde || null);
    return mostra ? el('p', { classe: 'erro', role: 'alert' }, [S.erro]) : null;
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

  function juntar(nomes) {
    if (nomes.length <= 1) return nomes.join('');
    return nomes.slice(0, -1).join(', ') + ' e ' + nomes[nomes.length - 1];
  }

  function numero(v) {
    return typeof v === 'number' && isFinite(v);
  }

  function temas() {
    return Array.isArray(globalThis.PALAVRAS_QUEMSOU) ? globalThis.PALAVRAS_QUEMSOU : [];
  }

  function palavrasOk() {
    return temas().length > 0;
  }

  function palavrasDosTemas() {
    return temas()
      .filter(function (t) { return S.temas.indexOf(t.id) >= 0; })
      .reduce(function (acc, t) { return acc.concat(t.palavras); }, []);
  }

  function nomeDaVez() {
    return L.vezAtual(S.partida).jogador;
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

  function lerTemas() {
    var ids = temas().map(function (t) { return t.id; });
    try {
      var v = JSON.parse(localStorage.getItem(CHAVE_TEMAS) || 'null');
      if (Array.isArray(v)) {
        var ligados = ids.filter(function (id) { return v.indexOf(id) >= 0; });
        if (ligados.length) return ligados;
      }
    } catch (e) { /* usa todos */ }
    return ids;
  }

  function gravarTemas() {
    try { localStorage.setItem(CHAVE_TEMAS, JSON.stringify(S.temas)); } catch (e) { /* continua em memória */ }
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
    if (refRelogio && refRelogio.isConnected) {
      refRelogio.textContent = formatar(ms);
      refRelogio.classList.toggle('alerta', ms > 0 && ms <= ALERTA_MS);
    }
    if (relogio.correr && ms <= 0) acabarVez('tempo');
  }

  /* ---------- Espera do resumo após o fim da vez ---------- */

  // Só o fim do tempo bloqueia o resumo; as correções não.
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

  // Tapa a palavra e pausa a vez. Devolve a função que repõe: se a vez corria, retoma.
  function aoTapar() {
    // Ainda à espera da autorização ou do sensor: cancela, senão a vez arrancava por trás da explicação.
    if (S.ecra === 'vez' && S.preparando) {
      ir('vez');
      return function () {};
    }
    if (S.ecra !== 'jogar' || S.tempoAcabou) return function () {};
    var jaPausado = S.pausado;
    pausar();
    return function () {
      if (!jaPausado) continuar();
    };
  }

  /* ---------- Desenho ---------- */

  function desenhar() {
    if (S.ecra !== 'jogar') parar();
    if (S.ecra !== 'resumo') cancelarEsperaResumo();
    var conteudo;
    switch (S.ecra) {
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
    if (S.ecra === 'jogar') {
      tick();
      ajustarPalavra();
      observarCaixa();
    }
    if (S.focar) {
      var alvo = app.querySelector(S.focar);
      S.focar = null;
      if (alvo) alvo.focus();
    }
  }

  function limparTemporizadores() {
    Object.keys(tm).forEach(function (k) {
      if (tm[k] !== null) {
        clearTimeout(tm[k]);
        tm[k] = null;
      }
    });
  }

  function ir(ecra) {
    limparTemporizadores();
    pararSensor();
    parar();
    S.geracao += 1;
    S.preparando = false;
    S.semSensor = false;
    S.avisoSensor = '';
    S.fase = '';
    S.detetor = null;
    manterAcordado(false);
    S.ecra = ecra;
    S.erro = '';
    S.erroOnde = null;
    S.focar = 'h1';
    desenhar();
  }

  /* ---------- Início ---------- */

  function ecraInicio() {
    var n = S.jogadores.length;
    var falta = L.MIN_JOGADORES - n;
    var resumo = falta > 0
      ? (falta === 1 ? 'Falta 1 jogador' : 'Faltam ' + falta + ' jogadores') + ' (mínimo ' + L.MIN_JOGADORES + ').'
      : n + ' jogadores (máximo ' + L.MAX_JOGADORES + ').';

    var lista = n
      ? el('ol', { classe: 'qs-nomes', 'aria-label': 'Jogadores' }, S.jogadores.map(function (nome, i) {
          return el('li', {}, [
            el('span', { classe: 'nome' }, [nome]),
            btn('Remover', function () { remover(i); }, 'botao-secundario', { 'aria-label': 'Remover ' + nome })
          ]);
        }))
      : el('p', { classe: 'ajuda' }, ['Ainda sem jogadores.']);

    var lista_temas = temas();

    return el('div', { classe: 'pagina', 'data-ecra': 'inicio' }, [
      titulo('Quem Sou Eu?'),
      el('p', { classe: 'ajuda' }, ['Cada pessoa tem uma palavra na testa, sem a ver. Os outros dão pistas.']),
      el('form', {
        classe: 'qs-linha',
        onsubmit: function (ev) { ev.preventDefault(); adicionar(S.campo); }
      }, [
        el('input', {
          id: 'nome',
          type: 'text',
          maxlength: String(L.MAX_NOME),
          autocomplete: 'off',
          placeholder: 'Nome',
          value: S.campo,
          'aria-label': 'Nome do jogador',
          oninput: function (ev) { S.campo = ev.target.value; }
        }),
        el('button', { type: 'submit', classe: 'botao-secundario qs-pequeno' }, ['Adicionar'])
      ]),
      erroEl('nomes'),
      lista,
      el('p', { classe: 'ajuda' }, [resumo]),
      el('h2', { classe: 'rotulo' }, ['Rondas']),
      el('div', { classe: 'qs-rondas' }, L.RONDAS.map(function (r) {
        return btn(r + (r === 1 ? ' ronda' : ' rondas'), function () {
          S.rondas = r;
          S.focar = '[data-rondas="' + r + '"]';
          desenhar();
        }, 'botao-secundario', { 'aria-pressed': String(S.rondas === r), 'data-rondas': String(r) });
      })),
      el('h2', { classe: 'rotulo' }, ['Temas']),
      el('p', { classe: 'ajuda' }, ['Só entram palavras dos temas ligados.']),
      lista_temas.length
        ? el('div', { classe: 'qs-temas' }, lista_temas.map(function (t) {
            var ligado = S.temas.indexOf(t.id) >= 0;
            return el('button', {
              type: 'button',
              classe: 'botao-secundario qs-tema',
              'aria-pressed': String(ligado),
              'data-tema': t.id,
              onclick: function () { alternarTema(t.id); }
            }, [el('span', { 'aria-hidden': 'true' }, [t.icone]), ' ' + t.nome]);
          }))
        : el('p', { classe: 'erro', role: 'alert' }, ['As palavras ainda não carregaram. Atualiza a página.']),
      erroEl('temas'),
      erroEl('comeco'),
      btn('Começar', comecarPartida, 'botao', { 'data-comecar': '' })
    ]);
  }

  function adicionar(bruto) {
    var nome = String(bruto === null || bruto === undefined ? '' : bruto).replace(/\s+/g, ' ').trim();
    S.focar = '#nome';
    if (!nome) {
      erro('nomes', 'Escreve um nome.');
      desenhar();
      return;
    }
    if (nome.length > L.MAX_NOME) {
      erro('nomes', 'O nome tem no máximo ' + L.MAX_NOME + ' caracteres.');
      desenhar();
      return;
    }
    if (S.jogadores.length >= L.MAX_JOGADORES) {
      erro('nomes', 'No máximo ' + L.MAX_JOGADORES + ' jogadores.');
      desenhar();
      return;
    }
    var repetido = S.jogadores.some(function (x) { return x.toLowerCase() === nome.toLowerCase(); });
    if (repetido) {
      erro('nomes', '"' + nome + '" já está na lista.');
      desenhar();
      return;
    }
    S.jogadores.push(nome);
    S.campo = '';
    S.erro = '';
    S.erroOnde = null;
    gravarJogadores();
    desenhar();
  }

  function remover(indice) {
    S.jogadores.splice(indice, 1);
    S.erro = '';
    S.erroOnde = null;
    gravarJogadores();
    S.focar = '#nome';
    desenhar();
  }

  function alternarTema(id) {
    var ligado = S.temas.indexOf(id) >= 0;
    var novos = temas().map(function (t) { return t.id; }).filter(function (x) {
      return x === id ? !ligado : S.temas.indexOf(x) >= 0;
    });
    S.focar = '[data-tema="' + id + '"]';
    if (!novos.length) {
      erro('temas', 'Tem de ficar pelo menos um tema ligado.');
      desenhar();
      return;
    }
    S.temas = novos;
    S.erro = '';
    S.erroOnde = null;
    gravarTemas();
    desenhar();
  }

  function novaPartida() {
    S.partida = L.criarPartida({ jogadores: S.jogadores.slice(), rondas: S.rondas });
    S.baralho = L.baralho({ palavras: palavrasDosTemas(), usadas: lerUsadas() });
    S.vez = null;
    S.carta = null;
    S.pausado = false;
    S.tempoAcabou = false;
    Moldura.registarPartida();
  }

  function comecarPartida() {
    var v = L.validarNomes(S.jogadores);
    if (!v.ok) {
      erro('comeco', v.erros[0]);
      desenhar();
      return;
    }
    if (!palavrasOk()) {
      erro('comeco', 'As palavras ainda não carregaram. Atualiza a página.');
      desenhar();
      return;
    }
    try {
      novaPartida();
    } catch (e) {
      erro('comeco', e.message);
      desenhar();
      return;
    }
    ir('vez');
  }

  /* ---------- Preparar a vez ---------- */

  function ecraVez() {
    var v = L.vezAtual(S.partida);
    return el('div', { classe: 'pagina', 'data-ecra': 'vez' }, [
      titulo('Ronda ' + v.ronda + ' de ' + S.partida.rondas),
      el('p', { classe: 'qs-nome', 'data-jogador': '' }, [v.jogador]),
      el('p', { classe: 'qs-instrucoes' }, ['Põe o telemóvel na testa, com o ecrã virado para os outros. Para baixo: acertaste. Para cima: passas.']),
      btn('Estou pronto', estouPronto, 'botao', { disabled: true, 'data-atraso': true })
    ]);
  }

  // Tocar em "Estou pronto": pede a autorização dentro do próprio gesto, antes de qualquer await.
  function estouPronto() {
    if (S.ecra !== 'vez' || S.preparando || !palavrasOk()) return;
    soar('toque'); // dentro do gesto: é o que desbloqueia o áudio no iPhone
    S.preparando = true;
    S.geracao += 1;
    var g = S.geracao;
    var DOE = globalThis.DeviceOrientationEvent;
    if (typeof DOE !== 'function') {
      semSensor('nao-disponivel');
      return;
    }
    if (typeof DOE.requestPermission === 'function') {
      var pedido;
      try {
        pedido = Promise.resolve(DOE.requestPermission());
      } catch (e) {
        pedido = Promise.reject(e);
      }
      pedido.then(function (estado) {
        if (g !== S.geracao || S.ecra !== 'vez') return;
        if (estado === 'granted') ligarSensor(g);
        else semSensor('recusado');
      }, function () {
        if (g !== S.geracao || S.ecra !== 'vez') return;
        semSensor('erro');
      });
      return;
    }
    ligarSensor(g);
  }

  function ligarSensor(g) {
    S.sensorAtivo = true;
    S.aguardaSensor = true;
    window.addEventListener('deviceorientation', aoOrientar);
    tm.sensor = setTimeout(function () {
      tm.sensor = null;
      if (g === S.geracao && S.aguardaSensor) semSensor('sem-dados');
    }, PRAZO_SENSOR_MS);
  }

  function pararSensor() {
    window.removeEventListener('deviceorientation', aoOrientar);
    S.sensorAtivo = false;
    S.aguardaSensor = false;
    if (tm.sensor !== null) {
      clearTimeout(tm.sensor);
      tm.sensor = null;
    }
  }

  function semSensor(motivo) {
    pararSensor();
    S.semSensor = true;
    S.rotacao = 0;
    var iphone = motivo === 'recusado' || motivo === 'erro';
    S.avisoSensor = FRASE_SEM_SENSOR + (iphone ? ' ' + FRASE_IPHONE : '');
    iniciarVez();
    contar(3);
  }

  function iniciarVez() {
    S.vez = L.novaVez();
    S.carta = null;
    S.sinal = null;
    S.pausado = false;
    S.bloqueado = false;
    S.tempoAcabou = false;
    S.rotacao = 0;
    S.verticalDesde = 0;
    S.detetor = L.criarDetetor();
    S.ecra = 'jogar';
    relogio.restante = L.SEGUNDOS * 1000;
    relogio.correr = false;
    manterAcordado(true);
  }

  function anguloEcra() {
    var so = globalThis.screen && screen.orientation;
    if (so && numero(so.angle)) return so.angle;
    if (numero(window.orientation)) return window.orientation;
    return 0;
  }

  /* ---------- Sensor ---------- */

  function aoOrientar(ev) {
    var beta = ev.beta;
    var gamma = ev.gamma;
    if (!numero(beta) || !numero(gamma)) return;
    var agora = Date.now();

    if (S.aguardaSensor) {
      if (S.ecra !== 'vez') return;
      S.aguardaSensor = false;
      if (tm.sensor !== null) {
        clearTimeout(tm.sensor);
        tm.sensor = null;
      }
      S.semSensor = false;
      iniciarVez();
      S.fase = 'espera';
      desenhar();
      return;
    }

    if (!S.sensorAtivo || S.pausado || S.ecra !== 'jogar' || !S.detetor) return;

    var r = S.detetor.ler(beta, gamma, agora);
    var nova = L.rotacaoTexto(beta, gamma, anguloEcra(), S.rotacao);
    if (nova !== S.rotacao) {
      S.rotacao = nova;
      var palco = app.querySelector('.qs-palco');
      if (palco) palco.setAttribute('data-rotacao', String(nova));
      ajustarPalavra();
    }

    if (S.fase === 'espera') {
      if (S.detetor.vertical()) {
        if (!S.verticalDesde) S.verticalDesde = agora;
        if (agora - S.verticalDesde >= VERTICAL_MS) {
          S.verticalDesde = 0;
          contar(3);
        }
      } else {
        S.verticalDesde = 0;
      }
    } else if (S.fase === 'palavra') {
      if (r === 'certo' || r === 'passar') responder(r);
    } else if (S.fase === 'sinal') {
      if (r === 'pronto') proximaPalavra();
    }
  }

  /* ---------- Contagem e palavras ---------- */

  function contar(n) {
    S.fase = 'contagem';
    S.contagem = n;
    soar('toque');
    desenhar();
    tm.contagem = setTimeout(function () {
      tm.contagem = null;
      if (n > 1) contar(n - 1);
      else proximaPalavra();
    }, 1000);
  }

  function proximaPalavra() {
    if (S.ecra !== 'jogar' || S.pausado) return;
    S.fase = 'palavra';
    S.carta = S.baralho.tirar();
    S.bloqueado = S.semSensor;
    if (S.detetor) S.detetor.reiniciar();
    arrancar();
    desenhar();
    if (S.semSensor) {
      clearTimeout(tm.bloqueio);
      tm.bloqueio = setTimeout(desbloquear, BLOQUEIO_MS);
    }
  }

  function desbloquear() {
    tm.bloqueio = null;
    S.bloqueado = false;
    if (S.ecra !== 'jogar' || S.fase !== 'palavra' || S.pausado) return;
    app.querySelectorAll('[data-resposta]').forEach(function (b) { b.disabled = false; });
  }

  function responder(resultado) {
    if (S.ecra !== 'jogar' || S.pausado || S.fase !== 'palavra' || !S.carta) return;
    S.vez = L.jogar(S.vez, S.carta, resultado);
    S.sinal = resultado;
    S.fase = 'sinal';
    S.carta = null;
    if (resultado === 'certo') {
      soar('certo');
      vibrar(80);
    } else {
      soar('toque');
      vibrar(40);
    }
    if (S.semSensor) {
      tm.sinal = setTimeout(function () {
        tm.sinal = null;
        proximaPalavra();
      }, SINAL_BOTOES_MS);
    }
    desenhar();
  }

  /* ---------- Pausa ---------- */

  function pausar() {
    if (S.ecra !== 'jogar' || S.pausado || S.tempoAcabou) return;
    S.pausado = true;
    S.pausaFase = S.fase;
    parar();
    manterAcordado(false);
    if (tm.contagem !== null) {
      clearTimeout(tm.contagem);
      tm.contagem = null;
    }
    if (tm.sinal !== null) {
      clearTimeout(tm.sinal);
      tm.sinal = null;
    }
    desenhar();
  }

  function continuar() {
    if (S.ecra !== 'jogar' || !S.pausado || S.tempoAcabou) return;
    S.pausado = false;
    manterAcordado(true);
    var fase = S.pausaFase;
    S.verticalDesde = 0;
    if (S.sensorAtivo && S.detetor) S.detetor.reiniciar();
    if (fase === 'espera') {
      S.fase = 'espera';
      desenhar();
    } else if (fase === 'contagem') {
      if (S.sensorAtivo) {
        S.fase = 'espera';
        desenhar();
      } else {
        contar(3);
      }
    } else if (fase === 'palavra') {
      arrancar();
      desenhar();
    } else if (fase === 'sinal') {
      if (S.sensorAtivo) {
        arrancar();
        desenhar();
      } else {
        proximaPalavra();
      }
    }
  }

  function cancelarEspera() {
    ir('vez');
  }

  function terminarVez() {
    if (S.ecra !== 'jogar') return;
    acabarVez(null);
  }

  // Fim da vez (pelo tempo ou pelo botão "Terminar vez"): para tudo e vai ao resumo.
  function acabarVez(motivo) {
    limparTemporizadores();
    pararSensor();
    parar();
    relogio.restante = 0;
    S.tempoAcabou = true;
    S.pausado = false;
    S.fase = '';
    S.detetor = null;
    manterAcordado(false);
    S.ecra = 'resumo';
    S.focar = 'h1';
    bloquearResumo();
    if (motivo === 'tempo') {
      soar('erro');
      vibrar(400);
    }
    desenhar();
  }

  /* ---------- Ecrã de jogo ---------- */

  function topoJogo(comPausa) {
    var n = S.vez.jogadas.filter(function (j) { return j.resultado === 'certo'; }).length;
    return el('div', { classe: 'qs-topo' }, [
      el('p', { classe: 'qs-relogio', 'data-relogio': '' }, [formatar(tempoRestante())]),
      el('p', { classe: 'qs-certas', 'data-certas': String(n) }, ['Certas: ' + n]),
      comPausa ? btn('Pausar', pausar, 'qs-pausa', { 'data-pausa': '' }) : null
    ]);
  }

  function caixaPalavra(texto) {
    return el('div', { classe: 'qs-palavra-caixa' }, [
      el('span', { classe: 'qs-palavra-texto', 'data-palavra': '' }, partesDaPalavra(texto))
    ]);
  }

  // Cada palavra vai num bloco sem quebra: um nome com hífen (Super-Homem) não se parte a meio.
  function partesDaPalavra(texto) {
    var saida = [];
    String(texto).split(' ').forEach(function (p, i) {
      if (i > 0) saida.push(' ');
      saida.push(el('span', { classe: 'qs-pal' }, [p]));
    });
    return saida;
  }

  function avisoSemSensor() {
    return S.semSensor ? el('p', { classe: 'qs-aviso', 'data-aviso-sensor': '' }, [S.avisoSensor]) : null;
  }

  function vistaEspera() {
    return [
      el('p', { classe: 'qs-nome' }, [nomeDaVez()]),
      el('h1', { tabindex: '-1', classe: 'qs-grande' }, ['Põe na testa']),
      el('p', { classe: 'qs-ajuda qs-aviso' }, ['Segura-o direito durante 1 segundo para começar.']),
      el('div', { classe: 'qs-fundo-acoes' }, [
        btn('Cancelar', cancelarEspera, 'botao-secundario qs-pequeno', { 'data-cancelar': '' })
      ])
    ];
  }

  function vistaContagem() {
    return [
      el('p', { classe: 'qs-nome' }, [nomeDaVez()]),
      el('p', { classe: 'qs-contagem', 'data-contagem': String(S.contagem), 'aria-live': 'assertive' }, [String(S.contagem)]),
      avisoSemSensor()
    ];
  }

  function vistaPalavra() {
    return [
      topoJogo(true),
      caixaPalavra(S.carta || ''),
      S.semSensor
        ? el('div', { classe: 'qs-respostas' }, [
            btn('Acertou', function () { responder('certo'); }, 'botao qs-acertou', { disabled: S.bloqueado, 'data-resposta': 'certo' }),
            btn('Passar', function () { responder('passar'); }, 'botao-secundario qs-passar', { disabled: S.bloqueado, 'data-resposta': 'passar' })
          ])
        : null,
      avisoSemSensor()
    ];
  }

  function vistaSinal() {
    var certo = S.sinal === 'certo';
    return [
      topoJogo(true),
      el('h1', { tabindex: '-1', classe: 'qs-sinal-texto', 'aria-live': 'assertive' }, [certo ? '✓ Acertou' : '↷ Passou']),
      S.semSensor ? null : el('p', { classe: 'qs-sinal-ajuda' }, ['Volta a pôr direito'])
    ];
  }

  function vistaPausa() {
    return [
      topoJogo(false),
      el('p', { classe: 'qs-pausa-titulo' }, ['Em pausa']),
      S.fase === 'palavra' ? caixaPalavra('•••') : null,
      el('div', { classe: 'qs-acoes' }, [
        btn('Continuar', continuar, 'botao', { 'data-continuar': '' }),
        btn('Terminar vez', terminarVez, 'botao-secundario', { 'data-terminar': '' })
      ])
    ];
  }

  function ecraJogar() {
    var conteudo;
    if (S.pausado) conteudo = vistaPausa();
    else if (S.fase === 'espera') conteudo = vistaEspera();
    else if (S.fase === 'contagem') conteudo = vistaContagem();
    else if (S.fase === 'palavra') conteudo = vistaPalavra();
    else if (S.fase === 'sinal') conteudo = vistaSinal();
    else conteudo = [];

    var sinal = !S.pausado && S.fase === 'sinal' ? S.sinal : null;
    var classe = 'qs-palco';
    if (sinal) classe += sinal === 'certo' ? ' qs-palco-certo' : ' qs-palco-passar';

    return el('div', {
      classe: classe,
      'data-ecra': 'jogar',
      'data-fase': S.fase,
      'data-pausado': S.pausado ? '' : null,
      'data-rotacao': String(S.rotacao),
      'data-sinal': sinal
    }, [el('div', { classe: 'qs-conteudo' }, conteudo)]);
  }

  // Reajusta a palavra quando a caixa muda de tamanho. Só age se o tamanho mudou: não há ciclos.
  function observarCaixa() {
    var caixa = app.querySelector('.qs-palavra-caixa');
    if (!caixa || typeof ResizeObserver !== 'function') {
      if (observadorCaixa) observadorCaixa.disconnect();
      return;
    }
    if (!observadorCaixa) {
      observadorCaixa = new ResizeObserver(function () {
        var c = app.querySelector('.qs-palavra-caixa');
        if (!c || S.ecra !== 'jogar') return;
        var medida = c.clientWidth + 'x' + c.clientHeight;
        if (medida === ultimaMedida) return;
        ultimaMedida = medida;
        ajustarPalavra();
      });
    }
    observadorCaixa.disconnect();
    observadorCaixa.observe(caixa);
  }

  // Mede o espaço real da palavra e usa o maior tamanho que cabe (máx. 3 linhas).
  function ajustarPalavra() {
    var caixa = app.querySelector('.qs-palavra-caixa');
    var texto = app.querySelector('[data-palavra]');
    if (!caixa || !texto) return;
    var alturaMax = caixa.clientHeight - 16; // sem o espaço interior da caixa
    for (var i = 0; i < TAMANHOS.length; i++) {
      var t = TAMANHOS[i];
      texto.style.fontSize = t + 'px';
      var linhas = Math.round(texto.offsetHeight / (t * LINHA));
      var cabe = texto.scrollWidth <= texto.clientWidth + 1 &&
        texto.offsetHeight + t * 0.2 <= alturaMax && // folga para as pernas de g, p, q
        linhas <= 3;
      if (cabe) return;
    }
  }

  /* ---------- Resumo da vez ---------- */

  function ecraResumo() {
    var v = L.vezAtual(S.partida);
    var espera = S.resumoBloqueado;
    var linhas = S.vez.jogadas.map(function (j, i) {
      return el('li', { classe: 'qs-linha-resumo' }, [
        el('p', { classe: 'qs-linha-palavra' }, [j.p]),
        el('div', { classe: 'qs-escolhas', role: 'group', 'aria-label': 'Resultado de ' + j.p }, [
          btn('Acertou', function () { mudarResultado(i, 'certo'); }, 'botao-secundario qs-escolha', {
            'aria-pressed': String(j.resultado === 'certo'),
            disabled: espera,
            'data-atraso-resumo': true
          }),
          btn('Passou', function () { mudarResultado(i, 'passar'); }, 'botao-secundario qs-escolha', {
            'aria-pressed': String(j.resultado === 'passar'),
            disabled: espera,
            'data-atraso-resumo': true
          })
        ])
      ]);
    });
    return el('div', { classe: 'pagina', 'data-ecra': 'resumo' }, [
      titulo('Resumo da vez'),
      el('p', { classe: 'qs-nome' }, [v.jogador]),
      erroEl(),
      el('ul', { classe: 'qs-lista-resumo', 'aria-label': 'Palavras desta vez' },
        linhas.length ? linhas : [el('li', { classe: 'ajuda' }, ['Nenhuma palavra respondida.'])]),
      S.carta
        ? el('p', { classe: 'qs-meio', 'data-meio': '' }, [
            'A palavra "' + S.carta + '" ficou a meio quando a vez acabou. Não conta, mas já foi vista e fica como usada.'
          ])
        : null,
      el('p', { classe: 'qs-total', 'data-total': '' }, ['Total desta vez: ' + textoSinal(L.pontosDaVez(S.vez))]),
      btn('Confirmar e continuar', confirmarVez, 'botao', { disabled: espera, 'data-atraso-resumo': true })
    ]);
  }

  function mudarResultado(indice, resultado) {
    if (S.resumoBloqueado) return;
    S.vez = L.corrigir(S.vez, indice, resultado);
    S.focar = null;
    desenhar();
  }

  function confirmarVez() {
    if (S.resumoBloqueado) return;
    S.partida = L.fecharVez(S.partida, S.vez);
    gravarUsadas(S.baralho.usadas());
    S.vez = null;
    S.carta = null;
    S.tempoAcabou = false;
    S.pausado = false;
    ir(L.estado(S.partida).fim ? 'resultado' : 'vez');
  }

  /* ---------- Resultado ---------- */

  function ecraResultado() {
    var e = L.estado(S.partida);
    var nomes = e.vencedores;
    var frase = nomes.length === 1 ? 'Ganha ' + nomes[0] : 'Empate entre ' + juntar(nomes);
    var linhas = L.classificacao(S.partida).map(function (l) {
      return el('tr', {}, [
        el('td', {}, [String(l.lugar)]),
        el('td', {}, [l.nome]),
        el('td', {}, [String(l.pontos)])
      ]);
    });
    return el('div', { classe: 'pagina', 'data-ecra': 'resultado' }, [
      titulo('Resultado'),
      el('p', { classe: 'qs-vencedor', 'data-vencedor': nomes.join(', ') }, [frase]),
      el('table', { classe: 'qs-tabela' }, [
        el('caption', { classe: 'ajuda' }, ['Pontos']),
        el('thead', {}, [el('tr', {}, [
          el('th', { scope: 'col' }, ['Lugar']),
          el('th', { scope: 'col' }, ['Nome']),
          el('th', { scope: 'col' }, ['Pontos'])
        ])]),
        el('tbody', {}, linhas)
      ]),
      erroEl(),
      btn('Jogar outra vez', jogarOutraVez, 'botao'),
      btn('Mudar jogadores ou temas', mudarConfiguracao, 'botao-secundario')
    ]);
  }

  function jogarOutraVez() {
    try {
      novaPartida();
    } catch (e) {
      erro(null, e.message);
      desenhar();
      return;
    }
    ir('vez');
  }

  function mudarConfiguracao() {
    S.partida = null;
    S.baralho = null;
    S.vez = null;
    S.carta = null;
    ir('inicio');
  }

  /* ---------- Ciclo de vida ---------- */

  function voltarAoInicio() {
    limparTemporizadores();
    pararSensor();
    parar();
    manterAcordado(false);
    S.partida = null;
    S.baralho = null;
    S.vez = null;
    S.carta = null;
    S.fase = '';
    S.detetor = null;
    S.pausado = false;
    S.tempoAcabou = false;
    S.semSensor = false;
    S.preparando = false;
    S.erro = '';
    S.erroOnde = null;
    S.jogadores = lerJogadores();
    S.temas = lerTemas();
    S.ecra = 'inicio';
    desenhar();
  }

  function iniciar() {
    S.jogadores = lerJogadores();
    S.temas = lerTemas();
    desenhar();
    Moldura.iniciar({
      id: 'quem-sou-eu',
      nome: 'Quem Sou Eu?',
      cor: '#39ff88',
      passos: globalThis.PASSOS_QUEMSOU || [],
      emCurso: emCurso,
      aoTapar: aoTapar
    });
    // Voltar pela bfcache: a página volta ao início, com os nomes da sessão.
    window.addEventListener('pageshow', function (ev) {
      if (ev.persisted) voltarAoInicio();
    });
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) return;
      if (S.ecra === 'jogar' && (S.fase === 'contagem' || S.fase === 'palavra' || S.fase === 'sinal')) pausar();
    });
    window.addEventListener('resize', function () {
      if (S.ecra === 'jogar') ajustarPalavra();
    });
  }

  iniciar();
})();
