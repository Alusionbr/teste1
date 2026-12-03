/*
 * Lista de espera: desenha o formulário em todo elemento [data-lista-espera]
 * e envia POST JSON para CONFIG.apiLista (Cloudflare Pages Function).
 * Sem serviço de terceiros. Se a API não existir (ex.: GitHub Pages),
 * mostra uma mensagem amigável.
 */
(function () {
  'use strict';

  var CFG = window.CONFIG || {};
  /* '' = ambiente sem API (ver config.js): mostra "em breve" em vez do formulário. */
  var API = typeof CFG.apiLista === 'string' ? CFG.apiLista : '/api/lista';
  /* A versão do texto de consentimento é definida no servidor
   * (VERSAO_CONSENTIMENTO em functions/api/lista.js). Mudou o texto abaixo? Troque lá. */
  var SIGNOS = [
    ['aries', 'Áries'], ['touro', 'Touro'], ['gemeos', 'Gêmeos'], ['cancer', 'Câncer'],
    ['leao', 'Leão'], ['virgem', 'Virgem'], ['libra', 'Libra'], ['escorpiao', 'Escorpião'],
    ['sagitario', 'Sagitário'], ['capricornio', 'Capricórnio'], ['aquario', 'Aquário'], ['peixes', 'Peixes']
  ];

  /* Base relativa do site, deduzida do endereço deste script (funciona na raiz e em subpastas). */
  var script = document.currentScript;
  var BASE = script ? script.getAttribute('src').replace(/assets\/js\/lista-espera\.js.*$/, '') : '';

  var contador = 0;

  function el(tag, attrs, filhos) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'text') e.textContent = attrs[k];
      else e.setAttribute(k, attrs[k]);
    });
    (filhos || []).forEach(function (f) { e.append(f); });
    return e;
  }

  function campo(rotulo, opcional, input) {
    var label = el('label', {}, [rotulo]);
    if (opcional) label.append(' ', el('small', { text: '(opcional)' }));
    label.append(input);
    return label;
  }

  function montar(alvo) {
    if (alvo.getAttribute('data-montado')) return;
    alvo.setAttribute('data-montado', '1');
    if (!API) {
      alvo.textContent = '';
      alvo.append(el('p', { class: 'status', text: 'A lista de espera estará disponível em breve.' }));
      return;
    }
    var n = ++contador;
    var id = function (s) { return 'le' + n + '-' + s; };
    var signoPadrao = alvo.getAttribute('data-signo') || '';

    var select = el('select', { id: id('signo'), name: 'signo', autocomplete: 'off' }, [el('option', { value: '', text: 'Prefiro não informar' })]);
    SIGNOS.forEach(function (s) {
      var o = el('option', { value: s[0], text: s[1] });
      if (s[0] === signoPadrao) o.selected = true;
      select.append(o);
    });

    var linkPriv = el('a', { href: BASE + 'privacidade.html', text: 'Política de Privacidade' });
    var consent = el('label', { class: 'consentimento' }, [
      el('input', { type: 'checkbox', name: 'consentimento', required: '' }),
      el('span', {}, ['Autorizo o Céu Natal a guardar estes dados para me avisar do lançamento do mapa completo e enviar conteúdos do Céu Natal. Posso pedir a exclusão a qualquer momento. Li a ', linkPriv, '.'])
    ]);

    var armadilha = el('div', { class: 'armadilha', 'aria-hidden': 'true' }, [
      el('label', {}, ['Não preencha este campo', el('input', { type: 'text', name: 'empresa', tabindex: '-1', autocomplete: 'off' })])
    ]);

    var status = el('p', { class: 'status', role: 'status', 'aria-live': 'polite' });
    var botao = el('button', { type: 'submit', class: 'btn grande', text: 'Quero receber o aviso' });

    var form = el('form', { class: 'form-lista', novalidate: '' }, [
      campo('Seu nome', true, el('input', { type: 'text', name: 'nome', maxlength: '80', autocomplete: 'given-name', placeholder: 'Seu primeiro nome' })),
      campo('E-mail', false, el('input', { type: 'email', name: 'email', maxlength: '254', autocomplete: 'email', inputmode: 'email', required: '', placeholder: 'voce@exemplo.com' })),
      el('div', { class: 'linha-campos' }, [
        campo('WhatsApp', true, el('input', { type: 'tel', name: 'whatsapp', maxlength: '20', autocomplete: 'tel', inputmode: 'tel', placeholder: '(11) 91234-5678' })),
        campo('Seu signo solar', true, select)
      ]),
      armadilha, consent, botao, status
    ]);

    var abertoEm = Date.now();
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      enviar(form, status, botao, alvo, abertoEm);
    });

    alvo.textContent = '';
    alvo.append(form);
  }

  function mostrar(status, texto, tipo) {
    status.textContent = texto;
    status.className = 'status' + (tipo ? ' ' + tipo : '');
  }

  function validar(f) {
    var email = f.email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) return { campo: f.email, msg: 'Confira o seu e-mail.' };
    var zap = f.whatsapp.value.replace(/\D/g, '');
    if (f.whatsapp.value.trim() && (zap.length < 10 || zap.length > 13)) return { campo: f.whatsapp, msg: 'Confira o WhatsApp com DDD (ou deixe em branco).' };
    if (!f.consentimento.checked) return { campo: f.consentimento, msg: 'Para entrar na lista, marque a autorização.' };
    return null;
  }

  async function enviar(form, status, botao, alvo, abertoEm) {
    var f = form.elements;
    var erro = validar(f);
    if (erro) { mostrar(status, erro.msg, 'falha'); erro.campo.focus(); return; }

    var dados = {
      nome: f.nome.value.trim(),
      email: f.email.value.trim(),
      whatsapp: f.whatsapp.value.trim(),
      signo: f.signo.value,
      consentimento: true,
      origem: (alvo.getAttribute('data-origem') || location.pathname).slice(0, 200),
      empresa: f.empresa.value,
      tempo: Date.now() - abertoEm
    };

    botao.disabled = true;
    mostrar(status, 'Enviando…');
    try {
      var r = await fetch(API, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dados),
        cache: 'no-store'
      });
      var tipo = r.headers.get('content-type') || '';
      if (tipo.split(';')[0].trim().toLowerCase() !== 'application/json') throw new Error('indisponivel');
      var resposta = await r.json();
      if (!r.ok) {
        mostrar(status, (resposta && resposta.erro) || 'Não conseguimos registrar agora. Tente de novo em alguns minutos.', 'falha');
        return;
      }
      if (!resposta || resposta.ok !== true) throw new Error('indisponivel');
      concluir(alvo, dados.nome);
    } catch (e) {
      mostrar(status, 'A lista de espera está indisponível neste momento. Tente de novo mais tarde, por favor.', 'falha');
    } finally {
      botao.disabled = false;
    }
  }

  function concluir(alvo, nome) {
    var caixa = el('div', { class: 'lista-ok', tabindex: '-1' }, [
      el('h3', { text: nome ? 'Prontinho, ' + nome.split(' ')[0] + '!' : 'Prontinho!' }),
      el('p', { text: 'Você está na lista. Avisaremos por e-mail quando o mapa completo estiver no ar. Enquanto isso, que tal ver como está o céu hoje?' }),
      el('a', { class: 'btn secundario', href: BASE + 'ceu-do-dia.html', text: 'Ver o céu do dia' })
    ]);
    alvo.textContent = '';
    alvo.append(caixa);
    caixa.focus();
  }

  document.querySelectorAll('[data-lista-espera]').forEach(montar);

  /* Para formulários criados depois do carregamento (ex.: chamada no fim do resultado do mapa). */
  window.ListaEspera = { montar: montar };
})();
