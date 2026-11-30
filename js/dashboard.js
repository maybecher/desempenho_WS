/*
 * Cálculo de indicadores e montagem do dashboard de desempenho.
 * Depende de Chart.js (global "Chart").
 */
(function (root) {
  'use strict';

  var EPS = 1e-6;

  /* ---------- Formatação pt-BR ---------- */

  var nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  var nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  function fmt(n) { return (n === null || n === undefined || isNaN(n)) ? '—' : nf2.format(n); }
  function fmtPct(n, decimals) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    return (decimals === 1 ? nf1 : nf2).format(n) + '%';
  }
  function fmtInt(n) { return new Intl.NumberFormat('pt-BR').format(n); }

  function esc(s) {
    return String(s === null || s === undefined ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  /* ---------- Indicadores ---------- */

  function emptyAgg() { return { max: 0, mark: 0, gradedMax: 0, count: 0, graded: 0 }; }

  function addTo(agg, a) {
    agg.max += a.max;
    agg.count += 1;
    if (a.mark !== null) {
      agg.mark += a.mark;
      agg.gradedMax += a.max;
      agg.graded += 1;
    }
  }

  function pctOf(agg) {
    return agg.gradedMax > EPS ? (agg.mark / agg.gradedMax) * 100 : null;
  }

  function computeStats(data) {
    var aspects = data.aspects;
    var total = emptyAgg();
    var byCrit = {}, bySub = {}, bySec = {}, byType = { M: emptyAgg(), J: emptyAgg() };

    aspects.forEach(function (a) {
      addTo(total, a);
      var ck = a.criterionId || '—';
      var sk = a.subId || '—';
      var wk = a.wsos === null ? '—' : String(a.wsos);
      (byCrit[ck] = byCrit[ck] || emptyAgg());
      (bySub[sk] = bySub[sk] || emptyAgg());
      (bySec[wk] = bySec[wk] || emptyAgg());
      addTo(byCrit[ck], a);
      addTo(bySub[sk], a);
      addTo(bySec[wk], a);
      addTo(byType[a.type], a);
    });

    var critNames = {};
    data.criteria.forEach(function (c) { critNames[c.id] = c.name; });
    var subNames = {};
    data.subcriteria.forEach(function (s) { subNames[s.id] = s.name; });
    var secNames = {};
    data.sections.forEach(function (s) { secNames[String(s.id)] = s.name; });

    function list(map, names, labelFn) {
      return Object.keys(map).sort(function (x, y) {
        return x.localeCompare(y, 'pt-BR', { numeric: true });
      }).map(function (k) {
        var agg = map[k];
        return {
          id: k,
          name: names[k] || '',
          label: labelFn(k, names[k]),
          max: agg.max, mark: agg.mark, gradedMax: agg.gradedMax,
          count: agg.count, graded: agg.graded,
          lost: agg.gradedMax - agg.mark,
          pct: pctOf(agg)
        };
      });
    }

    var criteria = list(byCrit, critNames, function (k, n) { return n ? k + ' – ' + n : k; });
    var subcriteria = list(bySub, subNames, function (k, n) { return n ? k + ' – ' + n : k; });
    var sections = list(bySec, secNames, function (k, n) { return n ? k + '. ' + n : 'Seção ' + k; });
    var types = [
      { id: 'M', label: 'Medição', agg: byType.M },
      { id: 'J', label: 'Julgamento', agg: byType.J }
    ].filter(function (t) { return t.agg.count > 0; }).map(function (t) {
      return {
        id: t.id, label: t.label, max: t.agg.max, mark: t.agg.mark, gradedMax: t.agg.gradedMax,
        count: t.agg.count, graded: t.agg.graded, lost: t.agg.gradedMax - t.agg.mark, pct: pctOf(t.agg)
      };
    });

    var graded = aspects.filter(function (a) { return a.mark !== null; });
    graded.forEach(function (a) { a.lost = a.max - a.mark; });
    aspects.forEach(function (a) {
      if (a.mark === null) a.lost = null;
      a.pct = (a.mark !== null && a.max > EPS) ? (a.mark / a.max) * 100 : null;
    });

    var zeroed = graded.filter(function (a) { return a.max > EPS && Math.abs(a.mark) < EPS; });
    var full = graded.filter(function (a) { return a.max > EPS && Math.abs(a.mark - a.max) < EPS; });
    var losses = graded.filter(function (a) { return a.lost > EPS; }).sort(function (x, y) {
      return y.lost - x.lost || x.row - y.row;
    });

    return {
      totalMax: total.max,
      gradedMax: total.gradedMax,
      obtained: total.mark,
      lost: total.gradedMax - total.mark,
      pct: pctOf(total),
      aspectCount: aspects.length,
      gradedCount: graded.length,
      pendingCount: aspects.length - graded.length,
      criteria: criteria,
      subcriteria: subcriteria,
      sections: sections,
      types: types,
      zeroed: zeroed,
      full: full,
      losses: losses,
      subNames: subNames,
      critNames: critNames,
      secNames: secNames
    };
  }

  /* ---------- Gráficos ---------- */

  // Plugin que escreve o valor em % na ponta de cada barra
  var pctLabels = {
    id: 'pctLabels',
    afterDatasetsDraw: function (chart, args, opts) {
      if (opts && opts.display === false) return;
      var ctx = chart.ctx;
      var horizontal = chart.options.indexAxis === 'y';
      ctx.save();
      ctx.font = '600 12px ' + (cssVar('--font') || 'sans-serif');
      ctx.fillStyle = cssVar('--text') || '#1f2933';
      chart.data.datasets.forEach(function (ds, di) {
        var meta = chart.getDatasetMeta(di);
        if (meta.hidden) return;
        meta.data.forEach(function (el, i) {
          var v = ds.data[i];
          if (v === null || v === undefined) return;
          var label = fmtPct(v, 1);
          if (horizontal) {
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(label, el.x + 6, el.y);
          } else {
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(label, el.x, el.y - 4);
          }
        });
      });
      ctx.restore();
    }
  };

  function baseOptions(horizontal) {
    var grid = cssVar('--grid') || '#e5e7eb';
    var muted = cssVar('--text-muted') || '#52606d';
    var valueAxis = {
      min: 0, max: 100,
      grid: { color: grid, drawTicks: false },
      border: { display: false },
      ticks: { color: muted, padding: 6, stepSize: 25, callback: function (v) { return v + '%'; } }
    };
    var catAxis = {
      grid: { display: false },
      border: { color: grid },
      ticks: { color: muted, autoSkip: false, font: { size: 12 } }
    };
    return {
      indexAxis: horizontal ? 'y' : 'x',
      responsive: true,
      maintainAspectRatio: false,
      devicePixelRatio: Math.max(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1),
      animation: { duration: 300 },
      layout: { padding: horizontal ? { right: 52 } : { top: 22 } },
      scales: horizontal ? { x: valueAxis, y: catAxis } : { x: catAxis, y: valueAxis },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: cssVar('--tooltip-bg') || '#1f2933',
          titleColor: cssVar('--tooltip-text') || '#fff',
          bodyColor: cssVar('--tooltip-text') || '#fff',
          padding: 10,
          displayColors: false
        }
      }
    };
  }

  function truncate(s, n) {
    s = String(s || '');
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  /**
   * Gráfico de barras de aproveitamento (%) de uma única série.
   * items: [{label, pct, mark, gradedMax}]
   */
  function barChart(canvas, items, horizontal, labelMax) {
    var accent = cssVar('--accent') || '#257de0';
    var opts = baseOptions(horizontal);
    opts.plugins.tooltip.callbacks = {
      title: function (ctx) { return items[ctx[0].dataIndex].label; },
      label: function (ctx) {
        var it = items[ctx.dataIndex];
        return ['Aproveitamento: ' + fmtPct(it.pct, 2), 'Nota: ' + fmt(it.mark) + ' de ' + fmt(it.gradedMax)];
      }
    };
    return new Chart(canvas, {
      type: 'bar',
      data: {
        labels: items.map(function (it) { return truncate(it.label, labelMax || 40); }),
        datasets: [{
          data: items.map(function (it) { return it.pct === null ? null : round2(it.pct); }),
          backgroundColor: accent,
          hoverBackgroundColor: cssVar('--accent-strong') || accent,
          colorVar: '--accent',
          hoverColorVar: '--accent-strong',
          borderRadius: 4,
          borderSkipped: 'start',
          maxBarThickness: horizontal ? 22 : 56,
          categoryPercentage: 0.8,
          barPercentage: 0.9
        }]
      },
      options: opts,
      plugins: [pctLabels]
    });
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  /* ---------- Blocos HTML ---------- */

  function itemsHtml(a) {
    var html = '';
    if (a.items.length) {
      html += '<ul class="items">' + a.items.map(function (it) {
        return '<li><span>' + esc(it.text) + '</span>' +
          (it.value !== null && !isNaN(it.value) ? '<span class="item-value">' + fmt(it.value) + '</span>' : '') +
          '</li>';
      }).join('') + '</ul>';
    }
    if (a.type === 'J' && a.scale.length) {
      html += '<div class="scale"><p class="scale-title">Escala de julgamento' +
        (a.level !== null ? ' — nível atingido: <strong>' + a.level + '</strong>' : '') + '</p><ol class="scale-list">' +
        a.scale.map(function (s) {
          var current = a.level !== null && levelMatch(a, s);
          return '<li class="' + (current ? 'current' : '') + '"><span class="scale-score">' + esc(s.score) + '</span><span>' + esc(s.description) + '</span></li>';
        }).join('') + '</ol></div>';
    }
    if (!html) html = '<p class="muted">Sem itens detalhados na coluna G.</p>';
    return html;
  }

  function levelMatch(a, s) {
    return s.description === a.levelDescription;
  }

  function typeBadge(t) {
    return '<span class="badge badge-' + t.toLowerCase() + '" title="' + (t === 'M' ? 'Medição' : 'Julgamento') + '">' + t + '</span>';
  }

  function subLabel(stats, id) {
    if (!id) return '—';
    return esc(id) + (stats.subNames[id] ? ' <span class="muted">' + esc(stats.subNames[id]) + '</span>' : '');
  }

  function card(label, value, sub, extraClass) {
    return '<div class="card ' + (extraClass || '') + '"><div class="card-label">' + label + '</div>' +
      '<div class="card-value">' + value + '</div>' + (sub ? '<div class="card-sub">' + sub + '</div>' : '') + '</div>';
  }

  function performanceBand(p) {
    if (p >= 85) return 'excelente';
    if (p >= 70) return 'bom';
    if (p >= 50) return 'intermediário';
    return 'abaixo do esperado';
  }

  function aspectList(stats, list, emptyMsg) {
    if (!list.length) return '<p class="muted">' + emptyMsg + '</p>';
    return '<ul class="aspect-list">' + list.map(function (a) {
      return '<li>' + typeBadge(a.type) + '<span class="aspect-sub">' + esc(a.subId || '—') + '</span>' +
        '<span class="aspect-desc">' + esc(a.description) + '</span>' +
        '<span class="aspect-mark">' + fmt(a.mark) + ' / ' + fmt(a.max) + '</span></li>';
    }).join('') + '</ul>';
  }

  /* ---------- "O que precisa melhorar" (regras) ---------- */

  function improvementHtml(stats) {
    var html = '';
    var p = stats.pct;
    html += '<p>Aproveitamento geral de <strong>' + fmtPct(p, 2) + '</strong> (' + fmt(stats.obtained) + ' de ' +
      fmt(stats.gradedMax) + ' pontos), considerado <strong>' + performanceBand(p) + '</strong>. Foram perdidos <strong>' +
      fmt(stats.lost) + '</strong> pontos em ' + fmtInt(stats.losses.length) + ' aspectos.</p>';

    var subs = stats.subcriteria.filter(function (s) { return s.pct !== null && s.id !== '—'; });
    var weakSubs = subs.slice().sort(function (a, b) { return a.pct - b.pct || b.lost - a.lost; })
      .filter(function (s) { return s.pct < 100 - EPS; }).slice(0, 3);
    var secs = stats.sections.filter(function (s) { return s.pct !== null && s.id !== '—'; });
    var weakSecs = secs.slice().sort(function (a, b) { return a.pct - b.pct || b.lost - a.lost; })
      .filter(function (s) { return s.pct < 100 - EPS; }).slice(0, 2);

    html += '<div class="improve-grid">';
    html += '<div><h4>Subcritérios com menor aproveitamento</h4>';
    if (weakSubs.length) {
      html += '<ol class="rank-simple">' + weakSubs.map(function (s) {
        return '<li><strong>' + esc(s.label) + '</strong>: ' + fmtPct(s.pct, 1) + ' — ' + fmt(s.lost) + ' pontos perdidos.</li>';
      }).join('') + '</ol>';
    } else {
      html += '<p class="muted">Todos os subcritérios atingiram a nota máxima.</p>';
    }
    html += '</div><div><h4>Seções WSOS com menor aproveitamento</h4>';
    if (weakSecs.length) {
      html += '<ol class="rank-simple">' + weakSecs.map(function (s) {
        return '<li><strong>' + esc(s.label) + '</strong>: ' + fmtPct(s.pct, 1) + ' — ' + fmt(s.lost) + ' pontos perdidos.</li>';
      }).join('') + '</ol>';
    } else {
      html += '<p class="muted">Todas as seções WSOS atingiram a nota máxima.</p>';
    }
    html += '</div></div>';

    var prio = stats.losses.slice(0, 10);
    html += '<h4>Aspectos prioritários para revisar</h4>';
    if (prio.length) {
      html += '<p class="muted">Ordenados pela maior perda de pontos' +
        (stats.losses.length > prio.length ? ' (os ' + prio.length + ' primeiros de ' + stats.losses.length + ')' : '') + '.</p>';
      html += '<ol class="priority">' + prio.map(function (a) {
        var body = '';
        if (a.type === 'J') {
          var top = a.scale.length ? a.scale.reduce(function (m, s) { return s.score > m.score ? s : m; }, a.scale[0]) : null;
          if (a.levelDescription) body += '<p><span class="tag">Nível atual (' + a.level + ')</span> ' + esc(a.levelDescription) + '</p>';
          if (top && top.description !== a.levelDescription) body += '<p><span class="tag tag-goal">Para chegar ao nível ' + esc(top.score) + '</span> ' + esc(top.description) + '</p>';
        }
        if (a.items.length) {
          body += '<p class="items-title">Itens para revisar:</p><ul class="items">' + a.items.map(function (it) {
            return '<li><span>' + esc(it.text) + '</span>' +
              (it.value !== null && !isNaN(it.value) ? '<span class="item-value">' + fmt(it.value) + '</span>' : '') + '</li>';
          }).join('') + '</ul>';
        }
        return '<li><div class="priority-head">' + typeBadge(a.type) + '<span class="aspect-sub">' + esc(a.subId || '—') + '</span>' +
          '<span class="aspect-desc">' + esc(a.description) + '</span><span class="priority-loss">−' + fmt(a.lost) + ' pts</span></div>' +
          '<div class="priority-meta">Nota ' + fmt(a.mark) + ' de ' + fmt(a.max) + (a.wsos !== null ? ' · WSOS ' + esc(a.wsos) : '') + ' · linha ' + a.row + '</div>' +
          body + '</li>';
      }).join('') + '</ol>';
    } else {
      html += '<p class="muted">Nenhum aspecto com perda de pontos.</p>';
    }

    var strong = subs.filter(function (s) { return s.pct > 85; }).sort(function (a, b) { return b.pct - a.pct; });
    html += '<h4>Pontos fortes</h4>';
    if (strong.length) {
      html += '<ul class="strengths">' + strong.map(function (s) {
        return '<li><strong>' + esc(s.label) + '</strong>: ' + fmtPct(s.pct, 1) + '</li>';
      }).join('') + '</ul>';
    } else {
      html += '<p class="muted">Nenhum subcritério ficou acima de 85% de aproveitamento.</p>';
    }
    if (stats.full.length) {
      html += '<p>Além disso, <strong>' + fmtInt(stats.full.length) + '</strong> aspectos receberam a nota máxima.</p>';
    }
    return html;
  }

  /* ---------- Tabela completa ---------- */

  var COLUMNS = [
    { key: 'subId', label: 'Subcritério', type: 'text' },
    { key: 'type', label: 'Tipo', type: 'text' },
    { key: 'description', label: 'Descrição', type: 'text' },
    { key: 'wsos', label: 'WSOS', type: 'num' },
    { key: 'max', label: 'Máx.', type: 'num' },
    { key: 'mark', label: 'Obtida', type: 'num' },
    { key: 'lost', label: 'Perdidos', type: 'num' },
    { key: 'pct', label: '%', type: 'num' }
  ];

  function normalize(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  function setupTable(root, data, stats) {
    var state = { key: null, dir: 1 };
    var q = root.querySelector('[data-f="q"]');
    var fc = root.querySelector('[data-f="crit"]');
    var fs = root.querySelector('[data-f="sub"]');
    var ft = root.querySelector('[data-f="type"]');
    var fw = root.querySelector('[data-f="wsos"]');
    var tbody = root.querySelector('tbody');
    var count = root.querySelector('[data-count]');
    var head = root.querySelector('thead tr');

    function fillSubs() {
      var crit = fc.value;
      var current = fs.value;
      var opts = stats.subcriteria.filter(function (s) {
        return s.id !== '—' && (!crit || s.id.charAt(0) === crit);
      });
      fs.innerHTML = '<option value="">Todos</option>' + opts.map(function (s) {
        return '<option value="' + esc(s.id) + '">' + esc(truncate(s.label, 48)) + '</option>';
      }).join('');
      if (opts.some(function (s) { return s.id === current; })) fs.value = current;
    }

    function render() {
      var term = normalize(q.value.trim());
      var rows = data.aspects.filter(function (a) {
        if (fc.value && a.criterionId !== fc.value) return false;
        if (fs.value && a.subId !== fs.value) return false;
        if (ft.value && a.type !== ft.value) return false;
        if (fw.value && String(a.wsos) !== fw.value) return false;
        if (term) {
          var hay = normalize([a.subId, stats.subNames[a.subId], a.description, a.items.map(function (i) { return i.raw; }).join(' ')].join(' '));
          if (hay.indexOf(term) < 0) return false;
        }
        return true;
      });
      if (state.key) {
        var col = COLUMNS.filter(function (c) { return c.key === state.key; })[0];
        rows.sort(function (x, y) {
          var a = x[state.key], b = y[state.key];
          if (a === null || a === undefined) return 1;
          if (b === null || b === undefined) return -1;
          var r = col.type === 'num' ? a - b : String(a).localeCompare(String(b), 'pt-BR', { numeric: true });
          return r * state.dir || x.row - y.row;
        });
      }
      tbody.innerHTML = rows.length ? rows.map(function (a) {
        return '<tr' + (a.mark === null ? ' class="pending"' : '') + '><td>' + esc(a.subId || '—') + '</td><td>' + typeBadge(a.type) + '</td>' +
          '<td class="desc">' + esc(a.description) + '</td><td class="num">' + (a.wsos === null ? '—' : esc(a.wsos)) + '</td>' +
          '<td class="num">' + fmt(a.max) + '</td><td class="num">' + (a.mark === null ? '<span class="muted">não lançada</span>' : fmt(a.mark)) + '</td>' +
          '<td class="num">' + fmt(a.lost) + '</td><td class="num">' + fmtPct(a.pct, 1) + '</td></tr>';
      }).join('') : '<tr><td colspan="8" class="muted center">Nenhum aspecto encontrado com esses filtros.</td></tr>';
      count.textContent = fmtInt(rows.length) + ' de ' + fmtInt(data.aspects.length) + ' aspectos';
      Array.prototype.forEach.call(head.children, function (th) {
        var k = th.getAttribute('data-key');
        th.setAttribute('aria-sort', k === state.key ? (state.dir === 1 ? 'ascending' : 'descending') : 'none');
      });
    }

    head.addEventListener('click', function (e) {
      var th = e.target.closest('th');
      if (!th) return;
      var k = th.getAttribute('data-key');
      if (state.key === k) {
        if (state.dir === 1) state.dir = -1; else { state.key = null; state.dir = 1; }
      } else { state.key = k; state.dir = 1; }
      render();
    });
    head.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('th')) { e.preventDefault(); e.target.click(); }
    });
    q.addEventListener('input', render);
    fc.addEventListener('change', function () { fillSubs(); render(); });
    [fs, ft, fw].forEach(function (el) { el.addEventListener('change', render); });
    root.querySelector('[data-f="clear"]').addEventListener('click', function () {
      q.value = ''; fc.value = ''; ft.value = ''; fw.value = ''; fillSubs(); fs.value = ''; render();
    });

    fillSubs();
    render();
  }

  /* ---------- Dashboard do competidor ---------- */

  function renderDashboard(container, entry, handlers) {
    var data = entry.data;
    var stats = entry.stats;
    var charts = [];

    var pendingNote = stats.pendingCount > 0
      ? '<div class="notice notice-warn" role="status"><strong>' + fmtInt(stats.pendingCount) + ' de ' + fmtInt(stats.aspectCount) +
        ' aspectos estão sem nota lançada</strong> na coluna M. Eles não entram no cálculo: o aproveitamento considera apenas os ' +
        fmtInt(stats.gradedCount) + ' aspectos avaliados (' + fmt(stats.gradedMax) + ' de ' + fmt(stats.totalMax) + ' pontos possíveis).</div>'
      : '';

    var critOptions = stats.criteria.filter(function (c) { return c.id !== '—'; }).map(function (c) {
      return '<option value="' + esc(c.id) + '">' + esc(c.label) + '</option>';
    }).join('');
    var wsosOptions = stats.sections.filter(function (s) { return s.id !== '—'; }).map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc(truncate(s.label, 48)) + '</option>';
    }).join('');

    var subChartHeight = Math.max(160, stats.subcriteria.length * 34 + 40);
    var secChartHeight = Math.max(160, stats.sections.length * 38 + 40);

    container.innerHTML =
      '<header class="dash-header">' +
        '<div class="dash-title">' +
          '<p class="eyebrow">Relatório de desempenho</p>' +
          '<h2>' + esc(data.title || 'Prova sem título') + '</h2>' +
          '<p class="muted file-name">Arquivo: ' + esc(data.fileName) + '</p>' +
        '</div>' +
        '<div class="dash-actions">' +
          '<label class="field"><span>Nome do competidor</span>' +
            '<input type="text" data-name maxlength="80" placeholder="Digite o nome (opcional)" value="' + esc(entry.name) + '"></label>' +
          '<div class="btn-row">' +
            '<button type="button" class="btn btn-primary" data-print>Imprimir / salvar PDF</button>' +
            '<button type="button" class="btn btn-ghost" data-remove>Remover arquivo</button>' +
          '</div>' +
        '</div>' +
        '<p class="print-only print-name" data-print-name>' + (entry.name ? 'Competidor: ' + esc(entry.name) : '') + '</p>' +
      '</header>' +
      pendingNote +
      '<section class="cards" aria-label="Resumo">' +
        card('Nota obtida', fmt(stats.obtained) + '<span class="of"> / ' + fmt(stats.gradedMax) + '</span>',
          stats.pendingCount ? 'Nota máxima da prova: ' + fmt(stats.totalMax) : 'Nota máxima da prova', 'card-main') +
        card('Aproveitamento', fmtPct(stats.pct, 2), performanceBand(stats.pct)) +
        card('Pontos perdidos', fmt(stats.lost), fmtInt(stats.losses.length) + ' aspectos com perda') +
        card('Aspectos zerados', fmtInt(stats.zeroed.length), 'de ' + fmtInt(stats.gradedCount) + ' avaliados') +
        card('Com nota máxima', fmtInt(stats.full.length), 'de ' + fmtInt(stats.gradedCount) + ' avaliados') +
      '</section>' +
      '<section class="panel-grid charts">' +
        '<article class="panel"><h3>Aproveitamento por critério</h3><div class="chart-box" style="height:260px"><canvas data-chart="crit" role="img" aria-label="Gráfico de aproveitamento por critério"></canvas></div></article>' +
        '<article class="panel"><h3>Medição × Julgamento</h3><div class="chart-box" style="height:260px"><canvas data-chart="type" role="img" aria-label="Gráfico de aproveitamento por tipo de aspecto"></canvas></div></article>' +
        '<article class="panel span-2"><h3>Aproveitamento por subcritério</h3><div class="chart-box" style="height:' + subChartHeight + 'px"><canvas data-chart="sub" role="img" aria-label="Gráfico de aproveitamento por subcritério"></canvas></div></article>' +
        '<article class="panel span-2"><h3>Aproveitamento por seção WSOS</h3><div class="chart-box" style="height:' + secChartHeight + 'px"><canvas data-chart="sec" role="img" aria-label="Gráfico de aproveitamento por seção WSOS"></canvas></div></article>' +
      '</section>' +
      '<section class="panel">' +
        '<h3>Os 10 aspectos com mais pontos perdidos</h3>' +
        rankingHtml(stats) +
      '</section>' +
      '<section class="panel-grid">' +
        '<article class="panel"><h3>Aspectos zerados <span class="count">' + fmtInt(stats.zeroed.length) + '</span></h3>' +
          aspectList(stats, stats.zeroed, 'Nenhum aspecto ficou com nota zero.') + '</article>' +
        '<article class="panel"><h3>Aspectos com nota máxima <span class="count">' + fmtInt(stats.full.length) + '</span></h3>' +
          aspectList(stats, stats.full, 'Nenhum aspecto recebeu a nota máxima.') + '</article>' +
      '</section>' +
      '<section class="panel improve">' +
        '<h3>O que precisa melhorar</h3>' + improvementHtml(stats) +
      '</section>' +
      '<section class="panel table-panel">' +
        '<h3>Todos os aspectos</h3>' +
        '<div class="filters">' +
          '<label class="field grow"><span>Buscar</span><input type="search" data-f="q" placeholder="Descrição, subcritério ou item"></label>' +
          '<label class="field"><span>Critério</span><select data-f="crit"><option value="">Todos</option>' + critOptions + '</select></label>' +
          '<label class="field"><span>Subcritério</span><select data-f="sub"></select></label>' +
          '<label class="field"><span>Tipo</span><select data-f="type"><option value="">Todos</option><option value="M">Medição (M)</option><option value="J">Julgamento (J)</option></select></label>' +
          '<label class="field"><span>WSOS</span><select data-f="wsos"><option value="">Todas</option>' + wsosOptions + '</select></label>' +
          '<button type="button" class="btn btn-ghost" data-f="clear">Limpar</button>' +
        '</div>' +
        '<p class="muted small" data-count></p>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr>' +
          COLUMNS.map(function (c) {
            return '<th scope="col" tabindex="0" data-key="' + c.key + '" class="' + (c.type === 'num' ? 'num' : '') + '">' + c.label + '<span class="sort-ind" aria-hidden="true"></span></th>';
          }).join('') +
        '</tr></thead><tbody></tbody></table></div>' +
      '</section>';

    // Gráficos
    var q = function (sel) { return container.querySelector(sel); };
    charts.push(barChart(q('[data-chart="crit"]'), stats.criteria.filter(function (c) { return c.pct !== null; }), false, 24));
    charts.push(barChart(q('[data-chart="type"]'), stats.types.filter(function (c) { return c.pct !== null; }), false, 24));
    charts.push(barChart(q('[data-chart="sub"]'), stats.subcriteria.filter(function (c) { return c.pct !== null; }), true, 44));
    charts.push(barChart(q('[data-chart="sec"]'), stats.sections.filter(function (c) { return c.pct !== null; }), true, 52));

    // Ranking: expandir itens
    container.querySelectorAll('[data-toggle]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var target = container.querySelector('#' + btn.getAttribute('aria-controls'));
        var open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        btn.textContent = open ? 'Ver itens' : 'Ocultar itens';
        target.hidden = open;
      });
    });

    setupTable(q('.table-panel'), data, stats);

    var nameInput = q('[data-name]');
    nameInput.addEventListener('input', function () {
      entry.name = nameInput.value.trim();
      q('[data-print-name]').textContent = entry.name ? 'Competidor: ' + entry.name : '';
      if (handlers && handlers.onRename) handlers.onRename(entry);
    });
    q('[data-print]').addEventListener('click', function () { window.print(); });
    q('[data-remove]').addEventListener('click', function () {
      if (handlers && handlers.onRemove) handlers.onRemove(entry);
    });

    return charts;
  }

  var rankingSeq = 0;
  function rankingHtml(stats) {
    var top = stats.losses.slice(0, 10);
    if (!top.length) return '<p class="muted">Nenhum aspecto com perda de pontos.</p>';
    return '<ol class="ranking">' + top.map(function (a, i) {
      var id = 'rk-' + (++rankingSeq);
      return '<li class="ranking-item">' +
        '<div class="ranking-row">' +
          '<span class="ranking-pos">' + (i + 1) + '</span>' +
          '<div class="ranking-main">' +
            '<div class="ranking-sub">' + typeBadge(a.type) + ' ' + subLabel(stats, a.subId) + '</div>' +
            '<div class="ranking-desc">' + esc(a.description) + '</div>' +
          '</div>' +
          '<div class="ranking-nums"><span class="ranking-loss">−' + fmt(a.lost) + '</span><span class="muted small">' + fmt(a.mark) + ' / ' + fmt(a.max) + '</span></div>' +
          '<button type="button" class="btn btn-small" data-toggle aria-expanded="false" aria-controls="' + id + '">Ver itens</button>' +
        '</div>' +
        '<div class="ranking-details" id="' + id + '" hidden>' + itemsHtml(a) + '</div>' +
      '</li>';
    }).join('') + '</ol>';
  }

  /* ---------- Comparação ---------- */

  function seriesColors() {
    var out = [];
    for (var i = 1; i <= 8; i++) out.push(cssVar('--series-' + i));
    return out;
  }

  function renderComparison(container, entries, displayName) {
    var charts = [];
    var colors = seriesColors();
    var shown = entries.slice(0, 8);
    var titles = {};
    entries.forEach(function (e) { titles[e.data.title || ''] = true; });
    var mixed = Object.keys(titles).length > 1;

    function dims(kind) {
      var map = {};
      var order = [];
      shown.forEach(function (e) {
        e.stats[kind].forEach(function (d) {
          if (d.id === '—') return;
          if (!map[d.id]) { map[d.id] = d.label; order.push(d.id); }
        });
      });
      order.sort(function (a, b) { return a.localeCompare(b, 'pt-BR', { numeric: true }); });
      return order.map(function (id) { return { id: id, label: map[id] }; });
    }

    function valueFor(e, kind, id) {
      var d = e.stats[kind].filter(function (x) { return x.id === id; })[0];
      return d ? d.pct : null;
    }

    function tableHtml(kind, title) {
      var ds = dims(kind);
      return '<div class="table-wrap"><table class="data-table compare-table"><thead><tr><th scope="col">' + title + '</th>' +
        shown.map(function (e, i) {
          return '<th scope="col" class="num"><span class="swatch" style="background:' + colors[i] + '"></span>' + esc(displayName(e)) + '</th>';
        }).join('') + '</tr></thead><tbody>' +
        ds.map(function (d) {
          var vals = shown.map(function (e) { return valueFor(e, kind, d.id); });
          var best = Math.max.apply(null, vals.filter(function (v) { return v !== null; }));
          return '<tr><th scope="row">' + esc(d.label) + '</th>' + vals.map(function (v) {
            return '<td class="num' + (v !== null && shown.length > 1 && Math.abs(v - best) < EPS ? ' best' : '') + '">' + fmtPct(v, 1) + '</td>';
          }).join('') + '</tr>';
        }).join('') +
        '<tr class="total"><th scope="row">Geral</th>' + shown.map(function (e) {
          return '<td class="num">' + fmtPct(e.stats.pct, 2) + '</td>';
        }).join('') + '</tr>' +
        '</tbody></table></div>';
    }

    var summary = '<div class="cards compare-cards">' + shown.map(function (e, i) {
      return '<div class="card"><div class="card-label"><span class="swatch" style="background:' + colors[i] + '"></span>' + esc(displayName(e)) + '</div>' +
        '<div class="card-value">' + fmtPct(e.stats.pct, 2) + '</div><div class="card-sub">' + fmt(e.stats.obtained) + ' / ' + fmt(e.stats.gradedMax) + ' · ' + esc(e.data.fileName) + '</div></div>';
    }).join('') + '</div>';

    var critDims = dims('criteria');
    var secDims = dims('sections');

    container.innerHTML =
      '<header class="dash-header"><div class="dash-title"><p class="eyebrow">Comparação da sessão</p><h2>Comparação entre competidores</h2>' +
      '<p class="muted">' + fmtInt(entries.length) + ' arquivos carregados. Os dados ficam apenas nesta aba do navegador.</p></div>' +
      '<div class="dash-actions"><div class="btn-row"><button type="button" class="btn btn-primary" data-print>Imprimir / salvar PDF</button></div></div></header>' +
      (mixed ? '<div class="notice notice-warn" role="status">Os arquivos carregados são de provas diferentes (título na célula A1 diferente). A comparação junta critérios e seções pela letra e pelo número.</div>' : '') +
      (entries.length > 8 ? '<div class="notice" role="status">A comparação mostra os 8 primeiros competidores carregados.</div>' : '') +
      summary +
      '<section class="panel"><h3>Aproveitamento por critério</h3>' +
        '<div class="chart-box" style="height:' + Math.max(280, critDims.length * 40 + 120) + 'px"><canvas data-chart="ccrit" role="img" aria-label="Comparação por critério"></canvas></div>' +
        tableHtml('criteria', 'Critério') + '</section>' +
      '<section class="panel"><h3>Aproveitamento por seção WSOS</h3>' +
        '<div class="chart-box" style="height:' + Math.max(320, secDims.length * shown.length * 16 + 120) + 'px"><canvas data-chart="csec" role="img" aria-label="Comparação por seção WSOS"></canvas></div>' +
        tableHtml('sections', 'Seção WSOS') + '</section>';

    function groupedChart(canvas, ds, kind, horizontal) {
      var opts = baseOptions(horizontal);
      opts.plugins.legend = {
        display: true, position: 'top', align: 'start',
        labels: { color: cssVar('--text'), boxWidth: 12, boxHeight: 12, useBorderRadius: true, borderRadius: 3 }
      };
      opts.plugins.pctLabels = { display: shown.length <= 3 };
      opts.plugins.tooltip.displayColors = true;
      opts.plugins.tooltip.callbacks = {
        title: function (ctx) { return ds[ctx[0].dataIndex].label; },
        label: function (ctx) { return ctx.dataset.label + ': ' + fmtPct(ctx.raw, 2); }
      };
      return new Chart(canvas, {
        type: 'bar',
        data: {
          labels: ds.map(function (d) { return truncate(d.label, horizontal ? 46 : 26); }),
          datasets: shown.map(function (e, i) {
            return {
              label: displayName(e),
              data: ds.map(function (d) { var v = valueFor(e, kind, d.id); return v === null ? null : round2(v); }),
              backgroundColor: colors[i],
              colorVar: '--series-' + (i + 1),
              borderColor: cssVar('--surface'),
              borderColorVar: '--surface',
              borderWidth: horizontal ? { top: 1, bottom: 1 } : { left: 1, right: 1 },
              borderRadius: 4,
              borderSkipped: 'start',
              maxBarThickness: 28,
              categoryPercentage: 0.8,
              barPercentage: 0.92
            };
          })
        },
        options: opts,
        plugins: [pctLabels]
      });
    }

    charts.push(groupedChart(container.querySelector('[data-chart="ccrit"]'), critDims, 'criteria', false));
    charts.push(groupedChart(container.querySelector('[data-chart="csec"]'), secDims, 'sections', true));
    container.querySelector('[data-print]').addEventListener('click', function () { window.print(); });
    return charts;
  }

  /** Reaplica as cores do tema atual (tela, tema escuro ou impressão) aos gráficos. */
  function restyleCharts(charts) {
    var grid = cssVar('--grid');
    var muted = cssVar('--text-muted');
    charts.forEach(function (chart) {
      var o = chart.options;
      Object.keys(o.scales || {}).forEach(function (k) {
        var s = o.scales[k];
        if (s.ticks) s.ticks.color = muted;
        if (s.grid && s.grid.display !== false) s.grid.color = grid;
        if (s.border) s.border.color = grid;
      });
      if (o.plugins.legend && o.plugins.legend.labels) o.plugins.legend.labels.color = cssVar('--text');
      o.plugins.tooltip.backgroundColor = cssVar('--tooltip-bg');
      o.plugins.tooltip.titleColor = cssVar('--tooltip-text');
      o.plugins.tooltip.bodyColor = cssVar('--tooltip-text');
      chart.data.datasets.forEach(function (ds, i) {
        if (ds.colorVar) ds.backgroundColor = cssVar(ds.colorVar);
        if (ds.hoverColorVar) ds.hoverBackgroundColor = cssVar(ds.hoverColorVar);
        if (ds.borderColorVar) ds.borderColor = cssVar(ds.borderColorVar);
      });
      chart.update('none');
    });
  }

  root.Dashboard = {
    restyleCharts: restyleCharts,
    computeStats: computeStats,
    renderDashboard: renderDashboard,
    renderComparison: renderComparison,
    fmt: fmt,
    fmtPct: fmtPct,
    esc: esc
  };
})(typeof self !== 'undefined' ? self : this);
