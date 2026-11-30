/*
 * Controle da página: carregamento de arquivos, abas e sessão.
 * Nada é salvo: os dados ficam apenas na memória desta aba.
 */
(function () {
  'use strict';

  var entries = [];      // { id, data, stats, name, charts, rendered, panel }
  var active = 'home';
  var seq = 0;
  var compareCharts = [];

  var els = {
    tabs: document.getElementById('tabs'),
    home: document.getElementById('home'),
    panels: document.getElementById('panels'),
    compare: document.getElementById('compare'),
    drop: document.getElementById('dropzone'),
    input: document.getElementById('file-input'),
    messages: document.getElementById('messages'),
    loaded: document.getElementById('loaded-list'),
    addBtn: document.getElementById('add-file')
  };

  function displayName(entry) {
    return entry.name || ('Competidor ' + entry.index);
  }

  /* ---------- Mensagens ---------- */

  function showMessage(kind, title, details) {
    var div = document.createElement('div');
    div.className = 'notice ' + (kind === 'error' ? 'notice-error' : 'notice-ok');
    div.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    var html = '<strong>' + Dashboard.esc(title) + '</strong>';
    if (details && details.length) {
      html += '<ul>' + details.slice(0, 20).map(function (d) { return '<li>' + Dashboard.esc(d) + '</li>'; }).join('') + '</ul>';
      if (details.length > 20) html += '<p>… e mais ' + (details.length - 20) + ' problemas.</p>';
    }
    html += '<button type="button" class="notice-close" aria-label="Fechar mensagem">×</button>';
    div.innerHTML = html;
    div.querySelector('.notice-close').addEventListener('click', function () { div.remove(); });
    els.messages.appendChild(div);
  }

  function clearMessages() { els.messages.innerHTML = ''; }

  /* ---------- Leitura dos arquivos ---------- */

  function readFile(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new Error('Não foi possível ler o arquivo.')); };
      reader.readAsArrayBuffer(file);
    });
  }

  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    clearMessages();
    var lastId = null;
    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
          showMessage('error', file.name + ': formato não suportado. Selecione um arquivo Excel (.xlsx).');
          return;
        }
        return readFile(file).then(function (buffer) {
          var id = addWorkbook(buffer, file.name);
          if (id) lastId = id;
        }).catch(function (err) {
          showMessage('error', file.name + ': ' + err.message);
        });
      });
    });
    chain.then(function () {
      els.input.value = '';
      if (lastId) activate(lastId);
    });
  }

  /** Processa o conteúdo do arquivo. Retorna o id da nova entrada ou null. */
  function addWorkbook(buffer, fileName) {
    var data;
    try {
      data = CISParser.parseWorkbook(buffer, fileName);
    } catch (err) {
      if (err instanceof CISParser.CISError) {
        showMessage('error', fileName + ': ' + err.message, err.details);
      } else {
        showMessage('error', fileName + ': erro inesperado ao ler a planilha (' + err.message + ').');
      }
      return null;
    }
    seq += 1;
    var entry = {
      id: 'c' + seq,
      index: seq,
      data: data,
      stats: Dashboard.computeStats(data),
      name: '',
      charts: [],
      rendered: false,
      panel: null
    };
    var panel = document.createElement('div');
    panel.className = 'view dashboard';
    panel.id = 'view-' + entry.id;
    panel.hidden = true;
    els.panels.appendChild(panel);
    entry.panel = panel;
    entries.push(entry);
    renderTabs();
    renderLoadedList();
    return entry.id;
  }

  /* ---------- Abas ---------- */

  function renderTabs() {
    var html = '<button type="button" role="tab" class="tab" data-tab="home">Início</button>';
    entries.forEach(function (e) {
      html += '<button type="button" role="tab" class="tab" data-tab="' + e.id + '" title="' + Dashboard.esc(e.data.fileName) + '">' +
        Dashboard.esc(displayName(e)) + '</button>';
    });
    if (entries.length >= 2) {
      html += '<button type="button" role="tab" class="tab tab-compare" data-tab="compare">Comparação</button>';
    }
    els.tabs.innerHTML = html;
    markActiveTab();
  }

  function markActiveTab() {
    Array.prototype.forEach.call(els.tabs.children, function (btn) {
      var on = btn.getAttribute('data-tab') === active;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  }

  function renderLoadedList() {
    if (!entries.length) {
      els.loaded.innerHTML = '';
      els.loaded.hidden = true;
      return;
    }
    els.loaded.hidden = false;
    els.loaded.innerHTML = '<h3>Arquivos nesta sessão</h3><ul>' + entries.map(function (e) {
      return '<li><button type="button" class="link" data-open="' + e.id + '">' + Dashboard.esc(displayName(e)) + '</button>' +
        '<span class="muted"> · ' + Dashboard.esc(e.data.fileName) + ' · ' + Dashboard.fmtPct(e.stats.pct, 2) + '</span></li>';
    }).join('') + '</ul>';
  }

  function destroyCharts(list) {
    list.forEach(function (c) { try { c.destroy(); } catch (e) { /* ignorado */ } });
    list.length = 0;
  }

  function activate(id) {
    active = id;
    markActiveTab();
    els.home.hidden = id !== 'home';
    els.compare.hidden = id !== 'compare';
    entries.forEach(function (e) {
      e.panel.hidden = e.id !== id;
      if (e.id === id) {
        if (!e.rendered) {
          e.charts = Dashboard.renderDashboard(e.panel, e, { onRename: onRename, onRemove: onRemove });
          e.rendered = true;
        } else {
          e.charts.forEach(function (c) { c.resize(); });
        }
      }
    });
    if (id === 'compare') {
      destroyCharts(compareCharts);
      compareCharts = Dashboard.renderComparison(els.compare, entries, displayName);
    }
    window.scrollTo(0, 0);
  }

  function onRename(entry) {
    var btn = els.tabs.querySelector('[data-tab="' + entry.id + '"]');
    if (btn) btn.textContent = displayName(entry);
    renderLoadedList();
  }

  function onRemove(entry) {
    if (!window.confirm('Remover "' + displayName(entry) + '" desta sessão?')) return;
    destroyCharts(entry.charts);
    entry.panel.remove();
    entries = entries.filter(function (e) { return e !== entry; });
    renderTabs();
    renderLoadedList();
    activate(entries.length ? entries[entries.length - 1].id : 'home');
  }

  /* ---------- Eventos ---------- */

  els.tabs.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-tab]');
    if (btn) activate(btn.getAttribute('data-tab'));
  });

  els.loaded.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-open]');
    if (btn) activate(btn.getAttribute('data-open'));
  });

  els.addBtn.addEventListener('click', function () {
    activate('home');
    els.input.click();
  });

  els.input.addEventListener('change', function () { handleFiles(els.input.files); });

  els.drop.addEventListener('click', function (e) {
    if (e.target.closest('label, input')) return;
    els.input.click();
  });
  els.drop.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.input.click(); }
  });

  ['dragenter', 'dragover'].forEach(function (type) {
    els.drop.addEventListener(type, function (e) {
      e.preventDefault();
      els.drop.classList.add('dragging');
    });
  });
  ['dragleave', 'drop'].forEach(function (type) {
    els.drop.addEventListener(type, function (e) {
      e.preventDefault();
      els.drop.classList.remove('dragging');
    });
  });
  els.drop.addEventListener('drop', function (e) {
    handleFiles(e.dataTransfer && e.dataTransfer.files);
  });

  // Evita que o navegador abra o arquivo se ele for solto fora da área
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) {
    e.preventDefault();
    if (els.drop.contains(e.target)) return;
    if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
  });

  function visibleCharts() {
    return active === 'compare' ? compareCharts : (entries.filter(function (e) { return e.id === active; })[0] || { charts: [] }).charts;
  }

  // Impressão: cores claras e gráficos ajustados à largura da página
  window.addEventListener('beforeprint', function () {
    document.documentElement.setAttribute('data-printing', '');
    var list = visibleCharts();
    Dashboard.restyleCharts(list);
    list.forEach(function (c) { c.resize(); });
  });
  window.addEventListener('afterprint', function () {
    document.documentElement.removeAttribute('data-printing');
    var list = visibleCharts();
    Dashboard.restyleCharts(list);
    list.forEach(function (c) { c.resize(); });
  });

  // Recolore ao trocar entre tema claro e escuro do sistema
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () {
      entries.forEach(function (e) { Dashboard.restyleCharts(e.charts); });
      Dashboard.restyleCharts(compareCharts);
    };
    if (mq.addEventListener) mq.addEventListener('change', onScheme);
    else if (mq.addListener) mq.addListener(onScheme);
  }

  if (typeof XLSX === 'undefined' || typeof Chart === 'undefined') {
    showMessage('error', 'Não foi possível carregar as bibliotecas da pasta vendor/. Verifique se os arquivos foram publicados junto com o site.');
  }

  renderTabs();

  // Usado apenas para testes automatizados locais
  window.DesempenhoWS = { addWorkbook: addWorkbook, activate: activate, entries: function () { return entries; } };
})();
