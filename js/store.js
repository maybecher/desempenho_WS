/*
 * Dados da sessão. Ficam apenas em memória: ao recarregar a página, tudo é apagado.
 */
(function (root) {
  'use strict';

  var seq = 0;
  function newId(prefix) { seq += 1; return prefix + seq; }

  var state = {
    units: [],            // { id, name, city, demo }
    modalities: [],       // { id, code, name, demo }
    unitModalities: {},   // unitId -> [modalityId]
    evaluators: [],       // { id, name, unitId, modalityIds: [], demo }
    competitors: [],      // { id, name, unitId, modalityId, evaluatorId, demo }
    exams: [],            // { id, name, module, date (AAAA-MM-DD), modalityId, demo }
    results: [],          // { id, competitorId, examId, summary, data, stats, fileName, uploadedAt, demo }
    demoLoaded: false
  };

  var session = { profile: null, unitId: null, evaluatorId: null, theme: 'light' };

  var listeners = [];
  function emit() { listeners.forEach(function (fn) { fn(); }); }

  function byId(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  function sortByName(list) {
    return list.slice().sort(function (a, b) { return a.name.localeCompare(b.name, 'pt-BR'); });
  }

  function mean(values) {
    var v = values.filter(function (x) { return x !== null && x !== undefined && !isNaN(x); });
    if (!v.length) return null;
    return v.reduce(function (s, x) { return s + x; }, 0) / v.length;
  }

  /* ---------- Resumo padronizado de um resultado ---------- */

  function summaryFromStats(stats) {
    return {
      pct: stats.pct,
      obtained: stats.obtained,
      max: stats.gradedMax,
      criteria: stats.criteria.filter(function (c) { return c.id !== '—' && c.pct !== null; })
        .map(function (c) { return { id: c.id, label: c.label, pct: c.pct }; }),
      sections: stats.sections.filter(function (s) { return s.id !== '—' && s.pct !== null; })
        .map(function (s) { return { id: s.id, label: s.label, pct: s.pct }; })
    };
  }

  /* ---------- Unidades ---------- */

  function addUnit(name, city) {
    var u = { id: newId('u'), name: name, city: city || '', demo: false };
    state.units.push(u);
    state.unitModalities[u.id] = [];
    emit();
    return u;
  }

  /* ---------- Modalidades ---------- */

  function addModality(code, name) {
    var m = { id: newId('m'), code: code || '', name: name, demo: false };
    state.modalities.push(m);
    emit();
    return m;
  }

  function updateModality(id, code, name) {
    var m = byId(state.modalities, id);
    if (!m) return;
    m.code = code || '';
    m.name = name;
    emit();
  }

  /** Remove a modalidade. Retorna uma mensagem se ela estiver em uso. */
  function removeModality(id) {
    var usedBy = [];
    var comps = state.competitors.filter(function (c) { return c.modalityId === id; }).length;
    var exams = state.exams.filter(function (e) { return e.modalityId === id; }).length;
    if (comps) usedBy.push(comps + ' competidor(es)');
    if (exams) usedBy.push(exams + ' prova(s)');
    if (usedBy.length) return 'Esta modalidade não pode ser removida porque está ligada a ' + usedBy.join(' e ') + '.';
    state.modalities = state.modalities.filter(function (m) { return m.id !== id; });
    Object.keys(state.unitModalities).forEach(function (u) {
      state.unitModalities[u] = state.unitModalities[u].filter(function (x) { return x !== id; });
    });
    state.evaluators.forEach(function (e) {
      e.modalityIds = e.modalityIds.filter(function (x) { return x !== id; });
    });
    emit();
    return null;
  }

  function modalityLabel(m) {
    if (!m) return '—';
    return (m.code ? m.code + ' ' : '') + m.name;
  }

  /* ---------- Modalidades da unidade ---------- */

  function unitModalityIds(unitId) { return state.unitModalities[unitId] || []; }

  function addUnitModality(unitId, modalityId) {
    var list = state.unitModalities[unitId] = state.unitModalities[unitId] || [];
    if (list.indexOf(modalityId) < 0) list.push(modalityId);
    emit();
  }

  function removeUnitModality(unitId, modalityId) {
    var comps = state.competitors.filter(function (c) { return c.unitId === unitId && c.modalityId === modalityId; }).length;
    if (comps) return 'A unidade tem ' + comps + ' competidor(es) nesta modalidade. Remova-os antes.';
    state.unitModalities[unitId] = unitModalityIds(unitId).filter(function (x) { return x !== modalityId; });
    state.evaluators.forEach(function (e) {
      if (e.unitId === unitId) e.modalityIds = e.modalityIds.filter(function (x) { return x !== modalityId; });
    });
    emit();
    return null;
  }

  /* ---------- Avaliadores ---------- */

  function addEvaluator(name, unitId, modalityIds) {
    var e = { id: newId('a'), name: name, unitId: unitId, modalityIds: modalityIds.slice(), demo: false };
    state.evaluators.push(e);
    emit();
    return e;
  }

  function updateEvaluator(id, name, modalityIds) {
    var e = byId(state.evaluators, id);
    if (!e) return;
    e.name = name;
    e.modalityIds = modalityIds.slice();
    emit();
  }

  function removeEvaluator(id) {
    var comps = state.competitors.filter(function (c) { return c.evaluatorId === id; }).length;
    if (comps) return 'Este avaliador tem ' + comps + ' competidor(es) cadastrado(s) e não pode ser removido.';
    state.evaluators = state.evaluators.filter(function (e) { return e.id !== id; });
    emit();
    return null;
  }

  /* ---------- Competidores ---------- */

  function addCompetitor(name, evaluatorId, modalityId) {
    var ev = byId(state.evaluators, evaluatorId);
    var c = { id: newId('c'), name: name, unitId: ev ? ev.unitId : null, modalityId: modalityId, evaluatorId: evaluatorId, demo: false };
    state.competitors.push(c);
    emit();
    return c;
  }

  function removeCompetitor(id) {
    state.competitors = state.competitors.filter(function (c) { return c.id !== id; });
    state.results = state.results.filter(function (r) { return r.competitorId !== id; });
    emit();
  }

  /* ---------- Provas ---------- */

  function addExam(name, module, date, modalityId) {
    var e = { id: newId('p'), name: name, module: module || '', date: date, modalityId: modalityId, demo: false };
    state.exams.push(e);
    emit();
    return e;
  }

  function removeExam(id) {
    var n = state.results.filter(function (r) { return r.examId === id; }).length;
    if (n) return 'Esta prova já tem ' + n + ' resultado(s) enviado(s) e não pode ser removida.';
    state.exams = state.exams.filter(function (e) { return e.id !== id; });
    emit();
    return null;
  }

  function examLabel(e) {
    if (!e) return '—';
    return e.name + (e.module ? ' · ' + e.module : '');
  }

  function sortExams(list) {
    return list.slice().sort(function (a, b) { return (a.date || '').localeCompare(b.date || '') || a.name.localeCompare(b.name, 'pt-BR'); });
  }

  /* ---------- Resultados ---------- */

  function findResult(competitorId, examId) {
    for (var i = 0; i < state.results.length; i++) {
      var r = state.results[i];
      if (r.competitorId === competitorId && r.examId === examId) return r;
    }
    return null;
  }

  /** Guarda o resultado de uma CIS enviada (substitui o anterior da mesma prova). */
  function saveResult(competitorId, examId, data, stats) {
    var old = findResult(competitorId, examId);
    if (old) state.results = state.results.filter(function (r) { return r !== old; });
    var r = {
      id: newId('r'), competitorId: competitorId, examId: examId,
      summary: summaryFromStats(stats), data: data, stats: stats,
      fileName: data.fileName, uploadedAt: new Date(), demo: false
    };
    state.results.push(r);
    emit();
    return r;
  }

  function resultsOf(competitorId) {
    return sortExams(state.results.filter(function (r) { return r.competitorId === competitorId; })
      .map(function (r) { return byId(state.exams, r.examId); }).filter(Boolean))
      .map(function (e) { return findResult(competitorId, e.id); });
  }

  /** Evolução do competidor: diferença entre a última e a primeira prova (por data). */
  function competitorEvolution(competitorId) {
    var list = resultsOf(competitorId);
    if (list.length < 2) return null;
    return list[list.length - 1].summary.pct - list[0].summary.pct;
  }

  function competitorAverage(competitorId) {
    return mean(state.results.filter(function (r) { return r.competitorId === competitorId; })
      .map(function (r) { return r.summary.pct; }));
  }

  /** Resultados filtrados por unidade e/ou modalidade. */
  function resultsWhere(filter) {
    filter = filter || {};
    return state.results.filter(function (r) {
      var c = byId(state.competitors, r.competitorId);
      if (!c) return false;
      if (filter.unitId && c.unitId !== filter.unitId) return false;
      if (filter.modalityId && c.modalityId !== filter.modalityId) return false;
      return true;
    });
  }

  /* ---------- Sessão ---------- */

  function setProfile(profile, extra) {
    session.profile = profile;
    session.unitId = extra && extra.unitId || null;
    session.evaluatorId = extra && extra.evaluatorId || null;
    if (profile === 'avaliador' && session.evaluatorId) {
      var ev = byId(state.evaluators, session.evaluatorId);
      session.unitId = ev ? ev.unitId : null;
    }
  }

  function clearProfile() { session.profile = null; session.unitId = null; session.evaluatorId = null; }

  /* ---------- Demonstração ---------- */

  // Gerador pseudoaleatório determinístico (os exemplos são sempre iguais)
  function rng(seed) {
    var s = seed;
    return function () {
      s = (s * 1664525 + 1013904223) % 4294967296;
      return s / 4294967296;
    };
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  var WSOS_NAMES = [
    'Organização e gestão do trabalho',
    'Comunicação e habilidades interpessoais',
    'Prática sustentável',
    'Planejamento inicial, design e estrutura de teste',
    'Planejamento de arquitetura de sistemas',
    'Implementação e desenvolvimento de produto',
    'Testes finais do produto, solução de problemas e otimização'
  ];

  function loadDemo() {
    if (state.demoLoaded) return;
    var r = rng(20261202);
    var tag = ' (exemplo)';

    var units = [
      { name: 'SENAI Centro' + tag, city: 'São Paulo' },
      { name: 'SENAI Norte' + tag, city: 'Campinas' },
      { name: 'SENAI Litoral' + tag, city: 'Santos' }
    ].map(function (u) {
      var x = { id: newId('u'), name: u.name, city: u.city, demo: true };
      state.units.push(x);
      state.unitModalities[x.id] = [];
      return x;
    });

    var mods = [
      { code: '08', name: 'Desenvolvimento de Aplicativos Móveis' + tag, criteria: ['Design', 'Funcionalidades', 'Implementações', 'Testes'], weights: [30, 30, 20, 20] },
      { code: '17', name: 'Desenvolvimento Web' + tag, criteria: ['Front-end', 'Back-end', 'Integração', 'Qualidade'], weights: [30, 30, 25, 15] }
    ].map(function (m) {
      var x = { id: newId('m'), code: m.code, name: m.name, demo: true };
      x._criteria = m.criteria;
      x._weights = m.weights;
      state.modalities.push(x);
      return x;
    });

    // Unidades oferecem: Centro (08 e 17), Norte (08), Litoral (08 e 17)
    var offers = [[0, 1], [0], [0, 1]];
    var firstNames = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elisa', 'Fábio', 'Gabriela', 'Heitor', 'Isabela', 'João', 'Larissa', 'Marcos', 'Natália', 'Otávio', 'Paula', 'Rafael', 'Sofia', 'Tiago'];
    var lastNames = ['Almeida', 'Barbosa', 'Costa', 'Dias', 'Ferreira', 'Gomes', 'Lima', 'Martins', 'Nunes', 'Oliveira', 'Pereira', 'Rocha'];
    var evalNames = ['Prof. Renata Souza', 'Prof. Carlos Mendes', 'Prof. Juliana Prado', 'Prof. André Lopes', 'Prof. Marina Teixeira'];
    var nameIdx = 0, evalIdx = 0;

    // Provas por modalidade em datas diferentes
    var examPlan = [
      { name: 'Simulado 1', module: 'A1', date: '2026-08-14' },
      { name: 'Simulado 2', module: 'B1', date: '2026-09-25' },
      { name: 'Seletiva estadual', module: 'C1', date: '2026-11-06' }
    ];
    var examsByMod = {};
    mods.forEach(function (m) {
      examsByMod[m.id] = examPlan.map(function (p) {
        var e = { id: newId('p'), name: p.name + tag, module: p.module, date: p.date, modalityId: m.id, demo: true };
        state.exams.push(e);
        return e;
      });
    });

    // Perfil de cada unidade: nível inicial e ritmo de melhora
    var unitProfile = [{ base: 62, gain: 7 }, { base: 55, gain: 10 }, { base: 68, gain: 3 }];

    units.forEach(function (u, ui) {
      offers[ui].forEach(function (mi) {
        var m = mods[mi];
        state.unitModalities[u.id].push(m.id);
        var ev = { id: newId('a'), name: evalNames[evalIdx++ % evalNames.length] + tag, unitId: u.id, modalityIds: [m.id], demo: true };
        state.evaluators.push(ev);
        var nComp = 2 + (ui + mi) % 2;
        for (var k = 0; k < nComp; k++) {
          var nm = firstNames[nameIdx % firstNames.length] + ' ' + lastNames[(nameIdx * 5) % lastNames.length] + tag;
          nameIdx++;
          var c = { id: newId('c'), name: nm, unitId: u.id, modalityId: m.id, evaluatorId: ev.id, demo: true };
          state.competitors.push(c);
          var level = unitProfile[ui].base + (r() - 0.5) * 16;
          var critBias = m._criteria.map(function () { return (r() - 0.5) * 18; });
          var secBias = WSOS_NAMES.map(function () { return (r() - 0.5) * 20; });
          examsByMod[m.id].forEach(function (exam, ei) {
            // O competidor mais novo não fez a primeira prova
            if (k === nComp - 1 && ei === 0 && ui === 1) return;
            var lvl = level + unitProfile[ui].gain * ei + (r() - 0.5) * 6;
            var criteria = m._criteria.map(function (name, ci) {
              var id = String.fromCharCode(65 + ci);
              return { id: id, label: id + ' – ' + name, pct: clamp(lvl + critBias[ci] + (r() - 0.5) * 8, 15, 100) };
            });
            var sections = WSOS_NAMES.map(function (name, si) {
              return { id: String(si + 1), label: (si + 1) + '. ' + name, pct: clamp(lvl + secBias[si] + (r() - 0.5) * 8, 10, 100) };
            });
            var pct = criteria.reduce(function (s, cr, ci) { return s + cr.pct * m._weights[ci]; }, 0) / 100;
            state.results.push({
              id: newId('r'), competitorId: c.id, examId: exam.id,
              summary: { pct: pct, obtained: pct, max: 100, criteria: criteria, sections: sections },
              data: null, stats: null, fileName: '', uploadedAt: null, demo: true
            });
          });
        }
      });
    });

    mods.forEach(function (m) { delete m._criteria; delete m._weights; });
    state.demoLoaded = true;
    emit();
  }

  root.Store = {
    state: state,
    session: session,
    subscribe: function (fn) { listeners.push(fn); },
    byId: byId,
    sortByName: sortByName,
    mean: mean,
    unit: function (id) { return byId(state.units, id); },
    modality: function (id) { return byId(state.modalities, id); },
    evaluator: function (id) { return byId(state.evaluators, id); },
    competitor: function (id) { return byId(state.competitors, id); },
    exam: function (id) { return byId(state.exams, id); },
    addUnit: addUnit,
    addModality: addModality,
    updateModality: updateModality,
    removeModality: removeModality,
    modalityLabel: modalityLabel,
    unitModalityIds: unitModalityIds,
    addUnitModality: addUnitModality,
    removeUnitModality: removeUnitModality,
    addEvaluator: addEvaluator,
    updateEvaluator: updateEvaluator,
    removeEvaluator: removeEvaluator,
    addCompetitor: addCompetitor,
    removeCompetitor: removeCompetitor,
    addExam: addExam,
    removeExam: removeExam,
    examLabel: examLabel,
    sortExams: sortExams,
    findResult: findResult,
    saveResult: saveResult,
    resultsOf: resultsOf,
    resultsWhere: resultsWhere,
    competitorEvolution: competitorEvolution,
    competitorAverage: competitorAverage,
    setProfile: setProfile,
    clearProfile: clearProfile,
    loadDemo: loadDemo
  };
})(typeof self !== 'undefined' ? self : this);
