/*
 * Tela de entrada: escolha do perfil.
 */
(function (root) {
  'use strict';

  var D = root.Dashboard;
  var S = root.Store;
  var R = root.Router;

  var PROFILE_CARDS = [
    {
      id: 'coordenador', name: 'Coordenador', text: 'Visão geral de todas as escolas e modalidades.',
      svg: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'
    },
    {
      id: 'interlocutor', name: 'Interlocutor', text: 'Gestão e visão da própria unidade.',
      svg: '<path d="M3 10l9-5 9 5-9 5-9-5zM7 12v4c3 2 7 2 10 0v-4"/>'
    },
    {
      id: 'avaliador', name: 'Avaliador', text: 'Competidores, provas e desempenho da sua modalidade.',
      svg: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13l2 2 4-4"/>'
    }
  ];

  var chosen = null; // perfil aguardando seleção de unidade/avaliador

  function pickerHtml() {
    if (chosen === 'interlocutor') {
      var units = S.sortByName(S.state.units);
      if (!units.length) {
        return D.emptyState({
          title: 'Nenhuma unidade cadastrada',
          text: 'Entre como Coordenador para cadastrar as unidades.',
          actionHtml: '<button type="button" class="btn btn-primary" data-profile="coordenador">Entrar como Coordenador</button>'
        });
      }
      return '<form class="picker" data-pick="interlocutor">' +
        '<label class="field"><span>Selecione a sua unidade</span><select name="unit" required>' +
        '<option value="">Escolha…</option>' +
        units.map(function (u) { return '<option value="' + u.id + '">' + D.esc(u.name) + (u.city ? ' — ' + D.esc(u.city) : '') + '</option>'; }).join('') +
        '</select></label><button class="btn btn-primary" type="submit">Entrar</button>' +
        '<button class="btn btn-ghost" type="button" data-cancel>Voltar</button></form>';
    }
    if (chosen === 'avaliador') {
      var evs = S.sortByName(S.state.evaluators);
      if (!evs.length) {
        return D.emptyState({
          title: 'Nenhum avaliador cadastrado',
          text: 'Os avaliadores são cadastrados pelo Interlocutor da unidade. Entre como Interlocutor para cadastrar.',
          actionHtml: '<button type="button" class="btn btn-primary" data-profile="interlocutor">Entrar como Interlocutor</button>'
        });
      }
      var groups = S.sortByName(S.state.units).map(function (u) {
        var list = evs.filter(function (e) { return e.unitId === u.id; });
        if (!list.length) return '';
        return '<optgroup label="' + D.esc(u.name) + '">' + list.map(function (e) {
          return '<option value="' + e.id + '">' + D.esc(e.name) + '</option>';
        }).join('') + '</optgroup>';
      }).join('');
      return '<form class="picker" data-pick="avaliador">' +
        '<label class="field"><span>Selecione o seu nome</span><select name="evaluator" required>' +
        '<option value="">Escolha…</option>' + groups + '</select></label>' +
        '<button class="btn btn-primary" type="submit">Entrar</button>' +
        '<button class="btn btn-ghost" type="button" data-cancel>Voltar</button></form>';
    }
    return '';
  }

  function render(ctx) {
    var st = S.state;
    var results = st.results.length;
    ctx.el.innerHTML =
      '<section class="entry">' +
        '<div class="test-banner" role="note">' +
          '<span class="test-badge">Versão de teste</span>' +
          '<div><p class="test-title">Esta é apenas uma versão de teste da plataforma.</p>' +
          '<p>Ela já traz a unidade SENAI Roberto Simonsen e a avaliadora Caroline Falcão, mas nenhuma avaliação cadastrada. ' +
          'Não há login e nada fica salvo: ao recarregar a página, tudo volta ao início. O próximo passo é evoluir esta plataforma.</p></div>' +
        '</div>' +
        '<div class="entry-hero">' +
          '<img class="entry-logo" src="img/logo-worldskills.png" alt="WorldSkills" width="220" height="133">' +
          '<div><h1>Desempenho WS</h1>' +
          '<p class="lead">Acompanhe o desempenho dos competidores a partir das planilhas de correção CIS. Escolha o seu perfil para começar.</p></div>' +
        '</div>' +
        '<div class="profile-cards" role="list">' +
          PROFILE_CARDS.map(function (p) {
            return '<button type="button" role="listitem" class="profile-card' + (chosen === p.id ? ' selected' : '') + '" data-profile="' + p.id + '">' +
              '<span class="profile-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p.svg + '</g></svg></span>' +
              '<span class="profile-name">' + p.name + '</span>' +
              '<span class="profile-text">' + p.text + '</span>' +
            '</button>';
          }).join('') +
        '</div>' +
        '<div class="picker-area" aria-live="polite">' + pickerHtml() + '</div>' +
        '<div class="entry-bottom">' +
          '<div class="demo-box">' +
            '<h2>' + (results ? 'Avaliações nesta sessão: ' + results : 'Nenhuma avaliação cadastrada') + '</h2>' +
            (results
              ? '<p>Os resultados enviados aparecem nos painéis do Avaliador, do Interlocutor e do Coordenador.</p>'
              : '<p>Para criar a primeira avaliação:</p><ol class="steps">' +
                  '<li>Escolha <strong>Avaliador</strong> e selecione <strong>Caroline Falcão</strong>.</li>' +
                  '<li>Em <strong>Competidores</strong>, cadastre o competidor.</li>' +
                  '<li>Em <strong>Provas</strong>, cadastre a prova e envie a CIS (.xlsx).</li>' +
                '</ol>') +
          '</div>' +
          '<div class="privacy">' +
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.3-7 10-4-1.7-7-5.5-7-10V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
            '<div><h2>Seus dados ficam no seu computador</h2>' +
            '<p>Tudo é processado no navegador. As planilhas <strong>não são enviadas</strong> para nenhum servidor, <strong>não são alteradas</strong> e <strong>nada fica salvo</strong>. Ao recarregar ou fechar a página, tudo é apagado.</p></div>' +
          '</div>' +
        '</div>' +
      '</section>';

    ctx.el.querySelectorAll('[data-profile]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = btn.getAttribute('data-profile');
        if (p === 'coordenador') {
          chosen = null;
          S.setProfile('coordenador');
          ctx.navigate('coordenador/visao-geral');
          return;
        }
        chosen = p;
        render(ctx);
        var sel = ctx.el.querySelector('.picker select');
        if (sel) sel.focus();
      });
    });

    var form = ctx.el.querySelector('.picker');
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (chosen === 'interlocutor') {
          S.setProfile('interlocutor', { unitId: form.unit.value });
          chosen = null;
          ctx.navigate('interlocutor/painel');
        } else {
          S.setProfile('avaliador', { evaluatorId: form.evaluator.value });
          chosen = null;
          ctx.navigate('avaliador/competidores');
        }
      });
      form.querySelector('[data-cancel]').addEventListener('click', function () { chosen = null; render(ctx); });
    }
  }

  R.setEntry(render);
})(typeof self !== 'undefined' ? self : this);
