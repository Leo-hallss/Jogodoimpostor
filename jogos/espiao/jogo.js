/*
 * Jogo do Espião: ecrãs, relógio da ronda, palpite e votação.
 * As regras estão em logica.js (window.LogicaEspiao); aqui só se desenha e se ligam os botões.
 * Segredos: o papel e o local só existem no DOM no ecrã de quem os vê. A lista de 20 não assinala o verdadeiro.
 * Scripts clássicos, sem módulos. Funciona em file:// e http.
 */
(function () {
  'use strict';

  var L = globalThis.LogicaEspiao;
  var CHAVE_JOGADORES = 'jogoEspiao.jogadores'; // sessionStorage: nunca localStorage
  var CHAVE_USADOS = 'jogoEspiao.usados';       // localStorage: gravado só no fim de cada partida
  var ATRASO_BOTAO_MS = 700;
  var ALERTA_MS = 10000;
  var TICK_MS = 250;
  var app = document.getElementById('app');

  var S = {
    ecra: 'inicio',
    jogadores: [],
    duracao: 5,
    usados: [],
    erro: '',
    campo: '',
    partida: null,
    indice: 0,
    votacao: null,
    resultado: null,
    escolhido: null,
    correuAntesPalpite: false,
    correuAntesVotacao: false,
    tempoAcabou: false,
    focar: null
  };

  // Relógio por hora de fim: enquanto corre, o tempo restante sai de Date.now(), não de contagem de ticks.
  var relogio = { fim: 0, restante: 0, correr: false, id: null };
  var refRelogio = null;
  var refAlerta = null;
  var temporizadorBotao = null;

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
    var attrs = { type: 'button', onclick: fn };
    if (classe) attrs.classe = classe;
    if (extra) Object.keys(extra).forEach(function (k) { attrs[k] = extra[k]; });
    return el('button', attrs, [texto]);
  }

  function titulo(texto) {
    return el('h1', { tabindex: '-1' }, [texto]);
  }

  function erroEl() {
    return S.erro ? el('p', { classe: 'erro', role: 'alert' }, [S.erro]) : null;
  }

  function soar(nome) {
    try { if (globalThis.Suntier) Suntier.som(nome); } catch (e) { /* som opcional */ }
  }

  function vibrar(ms) {
    try { if (globalThis.Suntier) Suntier.vibrar(ms); } catch (e) { /* vibração opcional */ }
  }

  function formatar(ms) {
    var s = Math.ceil(ms / 1000);
    var m = Math.floor(s / 60);
    var r = s % 60;
    return m + ':' + (r < 10 ? '0' : '') + r;
  }

  function semVotos() {
    return Object.create(null);
  }

  /* ---------- Armazenamento ---------- */

  function lerSessao() {
    try {
      var v = JSON.parse(sessionStorage.getItem(CHAVE_JOGADORES) || 'null');
      return Array.isArray(v)
        ? v.filter(function (x) { return typeof x === 'string'; }).slice(0, L.MAX_JOGADORES)
        : [];
    } catch (e) {
      return [];
    }
  }

  function gravarSessao() {
    try { sessionStorage.setItem(CHAVE_JOGADORES, JSON.stringify(S.jogadores)); } catch (e) { /* continua em memória */ }
  }

  function lerUsados() {
    try {
      var v = JSON.parse(localStorage.getItem(CHAVE_USADOS) || 'null');
      return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) {
      return [];
    }
  }

  function gravarUsados() {
    try { localStorage.setItem(CHAVE_USADOS, JSON.stringify(S.usados)); } catch (e) { /* continua em memória */ }
  }

  /* ---------- Relógio ---------- */

  // Ecrã sempre ligado enquanto o relógio corre (Suntier.manterAcordado, em app/comum.js).
  function manterEcra(ligar) {
    if (globalThis.Suntier && typeof Suntier.manterAcordado === 'function') Suntier.manterAcordado(ligar);
  }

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
    manterEcra(true);
    pararTick();
    relogio.id = setInterval(tick, TICK_MS);
    tick();
  }

  // Devolve true se o relógio estava a correr (para saber se deve retomar).
  function parar() {
    manterEcra(false);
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
    if (refAlerta && refAlerta.isConnected) refAlerta.hidden = !emAlerta;
    if (relogio.correr && ms <= 0) fimDoTempo();
  }

  function fimDoTempo() {
    parar();
    relogio.restante = 0;
    S.tempoAcabou = true;
    S.focar = 'h1';
    soar('erro');
    vibrar(400);
    desenhar();
  }

  /* ---------- Moldura: tapar e repor ---------- */

  function emCurso() {
    return !!S.partida && S.ecra !== 'inicio' && S.ecra !== 'resultado';
  }

  // Tapa o papel e pausa o relógio. Devolve a função que repõe; se já estava em pausa, fica em pausa.
  function aoTapar() {
    var reposicoes = [];
    app.querySelectorAll('[data-segredo], [data-tapar]').forEach(function (n) {
      var original = n.textContent;
      n.textContent = '•••';
      reposicoes.push(function () {
        if (n.isConnected) n.textContent = original;
      });
    });
    var correu = parar();
    return function () {
      reposicoes.forEach(function (f) { f(); });
      if (correu && S.ecra === 'ronda' && !S.tempoAcabou) {
        arrancar();
      }
    };
  }

  /* ---------- Desenho ---------- */

  function desenhar() {
    if (S.ecra !== 'ronda') parar();
    var conteudo;
    switch (S.ecra) {
      case 'inicio': conteudo = ecraInicio(); break;
      case 'passar': conteudo = ecraPassar(); break;
      case 'papel': conteudo = ecraPapel(); break;
      case 'ronda': conteudo = ecraRonda(); break;
      case 'palpite': conteudo = ecraPalpite(); break;
      case 'votar-passe': conteudo = ecraVotarPasse(); break;
      case 'votar': conteudo = ecraVotar(); break;
      case 'resultado': conteudo = ecraResultado(); break;
      default:
        S.ecra = 'inicio';
        conteudo = ecraInicio();
    }
    app.replaceChildren(conteudo);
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
    if (S.ecra === 'ronda') tick();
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
    var v = L.validarNomes(S.jogadores);
    var resumo = falta > 0
      ? 'Precisam de mais ' + falta + (falta === 1 ? ' jogador' : ' jogadores') + ' para começar.'
      : n + ' jogadores. No máximo 12.';

    var lista = n
      ? el('ol', { classe: 'esp-nomes', 'aria-label': 'Jogadores' }, S.jogadores.map(function (nome, i) {
          return el('li', {}, [
            el('span', { classe: 'nome' }, [nome]),
            btn('Remover', function () { remover(i); }, 'botao-secundario esp-pequeno', { 'aria-label': 'Remover ' + nome })
          ]);
        }))
      : el('p', { classe: 'ajuda' }, ['Ainda sem jogadores.']);

    var formulario = el('form', {
      classe: 'esp-linha',
      id: 'form-nome',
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
      el('button', { type: 'submit', classe: 'botao-secundario esp-pequeno' }, ['Adicionar'])
    ]);

    var duracoes = L.TEMPOS.map(function (m) {
      return btn(m + ' min', function () {
        S.duracao = m;
        S.focar = '[data-duracao="' + m + '"]';
        desenhar();
      }, 'botao-secundario', { 'aria-pressed': String(S.duracao === m), 'data-duracao': String(m) });
    });

    return el('div', { classe: 'pagina', 'data-ecra': 'inicio' }, [
      titulo('Espião'),
      el('p', { classe: 'ajuda' }, ['Todos veem o mesmo local, menos o espião. Perguntem, respondam e votem.']),
      el('section', { classe: 'cartao esp-ronda' }, [
        el('h2', {}, ['Jogadores']),
        formulario,
        erroEl(),
        lista,
        el('p', { classe: 'ajuda', 'data-contagem': 'sim' }, [resumo])
      ]),
      el('section', { classe: 'cartao esp-ronda' }, [
        el('h2', {}, ['Duração']),
        el('div', { classe: 'esp-duracoes' }, duracoes)
      ]),
      btn('Começar', comecarPartida, 'botao', { id: 'comecar', disabled: !v.ok })
    ]);
  }

  function adicionar(valor) {
    var n = String(valor === undefined || valor === null ? '' : valor).replace(/\s+/g, ' ').trim();
    if (!n) {
      S.erro = 'Escreve um nome.';
      S.focar = '#nome';
      desenhar();
      return;
    }
    if (S.jogadores.length >= L.MAX_JOGADORES) {
      S.erro = 'No máximo 12 jogadores.';
      desenhar();
      return;
    }
    var v = L.validarNomes(S.jogadores.concat([n]));
    var erros = v.erros.filter(function (e) { return e.indexOf('pelo menos 3') === -1; });
    if (erros.length) {
      S.erro = erros[0];
      S.focar = '#nome';
      desenhar();
      return;
    }
    S.jogadores = v.nomes;
    S.campo = '';
    S.erro = '';
    gravarSessao();
    S.focar = '#nome';
    desenhar();
  }

  function remover(i) {
    S.jogadores.splice(i, 1);
    S.erro = '';
    gravarSessao();
    S.focar = '#nome';
    desenhar();
  }

  function comecarPartida() {
    var v = L.validarNomes(S.jogadores);
    if (!v.ok) {
      S.erro = v.erros[0];
      desenhar();
      return;
    }
    iniciarPartida(v.nomes);
  }

  function iniciarPartida(nomes) {
    var s;
    try {
      s = L.sortear({ jogadores: nomes, usados: S.usados });
    } catch (e) {
      S.erro = 'Não foi possível sortear a partida. Atualiza a página.';
      desenhar();
      return;
    }
    // Os locais usados só são gravados no fim da partida (ver concluir).
    S.usados = s.usados;
    S.partida = {
      jogadores: nomes.slice(),
      espiao: s.espiao,
      local: s.local,
      listaLocais: s.listaLocais,
      primeiro: s.primeiro
    };
    S.indice = 0;
    S.votacao = null;
    S.resultado = null;
    S.tempoAcabou = false;
    S.escolhido = null;
    S.erro = '';
    if (globalThis.Moldura) Moldura.registarPartida();
    ir('passar');
  }

  function voltarInicio() {
    parar();
    S.partida = null;
    S.votacao = null;
    S.resultado = null;
    S.tempoAcabou = false;
    S.escolhido = null;
    ir('inicio');
  }

  /* ---------- Passar e papel ---------- */

  function ecraPassar() {
    var P = S.partida;
    var nome = P.jogadores[S.indice];
    return el('div', { classe: 'pagina', 'data-ecra': 'passar' }, [
      titulo('Passe o telemóvel'),
      el('section', { classe: 'cartao esp-papel' }, [
        el('p', { classe: 'rotulo' }, ['Pessoa ' + (S.indice + 1) + ' de ' + P.jogadores.length]),
        el('p', { classe: 'esp-papel-grande' }, [nome]),
        el('p', { classe: 'ajuda' }, ['Só quem tem o telemóvel na mão deve ver o ecrã.']),
        btn('Ver o meu papel', function () { ir('papel'); }, 'botao', { disabled: true, 'data-atraso': 'sim' })
      ])
    ]);
  }

  function ecraPapel() {
    var P = S.partida;
    var nome = P.jogadores[S.indice];
    var espiao = nome === P.espiao;
    var rotulo = espiao ? 'O teu papel' : 'O local é';
    var grande = espiao ? 'És o espião' : P.local;
    var frase = espiao
      ? 'Descobre o local sem te denunciares. Podes adivinhar uma vez.'
      : 'Façam perguntas e respondam sem dizer o local.';
    return el('div', { classe: 'pagina', 'data-ecra': 'papel' }, [
      titulo('Só para ti'),
      el('section', { classe: 'cartao esp-papel' }, [
        el('p', { classe: 'rotulo', 'data-tapar': 'sim' }, [rotulo]),
        el('p', { classe: 'esp-papel-grande', 'data-segredo': 'sim' }, [grande]),
        el('p', { classe: 'ajuda esp-frase', 'data-tapar': 'sim' }, [frase]),
        btn('Já vi, esconder', avancarPapel, 'botao', { disabled: true, 'data-atraso': 'sim' })
      ])
    ]);
  }

  function avancarPapel() {
    S.indice += 1;
    if (S.indice >= S.partida.jogadores.length) {
      S.indice = 0;
      irRonda();
    } else {
      ir('passar');
    }
  }

  /* ---------- Ronda ---------- */

  function irRonda() {
    relogio.restante = S.duracao * 60000;
    relogio.correr = false;
    pararTick();
    S.tempoAcabou = false;
    S.ecra = 'ronda';
    S.erro = '';
    S.focar = 'h1';
    arrancar();
    desenhar();
  }

  function alternarPausa() {
    if (S.tempoAcabou) return;
    if (relogio.correr) parar();
    else arrancar();
    S.focar = '#pausar';
    desenhar();
  }

  function ecraRonda() {
    var P = S.partida;
    refRelogio = el('p', { classe: 'esp-relogio', 'data-relogio': 'sim' }, [formatar(tempoRestante())]);
    refAlerta = el('p', { classe: 'esp-alerta', role: 'status', hidden: true }, ['Últimos 10 segundos']);
    var locais = el('ol', { classe: 'esp-locais', 'aria-label': 'Locais possíveis' },
      P.listaLocais.map(function (l) { return el('li', {}, [l]); }));

    var estado = S.tempoAcabou
      ? 'Tempo esgotado. Passem à votação.'
      : (relogio.correr ? 'A correr' : 'Em pausa');

    var acoes = S.tempoAcabou
      ? [btn('Ir para a votação', iniciarVotacao, 'botao', { 'data-votacao': 'sim' })]
      : [
          btn(relogio.correr ? 'Pausar' : 'Continuar', alternarPausa, 'botao-secundario', { id: 'pausar' }),
          btn('Votar já', iniciarVotacao, 'botao'),
          btn('Sou o espião: adivinhar o local', irPalpite, 'botao-secundario')
        ];

    return el('div', { classe: 'pagina', 'data-ecra': 'ronda' }, [
      titulo(S.tempoAcabou ? 'O tempo acabou' : 'Ronda'),
      el('section', { classe: 'cartao esp-ronda' }, [
        refRelogio,
        el('p', { classe: 'ajuda esp-estado' }, [estado]),
        refAlerta,
        el('p', { classe: 'rotulo' }, ['Quem faz a primeira pergunta']),
        el('p', { classe: 'esp-destaque' }, [P.primeiro]),
        el('div', { classe: 'esp-acoes' }, acoes),
        el('h2', {}, ['Locais possíveis']),
        locais
      ])
    ]);
  }

  /* ---------- Palpite ---------- */

  function irPalpite() {
    S.correuAntesPalpite = parar();
    S.escolhido = null;
    ir('palpite');
  }

  function cancelarPalpite() {
    var correu = S.correuAntesPalpite;
    S.correuAntesPalpite = false;
    S.ecra = 'ronda';
    S.erro = '';
    S.focar = 'h1';
    if (correu) arrancar();
    desenhar();
  }

  function confirmarPalpite() {
    if (!S.escolhido) return;
    var r = L.apurarPalpite(S.partida, S.escolhido);
    concluir({ vencedor: r.vencedor, motivo: r.motivo, palpite: S.escolhido });
  }

  function ecraPalpite() {
    var P = S.partida;
    return el('div', { classe: 'pagina', 'data-ecra': 'palpite' }, [
      titulo('Adivinhar o local'),
      el('section', { classe: 'cartao esp-ronda' }, [
        el('p', { classe: 'aviso' }, ['Só há uma tentativa. Ao adivinhar, fica revelado quem é o espião e a partida acaba.']),
        el('h2', {}, ['Escolhe o local']),
        el('div', { classe: 'esp-opcoes', role: 'group', 'aria-label': 'Locais possíveis' },
          P.listaLocais.map(function (l) {
            return btn(l, function () {
              S.escolhido = l;
              S.focar = '.esp-opcao[aria-pressed="true"]';
              desenhar();
            }, 'esp-opcao', { 'aria-pressed': String(S.escolhido === l) });
          }))
      ]),
      btn('Confirmar palpite', confirmarPalpite, 'botao', { id: 'confirmar-palpite', disabled: !S.escolhido }),
      btn('Cancelar', cancelarPalpite, 'botao-secundario')
    ]);
  }

  /* ---------- Votação ---------- */

  function iniciarVotacao() {
    S.correuAntesVotacao = parar();
    S.votacao = {
      ronda: 1,
      candidatos: S.partida.jogadores.slice(),
      votos: semVotos(),
      votos1: null,
      votante: 0,
      escolha: null
    };
    ir('votar-passe');
  }

  function ecraVotarPasse() {
    var V = S.votacao;
    var P = S.partida;
    var nome = P.jogadores[V.votante];
    var cabeca = V.ronda === 1 ? 'Votação secreta' : 'Segunda volta (só entre os empatados)';
    return el('div', { classe: 'pagina', 'data-ecra': 'votar-passe' }, [
      titulo('Passe o telemóvel a ' + nome),
      el('section', { classe: 'cartao esp-papel' }, [
        el('p', { classe: 'rotulo' }, [cabeca]),
        el('p', { classe: 'esp-papel-grande' }, [nome]),
        el('p', { classe: 'ajuda' }, ['Pessoa ' + (V.votante + 1) + ' de ' + P.jogadores.length + '. Voto em silêncio.']),
        btn('Votar', function () { ir('votar'); }, 'botao', { disabled: true, 'data-atraso': 'sim' }),
        podeVoltarRonda() ? btn('Voltar à ronda', voltarRonda, 'botao-secundario', { 'data-voltar': 'sim' }) : null
      ])
    ]);
  }

  // Só na 1.ª volta, antes de qualquer voto e com o tempo ainda por acabar.
  function podeVoltarRonda() {
    var V = S.votacao;
    return !!V && V.ronda === 1 && V.votante === 0 && !S.tempoAcabou;
  }

  // Volta à ronda com o relógio no estado em que estava: a correr ou em pausa.
  function voltarRonda() {
    if (!podeVoltarRonda()) return;
    var correu = S.correuAntesVotacao;
    S.correuAntesVotacao = false;
    S.votacao = null;
    S.ecra = 'ronda';
    S.erro = '';
    S.focar = 'h1';
    if (correu) arrancar();
    desenhar();
  }

  function ecraVotar() {
    var V = S.votacao;
    var nome = S.partida.jogadores[V.votante];
    var opcoes = V.candidatos.filter(function (c) { return c !== nome; });
    return el('div', { classe: 'pagina', 'data-ecra': 'votar' }, [
      titulo('Quem é o espião?'),
      el('section', { classe: 'cartao esp-ronda' }, [
        el('p', { classe: 'rotulo' }, ['Voto de ' + nome]),
        el('p', { classe: 'ajuda' }, ['Escolhe uma pessoa. Não podes votar em ti.']),
        el('div', { classe: 'esp-opcoes', role: 'group', 'aria-label': 'Suspeitos' }, opcoes.map(function (c) {
          return btn(c, function () {
            V.escolha = c;
            S.focar = '#confirmar-voto';
            desenhar();
          }, 'esp-opcao', { 'aria-pressed': String(V.escolha === c) });
        }))
      ]),
      btn('Confirmar voto', confirmarVoto, 'botao', { id: 'confirmar-voto', disabled: !V.escolha })
    ]);
  }

  function confirmarVoto() {
    var V = S.votacao;
    if (!V.escolha) return;
    var nome = S.partida.jogadores[V.votante];
    V.votos[nome] = V.escolha;
    V.escolha = null;
    V.votante += 1;
    if (V.votante >= S.partida.jogadores.length) {
      fecharVotacao();
      return;
    }
    ir('votar-passe');
  }

  function fecharVotacao() {
    var V = S.votacao;
    var jog = S.partida.jogadores;
    var r = V.ronda === 1
      ? L.apurarVotos({ partida: S.partida, jogadores: jog, votos: V.votos })
      : L.apurarVotos({ partida: S.partida, jogadores: jog, votos: V.votos1, votos2: V.votos });

    if (r.estado === 'segunda-volta') {
      V.votos1 = V.votos;
      V.ronda = 2;
      V.candidatos = r.empatados.slice();
      V.votos = semVotos();
      V.votante = 0;
      V.escolha = null;
      ir('votar-passe');
      return;
    }
    concluir({
      vencedor: r.vencedor,
      motivo: r.motivo,
      acusado: r.acusado,
      contagem: r.contagem,
      contagem2: r.contagem2 || null
    });
  }

  /* ---------- Fim e resultado ---------- */

  function concluir(resultado) {
    parar();
    S.resultado = resultado;
    S.ecra = 'resultado';
    S.erro = '';
    S.focar = 'h1';
    gravarUsados();
    soar(resultado.vencedor === 'grupo' ? 'certo' : 'toque');
    desenhar();
  }

  function textoMotivo(R) {
    switch (R.motivo) {
      case 'palpite-certo': return 'O espião adivinhou o local e ganha.';
      case 'palpite-errado': return 'O espião tentou adivinhar o local e errou. Ganha o grupo.';
      case 'apanhado': return 'O grupo acusou o espião.';
      case 'inocente': return 'O grupo acusou alguém inocente. Ganha o espião.';
      case 'empate': return 'Empate outra vez. O espião escapa.';
      default: return '';
    }
  }

  function listaVotos(c, rotulo) {
    var nomes = Object.keys(c).sort(function (a, b) {
      return (c[b] - c[a]) || a.localeCompare(b, 'pt-PT');
    });
    return el('div', { classe: 'esp-votos' }, [
      el('p', { classe: 'rotulo' }, [rotulo]),
      el('ul', {}, nomes.map(function (n) {
        return el('li', {}, [
          el('span', { classe: 'nome' }, [n]),
          el('span', { classe: 'contagem' }, [c[n] + (c[n] === 1 ? ' voto' : ' votos')])
        ]);
      }))
    ]);
  }

  function ecraResultado() {
    var R = S.resultado;
    var P = S.partida;
    var vitoria = R.vencedor === 'grupo' ? 'Ganha o grupo' : 'Ganha o espião';
    var blocos = [
      el('section', { classe: 'cartao esp-ronda' }, [
        el('p', { classe: 'rotulo' }, ['O espião era']),
        el('p', { classe: 'esp-destaque' }, [P.espiao]),
        el('p', { classe: 'rotulo' }, ['O local era']),
        el('p', { classe: 'esp-destaque' }, [P.local]),
        R.acusado ? el('p', { classe: 'ajuda' }, ['Acusado: ' + R.acusado]) : null
      ])
    ];
    if (R.contagem) {
      var votos = [listaVotos(R.contagem, R.contagem2 ? 'Primeira volta' : 'Votos')];
      if (R.contagem2) votos.push(listaVotos(R.contagem2, 'Segunda volta'));
      blocos.push(el('section', { classe: 'cartao esp-ronda' }, votos));
    }
    return el('div', { classe: 'pagina', 'data-ecra': 'resultado' }, [
      titulo('Resultado'),
      el('p', { classe: 'esp-vencedor', 'data-vencedor': R.vencedor }, [vitoria]),
      el('p', { classe: 'ajuda', 'data-motivo': R.motivo }, [textoMotivo(R)])
    ].concat(blocos, [
      el('div', { classe: 'esp-acoes' }, [
        btn('Jogar outra vez', jogarOutraVez, 'botao'),
        btn('Mudar jogadores ou tempo', voltarInicio, 'botao-secundario')
      ])
    ]));
  }

  function jogarOutraVez() {
    iniciarPartida(S.partida.jogadores.slice());
  }

  /* ---------- Ligação à Moldura e arranque ---------- */

  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return;
    parar();
    S.partida = null;
    S.votacao = null;
    S.resultado = null;
    S.tempoAcabou = false;
    S.escolhido = null;
    S.erro = '';
    S.focar = null;
    S.ecra = 'inicio';
    desenhar();
  });

  // Ao sair da página, larga o ecrã.
  window.addEventListener('pagehide', function () { manterEcra(false); });

  S.jogadores = lerSessao();
  S.usados = lerUsados();
  desenhar();

  Moldura.iniciar({
    id: 'espiao',
    nome: 'Espião',
    cor: '#22e6ff',
    passos: globalThis.PASSOS_ESPIAO || [],
    emCurso: emCurso,
    aoTapar: aoTapar
  });
})();
