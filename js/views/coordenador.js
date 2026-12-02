/*
 * Páginas do perfil Coordenador: visão de todas as escolas e modalidades.
 */
(function (root) {
  'use strict';

  var D = root.Dashboard;
  var S = root.Store;
  var R = root.Router;
  var esc = D.esc;

  function unitStats(unitId, modalityId) {
    var results = S.resultsWhere({ unitId: unitId, modalityId: modalityId });
    var comps = S.state.competitors.filter(function (c) {
      return c.unitId === unitId && (!modalityId || c.modalityId === modalityId);
    });
    var evolutions = comps.map(function (c) { return S.competitorEvolution(c.id); })
      .filter(function (v) { return v !== null; });
    return {
      results: results.length,
      competitors: comps.length,
      avg: S.mean(results.map(function (r) { return r.summary.pct; })),
      evolution: S.mean(evolutions),
      evolvedCount: evolutions.length
    };
  }

  function noUnitsState() {
    return D.emptyState({
      title: 'Nenhuma escola cadastrada',
      text: 'Cadastre as unidades do SENAI para acompanhar o desempenho de cada uma, ou carregue os dados de demonstração na tela de entrada.',
      action: { label: 'Cadastrar escola', href: R.link('coordenador/escolas') }
    });
  }

  /* ---------- Visão geral ---------- */

  function overview(ctx) {
    var st = S.state;
    var head = R.pageHeader('Visão geral', 'Todas as escolas e modalidades da sessão.');
    if (!st.units.length) { ctx.el.innerHTML = head + noUnitsState(); return; }

    var results = st.results;
    var avg = S.mean(results.map(function (r) { return r.summary.pct; }));
    var rows = S.sortByName(st.units).map(function (u) {
      var s = unitStats(u.id);
      return { unit: u, s: s };
    });
    var withResults = rows.filter(function (r) { return r.s.avg !== null; })
      .sort(function (a, b) { return b.s.avg - a.s.avg; });

    var cards = '<section class="cards">' +
      D.card('Escolas', D.fmtInt(st.units.length)) +
      D.card('Modalidades', D.fmtInt(st.modalities.length)) +
      D.card('Competidores', D.fmtInt(st.competitors.length)) +
      D.card('Provas avaliadas', D.fmtInt(results.length), 'resultados de CIS') +
      D.card('Aproveitamento médio', D.fmtPct(avg, 1), avg === null ? 'sem resultados' : D.performanceBand(avg), 'card-main') +
      '</section>';

    var chart = !withResults.length
      ? '<section class="panel"><h3>Aproveitamento médio por escola</h3>' + D.emptyState({
          title: 'Ainda não há resultados',
          text: 'Os resultados aparecem aqui quando os avaliadores enviam as CIS dos competidores.'
        }) + '</section>'
      : D.chartPanel('Aproveitamento médio por escola', 'units', Math.max(180, withResults.length * 44 + 50), '', 'Gráfico do aproveitamento médio por escola',
          '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Escola</th><th scope="col" class="num">Competidores</th>' +
          '<th scope="col" class="num">Resultados</th><th scope="col" class="num">Aproveitamento médio</th></tr></thead><tbody>' +
          rows.map(function (r) {
            return '<tr><th scope="row">' + esc(r.unit.name) + '</th><td class="num">' + D.fmtInt(r.s.competitors) + '</td><td class="num">' +
              D.fmtInt(r.s.results) + '</td><td class="num">' + D.fmtPct(r.s.avg, 1) + '</td></tr>';
          }).join('') + '</tbody></table></div>');

    ctx.el.innerHTML = head + cards + chart;
    if (withResults.length) {
      ctx.charts.push(D.barChart(ctx.el.querySelector('[data-chart="units"]'), withResults.map(function (r) {
        return { label: r.unit.name, pct: r.s.avg, detail: r.s.results + ' resultado(s)' };
      }), true, 40));
    }
  }

  /* ---------- Escolas em evolução ---------- */

  function evolution(ctx) {
    var st = S.state;
    var head = R.pageHeader('Escolas em evolução', 'Ranking das escolas em uma modalidade e a média por data de prova.');
    if (!st.modalities.length) {
      ctx.el.innerHTML = head + D.emptyState({
        title: 'Nenhuma modalidade cadastrada',
        text: 'Cadastre as modalidades do catálogo para comparar as escolas.',
        action: { label: 'Cadastrar modalidade', href: R.link('coordenador/modalidades') }
      });
      return;
    }
    var mods = S.sortByName(st.modalities);
    var modId = S.modality(ctx.params.m) ? ctx.params.m : mods[0].id;

    var picker = '<div class="toolbar"><label class="field"><span>Modalidade</span><select data-mod>' +
      mods.map(function (m) { return '<option value="' + m.id + '"' + (m.id === modId ? ' selected' : '') + '>' + esc(S.modalityLabel(m)) + '</option>'; }).join('') +
      '</select></label></div>';

    var units = st.units.filter(function (u) { return S.unitModalityIds(u.id).indexOf(modId) >= 0; });
    var rows = units.map(function (u) { return { unit: u, s: unitStats(u.id, modId) }; })
      .filter(function (r) { return r.s.results > 0; });

    if (!rows.length) {
      ctx.el.innerHTML = head + picker + D.emptyState({
        title: 'Sem resultados nesta modalidade',
        text: units.length
          ? 'As escolas que oferecem esta modalidade ainda não têm CIS enviadas.'
          : 'Nenhuma escola oferece esta modalidade. O Interlocutor de cada unidade adiciona as modalidades oferecidas.'
      });
      bindPicker(ctx);
      return;
    }

    var byAvg = rows.slice().sort(function (a, b) { return b.s.avg - a.s.avg; });
    var byEvo = rows.slice().sort(function (a, b) {
      var x = a.s.evolution, y = b.s.evolution;
      if (x === null && y === null) return 0;
      if (x === null) return 1;
      if (y === null) return -1;
      return y - x;
    });

    function rankTable(list, kind) {
      return '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col" class="num">#</th><th scope="col">Escola</th>' +
        (kind === 'avg'
          ? '<th scope="col" class="num">Resultados</th><th scope="col" class="num">Média</th>'
          : '<th scope="col" class="num">Com 2+ provas</th><th scope="col" class="num">Evolução</th>') +
        '</tr></thead><tbody>' + list.map(function (r, i) {
          return '<tr><td class="num">' + (i + 1) + '</td><th scope="row">' + esc(r.unit.name) + '</th>' +
            (kind === 'avg'
              ? '<td class="num">' + D.fmtInt(r.s.results) + '</td><td class="num"><strong>' + D.fmtPct(r.s.avg, 1) + '</strong></td>'
              : '<td class="num">' + D.fmtInt(r.s.evolvedCount) + '</td><td class="num"><strong class="' + trendClass(r.s.evolution) + '">' + D.fmtSigned(r.s.evolution) + '</strong></td>') +
            '</tr>';
        }).join('') + '</tbody></table></div>';
    }

    // Média por data de prova (uma linha por escola)
    var exams = S.sortExams(st.exams.filter(function (e) { return e.modalityId === modId; }));
    var dates = [];
    exams.forEach(function (e) { if (dates.indexOf(e.date) < 0) dates.push(e.date); });
    var series = rows.map(function (r, i) {
      return {
        label: r.unit.name,
        colorVar: '--series-' + ((st.units.indexOf(r.unit) % 8) + 1),
        values: dates.map(function (d) {
          var ids = exams.filter(function (e) { return e.date === d; }).map(function (e) { return e.id; });
          return S.mean(S.resultsWhere({ unitId: r.unit.id, modalityId: modId })
            .filter(function (x) { return ids.indexOf(x.examId) >= 0; })
            .map(function (x) { return x.summary.pct; }));
        })
      };
    });

    ctx.el.innerHTML = head + picker +
      '<div class="panel-grid">' +
        '<article class="panel"><h3>Ranking por aproveitamento médio</h3>' + rankTable(byAvg, 'avg') + '</article>' +
        '<article class="panel"><h3>Ranking por evolução</h3>' + rankTable(byEvo, 'evo') +
          '<p class="muted small">Evolução: média, por competidor, da diferença entre a última e a primeira prova, em pontos percentuais (p.p.).</p></article>' +
      '</div>' +
      D.chartPanel('Aproveitamento médio por data de prova', 'line', 340, '', 'Gráfico de linha do aproveitamento médio de cada escola por data de prova');

    ctx.charts.push(D.lineChart(ctx.el.querySelector('[data-chart="line"]'), dates.map(D.fmtDate), series));
    bindPicker(ctx);
  }

  function trendClass(v) {
    if (v === null || v === undefined) return '';
    return v > 0.05 ? 'trend-up' : v < -0.05 ? 'trend-down' : '';
  }

  function bindPicker(ctx) {
    var sel = ctx.el.querySelector('[data-mod]');
    if (sel) sel.addEventListener('change', function () { ctx.navigate('coordenador/escolas-evolucao', { m: sel.value }); });
  }

  /* ---------- Modalidades ---------- */

  function modalities(ctx) {
    var st = S.state;
    var editing = S.modality(ctx.params.editar);
    var head = R.pageHeader('Modalidades', 'Catálogo geral de modalidades, usado por todas as escolas.');

    var form = '<section class="panel"><h3>' + (editing ? 'Editar modalidade' : 'Nova modalidade') + '</h3>' +
      '<form class="form-row" data-form>' +
        '<label class="field field-sm"><span>Código</span><input name="code" maxlength="6" placeholder="Ex.: 08" value="' + esc(editing ? editing.code : '') + '"></label>' +
        '<label class="field grow"><span>Nome da modalidade</span><input name="name" required maxlength="80" placeholder="Ex.: Desenvolvimento de Aplicativos Móveis" value="' + esc(editing ? editing.name : '') + '"></label>' +
        '<button class="btn btn-primary" type="submit">' + (editing ? 'Salvar alterações' : 'Adicionar') + '</button>' +
        (editing ? '<a class="btn btn-ghost" href="' + R.link('coordenador/modalidades') + '">Cancelar</a>' : '') +
      '</form></section>';

    var list = S.sortByName(st.modalities);
    var table = !list.length
      ? '<section class="panel">' + D.emptyState({ title: 'Nenhuma modalidade no catálogo', text: 'Use o formulário acima para adicionar a primeira modalidade.' }) + '</section>'
      : '<section class="panel"><h3>Catálogo <span class="count">' + list.length + '</span></h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th scope="col">Código</th><th scope="col">Modalidade</th><th scope="col" class="num">Escolas</th><th scope="col" class="num">Competidores</th><th scope="col"><span class="visually-hidden">Ações</span></th>' +
        '</tr></thead><tbody>' + list.map(function (m) {
          var nUnits = st.units.filter(function (u) { return S.unitModalityIds(u.id).indexOf(m.id) >= 0; }).length;
          var nComp = st.competitors.filter(function (c) { return c.modalityId === m.id; }).length;
          return '<tr><td>' + esc(m.code || '—') + '</td><th scope="row">' + esc(m.name) + '</th><td class="num">' + nUnits + '</td><td class="num">' + nComp + '</td>' +
            '<td class="actions"><a class="btn btn-small" href="' + R.link('coordenador/modalidades', { editar: m.id }) + '">Editar</a>' +
            '<button type="button" class="btn btn-small btn-danger" data-remove="' + m.id + '">Remover</button></td></tr>';
        }).join('') + '</tbody></table></div></section>';

    ctx.el.innerHTML = head + form + table;

    ctx.el.querySelector('[data-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var code = this.querySelector('[name="code"]').value.trim();
      var name = this.querySelector('[name="name"]').value.trim();
      if (!name) return;
      var dup = st.modalities.some(function (m) {
        return m !== editing && m.name.toLowerCase() === name.toLowerCase();
      });
      if (dup) { R.flash('error', 'Já existe uma modalidade com esse nome.'); R.refresh(); return; }
      if (editing) {
        R.act('Modalidade atualizada.', function () { S.updateModality(editing.id, code, name); }, { path: 'coordenador/modalidades' });
      } else {
        R.act('Modalidade "' + name + '" adicionada ao catálogo.', function () { S.addModality(code, name); });
      }
    });
    ctx.el.querySelectorAll('[data-remove]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var m = S.modality(btn.getAttribute('data-remove'));
        if (!m || !window.confirm('Remover a modalidade "' + m.name + '" do catálogo?')) return;
        R.act('Modalidade removida.', function () { return S.removeModality(m.id); }, { path: 'coordenador/modalidades' });
      });
    });
  }

  /* ---------- Escolas ---------- */

  function schools(ctx) {
    var st = S.state;
    var head = R.pageHeader('Escolas', 'Unidades do SENAI, as modalidades que oferecem e a quantidade de competidores.');
    var form = '<section class="panel"><h3>Cadastrar escola</h3><form class="form-row" data-form>' +
      '<label class="field grow"><span>Nome da unidade</span><input name="name" required maxlength="80" placeholder="Ex.: SENAI Unidade Centro"></label>' +
      '<label class="field"><span>Cidade</span><input name="city" maxlength="60" placeholder="Opcional"></label>' +
      '<button class="btn btn-primary" type="submit">Cadastrar</button></form></section>';

    var list = S.sortByName(st.units);
    var body = !list.length
      ? '<section class="panel">' + D.emptyState({ title: 'Nenhuma escola cadastrada', text: 'Use o formulário acima para cadastrar a primeira unidade.' }) + '</section>'
      : '<div class="school-grid">' + list.map(function (u) {
          var mods = S.unitModalityIds(u.id).map(S.modality).filter(Boolean);
          var nComp = st.competitors.filter(function (c) { return c.unitId === u.id; }).length;
          var nEval = st.evaluators.filter(function (e) { return e.unitId === u.id; }).length;
          return '<article class="panel school"><h3>' + esc(u.name) + '</h3>' +
            (u.city ? '<p class="muted small">' + esc(u.city) + '</p>' : '') +
            '<dl class="facts"><div><dt>Competidores</dt><dd>' + nComp + '</dd></div><div><dt>Avaliadores</dt><dd>' + nEval + '</dd></div>' +
            '<div><dt>Modalidades</dt><dd>' + mods.length + '</dd></div></dl>' +
            (mods.length ? '<ul class="chips">' + mods.map(function (m) {
              var n = st.competitors.filter(function (c) { return c.unitId === u.id && c.modalityId === m.id; }).length;
              return '<li>' + esc(S.modalityLabel(m)) + ' <span class="muted">· ' + n + ' comp.</span></li>';
            }).join('') + '</ul>' : '<p class="muted small">Nenhuma modalidade adicionada pelo Interlocutor da unidade.</p>') +
            '</article>';
        }).join('') + '</div>';

    ctx.el.innerHTML = head + form + body;
    ctx.el.querySelector('[data-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = this.querySelector('[name="name"]').value.trim();
      var city = this.querySelector('[name="city"]').value.trim();
      if (!name) return;
      if (st.units.some(function (u) { return u.name.toLowerCase() === name.toLowerCase(); })) {
        R.flash('error', 'Já existe uma escola com esse nome.'); R.refresh(); return;
      }
      R.act('Escola "' + name + '" cadastrada.', function () { S.addUnit(name, city); });
    });
  }

  R.register('coordenador', [
    { path: 'visao-geral', label: 'Visão geral', icon: 'overview', render: overview },
    { path: 'escolas-evolucao', label: 'Escolas em evolução', icon: 'trend', render: evolution },
    { path: 'modalidades', label: 'Modalidades', icon: 'list', render: modalities },
    { path: 'escolas', label: 'Escolas', icon: 'school', render: schools }
  ]);
})(typeof self !== 'undefined' ? self : this);
