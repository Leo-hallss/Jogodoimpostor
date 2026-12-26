/* Explicação por etapas, reutilizável por todos os jogos.
 * Uso: Explicacao.abrir({ id, nome, cor, passos: [{ titulo, texto, cena }], aoFechar })
 * cena() devolve um elemento animado (CSS ou SVG). Scripts clássicos, sem módulos.
 * Fecha com Escape, Saltar, Fechar, Jogar. Prende o foco dentro da janela e devolve-o ao fechar.
 */
(function (raiz) {
  'use strict';

  var atual = null;

  function el(tag, attrs, filhos) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === false || v === null || v === undefined) return;
        if (k === 'classe') n.className = v;
        else if (k === 'texto') n.textContent = v;
        else if (k === 'onclick') n.addEventListener('click', v);
        else if (v === true) n.setAttribute(k, '');
        else n.setAttribute(k, String(v));
      });
    }
    (filhos || []).forEach(function (f) {
      if (f) n.appendChild(f);
    });
    return n;
  }

  function focaveis(caixa) {
    return Array.prototype.filter.call(
      caixa.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
      function (n) { return !n.disabled && !n.closest('[hidden]'); }
    );
  }

  // Torna inerte o resto da página enquanto a janela está aberta. Devolve o que foi tornado inerte.
  function isolarFundo(sobreposicao) {
    var tornados = [];
    Array.prototype.forEach.call(document.body.children, function (n) {
      if (n === sobreposicao || n.tagName === 'SCRIPT') return;
      if (!n.inert) {
        n.inert = true;
        tornados.push(n);
      }
    });
    return tornados;
  }

  function fechar(devolverFoco) {
    if (!atual) return;
    var a = atual;
    atual = null;
    document.removeEventListener('keydown', a.teclas, true);
    a.sobreposicao.remove();
    a.inertes.forEach(function (n) { n.inert = false; });
    if (devolverFoco && a.anterior && a.anterior.isConnected && typeof a.anterior.focus === 'function') {
      a.anterior.focus();
    }
    if (typeof a.aoFechar === 'function') a.aoFechar();
  }

  function abrir(opts) {
    var o = opts || {};
    var passos = Array.isArray(o.passos)
      ? o.passos.filter(function (p) { return p && typeof p.titulo === 'string'; })
      : [];
    if (!passos.length) return false;
    if (atual) fechar(false);

    var total = passos.length;
    var posicao = 0;
    var anterior = document.activeElement;

    var nomeJogo = el('p', { classe: 'explicacao-jogo', texto: o.nome || 'Como se joga' });
    var contador = el('p', { classe: 'explicacao-contador', 'aria-live': 'polite' });
    var botaoFechar = el('button', {
      type: 'button',
      classe: 'explicacao-fechar',
      'aria-label': 'Fechar explicação',
      texto: '×',
      onclick: function () { fechar(true); }
    });
    var cena = el('div', { classe: 'explicacao-cena' });
    var titulo = el('h2', { id: 'explicacao-titulo', classe: 'explicacao-titulo', tabindex: '-1' });
    var texto = el('p', { classe: 'explicacao-texto' });

    var pontos = el('div', { classe: 'explicacao-pontos' });
    var botoesPonto = passos.map(function (p, i) {
      var b = el('button', {
        type: 'button',
        classe: 'explicacao-ponto',
        'aria-label': 'Passo ' + (i + 1) + ': ' + p.titulo,
        onclick: function () { mostrar(i, true); }
      });
      pontos.appendChild(b);
      return b;
    });

    var botaoAnterior = el('button', {
      type: 'button',
      classe: 'explicacao-botao secundario',
      texto: 'Anterior',
      onclick: function () { if (posicao > 0) mostrar(posicao - 1, true); }
    });
    var botaoSaltar = el('button', {
      type: 'button',
      classe: 'explicacao-botao secundario',
      texto: 'Saltar',
      onclick: function () { fechar(true); }
    });
    var botaoSeguinte = el('button', {
      type: 'button',
      classe: 'explicacao-botao',
      texto: 'Seguinte',
      onclick: function () { if (posicao < total - 1) mostrar(posicao + 1, true); }
    });
    var botaoJogar = el('button', {
      type: 'button',
      classe: 'explicacao-botao',
      texto: 'Jogar',
      hidden: true,
      onclick: function () { fechar(true); }
    });

    var acoes = el('div', { classe: 'explicacao-acoes' }, [botaoAnterior, botaoSaltar, botaoSeguinte, botaoJogar]);
    var caixa = el('div', {
      classe: 'explicacao',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': 'explicacao-titulo'
    }, [
      el('div', { classe: 'explicacao-topo' }, [
        el('div', { classe: 'explicacao-cabeca' }, [nomeJogo, contador]),
        botaoFechar
      ]),
      cena,
      titulo,
      texto,
      pontos,
      acoes
    ]);
    if (o.cor) caixa.style.setProperty('--cor', o.cor);
    var sobreposicao = el('div', { classe: 'explicacao-fundo', 'data-explicacao': o.id || '' }, [caixa]);

    function mostrar(i, focar) {
      posicao = i;
      var p = passos[i];
      contador.textContent = (i + 1) + ' de ' + total;
      cena.replaceChildren();
      if (typeof p.cena === 'function') {
        try {
          var n = p.cena();
          if (n) cena.appendChild(n);
        } catch (e) {
          // Uma cena que falha não impede a explicação de funcionar.
        }
      }
      titulo.textContent = p.titulo;
      texto.textContent = p.texto || '';
      botoesPonto.forEach(function (b, k) {
        b.classList.toggle('ativo', k === i);
        if (k === i) b.setAttribute('aria-current', 'step');
        else b.removeAttribute('aria-current');
      });
      var ultimo = i === total - 1;
      botaoAnterior.disabled = i === 0;
      botaoSeguinte.hidden = ultimo;
      botaoSaltar.hidden = ultimo;
      botaoJogar.hidden = !ultimo;
      if (focar) titulo.focus();
    }

    // Deslizar: para a esquerda avança, para a direita volta. Ignora toques que começam num botão.
    var inicioX = null;
    var inicioY = null;
    caixa.addEventListener('pointerdown', function (ev) {
      if (ev.target.closest && ev.target.closest('button')) { inicioX = null; return; }
      inicioX = ev.clientX;
      inicioY = ev.clientY;
    });
    caixa.addEventListener('pointerup', function (ev) {
      if (inicioX === null) return;
      var dx = ev.clientX - inicioX;
      var dy = ev.clientY - inicioY;
      inicioX = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      if (dx < 0 && posicao < total - 1) mostrar(posicao + 1, false);
      else if (dx > 0 && posicao > 0) mostrar(posicao - 1, false);
    });
    caixa.addEventListener('pointercancel', function () { inicioX = null; });

    function teclas(ev) {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        fechar(true);
        return;
      }
      if (ev.key !== 'Tab') return;
      var lista = focaveis(caixa);
      if (!lista.length) return;
      var primeiro = lista[0];
      var ultimoFoco = lista[lista.length - 1];
      var ativo = document.activeElement;
      if (ev.shiftKey && (ativo === primeiro || !caixa.contains(ativo))) {
        ev.preventDefault();
        ultimoFoco.focus();
      } else if (!ev.shiftKey && (ativo === ultimoFoco || !caixa.contains(ativo))) {
        ev.preventDefault();
        primeiro.focus();
      }
    }

    atual = {
      sobreposicao: sobreposicao,
      teclas: teclas,
      inertes: isolarFundo(sobreposicao),
      anterior: anterior,
      aoFechar: o.aoFechar
    };
    document.body.appendChild(sobreposicao);
    document.addEventListener('keydown', teclas, true);
    mostrar(0, true);
    return true;
  }

  raiz.Explicacao = {
    abrir: abrir,
    fechar: function () { fechar(true); },
    aberto: function () { return !!atual; }
  };
})(globalThis);
