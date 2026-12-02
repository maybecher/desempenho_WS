/*
 * Rotas por hash (#/perfil/pagina?param=valor), menu lateral e barra superior.
 */
(function (root) {
  'use strict';

  var D = root.Dashboard;
  var S = root.Store;

  var PROFILES = {
    coordenador: { label: 'Coordenador' },
    interlocutor: { label: 'Interlocutor' },
    avaliador: { label: 'Avaliador' }
  };

  var ICONS = {
    overview: '<path d="M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z"/>',
    trend: '<path d="M4 17l5-5 4 4 7-8M14 8h6v6"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    school: '<path d="M3 10l9-5 9 5-9 5-9-5zM7 12v4c3 2 7 2 10 0v-4"/>',
    people: '<path d="M9 11a3 3 0 100-6 3 3 0 000 6zM3 19c0-3 3-5 6-5s6 2 6 5M16 5a3 3 0 010 6M21 19c0-2-1.5-4-4-4.7"/>',
    badge: '<path d="M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c0-3.5 3-6 7-6s7 2.5 7 6"/>',
    file: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    compare: '<path d="M7 4v16M17 4v16M3 8h8M13 14h8"/>'
  };

  function icon(name) {
    return '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
      (ICONS[name] || '') + '</g></svg>';
  }

  var routes = {};      // 'perfil/pagina' -> { profile, path, label, icon, render }
  var menus = {};       // perfil -> [rota]
  var entryView = null;
  var currentCharts = [];
  var flashMsg = null;

  var els = {};

  function register(profile, list) {
    menus[profile] = list.map(function (r) {
      var route = { profile: profile, path: r.path, label: r.label, icon: r.icon, render: r.render };
      routes[profile + '/' + r.path] = route;
      return route;
    });
  }

  function setEntry(view) { entryView = view; }

  function parseHash() {
    var h = (location.hash || '').replace(/^#\/?/, '');
    var parts = h.split('?');
    var params = {};
    if (parts[1]) {
      parts[1].split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p[0]) params[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
      });
    }
    return { path: parts[0].replace(/\/$/, ''), params: params };
  }

  function link(path, params) {
    var q = params ? Object.keys(params).filter(function (k) {
      return params[k] !== undefined && params[k] !== null && params[k] !== '';
    }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&') : '';
    return '#/' + path + (q ? '?' + q : '');
  }

  function navigate(path, params) {
    var target = link(path, params);
    if (location.hash === target) render(); else location.hash = target;
  }

  function flash(kind, text) { flashMsg = { kind: kind, text: text }; }

  /** Troca o hash sem criar entrada no histórico e sem recarregar a página. */
  function replaceHash(hash) {
    history.replaceState(null, '', location.href.split('#')[0] + hash);
    render._lastPath = location.hash;
  }

  function destroyCharts() {
    currentCharts.forEach(function (c) { try { c.destroy(); } catch (e) { /* ignorado */ } });
    currentCharts = [];
  }

  function profileLabel() {
    var s = S.session;
    if (!s.profile) return '';
    var base = PROFILES[s.profile].label;
    if (s.profile === 'interlocutor') {
      var u = S.unit(s.unitId);
      return base + (u ? ' · ' + u.name : '');
    }
    if (s.profile === 'avaliador') {
      var e = S.evaluator(s.evaluatorId);
      return base + (e ? ' · ' + e.name : '');
    }
    return base;
  }

  function renderChrome(route) {
    var inApp = !!route;
    document.body.classList.toggle('has-sidebar', inApp);
    els.profile.hidden = !inApp;
    els.switchBtn.hidden = !inApp;
    els.menuBtn.hidden = !inApp;
    els.sidebar.hidden = !inApp;
    if (!inApp) { closeMenu(); return; }
    els.profileName.textContent = profileLabel();
    var menu = menus[route.profile] || [];
    els.nav.innerHTML = '<p class="nav-title">' + D.esc(PROFILES[route.profile].label) + '</p>' + menu.map(function (r) {
      var active = r === route;
      return '<a class="nav-link' + (active ? ' active' : '') + '" href="' + link(r.profile + '/' + r.path) + '"' +
        (active ? ' aria-current="page"' : '') + '>' + icon(r.icon) + '<span>' + D.esc(r.label) + '</span></a>';
    }).join('');
  }

  function allowed(route) {
    var s = S.session;
    if (s.profile !== route.profile) return false;
    if (route.profile === 'interlocutor' && !S.unit(s.unitId)) return false;
    if (route.profile === 'avaliador' && !S.evaluator(s.evaluatorId)) return false;
    return true;
  }

  function render() {
    var parsed = parseHash();
    var route = routes[parsed.path] || null;
    var scrollY = render._lastPath === location.hash ? window.scrollY : 0;
    render._lastPath = location.hash;

    destroyCharts();
    if (route && !allowed(route)) route = null;
    if (!route && parsed.path) {
      // Rota inexistente ou perfil não escolhido: volta para a entrada
      if (location.hash !== '#/') replaceHash('#/');
    }
    renderChrome(route);

    var ctx = {
      el: els.main,
      params: route ? parsed.params : {},
      charts: currentCharts,
      navigate: navigate,
      link: link,
      flash: flash
    };
    var msg = flashMsg;
    flashMsg = null;
    els.main.innerHTML = '';
    if (route) route.render(ctx); else entryView(ctx);
    if (msg) {
      var div = document.createElement('div');
      div.className = 'notice notice-' + (msg.kind === 'error' ? 'error' : 'ok');
      div.setAttribute('role', msg.kind === 'error' ? 'alert' : 'status');
      div.textContent = msg.text;
      var anchor = els.main.querySelector('.page-header');
      if (anchor) anchor.insertAdjacentElement('afterend', div); else els.main.prepend(div);
    }
    document.title = route ? route.label + ' · Desempenho WS' : 'Desempenho WS';
    window.scrollTo(0, scrollY);
    closeMenu();
  }

  /** Re-renderiza a página atual (após mudar dados), mantendo a rolagem. */
  function refresh() { render(); }

  /**
   * Executa uma alteração. A função pode retornar uma mensagem de erro (texto).
   * Depois mostra a mensagem e atualiza a página (ou vai para outra rota).
   */
  function act(okMsg, fn, goTo) {
    var err = fn();
    if (err) flash('error', err); else if (okMsg) flash('ok', okMsg);
    if (!err && goTo) navigate(goTo.path, goTo.params); else render();
  }

  /* ---------- Cabeçalho de página ---------- */

  function pageHeader(title, subtitle, actions) {
    return '<header class="page-header"><div><h1>' + D.esc(title) + '</h1>' +
      (subtitle ? '<p class="muted">' + subtitle + '</p>' : '') + '</div>' +
      (actions ? '<div class="page-actions">' + actions + '</div>' : '') + '</header>';
  }

  /* ---------- Menu recolhível ---------- */

  function openMenu() {
    document.body.classList.add('menu-open');
    els.menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeMenu() {
    document.body.classList.remove('menu-open');
    if (els.menuBtn) els.menuBtn.setAttribute('aria-expanded', 'false');
  }

  /* ---------- Tema ---------- */

  function applyTheme() {
    var dark = S.session.theme === 'dark';
    if (dark) document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
    els.themeBtn.setAttribute('aria-pressed', String(dark));
    els.themeLabel.textContent = dark ? 'Tema claro' : 'Tema escuro';
    els.themeBtn.title = dark ? 'Mudar para o tema azul e branco' : 'Mudar para o tema azul e preto';
    D.restyleCharts(currentCharts);
  }

  /* ---------- Início ---------- */

  function start() {
    els = {
      main: document.getElementById('main'),
      sidebar: document.getElementById('sidebar'),
      nav: document.getElementById('nav'),
      profile: document.getElementById('profile-chip'),
      profileName: document.getElementById('profile-name'),
      switchBtn: document.getElementById('switch-profile'),
      menuBtn: document.getElementById('menu-toggle'),
      themeBtn: document.getElementById('theme-toggle'),
      themeLabel: document.getElementById('theme-label'),
      scrim: document.getElementById('scrim')
    };

    els.switchBtn.addEventListener('click', function () {
      S.clearProfile();
      navigate('');
    });
    els.menuBtn.addEventListener('click', function () {
      if (document.body.classList.contains('menu-open')) closeMenu(); else openMenu();
    });
    els.scrim.addEventListener('click', closeMenu);
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
    els.themeBtn.addEventListener('click', function () {
      S.session.theme = S.session.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
    });

    // Impressão sempre no tema claro
    window.addEventListener('beforeprint', function () {
      document.documentElement.setAttribute('data-printing', '');
      D.restyleCharts(currentCharts);
      currentCharts.forEach(function (c) { c.resize(); });
    });
    window.addEventListener('afterprint', function () {
      document.documentElement.removeAttribute('data-printing');
      D.restyleCharts(currentCharts);
      currentCharts.forEach(function (c) { c.resize(); });
    });

    // Evita que o navegador abra um arquivo solto fora da área de envio
    window.addEventListener('dragover', function (e) { e.preventDefault(); });
    window.addEventListener('drop', function (e) { e.preventDefault(); });

    S.subscribe(refresh);
    window.addEventListener('hashchange', render);
    applyTheme();

    if (typeof XLSX === 'undefined' || typeof Chart === 'undefined') {
      flash('error', 'Não foi possível carregar as bibliotecas da pasta vendor/. Verifique se os arquivos foram publicados junto com o site.');
    }
    render();
  }

  root.Router = {
    register: register,
    setEntry: setEntry,
    start: start,
    navigate: navigate,
    link: link,
    replaceHash: replaceHash,
    refresh: refresh,
    act: act,
    flash: flash,
    pageHeader: pageHeader,
    icon: icon,
    charts: function () { return currentCharts; }
  };
})(typeof self !== 'undefined' ? self : this);
