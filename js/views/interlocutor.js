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

    var modLinks = '<p class="small muted mod-links">Acompanhar em detalhe: ' + modIds.map(S.modality).filter(Boolean).map(function (m) {
      return '<a href="' + R.link('interlocutor/modalidade', { m: m.id }) + '">' + esc(S.modalityLabel(m)) + '</a>';
    }).join(' · ') + '</p>';

    ctx.el.innerHTML = head + cards +
      D.chartPanel('Aproveitamento por modalidade', 'mods', Math.max(150, byMod.length * 48 + 50), '', 'Gráfico do aproveitamento por modalidade da unidade', modLinks) +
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
          ? '<span class="btn-row"><a class="btn btn-small" href="' + R.link('interlocutor/modalidade', { m: m.id }) + '">Acompanhar</a>' +
            '<button type="button" class="btn btn-small btn-danger" data-del="' + m.id + '">Remover da unidade</button></span>'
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

  /* ---------- Acompanhamento por modalidade ---------- */

  var MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

  function monthKey(iso) { return String(iso || '').slice(0, 7); }
  function monthLabel(key) {
    var p = key.split('-');
    return MONTHS[+p[1] - 1] + '/' + p[0];
  }
  /** Lista contínua de meses entre o primeiro e o último (inclui meses sem provas). */
  function monthRange(keys) {
    if (!keys.length) return [];
    var sorted = keys.slice().sort();
    var y = +sorted[0].slice(0, 4), m = +sorted[0].slice(5, 7);
    var last = sorted[sorted.length - 1];
    var out = [];
    while (true) {
      var k = y + '-' + (m < 10 ? '0' : '') + m;
      out.push(k);
      if (k >= last || out.length > 60) break;
      m += 1; if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }

  function trendSpan(v) {
    var cls = v === null || v === undefined ? '' : v > 0.05 ? 'trend-up' : v < -0.05 ? 'trend-down' : '';
    return '<strong class="' + cls + '">' + D.fmtSigned(v) + '</strong>';
  }

  function tracking(ctx) {
    var st = S.state;
    var u = currentUnit();
    var head = R.pageHeader('Acompanhamento por modalidade', 'Evolução, provas aplicadas e o que precisa melhorar em cada modalidade da ' + esc(u.name) + '.');
    var mods = S.unitModalityIds(u.id).map(S.modality).filter(Boolean);
    if (!mods.length) { ctx.el.innerHTML = head + noModalitiesState(); return; }
    var mod = S.modality(ctx.params.m);
    if (!mod || mods.indexOf(mod) < 0) mod = mods[0];

    var tabs = '<div class="subtabs" role="tablist" aria-label="Modalidades da unidade">' + mods.map(function (m) {
      var n = S.resultsWhere({ unitId: u.id, modalityId: m.id }).length;
      return '<a role="tab" class="subtab" aria-selected="' + (m === mod) + '" href="' + R.link('interlocutor/modalidade', { m: m.id }) + '">' +
        esc(S.modalityLabel(m)) + ' <span class="count">' + n + '</span></a>';
    }).join('') + '</div>';

    var comps = st.competitors.filter(function (c) { return c.unitId === u.id && c.modalityId === mod.id; });
    var evs = st.evaluators.filter(function (e) { return e.unitId === u.id && e.modalityIds.indexOf(mod.id) >= 0; });
    var results = S.resultsWhere({ unitId: u.id, modalityId: mod.id });
    var examIds = [];
    results.forEach(function (r) { if (examIds.indexOf(r.examId) < 0) examIds.push(r.examId); });
    var exams = S.sortExams(examIds.map(S.exam).filter(Boolean));
    var avg = S.mean(results.map(function (r) { return r.summary.pct; }));
    var evolutions = comps.map(function (c) { return S.competitorEvolution(c.id); }).filter(function (v) { return v !== null; });
    var evoAvg = S.mean(evolutions);

    var cards = '<section class="cards">' +
      D.card('Competidores', D.fmtInt(comps.length)) +
      D.card('Avaliadores', D.fmtInt(evs.length), evs.map(function (e) { return esc(e.name); }).join(', ') || 'nenhum vinculado') +
      D.card('Provas aplicadas', D.fmtInt(exams.length), D.fmtInt(results.length) + ' CIS enviadas') +
      D.card('Aproveitamento médio', D.fmtPct(avg, 1), avg === null ? 'sem avaliações' : D.performanceBand(avg), 'card-main') +
      D.card('Evolução média', trendSpan(evoAvg), evolutions.length ? 'de ' + evolutions.length + ' competidor(es) com 2+ provas' : 'precisa de 2+ provas por competidor') +
      '</section>';

    if (!results.length) {
      ctx.el.innerHTML = head + tabs + cards + D.emptyState({
        title: 'Nenhuma avaliação nesta modalidade ainda',
        text: evs.length
          ? 'Quando ' + evs.map(function (e) { return e.name; }).join(', ') + ' enviar a primeira CIS, o acompanhamento aparece aqui: provas por mês, evolução e o que precisa melhorar.'
          : 'Vincule um avaliador a esta modalidade para que ele cadastre os competidores e envie as CIS.',
        action: evs.length ? null : { label: 'Vincular avaliador', href: R.link('interlocutor/avaliadores') }
      });
      return;
    }

    // Provas e avaliações por mês
    var months = monthRange(exams.map(function (e) { return monthKey(e.date); }));
    var examsPerMonth = months.map(function (k) { return exams.filter(function (e) { return monthKey(e.date) === k; }).length; });
    var cisPerMonth = months.map(function (k) {
      return results.filter(function (r) { return monthKey(S.exam(r.examId).date) === k; }).length;
    });

    // Evolução: média por data de prova
    var dates = [];
    exams.forEach(function (e) { if (dates.indexOf(e.date) < 0) dates.push(e.date); });
    var avgByDate = dates.map(function (d) {
      return S.mean(results.filter(function (r) { return S.exam(r.examId).date === d; }).map(function (r) { return r.summary.pct; }));
    });
    var compRows = comps.map(function (c) {
      var rs = S.resultsOf(c.id);
      return { c: c, n: rs.length, first: rs[0], last: rs[rs.length - 1], evo: S.competitorEvolution(c.id) };
    }).sort(function (a, b) {
      if (a.evo === null && b.evo === null) return (b.last ? b.last.summary.pct : -1) - (a.last ? a.last.summary.pct : -1);
      if (a.evo === null) return 1;
      if (b.evo === null) return -1;
      return b.evo - a.evo;
    });

    // O que foi feito: provas aplicadas
    var doneRows = exams.slice().reverse().map(function (e) {
      var rs = results.filter(function (r) { return r.examId === e.id; });
      return '<tr><td>' + D.fmtDate(e.date) + '</td><th scope="row">' + esc(e.name) + '</th><td>' + esc(e.module || '—') + '</td>' +
        '<td class="num">' + rs.length + ' de ' + comps.length + '</td><td class="num"><strong>' + D.fmtPct(S.mean(rs.map(function (r) { return r.summary.pct; })), 1) + '</strong></td></tr>';
    }).join('');

    // O que precisa melhorar
    function aggregate(kind) {
      var acc = {};
      results.forEach(function (r) {
        r.summary[kind].forEach(function (d) {
          var a = acc[d.id] = acc[d.id] || { label: d.label, values: [] };
          a.values.push(d.pct);
        });
      });
      return Object.keys(acc).map(function (k) { return { label: acc[k].label, pct: S.mean(acc[k].values) }; })
        .sort(function (a, b) { return a.pct - b.pct; });
    }
    var crit = aggregate('criteria');
    var secs = aggregate('sections');
    var strengths = crit.concat(secs).filter(function (x) { return x.pct > 85; }).sort(function (a, b) { return b.pct - a.pct; });

    // Aspectos que mais perderam pontos, somando todas as CIS enviadas
    var lostAcc = {};
    var withData = results.filter(function (r) { return r.data; });
    withData.forEach(function (r) {
      r.data.aspects.forEach(function (a) {
        if (a.mark === null || !(a.lost > 1e-6)) return;
        var key = a.subId + '|' + a.description;
        var x = lostAcc[key] = lostAcc[key] || { sub: a.subId, desc: a.description, type: a.type, lost: 0, times: 0 };
        x.lost += a.lost;
        x.times += 1;
      });
    });
    var topLost = Object.keys(lostAcc).map(function (k) { return lostAcc[k]; })
      .sort(function (a, b) { return b.lost - a.lost || b.times - a.times; }).slice(0, 8);

    function weakList(list) {
      return '<ol class="weak-list">' + list.map(function (w) {
        return '<li><span>' + esc(w.label) + '</span><span class="meter" aria-hidden="true"><span style="width:' + Math.max(2, w.pct) + '%"></span></span><strong>' + D.fmtPct(w.pct, 1) + '</strong></li>';
      }).join('') + '</ol>';
    }

    ctx.el.innerHTML = head + tabs + cards +
      '<h2 class="section-title">Provas no período</h2>' +
      '<div class="panel-grid">' +
        D.chartPanel('Provas e avaliações por mês', 'months', 280, '', 'Gráfico da quantidade de provas aplicadas e de CIS enviadas por mês') +
        '<article class="panel"><h3>O que foi feito</h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
          '<th scope="col">Data</th><th scope="col">Prova</th><th scope="col">Módulo</th><th scope="col" class="num">Avaliados</th><th scope="col" class="num">Média</th>' +
          '</tr></thead><tbody>' + doneRows + '</tbody></table></div></article>' +
      '</div>' +
      '<h2 class="section-title">Evolução</h2>' +
      (dates.length > 1
        ? D.chartPanel('Aproveitamento médio por data de prova', 'evo', 300, '', 'Gráfico de linha do aproveitamento médio da modalidade por data de prova')
        : '<div class="notice" role="status">A linha de evolução aparece a partir da segunda prova aplicada nesta modalidade.</div>') +
      '<section class="panel"><h3>Evolução de cada competidor</h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th scope="col">Competidor</th><th scope="col">Avaliador</th><th scope="col" class="num">Provas</th><th scope="col" class="num">Primeira</th><th scope="col" class="num">Última</th><th scope="col" class="num">Evolução</th>' +
        '</tr></thead><tbody>' + compRows.map(function (x) {
          var ev = S.evaluator(x.c.evaluatorId);
          return '<tr><th scope="row">' + esc(x.c.name) + '</th><td>' + esc(ev ? ev.name : '—') + '</td><td class="num">' + x.n + '</td>' +
            '<td class="num">' + (x.first ? D.fmtPct(x.first.summary.pct, 1) : '—') + '</td><td class="num">' + (x.last ? D.fmtPct(x.last.summary.pct, 1) : '—') + '</td>' +
            '<td class="num">' + (x.n > 1 ? trendSpan(x.evo) : '<span class="muted">1 prova</span>') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>' +
      '<h2 class="section-title">O que precisa melhorar</h2>' +
      '<div class="panel-grid">' +
        '<article class="panel"><h3>Critérios mais fracos</h3>' + weakList(crit.slice(0, 4)) + '</article>' +
        '<article class="panel"><h3>Seções WSOS mais fracas</h3>' + weakList(secs.slice(0, 4)) + '</article>' +
      '</div>' +
      '<section class="panel"><h3>Aspectos que mais perderam pontos</h3>' +
        (topLost.length
          ? '<p class="muted small">Soma dos pontos perdidos em todas as CIS enviadas nesta modalidade (' + withData.length + ').</p>' +
            '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Subcritério</th><th scope="col">Aspecto</th>' +
            '<th scope="col" class="num">Avaliações com perda</th><th scope="col" class="num">Pontos perdidos</th></tr></thead><tbody>' +
            topLost.map(function (x) {
              return '<tr><td>' + esc(x.sub || '—') + '</td><td class="desc">' + esc(x.desc) + ' <span class="muted small">(' + (x.type === 'M' ? 'medição' : 'julgamento') + ')</span></td>' +
                '<td class="num">' + x.times + ' de ' + withData.length + '</td><td class="num"><strong class="trend-down">−' + D.fmt(x.lost) + '</strong></td></tr>';
            }).join('') + '</tbody></table></div>'
          : '<p class="muted">Nenhum aspecto com perda de pontos nas CIS enviadas.</p>') +
      '</section>' +
      '<section class="panel"><h3>Pontos fortes</h3>' +
        (strengths.length
          ? '<ul class="chips">' + strengths.map(function (s) { return '<li>' + esc(s.label) + ' · <strong>' + D.fmtPct(s.pct, 1) + '</strong></li>'; }).join('') + '</ul>'
          : '<p class="muted">Nenhum critério ou seção WSOS acima de 85% de aproveitamento médio.</p>') +
      '</section>';

    ctx.charts.push(D.countChart(ctx.el.querySelector('[data-chart="months"]'), months.map(monthLabel), [
      { label: 'Provas aplicadas', values: examsPerMonth, colorVar: '--series-1' },
      { label: 'CIS enviadas', values: cisPerMonth, colorVar: '--series-2' }
    ]));
    if (dates.length > 1) {
      ctx.charts.push(D.lineChart(ctx.el.querySelector('[data-chart="evo"]'), dates.map(D.fmtDate), [
        { label: S.modalityLabel(mod), colorVar: '--accent', values: avgByDate }
      ]));
    }
  }

  R.register('interlocutor', [
    { path: 'painel', label: 'Painel da unidade', icon: 'overview', render: panel },
    { path: 'modalidade', label: 'Acompanhamento por modalidade', icon: 'trend', render: tracking },
    { path: 'modalidades', label: 'Modalidades da unidade', icon: 'list', render: unitModalities },
    { path: 'avaliadores', label: 'Avaliadores', icon: 'people', render: evaluators }
  ]);
})(typeof self !== 'undefined' ? self : this);
