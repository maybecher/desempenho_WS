/*
 * Páginas do perfil Avaliador: competidores, provas e desempenho das suas modalidades.
 */
(function (root) {
  'use strict';

  var D = root.Dashboard;
  var S = root.Store;
  var R = root.Router;
  var esc = D.esc;

  function me() { return S.evaluator(S.session.evaluatorId); }
  function myModalities() { return me().modalityIds.map(S.modality).filter(Boolean); }
  function myCompetitors() {
    var id = S.session.evaluatorId;
    return S.sortByName(S.state.competitors.filter(function (c) { return c.evaluatorId === id; }));
  }
  function myExams() {
    var ids = me().modalityIds;
    return S.sortExams(S.state.exams.filter(function (e) { return ids.indexOf(e.modalityId) >= 0; }));
  }

  function noModalityState() {
    return D.emptyState({
      title: 'Você ainda não está vinculado a nenhuma modalidade',
      text: 'O Interlocutor da sua unidade vincula os avaliadores às modalidades na página "Avaliadores".'
    });
  }

  function modalityOptions(mods, selected) {
    return mods.map(function (m) {
      return '<option value="' + m.id + '"' + (m.id === selected ? ' selected' : '') + '>' + esc(S.modalityLabel(m)) + '</option>';
    }).join('');
  }

  /* ---------- Competidores ---------- */

  function competitors(ctx) {
    var head = R.pageHeader('Competidores', 'Os competidores que você acompanha.');
    var mods = myModalities();
    if (!mods.length) { ctx.el.innerHTML = head + noModalityState(); return; }

    var form = '<section class="panel"><h3>Cadastrar competidor</h3><form class="form-row" data-form>' +
      '<label class="field grow"><span>Nome do competidor</span><input name="name" required maxlength="80" placeholder="Nome completo"></label>' +
      '<label class="field"><span>Modalidade</span><select name="modality" required>' + modalityOptions(mods, mods[0].id) + '</select></label>' +
      '<button class="btn btn-primary" type="submit">Cadastrar</button></form></section>';

    var list = myCompetitors();
    var table = !list.length
      ? '<section class="panel">' + D.emptyState({ title: 'Nenhum competidor cadastrado', text: 'Use o formulário acima para cadastrar o primeiro competidor. Depois cadastre as provas e envie as CIS.' }) + '</section>'
      : '<section class="panel"><h3>Seus competidores <span class="count">' + list.length + '</span></h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th scope="col">Nome</th><th scope="col">Modalidade</th><th scope="col" class="num">Provas</th><th scope="col" class="num">Última prova</th><th scope="col"><span class="visually-hidden">Ações</span></th>' +
        '</tr></thead><tbody>' + list.map(function (c) {
          var rs = S.resultsOf(c.id);
          var last = rs[rs.length - 1];
          return '<tr><th scope="row">' + esc(c.name) + '</th><td>' + esc(S.modalityLabel(S.modality(c.modalityId))) + '</td><td class="num">' + rs.length + '</td>' +
            '<td class="num">' + (last ? D.fmtPct(last.summary.pct, 1) : '—') + '</td><td class="actions">' +
            (rs.length ? '<a class="btn btn-small" href="' + R.link('avaliador/desempenho', { c: c.id }) + '">Ver desempenho</a>'
              : '<a class="btn btn-small" href="' + R.link('avaliador/provas', { c: c.id }) + '">Enviar CIS</a>') +
            '<button type="button" class="btn btn-small btn-danger" data-remove="' + c.id + '">Remover</button></td></tr>';
        }).join('') + '</tbody></table></div></section>';

    ctx.el.innerHTML = head + form + table;
    ctx.el.querySelector('[data-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var name = this.querySelector('[name="name"]').value.trim();
      var mod = this.querySelector('[name="modality"]').value;
      if (!name) return;
      R.act('Competidor "' + name + '" cadastrado.', function () { S.addCompetitor(name, S.session.evaluatorId, mod); });
    });
    ctx.el.querySelectorAll('[data-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        var c = S.competitor(b.getAttribute('data-remove'));
        var n = S.resultsOf(c.id).length;
        if (!window.confirm('Remover "' + c.name + '"' + (n ? ' e os ' + n + ' resultado(s) dele' : '') + '?')) return;
        R.act('Competidor removido.', function () { S.removeCompetitor(c.id); });
      });
    });
  }

  /* ---------- Provas e envio da CIS ---------- */

  var uploadSel = { c: '', p: '' };

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Não foi possível ler o arquivo.')); };
      reader.readAsArrayBuffer(file);
    });
  }

  /** Lê a CIS e grava o resultado. Também usado pelos testes automatizados locais. */
  function submitCIS(buffer, fileName, competitorId, examId) {
    var data;
    try {
      data = CISParser.parseWorkbook(buffer, fileName);
    } catch (err) {
      var msg = fileName + ': ' + err.message;
      if (err.details && err.details.length) msg += ' ' + err.details.slice(0, 5).join(' ') + (err.details.length > 5 ? ' (e mais ' + (err.details.length - 5) + ')' : '');
      return { error: msg };
    }
    var stats = D.computeStats(data);
    return { result: S.saveResult(competitorId, examId, data, stats) };
  }

  function exams(ctx) {
    var head = R.pageHeader('Provas', 'Cadastre as provas e envie a CIS de cada competidor.');
    var mods = myModalities();
    if (!mods.length) { ctx.el.innerHTML = head + noModalityState(); return; }
    if (ctx.params.c) uploadSel.c = ctx.params.c;

    var examList = myExams();
    var comps = myCompetitors();

    var form = '<section class="panel"><h3>Cadastrar prova</h3><form class="form-row" data-form>' +
      '<label class="field grow"><span>Nome da prova</span><input name="name" required maxlength="80" placeholder="Ex.: Simulado 1"></label>' +
      '<label class="field field-sm"><span>Módulo</span><input name="module" maxlength="10" placeholder="Ex.: A1"></label>' +
      '<label class="field"><span>Data</span><input type="date" name="date" required></label>' +
      '<label class="field"><span>Modalidade</span><select name="modality" required>' + modalityOptions(mods, mods[0].id) + '</select></label>' +
      '<button class="btn btn-primary" type="submit">Cadastrar</button></form></section>';

    var listHtml = !examList.length ? '' :
      '<section class="panel"><h3>Provas cadastradas <span class="count">' + examList.length + '</span></h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
      '<th scope="col">Prova</th><th scope="col">Módulo</th><th scope="col">Data</th><th scope="col">Modalidade</th><th scope="col" class="num">Resultados</th><th scope="col"><span class="visually-hidden">Ações</span></th>' +
      '</tr></thead><tbody>' + examList.map(function (e) {
        var n = S.state.results.filter(function (r) { return r.examId === e.id; }).length;
        return '<tr><th scope="row">' + esc(e.name) + '</th><td>' + esc(e.module || '—') + '</td><td>' + D.fmtDate(e.date) + '</td><td>' +
          esc(S.modalityLabel(S.modality(e.modalityId))) + '</td><td class="num">' + n + '</td><td class="actions">' +
          '<button type="button" class="btn btn-small btn-danger" data-remove="' + e.id + '">Remover</button></td></tr>';
      }).join('') + '</tbody></table></div></section>';

    // Envio da CIS
    var upload;
    if (!comps.length) {
      upload = D.emptyState({ title: 'Cadastre um competidor primeiro', text: 'A CIS é enviada para um competidor em uma prova.', action: { label: 'Cadastrar competidor', href: R.link('avaliador/competidores') } });
    } else if (!examList.length) {
      upload = D.emptyState({ title: 'Cadastre uma prova primeiro', text: 'Use o formulário "Cadastrar prova" acima. Depois volte aqui para enviar a CIS.' });
    } else {
      if (!S.competitor(uploadSel.c) || S.competitor(uploadSel.c).evaluatorId !== S.session.evaluatorId) uploadSel.c = comps[0].id;
      var comp = S.competitor(uploadSel.c);
      var compExams = examList.filter(function (e) { return e.modalityId === comp.modalityId; });
      if (!compExams.some(function (e) { return e.id === uploadSel.p; })) uploadSel.p = compExams.length ? compExams[compExams.length - 1].id : '';
      var existing = uploadSel.p ? S.findResult(comp.id, uploadSel.p) : null;
      upload = '<div class="form-row">' +
        '<label class="field grow"><span>Competidor</span><select data-sel="c">' + comps.map(function (c) {
          return '<option value="' + c.id + '"' + (c.id === comp.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="field grow"><span>Prova</span><select data-sel="p"' + (compExams.length ? '' : ' disabled') + '>' +
        (compExams.length ? compExams.map(function (e) {
          return '<option value="' + e.id + '"' + (e.id === uploadSel.p ? ' selected' : '') + '>' + esc(S.examLabel(e)) + ' — ' + D.fmtDate(e.date) + '</option>';
        }).join('') : '<option>Nenhuma prova nesta modalidade</option>') + '</select></label></div>' +
        (existing ? '<p class="notice notice-warn small">Este competidor já tem um resultado nesta prova (' + D.fmtPct(existing.summary.pct, 1) + '). Um novo envio substitui o anterior.</p>' : '') +
        (compExams.length
          ? '<div class="dropzone" data-drop tabindex="0" role="button" aria-label="Enviar arquivo da CIS">' +
              '<svg class="drop-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 16V4m0 0l-4 4m4-4l4 4M4 16v3a1 1 0 001 1h14a1 1 0 001-1v-3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
              '<p class="drop-title">Arraste a CIS (.xlsx) aqui</p><p class="drop-or">ou</p>' +
              '<label class="btn btn-primary" for="cis-input">Selecionar arquivo</label>' +
              '<input type="file" id="cis-input" accept=".xlsx,.xlsm" class="visually-hidden">' +
              '<p class="muted small">É lida apenas a aba “CIS Marking Scheme Import”. O arquivo não sai do seu computador.</p>' +
            '</div>'
          : '<p class="muted">Cadastre uma prova na modalidade deste competidor para enviar a CIS.</p>');
    }

    // Histórico de envios
    var mine = myCompetitors().map(function (c) { return c.id; });
    var history = S.state.results.filter(function (r) { return !r.demo && mine.indexOf(r.competitorId) >= 0; })
      .sort(function (a, b) { return b.uploadedAt - a.uploadedAt; });
    var historyHtml = '<section class="panel"><h3>Histórico de envios <span class="count">' + history.length + '</span></h3>' +
      (history.length ? '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Enviado em</th><th scope="col">Competidor</th>' +
        '<th scope="col">Prova</th><th scope="col">Arquivo</th><th scope="col" class="num">Aproveitamento</th><th scope="col"><span class="visually-hidden">Ações</span></th></tr></thead><tbody>' +
        history.map(function (r) {
          var c = S.competitor(r.competitorId), e = S.exam(r.examId);
          return '<tr><td>' + D.fmtDateTime(r.uploadedAt) + '</td><th scope="row">' + esc(c.name) + '</th><td>' + esc(S.examLabel(e)) + '</td>' +
            '<td class="file-cell">' + esc(r.fileName) + '</td><td class="num"><strong>' + D.fmtPct(r.summary.pct, 2) + '</strong></td>' +
            '<td class="actions"><a class="btn btn-small" href="' + R.link('avaliador/desempenho', { c: c.id, p: e.id }) + '">Ver desempenho</a></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p class="muted">Nenhuma CIS enviada nesta sessão.</p>') + '</section>';

    ctx.el.innerHTML = head +
      '<section class="panel"><h3>Enviar CIS de um competidor</h3>' + upload + '</section>' +
      historyHtml + form + listHtml;

    // Eventos: cadastro e remoção de provas
    ctx.el.querySelector('[data-form]').addEventListener('submit', function (e) {
      e.preventDefault();
      var f = this;
      var name = f.querySelector('[name="name"]').value.trim();
      var module = f.querySelector('[name="module"]').value.trim();
      var date = f.querySelector('[name="date"]').value;
      var mod = f.querySelector('[name="modality"]').value;
      if (!name || !date) return;
      R.act('Prova "' + name + '" cadastrada.', function () { S.addExam(name, module, date, mod); });
    });
    ctx.el.querySelectorAll('[data-remove]').forEach(function (b) {
      b.addEventListener('click', function () {
        var ex = S.exam(b.getAttribute('data-remove'));
        if (!window.confirm('Remover a prova "' + ex.name + '"?')) return;
        R.act('Prova removida.', function () { return S.removeExam(ex.id); });
      });
    });

    // Eventos: seleção e envio
    ctx.el.querySelectorAll('[data-sel]').forEach(function (sel) {
      sel.addEventListener('change', function () {
        uploadSel[sel.getAttribute('data-sel')] = sel.value;
        if (sel.getAttribute('data-sel') === 'c') uploadSel.p = '';
        R.refresh();
      });
    });
    var drop = ctx.el.querySelector('[data-drop]');
    if (drop) {
      var input = drop.querySelector('input[type=file]');
      var handle = function (files) {
        var file = files && files[0];
        if (!file) return;
        if (!/\.(xlsx|xlsm)$/i.test(file.name)) { R.flash('error', file.name + ': formato não suportado. Selecione um arquivo Excel (.xlsx).'); R.refresh(); return; }
        var c = S.competitor(uploadSel.c), ex = S.exam(uploadSel.p);
        if (S.findResult(c.id, ex.id) && !window.confirm('Substituir o resultado atual de ' + c.name + ' em "' + ex.name + '"?')) return;
        readFile(file).then(function (buffer) {
          var out = submitCIS(buffer, file.name, c.id, ex.id);
          if (out.error) { R.flash('error', out.error); R.refresh(); return; }
          R.flash('ok', 'CIS de ' + c.name + ' em "' + ex.name + '" enviada: ' + D.fmtPct(out.result.summary.pct, 2) + ' de aproveitamento.');
          R.refresh();
        }).catch(function (err) { R.flash('error', file.name + ': ' + err.message); R.refresh(); });
      };
      input.addEventListener('change', function () { handle(input.files); });
      drop.addEventListener('click', function (e) { if (!e.target.closest('label, input')) input.click(); });
      drop.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
      ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('dragging'); }); });
      ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('dragging'); }); });
      drop.addEventListener('drop', function (e) { handle(e.dataTransfer && e.dataTransfer.files); });
    }
  }

  /* ---------- Desempenho do competidor ---------- */

  var TABS = [
    { id: 'resumo', label: 'Resumo' },
    { id: 'graficos', label: 'Gráficos' },
    { id: 'melhorar', label: 'O que melhorar' },
    { id: 'aspectos', label: 'Aspectos' },
    { id: 'evolucao', label: 'Evolução' }
  ];

  function performance(ctx) {
    var comps = myCompetitors();
    var head = R.pageHeader('Desempenho do competidor', 'Resultado detalhado de um competidor em uma prova.');
    if (!comps.length) {
      ctx.el.innerHTML = head + D.emptyState({ title: 'Nenhum competidor cadastrado', text: 'Cadastre os seus competidores e envie as CIS para ver o desempenho.', action: { label: 'Cadastrar competidor', href: R.link('avaliador/competidores') } });
      return;
    }
    var comp = S.competitor(ctx.params.c);
    if (!comp || comp.evaluatorId !== S.session.evaluatorId) {
      comp = comps.filter(function (c) { return S.resultsOf(c.id).length; })[0] || comps[0];
    }
    var results = S.resultsOf(comp.id);
    var compSelect = '<label class="field grow"><span>Competidor</span><select data-pick="c">' + comps.map(function (c) {
      return '<option value="' + c.id + '"' + (c.id === comp.id ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('') + '</select></label>';

    if (!results.length) {
      ctx.el.innerHTML = head + '<div class="toolbar">' + compSelect + '</div>' + D.emptyState({
        title: comp.name + ' ainda não tem resultados',
        text: 'Envie a CIS deste competidor em uma prova para ver o desempenho.',
        action: { label: 'Enviar CIS', href: R.link('avaliador/provas', { c: comp.id }) }
      });
      bindPickers(ctx, comp, null);
      return;
    }
    var result = results.filter(function (r) { return r.examId === ctx.params.p; })[0] || results[results.length - 1];
    var exam = S.exam(result.examId);
    var tab = TABS.some(function (t) { return t.id === ctx.params.aba; }) ? ctx.params.aba : 'resumo';

    var examSelect = '<label class="field grow"><span>Prova</span><select data-pick="p">' + results.map(function (r) {
      var e = S.exam(r.examId);
      return '<option value="' + e.id + '"' + (e.id === exam.id ? ' selected' : '') + '>' + esc(S.examLabel(e)) + ' — ' + D.fmtDate(e.date) + '</option>';
    }).join('') + '</select></label>';

    ctx.el.innerHTML =
      R.pageHeader('Desempenho do competidor', 'Resultado detalhado de um competidor em uma prova.',
        '<button type="button" class="btn btn-primary" data-print>Imprimir / salvar PDF</button>') +
      '<div class="toolbar no-print">' + compSelect + examSelect + '</div>' +
      '<section class="report-head">' +
        '<p class="eyebrow">' + esc(S.modalityLabel(S.modality(comp.modalityId))) + '</p>' +
        '<h2>' + esc(comp.name) + '</h2>' +
        '<p class="muted">' + esc(S.examLabel(exam)) + ' · ' + D.fmtDate(exam.date) +
          (result.data ? ' · ' + esc(result.data.title || 'Prova sem título') + ' · arquivo ' + esc(result.fileName) : ' · resultado de demonstração') + '</p>' +
      '</section>' +
      '<div class="subtabs no-print" role="tablist" aria-label="Seções do desempenho">' + TABS.map(function (t) {
        return '<button type="button" role="tab" class="subtab" id="tab-' + t.id + '" aria-controls="panel-' + t.id + '" aria-selected="' + (t.id === tab) + '" data-tab="' + t.id + '">' + t.label + '</button>';
      }).join('') + '</div>' +
      TABS.map(function (t) {
        return '<section class="subpanel" role="tabpanel" id="panel-' + t.id + '" aria-labelledby="tab-' + t.id + '" data-panel="' + t.id + '"' + (t.id === tab ? '' : ' hidden') + '>' +
          '<h2 class="print-only print-section">' + t.label + '</h2><div data-body></div></section>';
      }).join('');

    var body = function (id) { return ctx.el.querySelector('[data-panel="' + id + '"] [data-body]'); };
    var push = function (list) { list.forEach(function (c) { ctx.charts.push(c); }); };

    if (result.data) {
      push(D.renderSummary(body('resumo'), result.stats));
      push(D.renderChartsSection(body('graficos'), result.stats));
      push(D.renderImproveSection(body('melhorar'), result.stats));
      push(D.renderAspectsSection(body('aspectos'), result.data, result.stats));
    } else {
      push(demoSummary(body('resumo'), result));
      var note = '<div class="notice" role="status">Resultado de demonstração: o detalhamento por aspecto aparece apenas para CIS realmente enviadas.</div>';
      ['graficos', 'melhorar', 'aspectos'].forEach(function (id) {
        body(id).innerHTML = note + D.emptyState({
          title: 'Detalhamento indisponível',
          text: 'Envie a CIS deste competidor nesta prova para ver gráficos, prioridades e aspectos.',
          action: { label: 'Enviar CIS', href: R.link('avaliador/provas', { c: comp.id }) }
        });
      });
    }
    push(evolutionSection(body('evolucao'), comp, results));

    // Subabas: troca sem recarregar a página (mantém filtros)
    ctx.el.querySelectorAll('[data-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () { showTab(ctx, btn.getAttribute('data-tab'), comp, exam); });
      btn.addEventListener('keydown', function (e) {
        var i = TABS.map(function (t) { return t.id; }).indexOf(btn.getAttribute('data-tab'));
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
          e.preventDefault();
          var next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id;
          showTab(ctx, next, comp, exam);
          ctx.el.querySelector('[data-tab="' + next + '"]').focus();
        }
      });
    });
    ctx.el.querySelector('[data-print]').addEventListener('click', function () { window.print(); });
    bindPickers(ctx, comp, exam);
  }

  function showTab(ctx, id, comp, exam) {
    ctx.el.querySelectorAll('[data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.getAttribute('data-tab') === id)); });
    ctx.el.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== id; });
    R.replaceHash(R.link('avaliador/desempenho', { c: comp.id, p: exam.id, aba: id }));
    ctx.charts.forEach(function (c) { c.resize(); });
  }

  function bindPickers(ctx, comp, exam) {
    var c = ctx.el.querySelector('[data-pick="c"]');
    var p = ctx.el.querySelector('[data-pick="p"]');
    var sel = ctx.el.querySelector('.subtab[aria-selected="true"]');
    var currentTab = sel ? sel.getAttribute('data-tab') : '';
    if (c) c.addEventListener('change', function () { ctx.navigate('avaliador/desempenho', { c: c.value, aba: currentTab }); });
    if (p) p.addEventListener('change', function () { ctx.navigate('avaliador/desempenho', { c: comp.id, p: p.value, aba: currentTab }); });
  }

  function demoSummary(el, result) {
    var s = result.summary;
    el.innerHTML = '<div class="notice" role="status">Resultado de demonstração: há apenas os percentuais por critério e por seção WSOS.</div>' +
      '<section class="cards">' + D.card('Aproveitamento', D.fmtPct(s.pct, 2), D.performanceBand(s.pct), 'card-main') + '</section>' +
      '<div class="panel-grid">' +
        D.chartPanel('Aproveitamento por critério', 'dcrit', 280) +
        D.chartPanel('Aproveitamento por seção WSOS', 'dsec', 280) +
      '</div>';
    return [
      D.barChart(el.querySelector('[data-chart="dcrit"]'), s.criteria, false, 24),
      D.barChart(el.querySelector('[data-chart="dsec"]'), s.sections, true, 30)
    ];
  }

  function evolutionSection(el, comp, results) {
    if (results.length < 2) {
      el.innerHTML = D.emptyState({
        title: 'É preciso ter pelo menos duas provas',
        text: comp.name + ' tem resultado em ' + results.length + ' prova. Envie a CIS de outra prova para acompanhar a evolução.',
        action: { label: 'Enviar CIS', href: R.link('avaliador/provas', { c: comp.id }) }
      });
      return [];
    }
    var first = results[0], last = results[results.length - 1];
    var diff = last.summary.pct - first.summary.pct;
    var labels = results.map(function (r) { var e = S.exam(r.examId); return D.fmtDate(e.date) + ' · ' + (e.module || e.name); });
    var critIds = [];
    results.forEach(function (r) { r.summary.criteria.forEach(function (c) { if (critIds.indexOf(c.id) < 0) critIds.push(c.id); }); });
    critIds.sort();
    var find = function (r, id) { return r.summary.criteria.filter(function (c) { return c.id === id; })[0]; };
    var fe = S.exam(first.examId), le = S.exam(last.examId);

    el.innerHTML =
      '<section class="cards">' +
        D.card('Primeira prova', D.fmtPct(first.summary.pct, 1), esc(S.examLabel(fe)) + ' · ' + D.fmtDate(fe.date)) +
        D.card('Última prova', D.fmtPct(last.summary.pct, 1), esc(S.examLabel(le)) + ' · ' + D.fmtDate(le.date)) +
        D.card('Evolução', '<span class="' + (diff > 0.05 ? 'trend-up' : diff < -0.05 ? 'trend-down' : '') + '">' + D.fmtSigned(diff) + '</span>', 'entre a primeira e a última prova', 'card-main') +
      '</section>' +
      D.chartPanel('Aproveitamento em cada prova', 'evo', 300, '', 'Gráfico de linha do aproveitamento do competidor em cada prova',
        '<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col">Prova</th><th scope="col">Data</th><th scope="col" class="num">Aproveitamento</th></tr></thead><tbody>' +
        results.map(function (r) { var e = S.exam(r.examId); return '<tr><th scope="row">' + esc(S.examLabel(e)) + '</th><td>' + D.fmtDate(e.date) + '</td><td class="num">' + D.fmtPct(r.summary.pct, 1) + '</td></tr>'; }).join('') +
        '</tbody></table></div>') +
      '<section class="panel"><h3>Diferença por critério entre a primeira e a última prova</h3><div class="table-wrap"><table class="data-table"><thead><tr>' +
        '<th scope="col">Critério</th><th scope="col" class="num">' + esc(fe.module || fe.name) + ' (' + D.fmtDate(fe.date) + ')</th><th scope="col" class="num">' + esc(le.module || le.name) + ' (' + D.fmtDate(le.date) + ')</th><th scope="col" class="num">Diferença</th>' +
        '</tr></thead><tbody>' + critIds.map(function (id) {
          var a = find(first, id), b = find(last, id);
          var d = a && b ? b.pct - a.pct : null;
          return '<tr><th scope="row">' + esc((b || a).label) + '</th><td class="num">' + D.fmtPct(a ? a.pct : null, 1) + '</td><td class="num">' + D.fmtPct(b ? b.pct : null, 1) +
            '</td><td class="num"><strong class="' + (d === null ? '' : d > 0.05 ? 'trend-up' : d < -0.05 ? 'trend-down' : '') + '">' + D.fmtSigned(d) + '</strong></td></tr>';
        }).join('') + '</tbody></table></div></section>';

    return [D.lineChart(el.querySelector('[data-chart="evo"]'), labels, [{ label: comp.name, colorVar: '--accent', values: results.map(function (r) { return r.summary.pct; }) }])];
  }

  /* ---------- Comparação ---------- */

  function comparison(ctx) {
    var head = R.pageHeader('Comparação', 'Compare os seus competidores em uma mesma prova.');
    var comps = myCompetitors();
    var ids = comps.map(function (c) { return c.id; });
    var examsWith = myExams().filter(function (e) {
      return S.state.results.some(function (r) { return r.examId === e.id && ids.indexOf(r.competitorId) >= 0; });
    });
    if (!examsWith.length) {
      ctx.el.innerHTML = head + D.emptyState({
        title: 'Ainda não há resultados para comparar',
        text: 'Envie as CIS de pelo menos dois competidores na mesma prova.',
        action: { label: comps.length ? 'Enviar CIS' : 'Cadastrar competidor', href: R.link(comps.length ? 'avaliador/provas' : 'avaliador/competidores') }
      });
      return;
    }
    var exam = S.exam(ctx.params.p);
    if (!exam || examsWith.indexOf(exam) < 0) exam = examsWith[examsWith.length - 1];
    var items = comps.map(function (c) { return { c: c, r: S.findResult(c.id, exam.id) }; })
      .filter(function (x) { return x.r; })
      .map(function (x) {
        return { name: x.c.name, summary: x.r.summary, sub: x.r.data ? D.fmt(x.r.summary.obtained) + ' / ' + D.fmt(x.r.summary.max) + ' · ' + x.r.fileName : 'resultado de demonstração' };
      });

    var picker = '<div class="toolbar no-print"><label class="field grow"><span>Prova</span><select data-exam>' + examsWith.map(function (e) {
      return '<option value="' + e.id + '"' + (e === exam ? ' selected' : '') + '>' + esc(S.examLabel(e)) + ' — ' + D.fmtDate(e.date) + ' — ' + esc(S.modalityLabel(S.modality(e.modalityId))) + '</option>';
    }).join('') + '</select></label></div>';

    ctx.el.innerHTML = R.pageHeader('Comparação', 'Compare os seus competidores em uma mesma prova.', '<button type="button" class="btn btn-primary" data-print>Imprimir / salvar PDF</button>') +
      picker + '<div data-compare></div>';
    var box = ctx.el.querySelector('[data-compare]');
    if (items.length < 2) {
      box.innerHTML = D.emptyState({
        title: 'Só um competidor tem resultado nesta prova',
        text: 'Envie a CIS de outro competidor nesta prova para comparar.',
        action: { label: 'Enviar CIS', href: R.link('avaliador/provas') }
      });
    } else {
      D.renderComparison(box, items).forEach(function (c) { ctx.charts.push(c); });
    }
    ctx.el.querySelector('[data-exam]').addEventListener('change', function () { ctx.navigate('avaliador/comparacao', { p: this.value }); });
    ctx.el.querySelector('[data-print]').addEventListener('click', function () { window.print(); });
  }

  R.register('avaliador', [
    { path: 'competidores', label: 'Competidores', icon: 'people', render: competitors },
    { path: 'provas', label: 'Provas', icon: 'file', render: exams },
    { path: 'desempenho', label: 'Desempenho do competidor', icon: 'chart', render: performance },
    { path: 'comparacao', label: 'Comparação', icon: 'compare', render: comparison }
  ]);

  // Usado apenas pelos testes automatizados locais
  root.DesempenhoWS = { submitCIS: submitCIS };
})(typeof self !== 'undefined' ? self : this);
