/*
 * Páginas do perfil Interlocutor: gestão e visão da própria unidade.
 */
(function (root) {
  'use strict';

  var D = root.Dashboard;
  var S = root.Store;
  var R = root.Router;
  var esc = D.esc;

  function currentUnit() { return S.unit(S.session.unitId); }

  function noModalitiesState() {
    return D.emptyState({
      title: 'A unidade ainda não oferece modalidades',
      text: 'Adicione as modalidades do catálogo que a sua unidade oferece. Depois cadastre os avaliadores.',
      action: { label: 'Adicionar modalidades', href: R.link('interlocutor/modalidades') }
    });
  }

  /* ---------- Painel da unidade ---------- */

  function panel(ctx) {
    var st = S.state;
    var u = currentUnit();
    var head = R.pageHeader('Painel da unidade', esc(u.name) + (u.city ? ' — ' + esc(u.city) : ''));
    var modIds = S.unitModalityIds(u.id);
    if (!modIds.length) { ctx.el.innerHTML = head + noModalitiesState(); return; }

    var comps = st.competitors.filter(function (c) { return c.unitId === u.id; });
    var evs = st.evaluators.filter(function (e) { return e.unitId === u.id; });
    var results = S.resultsWhere({ unitId: u.id });
    var avg = S.mean(results.map(function (r) { return r.summary.pct; }));

    var cards = '<section class="cards">' +
      D.card('Modalidades', D.fmtInt(modIds.length)) +
      D.card('Avaliadores', D.fmtInt(evs.length)) +
      D.card('Competidores', D.fmtInt(comps.length)) +
      D.card('Provas avaliadas', D.fmtInt(results.length), 'resultados de CIS') +
      D.card('Aproveitamento médio', D.fmtPct(avg, 1), avg === null ? 'sem resultados' : D.performanceBand(avg), 'card-main') +
      '</section>';

    if (!results.length) {
      ctx.el.innerHTML = head + cards + '<section class="panel">' + D.emptyState({
        title: 'Ainda não há resultados na unidade',
        text: comps.length
          ? 'Os avaliadores precisam enviar as CIS dos competidores nas provas.'
          : (evs.length ? 'Os avaliadores ainda não cadastraram competidores.' : 'Cadastre os avaliadores da unidade para que eles cadastrem competidores e enviem as CIS.'),
        action: evs.length ? null : { label: 'Cadastrar avaliadores', href: R.link('interlocutor/avaliadores') }
      }) + '</section>';
      return;
    }

    // Aproveitamento por modalidade
    var byMod = modIds.map(S.modality).filter(Boolean).map(function (m) {
      var rs = S.resultsWhere({ unitId: u.id, modalityId: m.id });
      return { label: S.modalityLabel(m), pct: S.mean(rs.map(function (r) { return r.summary.pct; })), detail: rs.length + ' resultado(s)' };
    }).filter(function (x) { return x.pct !== null; });

    // Competidores pela média de aproveitamento
    var ranked = comps.map(function (c) {
      return { c: c, avg: S.competitorAverage(c.id), evo: S.competitorEvolution(c.id), n: S.resultsOf(c.id).length };
    }).filter(function (x) { return x.avg !== null; }).sort(function (a, b) { return b.avg - a.avg; });
    // Divide a lista ao meio para que ninguém apareça nas duas tabelas
    var half = Math.ceil(ranked.length / 2);
    var top = ranked.slice(0, Math.min(5, half));
    var bottom = ranked.slice(half).reverse().slice(0, 5);

    function compTable(list) {
      if (!list.length) return '<p class="muted">É preciso ter resultados de pelo menos dois competidores para esta lista.</p>';
      return '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Competidor</th><th scope="col">Modalidade</th>' +
        '<th scope="col" class="num">Provas</th><th scope="col" class="num">Média</th><th scope="col" class="num">Evolução</th></tr></thead><tbody>' +
        list.map(function (x) {
          var m = S.modality(x.c.modalityId);
          return '<tr><th scope="row">' + esc(x.c.name) + '</th><td>' + esc(m ? (m.code || m.name) : '—') + '</td><td class="num">' + x.n +
            '</td><td class="num"><strong>' + D.fmtPct(x.avg, 1) + '</strong></td><td class="num">' + D.fmtSigned(x.evo) + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    // Critérios e seções WSOS mais fracos (média de todos os resultados da unidade)
    function weakest(kind, n) {
      var acc = {};
      results.forEach(function (r) {
        var c = S.competitor(r.competitorId);
        var m = S.modality(c.modalityId);
        r.summary[kind].forEach(function (d) {
          var key = kind === 'criteria' ? c.modalityId + '|' + d.id : d.id;
          var a = acc[key] = acc[key] || { label: d.label, mod: kind === 'criteria' && modIds.length > 1 ? (m.code || m.name) : '', values: [] };
          a.values.push(d.pct);
        });
      });
      return Object.keys(acc).map(function (k) {
        var a = acc[k];
        return { label: a.label + (a.mod ? ' (' + a.mod + ')' : ''), pct: S.mean(a.values), n: a.values.length };
      }).sort(function (a, b) { return a.pct - b.pct; }).slice(0, n);
    }
    function weakList(list) {
      return '<ol class="weak-list">' + list.map(function (w) {
        return '<li><span>' + esc(w.label) + '</span><span class="meter" aria-hidden="true"><span style="width:' + Math.max(2, w.pct) + '%"></span></span><strong>' + D.fmtPct(w.pct, 1) + '</strong></li>';
      }).join('') + '</ol>';
    }

    ctx.el.innerHTML = head + cards +
      D.chartPanel('Aproveitamento por modalidade', 'mods', Math.max(150, byMod.length * 48 + 50), '', 'Gráfico do aproveitamento por modalidade da unidade') +
      '<div class="panel-grid">' +
        '<article class="panel"><h3>Competidores em destaque</h3>' + compTable(top) + '</article>' +
        '<article class="panel"><h3>Competidores com mais dificuldade</h3>' + compTable(bottom) + '</article>' +
      '</div>' +
      '<div class="panel-grid">' +
        '<article class="panel"><h3>Critérios mais fracos da unidade</h3>' + weakList(weakest('criteria', 3)) + '</article>' +
        '<article class="panel"><h3>Seções WSOS mais fracas da unidade</h3>' + weakList(weakest('sections', 3)) + '</article>' +
      '</div>';
    ctx.charts.push(D.barChart(ctx.el.querySelector('[data-chart="mods"]'), byMod, true, 46));
  }

  /* ---------- Modalidades da unidade ---------- */

  function unitModalities(ctx) {
    var st = S.state;
    var u = currentUnit();
    var head = R.pageHeader('Modalidades da unidade', 'Escolha, no catálogo geral, as modalidades que a ' + esc(u.name) + ' oferece.');
    var catalog = S.sortByName(st.modalities);
    if (!catalog.length) {
      ctx.el.innerHTML = head + D.emptyState({
        title: 'O catálogo de modalidades está vazio',
        text: 'As modalidades são cadastradas pelo Coordenador. Peça a inclusão ou entre como Coordenador pela opção "Trocar perfil".'
      });
      return;
    }
    var mine = S.unitModalityIds(u.id);
    var offered = catalog.filter(function (m) { return mine.indexOf(m.id) >= 0; });
    var available = catalog.filter(function (m) { return mine.indexOf(m.id) < 0; });

    function row(m, isMine) {
      var nComp = st.competitors.filter(function (c) { return c.unitId === u.id && c.modalityId === m.id; }).length;
      var nEval = st.evaluators.filter(function (e) { return e.unitId === u.id && e.modalityIds.indexOf(m.id) >= 0; }).length;
      return '<li class="mod-row"><div><strong>' + esc(S.modalityLabel(m)) + '</strong>' +
        (isMine ? '<span class="muted small">' + nEval + ' avaliador(es) · ' + nComp + ' competidor(es)</span>' : '') + '</div>' +
        (isMine
          ? '<button type="button" class="btn btn-small btn-danger" data-del="' + m.id + '">Remover da unidade</button>'
          : '<button type="button" class="btn btn-small" data-add="' + m.id + '">Adicionar à unidade</button>') + '</li>';
    }

    ctx.el.innerHTML = head +
      '<div class="panel-grid">' +
        '<article class="panel"><h3>Oferecidas pela unidade <span class="count">' + offered.length + '</span></h3>' +
          (offered.length ? '<ul class="mod-list">' + offered.map(function (m) { return row(m, true); }).join('') + '</ul>'
            : '<p class="muted">Nenhuma modalidade adicionada ainda. Escolha ao lado.</p>') + '</article>' +
        '<article class="panel"><h3>Disponíveis no catálogo <span class="count">' + available.length + '</span></h3>' +
          (available.length ? '<ul class="mod-list">' + available.map(function (m) { return row(m, false); }).join('') + '</ul>'
            : '<p class="muted">A unidade já oferece todas as modalidades do catálogo.</p>') + '</article>' +
      '</div>';

    ctx.el.querySelectorAll('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = S.modality(b.getAttribute('data-add'));
        R.act('"' + m.name + '" adicionada à unidade.', function () { S.addUnitModality(u.id, m.id); });
      });
    });
    ctx.el.querySelectorAll('[data-del]').forEach(function (b) {
      b.addEventListener('click', function () {
        var m = S.modality(b.getAttribute('data-del'));
        if (!window.confirm('Remover "' + m.name + '" da unidade?')) return;
        R.act('"' + m.name + '" removida da unidade.', function () { return S.removeUnitModality(u.id, m.id); });
      });
    });
  }

  /* ---------- Avaliadores ---------- */

  function evaluators(ctx) {
    var st = S.state;
    var u = currentUnit();
    var head = R.pageHeader('Avaliadores', 'Cadastre os avaliadores da unidade e vincule cada um às modalidades em que atua.');
    var mods = S.unitModalityIds(u.id).map(S.modality).filter(Boolean);
    if (!mods.length) { ctx.el.innerHTML = head + noModalitiesState(); return; }
    var editing = S.evaluator(ctx.params.editar);
    if (editing && editing.unitId !== u.id) editing = null;

    var form = '<section class="panel"><h3>' + (editing ? 'Editar avaliador' : 'Novo avaliador') + '</h3><form data-form class="stack">' +
      '<label class="field"><span>Nome</span><input name="name" required maxlength="80" placeholder="Nome completo" value="' + esc(editing ? editing.name : '') + '"></label>' +
      '<fieldset class="checks"><legend>Modalidades</legend>' + mods.map(function (m) {
        var on = editing ? editing.modalityIds.indexOf(m.id) >= 0 : mods.length === 1;
        return '<label class="check"><input type="checkbox" name="mod" value="' + m.id + '"' + (on ? ' checked' : '') + '> ' + esc(S.modalityLabel(m)) + '</label>';
      }).join('') + '</fieldset>' +
      '<div class="btn-row"><button class="btn btn-primary" type="submit">' + (editing ? 'Salvar alterações' : 'Cadastrar avaliador') + '</button>' +
      (editing ? '<a class="btn btn-ghost" href="' + R.link('interlocutor/avaliadores') + '">Cancelar</a>' : '') + '</div>' +
      '</form></section>';

    var list = S.sortByName(st.evaluators.filter(function (e) { return e.unitId === u.id; }));
    var table = !list.length
      ? '<section class="panel">' + D.emptyState({ title: 'Nenhum avaliador cadastrado', text: 'Use o formulário acima. Depois, o avaliador entra pela tela de perfis selecionando o próprio nome.' }) + '</section>'
      : '<section class="panel"><h3>Avaliadores da unidade <span class="count">' + list.length + '</span></h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th scope="col">Nome</th><th scope="col">Modalidades</th><th scope="col" class="num">Competidores</th><th scope="col"><span class="visually-hidden">Ações</span></th></tr></thead><tbody>' +
        list.map(function (e) {
          var n = st.competitors.filter(function (c) { return c.evaluatorId === e.id; }).length;
          return '<tr><th scope="row">' + esc(e.name) + '</th><td>' + (e.modalityIds.map(S.modality).filter(Boolean).map(function (m) { return esc(S.modalityLabel(m)); }).join('<br>') || '<span class="muted">nenhuma</span>') +
            '</td><td class="num">' + n + '</td><td class="actions"><a class="btn btn-small" href="' + R.link('interlocutor/avaliadores', { editar: e.id }) + '">Editar</a>' +
            '<button type="button" class="btn btn-small btn-danger" data-remove="' + e.id + '">Remover</button></td></tr>';
        }).join('') + '</tbody></table></div></section>';

    ctx.el.innerHTML = head + form + table;

    ctx.el.querySelector('[data-form]').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var f = this;
      var name = f.querySelector('[name="name"]').value.trim();
      var ids = Array.prototype.map.call(f.querySelectorAll('[name="mod"]:checked'), function (i) { return i.value; });
      if (!name) return;
      if (!ids.length) { R.flash('error', 'Selecione pelo menos uma modalidade para o avaliador.'); R.refresh(); return; }
      if (editing) {
        R.act('Avaliador atualizado.', function () { S.updateEvaluator(editing.id, name, ids); }, { path: 'interlocutor/avaliadores' });
      } else {
        R.act('Avaliador "' + name + '" cadastrado.', function () { S.addEvaluator(name, u.id, ids); });
      }
    });
    ctx.el.querySelectorAll('[data-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        var e = S.evaluator(b.getAttribute('data-remove'));
        if (!window.confirm('Remover o avaliador "' + e.name + '"?')) return;
        R.act('Avaliador removido.', function () { return S.removeEvaluator(e.id); }, { path: 'interlocutor/avaliadores' });
      });
    });
  }

  R.register('interlocutor', [
    { path: 'painel', label: 'Painel da unidade', icon: 'overview', render: panel },
    { path: 'modalidades', label: 'Modalidades da unidade', icon: 'list', render: unitModalities },
    { path: 'avaliadores', label: 'Avaliadores', icon: 'people', render: evaluators }
  ]);
})(typeof self !== 'undefined' ? self : this);
