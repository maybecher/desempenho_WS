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
    baseLoaded: false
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

  /* ---------- Dados iniciais ---------- */

  /**
   * Estrutura inicial da versão de teste: a unidade SENAI Roberto Simonsen,
   * o catálogo de modalidades e a avaliadora Caroline Falcão.
   * Não cria competidores, provas nem avaliações: a primeira é feita por quem usa.
   */
  function loadBaseData() {
    if (state.baseLoaded) return;
    var unit = { id: newId('u'), name: 'SENAI Roberto Simonsen', city: 'São Paulo', demo: true };
    state.units.push(unit);
    var mods = [
      { code: '08', name: 'Desenvolvimento de Aplicativos Móveis' },
      { code: '17', name: 'Desenvolvimento Web' }
    ].map(function (m) {
      var x = { id: newId('m'), code: m.code, name: m.name, demo: true };
      state.modalities.push(x);
      return x;
    });
    state.unitModalities[unit.id] = mods.map(function (m) { return m.id; });
    state.evaluators.push({
      id: newId('a'), name: 'Caroline Falcão', unitId: unit.id,
      modalityIds: mods.map(function (m) { return m.id; }), demo: true
    });
    state.baseLoaded = true;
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
    loadBaseData: loadBaseData
  };
})(typeof self !== 'undefined' ? self : this);
