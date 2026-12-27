/*
 * Jogo da Máfia: ecrãs, passagem do telemóvel, noite por passos, dia, conversa e votação.
 * As regras estão em logica.js (window.LogicaMafia); aqui só se desenha e se ligam os botões.
 * Segredos: papéis, nomes de mafiosos, escolhas e resposta do detetive só existem no ecrã de quem os vê.
 * aoTapar tapa-os quando a moldura cobre o ecrã. Os nomes só ficam em sessionStorage.
 * Scripts clássicos, sem módulos. Funciona em file:// e http.
 */
(function () {
  'use strict';

  var L = globalThis.LogicaMafia;
  var CHAVE_JOGADORES = 'jogoMafia.jogadores'; // sessionStorage: nunca localStorage
  var ATRASO_BOTAO_MS = 400;    // botão principal: depois de cada mudança de ecrã, passo ou pessoa
  var ATRASO_PROPRIO_MS = 700;  // 'Ver o meu papel' e 'Esconder e passar' (atraso próprio)
  var ATRASO_MORTO_MS = 4000;   // médico ou detetive já saídos: a frase é lida na mesma e espera-se
  var ALERTA_MS = 10000;
  var TICK_MS = 250;
  var BLOQUEIO_FIM_MS = 700;
  var ECRAS_VOLTAR = ['noite', 'manha', 'conversa', 'votacao', 'dia-fim'];
  var app = document.getElementById('app');

  var S = {
    ecra: 'inicio',
    jogadores: [],
    mafiososEscolhidos: 0,
    tocouMafiosos: false,
    duracao: 3,
    erro: '',
    campo: '',
    partida: null,
    numeroMafiosos: 0,
    indice: 0,
    passo: 'mafia',
    noite: { alvo: null, salvo: null, investigado: null },
    eliminado: null,
    escolha: undefined,   // votação: undefined = ainda não escolheu; null = empate; string = nome
    tempoAcabou: false,
    bloqueioAte: 0,
    aviso: null,          // conversa: null | 'papeis' | 'voltar' (confirmação "Só o narrador pode ver")
    voltarPapeis: null,
    focar: null
  };

  // Relógio por hora de fim: enquanto corre, o tempo restante sai de Date.now().
  var relogio = { fim: 0, restante: 0, correr: false, id: null };
  var refRelogio = null;
  var refAlerta = null;
  var temporizadorBotao = null;
  var temporizadorBloqueio = null;
  var prazoBotao = 0;        // até quando (Date.now) o botão principal fica bloqueado
  var chaveDesenhada = null; // muda com o ecrã, o passo, a pessoa e a pilha: só então há novo atraso

  // Pilha de instantâneos para o "Voltar atrás". A partida é imutável: guarda-se a referência.
  var PILHA = [];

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

  function barra(principal, extras) {
    var secundarios = (extras || []).filter(Boolean);
    return el('div', { classe: 'mf-barra' }, [
      principal,
      secundarios.length ? el('div', { classe: 'mf-secundarios' }, secundarios) : null
    ]);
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

  // Ecrã sempre ligado da noite 1 até ao resultado (Suntier.manterAcordado, em app/comum.js).
  function manterEcra(ligar) {
    if (globalThis.Suntier && typeof Suntier.manterAcordado === 'function') Suntier.manterAcordado(ligar);
  }

  function papelDe(P, nome) {
    var j = P.jogadores.filter(function (x) { return x.nome === nome; })[0];
    return j ? j.papel : null;
  }

  function nomeDoPapel(P, papel) {
    var j = P.jogadores.filter(function (x) { return x.papel === papel; })[0];
    return j ? j.nome : null;
  }

  // Frase única para quem saiu (manhã e fim do dia).
  function eraDe(P, nome) {
    var papel = papelDe(P, nome);
    if (papel === 'mafioso') return 'Era da máfia.';
    if (papel === 'medico') return 'Era o médico.';
    if (papel === 'detetive') return 'Era o detetive.';
    return 'Era cidadão.';
  }

  function ultimaNoite(P) {
    for (var i = P.historico.length - 1; i >= 0; i--) {
      if (P.historico[i].tipo === 'noite') return P.historico[i];
    }
    return null;
  }

  function novaNoite() {
    return { alvo: null, salvo: null, investigado: null };
  }

  function atualizarNoite(campos) {
    return Object.assign({}, S.noite, campos);
  }

  function mafiososAtuais(n) {
    var nn = Math.max(n, L.MIN_JOGADORES);
    if (!S.tocouMafiosos) return L.mafiososSugeridos(nn);
    return Math.min(L.maxMafiosos(nn), Math.max(1, S.mafiososEscolhidos));
  }

  /* ---------- Armazenamento (só nomes, em sessionStorage) ---------- */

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

  // Devolve true se o relógio estava a correr.
  function parar() {
    if (!relogio.correr) return false;
    relogio.restante = Math.max(0, relogio.fim - Date.now());
    relogio.correr = false;
    pararTick();
    return true;
  }

  function tick() {
    var ms = tempoRestante();
    var emAlerta = relogio.correr && ms > 0 && ms <= ALERTA_MS;
    if (refRelogio && refRelogio.isConnected) {
      refRelogio.textContent = formatar(ms);
      refRelogio.classList.toggle('alerta', emAlerta);
    }
    if (refAlerta && refAlerta.isConnected) refAlerta.hidden = !emAlerta;
    if (relogio.correr && ms <= 0) fimDoTempo();
  }

  // Fim automático: som, vibração e passa à votação (com bloqueio de 700 ms nos botões).
  function fimDoTempo() {
    parar();
    relogio.restante = 0;
    S.tempoAcabou = true;
    soar('erro');
    vibrar(400);
    irVotacao(true);
  }

  /* ---------- Moldura: tapar e repor ---------- */

  function emCurso() {
    return !!S.partida && S.ecra !== 'inicio' && S.ecra !== 'resultado';
  }

  // Tapa papéis, nomes de mafiosos, seleções e resposta do detetive, e pausa o relógio.
  // Devolve a função que repõe; retoma só se o relógio estava a correr.
  function aoTapar() {
    var reposicoes = [];
    app.querySelectorAll('[data-tapar], [data-segredo]').forEach(function (n) {
      var original = n.style.visibility;
      n.style.visibility = 'hidden';
      reposicoes.push(function () {
        if (n.isConnected) n.style.visibility = original;
      });
    });
    var correu = parar();
    return function () {
      reposicoes.forEach(function (f) { f(); });
      if (correu && S.ecra === 'conversa' && !S.tempoAcabou) arrancar();
    };
  }

  /* ---------- Desenho ---------- */

  function chaveDoEcra() {
    return [S.ecra, S.passo, S.indice, S.partida ? S.partida.numero : 0, PILHA.length].join('|');
  }

  function atrasoDoBotao(b) {
    if (!b) return 0;
    var a = b.getAttribute('data-atraso');
    if (a === null) return ATRASO_BOTAO_MS;
    if (a === 'sim') return ATRASO_PROPRIO_MS;
    return Number(a) || ATRASO_BOTAO_MS;
  }

  var temporizadorEspera = null;

  function desenhar() {
    if (S.ecra !== 'conversa') parar();
    var conteudo;
    switch (S.ecra) {
      case 'inicio': conteudo = ecraInicio(); break;
      case 'passar': conteudo = ecraPassar(); break;
      case 'papel': conteudo = ecraPapel(); break;
      case 'narrador': conteudo = ecraNarrador(); break;
      case 'narrador-lista': conteudo = ecraNarradorLista(); break;
      case 'noite': conteudo = ecraNoite(); break;
      case 'manha': conteudo = ecraManha(); break;
      case 'conversa': conteudo = ecraConversa(); break;
      case 'votacao': conteudo = ecraVotacao(); break;
      case 'dia-fim': conteudo = ecraDiaFim(); break;
      case 'papeis': conteudo = ecraPapeis(); break;
      case 'resultado': conteudo = ecraResultado(); break;
      default:
        S.ecra = 'inicio';
        conteudo = ecraInicio();
    }
    app.replaceChildren(conteudo);

    // Só muda de ecrã, passo ou pessoa dá novo atraso. Selecionar um alvo não bloqueia.
    var chave = chaveDoEcra();
    var principal = app.querySelector('.mf-barra > button');
    if (chave !== chaveDesenhada) {
      chaveDesenhada = chave;
      prazoBotao = Date.now() + atrasoDoBotao(principal);
      app.classList.add('mf-espera');
      clearTimeout(temporizadorEspera);
      temporizadorEspera = setTimeout(function () { app.classList.remove('mf-espera'); }, 400);
    }

    if (temporizadorBotao) {
      clearTimeout(temporizadorBotao);
      temporizadorBotao = null;
    }
    var falta = prazoBotao - Date.now();
    if (principal && falta > 0) {
      // Volta ao estado que o ecrã lhe deu (pode estar desativado porque falta a escolha).
      var semEscolha = principal.disabled;
      principal.disabled = true;
      temporizadorBotao = setTimeout(function () {
        temporizadorBotao = null;
        principal.disabled = semEscolha || S.bloqueioAte > Date.now();
      }, falta);
    }

    // Depois do fim automático do tempo, todos os botões ficam bloqueados um instante.
    if (S.bloqueioAte > Date.now()) {
      app.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      if (temporizadorBloqueio) clearTimeout(temporizadorBloqueio);
      temporizadorBloqueio = setTimeout(function () {
        temporizadorBloqueio = null;
        S.bloqueioAte = 0;
        S.focar = null;
        desenhar();
      }, S.bloqueioAte - Date.now());
    }

    if (S.ecra === 'conversa') tick();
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

  function blocoLer(linhas) {
    return el('section', { classe: 'mf-ler', 'data-ler': 'sim' }, [
      el('p', { classe: 'mf-rotulo-ler' }, ['Lê em voz alta'])
    ].concat(linhas.map(function (t) { return el('p', { classe: 'mf-ler-texto' }, [t]); })));
  }

  function blocoPrivado(filhos) {
    return el('section', { classe: 'mf-privado', 'data-privado': 'sim', 'data-tapar': 'sim' }, [
      el('p', { classe: 'mf-rotulo-privado' }, ['Só para ti'])
    ].concat(filhos));
  }

  function listaAlvos(nomes, escolhido, aoEscolher) {
    return el('div', { classe: 'mf-alvos', role: 'group', 'aria-label': 'Escolhe uma pessoa', 'data-tapar': 'sim' },
      nomes.map(function (n) {
        return btn(n, function () { aoEscolher(n); }, 'mf-alvo', {
          'aria-pressed': String(escolhido === n),
          'data-alvo': n
        });
      }));
  }

  function listaPapeis(P) {
    return el('section', { classe: 'cartao mf-ronda', 'data-tapar': 'sim', 'aria-label': 'Papéis de todos' }, [
      el('ol', { classe: 'mf-nomes' }, P.jogadores.map(function (j) {
        var papel = L.PAPEIS[j.papel];
        return el('li', { classe: 'mf-linha-nome' }, [
          el('span', { classe: 'nome' }, [j.nome]),
          el('span', { classe: 'mf-papel-tag' }, [papel.icone + ' ' + papel.nome + (j.vivo ? '' : ' (saiu)')])
        ]);
      }))
    ]);
  }

  /* ---------- Início ---------- */

  function ecraInicio() {
    var n = S.jogadores.length;
    var falta = L.MIN_JOGADORES - n;
    var v = L.validarNomes(S.jogadores);
    var maxM = L.maxMafiosos(Math.max(n, L.MIN_JOGADORES));
    var m = mafiososAtuais(n);
    var resumo = falta > 0
      ? 'Precisam de mais ' + falta + (falta === 1 ? ' jogador' : ' jogadores') + ' para começar.'
      : n + ' jogadores. Até ' + L.MAX_JOGADORES + '.';

    var lista = n
      ? el('ol', { classe: 'mf-nomes', 'aria-label': 'Jogadores' }, S.jogadores.map(function (nome, i) {
          return el('li', { classe: 'mf-linha-nome' }, [
            el('span', { classe: 'nome' }, [nome]),
            btn('Remover', function () { remover(i); }, 'botao-secundario mf-pequeno', { 'aria-label': 'Remover ' + nome })
          ]);
        }))
      : el('p', { classe: 'ajuda' }, ['Ainda sem jogadores.']);

    var formulario = el('form', {
      classe: 'mf-linha',
      id: 'form-nome',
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
      el('button', { type: 'submit', classe: 'botao-secundario mf-pequeno' }, ['Adicionar'])
    ]);

    var mafiosos = el('div', { classe: 'mf-opcoes', role: 'group', 'aria-label': 'Número de mafiosos' },
      Array.from({ length: maxM }, function (_, i) {
        var k = i + 1;
        return btn(String(k), function () {
          S.mafiososEscolhidos = k;
          S.tocouMafiosos = true;
          S.focar = '[data-mafiosos="' + k + '"]';
          desenhar();
        }, 'mf-opcao', {
          'aria-pressed': String(k === m),
          'data-mafiosos': String(k),
          'aria-label': k + (k === 1 ? ' mafioso' : ' mafiosos')
        });
      }));

    var tempos = el('div', { classe: 'mf-opcoes', role: 'group', 'aria-label': 'Tempo de conversa' }, L.TEMPOS.map(function (t) {
      return btn(t + ' min', function () {
        S.duracao = t;
        S.focar = '[data-tempo="' + t + '"]';
        desenhar();
      }, 'mf-opcao', { 'aria-pressed': String(S.duracao === t), 'data-tempo': String(t) });
    }));

    return el('div', { classe: 'pagina', 'data-ecra': 'inicio' }, [
      titulo('Máfia'),
      el('p', { classe: 'ajuda' }, ['De noite, a máfia escolhe quem sai. De dia, a cidade tenta descobrir quem é da máfia.']),
      el('section', { classe: 'cartao mf-ronda' }, [
        el('h2', {}, ['Jogadores']),
        el('p', { classe: 'mf-aviso-narrador' }, ['O narrador não joga: não escrevas o nome dele.']),
        formulario,
        erroEl(),
        lista,
        el('p', { classe: 'ajuda', 'data-contagem': 'sim' }, [resumo])
      ]),
      el('section', { classe: 'cartao mf-ronda' }, [
        el('h2', {}, ['Mafiosos']),
        el('p', { classe: 'ajuda' }, ['De 1 a ' + maxM + '. A app sugere um número; podes mudá-lo.']),
        mafiosos
      ]),
      el('section', { classe: 'cartao mf-ronda' }, [
        el('h2', {}, ['Tempo de conversa']),
        tempos
      ]),
      barra(btn('Distribuir papéis', distribuir, 'botao', { id: 'distribuir', disabled: !v.ok }))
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
      S.erro = 'No máximo ' + L.MAX_JOGADORES + ' jogadores.';
      S.focar = '#nome';
      desenhar();
      return;
    }
    var v = L.validarNomes(S.jogadores.concat([n]));
    // Antes de chegar aos 6 não é erro: só se mostram os erros do próprio nome.
    var erros = v.erros.filter(function (e) { return e.indexOf('pelo menos') === -1; });
    if (erros.length) {
      S.erro = erros[0];
      S.focar = '#nome';
      desenhar();
      return;
    }
    S.jogadores = S.jogadores.concat([n]);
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

  function distribuir() {
    if (S.ecra !== 'inicio') return;
    var v = L.validarNomes(S.jogadores);
    if (!v.ok) {
      S.erro = v.erros[0];
      desenhar();
      return;
    }
    novaPartida(v.nomes, mafiososAtuais(v.nomes.length));
  }

  function novaPartida(nomes, mafiosos) {
    S.partida = L.criarPartida({ jogadores: nomes, mafiosos: mafiosos });
    S.numeroMafiosos = mafiosos;
    S.indice = 0;
    S.passo = 'mafia';
    S.noite = novaNoite();
    S.eliminado = null;
    S.escolha = undefined;
    S.tempoAcabou = false;
    S.bloqueioAte = 0;
    S.aviso = null;
    S.voltarPapeis = null;
    PILHA = [];
    parar();
    if (globalThis.Moldura) Moldura.registarPartida();
    ir('passar');
  }

  function voltarInicio() {
    parar();
    manterEcra(false);
    S.partida = null;
    S.tempoAcabou = false;
    S.bloqueioAte = 0;
    S.aviso = null;
    S.voltarPapeis = null;
    PILHA = [];
    ir('inicio');
  }

  /* ---------- Passagem do telemóvel ---------- */

  function ecraPassar() {
    var P = S.partida;
    var nome = P.jogadores[S.indice].nome;
    return el('div', { classe: 'pagina', 'data-ecra': 'passar' }, [
      titulo('Passa o telemóvel a ' + nome),
      el('section', { classe: 'cartao mf-papel' }, [
        el('p', { classe: 'rotulo' }, ['Pessoa ' + (S.indice + 1) + ' de ' + P.jogadores.length]),
        el('p', { classe: 'ajuda' }, ['Só quem tem o telemóvel na mão deve ver o ecrã.'])
      ]),
      barra(btn('Ver o meu papel', function () { ir('papel'); }, 'botao', { 'data-atraso': 'sim' }))
    ]);
  }

  // Aspeto, som, vibração e disposição iguais para todos os papéis: não denuncia ninguém.
  function ecraPapel() {
    var P = S.partida;
    var j = P.jogadores[S.indice];
    var papel = L.PAPEIS[j.papel];
    var linha = '';
    if (j.papel === 'mafioso') {
      var parceiros = L.parceiros(P, j.nome);
      linha = parceiros.length ? 'Parceiros: ' + parceiros.join(', ') : 'És o único mafioso.';
    }
    return el('div', { classe: 'pagina', 'data-ecra': 'papel' }, [
      titulo('Só para ti'),
      el('section', { classe: 'cartao mf-papel', 'data-tapar': 'sim' }, [
        el('p', { classe: 'rotulo' }, ['O teu papel']),
        el('p', { classe: 'mf-icone', 'aria-hidden': 'true' }, [papel.icone]),
        el('p', { classe: 'mf-papel-nome' }, [papel.nome]),
        el('p', { classe: 'ajuda' }, [papel.descricao]),
        el('p', { classe: 'mf-linha-papel' }, [linha])
      ]),
      barra(btn('Esconder e passar', esconderEPassar, 'botao', { 'data-atraso': 'sim' }))
    ]);
  }

  // Não há volta ao papel de outra pessoa: avança sempre.
  function esconderEPassar() {
    if (S.ecra !== 'papel') return;
    S.indice += 1;
    if (S.indice >= S.partida.jogadores.length) {
      S.indice = 0;
      ir('narrador');
    } else {
      ir('passar');
    }
  }

  /* ---------- Narrador ---------- */

  function ecraNarrador() {
    return el('div', { classe: 'pagina', 'data-ecra': 'narrador' }, [
      titulo('Dá o telemóvel ao narrador'),
      el('section', { classe: 'cartao mf-ronda' }, [
        el('p', { classe: 'ajuda' }, ['O narrador lê as frases em voz alta e vê os papéis. Os outros não olham para este ecrã.'])
      ]),
      barra(btn('Sou o narrador', souNarrador, 'botao', { 'data-atraso': 'sim' }))
    ]);
  }

  function souNarrador() {
    if (S.ecra !== 'narrador') return;
    ir('narrador-lista');
  }

  function ecraNarradorLista() {
    var P = S.partida;
    return el('div', { classe: 'pagina', 'data-ecra': 'narrador-lista' }, [
      titulo('Narrador'),
      el('p', { classe: 'aviso' }, ['Só o narrador vê este ecrã.']),
      listaPapeis(P),
      barra(btn('Começar a noite 1', comecarNoite1, 'botao'))
    ]);
  }

  function comecarNoite1() {
    if (S.ecra !== 'narrador-lista') return;
    // Sem instantâneo para trás: o "Voltar atrás" não vai para antes da noite 1.
    PILHA = [];
    S.ecra = 'noite';
    S.passo = 'mafia';
    S.noite = novaNoite();
    manterEcra(true);
    S.focar = 'h1';
    desenhar();
  }

  /* ---------- Noite ---------- */

  var ROTULO_PASSO = { mafia: 'Máfia', medico: 'Médico', detetive: 'Detetive', amanhecer: 'Amanhecer' };

  function empurrar() {
    PILHA.push({
      ecra: S.ecra,
      partida: S.partida,
      passo: S.passo,
      noite: S.noite,
      escolha: S.escolha,
      eliminado: S.eliminado
    });
  }

  function botaoVoltarAtras() {
    if (!PILHA.length || ECRAS_VOLTAR.indexOf(S.ecra) === -1) return null;
    // Na conversa, voltar atrás abre o resumo secreto da noite: pede a confirmação do narrador.
    var aoClicar = S.ecra === 'conversa' ? function () { pedirNarrador('voltar'); } : voltarAtras;
    return btn('Voltar atrás', aoClicar, 'botao-secundario', { 'data-voltar': 'sim' });
  }

  function botaoPapeis() {
    return btn('Ver papéis', verPapeis, 'botao-secundario', { 'data-papeis': 'sim' });
  }

  // Restaura o instantâneo anterior. O relógio volta parado ao tempo cheio.
  function voltarAtras() {
    if (!PILHA.length) return;
    var s = PILHA.pop();
    parar();
    S.ecra = s.ecra;
    S.partida = s.partida;
    S.passo = s.passo;
    S.noite = s.noite;
    S.escolha = s.escolha;
    S.eliminado = s.eliminado;
    S.tempoAcabou = false;
    S.bloqueioAte = 0;
    S.aviso = null;
    if (S.ecra === 'conversa') relogio.restante = S.duracao * 60000;
    S.focar = 'h1';
    desenhar();
  }

  function irPasso(de, para) {
    if (S.ecra !== 'noite' || S.passo !== de) return;
    empurrar();
    S.passo = para;
    S.focar = 'h1';
    desenhar();
  }

  function escolherAlvo(nome) {
    if (S.ecra !== 'noite' || S.passo !== 'mafia') return;
    S.noite = atualizarNoite({ alvo: nome });
    S.focar = '.mf-alvo[aria-pressed="true"]';
    desenhar();
  }

  function escolherSalvo(nome) {
    if (S.ecra !== 'noite' || S.passo !== 'medico') return;
    S.noite = atualizarNoite({ salvo: nome });
    S.focar = '.mf-alvo[aria-pressed="true"]';
    desenhar();
  }

  function escolherInvestigado(nome) {
    if (S.ecra !== 'noite' || S.passo !== 'detetive') return;
    S.noite = atualizarNoite({ investigado: nome });
    S.focar = '.mf-alvo[aria-pressed="true"]';
    desenhar();
  }

  // Só aqui se fecha a noite: a partida passa a 'dia'.
  function verNoite() {
    if (S.ecra !== 'noite' || S.passo !== 'amanhecer') return;
    var P = S.partida;
    var N = S.noite;
    empurrar();
    S.partida = L.fecharNoite(P, {
      vitima: N.alvo,
      salvo: L.papelVivo(P, 'medico') ? N.salvo : null,
      investigado: L.papelVivo(P, 'detetive') ? N.investigado : null
    });
    S.ecra = 'manha';
    S.focar = 'h1';
    desenhar();
  }

  function ecraNoite() {
    var P = S.partida;
    var N = S.noite;
    var passo = S.passo;
    var corpo = [];
    var principal;

    if (passo === 'mafia') {
      var vivosMafia = P.jogadores
        .filter(function (j) { return j.papel === 'mafioso' && j.vivo; })
        .map(function (j) { return j.nome; });
      corpo.push(blocoLer(['É de noite. Todos fecham os olhos.', 'Máfia, abre os olhos e escolhe uma pessoa.']));
      corpo.push(blocoPrivado([
        el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['Mafiosos vivos: ' + vivosMafia.join(', ')]),
        listaAlvos(L.alvos(P, 'mafia'), N.alvo, escolherAlvo)
      ]));
      principal = btn('Continuar', function () { irPasso('mafia', 'medico'); }, 'botao', { disabled: !N.alvo });
    } else if (passo === 'medico') {
      corpo.push(blocoLer(['Máfia, fecha os olhos. Médico, abre os olhos e escolhe quem queres salvar.']));
      if (L.papelVivo(P, 'medico')) {
        var infoMedico = [el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['Médico: ' + nomeDoPapel(P, 'medico')])];
        if (P.ultimoSalvo) {
          infoMedico.push(el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['Não pode ser salvo outra vez: ' + P.ultimoSalvo + '.']));
        }
        infoMedico.push(listaAlvos(L.alvos(P, 'medico'), N.salvo, escolherSalvo));
        corpo.push(blocoPrivado(infoMedico));
        principal = btn('Continuar', function () { irPasso('medico', 'detetive'); }, 'botao', { disabled: !N.salvo });
      } else {
        corpo.push(blocoPrivado([
          el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['O médico já saiu. Lê na mesma e espera uns segundos.'])
        ]));
        principal = btn('Continuar', function () { irPasso('medico', 'detetive'); }, 'botao', { 'data-atraso': String(ATRASO_MORTO_MS) });
      }
    } else if (passo === 'detetive') {
      corpo.push(blocoLer(['Médico, fecha os olhos. Detetive, abre os olhos e aponta para uma pessoa.']));
      if (L.papelVivo(P, 'detetive')) {
        // A resposta fica antes da lista, para se ver sem deslizar.
        var infoDetetive = [el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['Detetive: ' + nomeDoPapel(P, 'detetive')])];
        if (N.investigado) {
          var eMafioso = L.investigar(P, N.investigado);
          infoDetetive.push(el('p', { classe: 'mf-resposta', 'data-resposta': 'sim', 'data-tapar': 'sim' }, [
            eMafioso ? 'É da máfia: polegar para cima' : 'Não é da máfia: polegar para baixo'
          ]));
        }
        infoDetetive.push(listaAlvos(L.alvos(P, 'detetive'), N.investigado, escolherInvestigado));
        corpo.push(blocoPrivado(infoDetetive));
        principal = btn('Continuar', function () { irPasso('detetive', 'amanhecer'); }, 'botao', { disabled: !N.investigado });
      } else {
        corpo.push(blocoPrivado([
          el('p', { classe: 'mf-privado-texto', 'data-tapar': 'sim' }, ['O detetive já saiu. Lê na mesma e espera uns segundos.'])
        ]));
        principal = btn('Continuar', function () { irPasso('detetive', 'amanhecer'); }, 'botao', { 'data-atraso': String(ATRASO_MORTO_MS) });
      }
    } else {
      corpo.push(blocoLer(['Detetive, fecha os olhos.', 'É de dia. Todos abrem os olhos.']));
      principal = btn('Ver o que aconteceu', verNoite, 'botao');
    }

    return el('div', { classe: 'pagina', 'data-ecra': 'noite', 'data-passo': passo }, [
      titulo('Noite ' + P.numero + ': ' + ROTULO_PASSO[passo]),
    ].concat(corpo, [
      barra(principal, [botaoVoltarAtras(), botaoPapeis()])
    ]));
  }

  /* ---------- Manhã ---------- */

  function ecraManha() {
    var P = S.partida;
    var ult = ultimaNoite(P);
    var frase = ult && ult.morto
      ? 'Esta noite saiu ' + ult.morto + '. ' + eraDe(P, ult.morto)
      : 'Esta noite ninguém saiu.';
    var linhas = [];
    if (ult) {
      linhas.push('A máfia escolheu ' + ult.vitima + '.');
      if (ult.salvo === null) {
        linhas.push('O médico já tinha saído.');
      } else if (ult.salvo === ult.vitima) {
        linhas.push('O médico salvou ' + ult.salvo + ' do ataque.');
      } else {
        linhas.push('O médico escolheu salvar ' + ult.salvo + '.');
      }
      if (ult.investigado) {
        linhas.push('O detetive investigou ' + ult.investigado + ': ' + (L.investigar(P, ult.investigado) ? 'é da máfia.' : 'não é da máfia.'));
      } else {
        linhas.push('O detetive já tinha saído.');
      }
    }
    var principal = L.estado(P).fim
      ? btn('Ver resultado', verResultado, 'botao')
      : btn('Começar a conversa', comecarConversa, 'botao');
    return el('div', { classe: 'pagina', 'data-ecra': 'manha' }, [
      titulo('Manhã'),
      blocoLer([frase]),
      blocoPrivado(linhas.map(function (t) { return el('p', { classe: 'mf-privado-texto' }, [t]); })),
      barra(principal, [botaoVoltarAtras(), botaoPapeis()])
    ]);
  }

  function comecarConversa() {
    if (S.ecra !== 'manha') return;
    empurrar();
    parar();
    S.ecra = 'conversa';
    S.tempoAcabou = false;
    S.aviso = null;
    relogio.restante = S.duracao * 60000;
    S.focar = 'h1';
    arrancar();
    desenhar();
  }

  /* ---------- Conversa ---------- */

  function alternarPausa() {
    if (S.ecra !== 'conversa' || S.tempoAcabou) return;
    if (relogio.correr) parar();
    else arrancar();
    S.focar = '#pausar';
    desenhar();
  }

  // Pede a confirmação "Só o narrador pode ver". Mostrar o pedido não mexe no relógio.
  function pedirNarrador(tipo) {
    if (S.ecra !== 'conversa') return;
    S.aviso = tipo;
    S.focar = 'h1';
    desenhar();
  }

  function confirmarNarrador() {
    var tipo = S.aviso;
    S.aviso = null;
    if (tipo === 'papeis') verPapeis();
    else if (tipo === 'voltar') voltarAtras();
    else desenhar();
  }

  function ecraConversa() {
    var P = S.partida;
    var vivos = L.vivos(P);
    refRelogio = el('p', { classe: 'mf-relogio', 'data-relogio': 'sim' }, [formatar(tempoRestante())]);
    refAlerta = el('p', { classe: 'mf-alerta', role: 'status', hidden: true }, ['Últimos 10 segundos']);
    var estadoTexto = relogio.correr ? 'A correr' : 'Em pausa';

    var aviso = S.aviso
      ? el('section', { classe: 'cartao mf-aviso-papeis', 'data-aviso': S.aviso }, [
          el('p', { classe: 'aviso' }, ['Só o narrador pode ver. Passa o telemóvel ao narrador antes de continuar.']),
          btn('Sou o narrador', confirmarNarrador, 'botao-secundario'),
          btn('Cancelar', function () { S.aviso = null; S.focar = 'h1'; desenhar(); }, 'botao-secundario')
        ])
      : null;

    return el('div', { classe: 'pagina', 'data-ecra': 'conversa' }, [
      titulo('Conversa'),
      el('section', { classe: 'cartao mf-ronda' }, [
        refRelogio,
        el('p', { classe: 'ajuda mf-estado' }, [estadoTexto]),
        refAlerta,
        el('p', { classe: 'rotulo' }, ['Vivos: ' + vivos.length]),
        el('ol', { classe: 'mf-nomes', 'aria-label': 'Quem está vivo' }, vivos.map(function (n) {
          return el('li', { classe: 'mf-linha-nome' }, [el('span', { classe: 'nome' }, [n])]);
        }))
      ]),
      aviso,
      barra(btn('Votar já', function () { irVotacao(false); }, 'botao'), [
        btn(relogio.correr ? 'Pausar' : 'Continuar', alternarPausa, 'botao-secundario', { id: 'pausar' }),
        botaoVoltarAtras(),
        btn('Ver papéis', function () { pedirNarrador('papeis'); }, 'botao-secundario', { 'data-papeis': 'sim' })
      ])
    ]);
  }

  // Passa à votação: pelo botão ("Votar já") ou sozinho, quando o tempo acaba.
  function irVotacao(automatico) {
    if (S.ecra !== 'conversa') return;
    empurrar();
    parar();
    S.ecra = 'votacao';
    S.escolha = undefined;
    S.aviso = null;
    S.bloqueioAte = automatico ? Date.now() + BLOQUEIO_FIM_MS : 0;
    S.focar = 'h1';
    desenhar();
  }

  /* ---------- Votação ---------- */

  function escolherVoto(nome) {
    if (S.ecra !== 'votacao') return;
    S.escolha = nome;
    S.focar = '#confirmar-voto';
    desenhar();
  }

  function confirmarVotacao() {
    if (S.ecra !== 'votacao' || S.escolha === undefined) return;
    var escolhido = S.escolha;
    empurrar();
    S.partida = L.fecharDia(S.partida, escolhido);
    S.eliminado = escolhido;
    S.ecra = 'dia-fim';
    S.focar = 'h1';
    desenhar();
  }

  function ecraVotacao() {
    var P = S.partida;
    var escolha = S.escolha;
    var opcoes = L.alvos(P, 'votacao').map(function (n) {
      return btn(n, function () { escolherVoto(n); }, 'mf-alvo', {
        'aria-pressed': String(escolha === n),
        'data-alvo': n
      });
    });
    opcoes.push(btn('Ninguém sai (empate)', function () { escolherVoto(null); }, 'mf-alvo mf-empate', {
      'aria-pressed': String(escolha === null),
      'data-empate': 'sim'
    }));
    return el('div', { classe: 'pagina', 'data-ecra': 'votacao' }, [
      titulo('Votação'),
      blocoLer(['Vamos votar. Levantem a mão contra quem acham que é da máfia.']),
      el('section', { classe: 'cartao mf-ronda', 'aria-label': 'Escolhas' }, [
        el('div', { classe: 'mf-alvos', role: 'group', 'aria-label': 'Pessoas vivas', 'data-tapar': 'sim' }, opcoes)
      ]),
      barra(btn('Confirmar', confirmarVotacao, 'botao', { id: 'confirmar-voto', disabled: escolha === undefined }), [
        botaoVoltarAtras(),
        botaoPapeis()
      ])
    ]);
  }

  /* ---------- Fim do dia ---------- */

  function ecraDiaFim() {
    var P = S.partida;
    var texto = S.eliminado
      ? 'Saiu ' + S.eliminado + '. ' + eraDe(P, S.eliminado)
      : 'Ninguém saiu.';
    var principal = L.estado(P).fim
      ? btn('Ver resultado', verResultado, 'botao')
      : btn('Começar a noite ' + P.numero, comecarNoite, 'botao');
    return el('div', { classe: 'pagina', 'data-ecra': 'dia-fim' }, [
      titulo('Fim do dia'),
      blocoLer([texto]),
      barra(principal, [botaoVoltarAtras(), botaoPapeis()])
    ]);
  }

  function comecarNoite() {
    if (S.ecra !== 'dia-fim') return;
    empurrar();
    S.ecra = 'noite';
    S.passo = 'mafia';
    S.noite = novaNoite();
    S.focar = 'h1';
    desenhar();
  }

  function verResultado() {
    if (S.ecra !== 'manha' && S.ecra !== 'dia-fim') return;
    if (!L.estado(S.partida).fim) return;
    parar();
    manterEcra(false);
    S.ecra = 'resultado';
    S.focar = 'h1';
    soar('certo');
    desenhar();
  }

  /* ---------- Papéis (só narrador) ---------- */

  // Abrir os papéis pausa o relógio; voltar retoma-o se corria.
  function verPapeis() {
    if (!S.partida) return;
    var corria = S.ecra === 'conversa' ? parar() : false;
    S.voltarPapeis = { ecra: S.ecra, corria: corria };
    S.aviso = null;
    S.ecra = 'papeis';
    S.focar = 'h1';
    desenhar();
  }

  function voltarDosPapeis() {
    var v = S.voltarPapeis;
    if (!v || S.ecra !== 'papeis') return;
    S.voltarPapeis = null;
    S.ecra = v.ecra;
    S.focar = 'h1';
    if (v.ecra === 'conversa' && v.corria && !S.tempoAcabou) arrancar();
    desenhar();
  }

  function ecraPapeis() {
    return el('div', { classe: 'pagina', 'data-ecra': 'papeis' }, [
      titulo('Papéis'),
      el('p', { classe: 'aviso' }, ['Só o narrador vê este ecrã.']),
      listaPapeis(S.partida),
      barra(btn('Voltar', voltarDosPapeis, 'botao'))
    ]);
  }

  /* ---------- Resultado ---------- */

  function ecraResultado() {
    var P = S.partida;
    var vencedor = L.estado(P).vencedor;
    var historia = P.historico.map(function (h) {
      if (h.tipo === 'noite') {
        return 'Noite ' + h.numero + ': ' + (h.morto
          ? 'saiu ' + h.morto + ' (' + eraDe(P, h.morto).replace('Era', 'era').replace('.', '') + ').'
          : 'ninguém saiu.');
      }
      return 'Dia ' + h.numero + ': ' + (h.eliminado
        ? 'saiu ' + h.eliminado + ' (' + eraDe(P, h.eliminado).replace('Era', 'era').replace('.', '') + ').'
        : 'ninguém saiu.');
    });
    return el('div', { classe: 'pagina', 'data-ecra': 'resultado' }, [
      titulo('Resultado'),
      el('p', { classe: 'mf-vencedor', 'data-vencedor': vencedor }, [
        vencedor === 'cidade' ? 'Ganha a cidade' : 'Ganha a máfia'
      ]),
      listaPapeis(P),
      el('section', { classe: 'cartao mf-ronda' }, [
        el('h2', {}, ['Como correu']),
        el('ol', { classe: 'mf-historia' }, historia.map(function (t) { return el('li', {}, [t]); }))
      ]),
      barra(btn('Jogar outra vez', jogarOutraVez, 'botao'), [
        btn('Mudar jogadores', voltarInicio, 'botao-secundario')
      ])
    ]);
  }

  function jogarOutraVez() {
    if (S.ecra !== 'resultado' || !S.partida) return;
    var nomes = S.partida.jogadores.map(function (j) { return j.nome; });
    novaPartida(nomes, S.numeroMafiosos);
  }

  /* ---------- Ligação à Moldura e arranque ---------- */

  // Documento escondido: pausa a conversa (não retoma sozinha).
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && S.ecra === 'conversa' && relogio.correr) {
      parar();
      desenhar();
    }
  });

  window.addEventListener('pageshow', function (ev) {
    if (!ev.persisted) return;
    parar();
    manterEcra(false);
    S.partida = null;
    S.tempoAcabou = false;
    S.bloqueioAte = 0;
    S.aviso = null;
    S.voltarPapeis = null;
    S.erro = '';
    S.focar = null;
    PILHA = [];
    S.ecra = 'inicio';
    desenhar();
  });

  // Ao sair da página, larga o ecrã.
  window.addEventListener('pagehide', function () { manterEcra(false); });

  S.jogadores = lerSessao();
  desenhar();

  Moldura.iniciar({
    id: 'mafia',
    nome: 'Máfia',
    cor: '#ff3b5c',
    passos: globalThis.PASSOS_MAFIA || [],
    emCurso: emCurso,
    aoTapar: aoTapar
  });
})();
