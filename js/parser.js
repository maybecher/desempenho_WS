/*
 * Leitura da CIS (aba "CIS Marking Scheme Import").
 * Recebe o conteúdo do arquivo .xlsx e devolve um objeto com seções WSOS,
 * critérios, subcritérios e aspectos. Não altera o arquivo.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.CISParser = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SHEET_NAME = 'CIS Marking Scheme Import';
  var EPS = 1e-6;

  // Colunas (índice começando em 0)
  var COL = { A: 0, B: 1, D: 3, E: 4, F: 5, G: 6, I: 8, K: 10, M: 12 };

  function CISError(message) {
    this.name = 'CISError';
    this.message = message;
  }
  CISError.prototype = Object.create(Error.prototype);
  CISError.prototype.constructor = CISError;

  function text(value) {
    if (value === null || value === undefined) return '';
    return String(value).trim();
  }

  /**
   * Converte números com vírgula ou ponto.
   * Retorna null para célula vazia e NaN para texto não numérico.
   */
  function toNumber(value) {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return isFinite(value) ? value : NaN;
    var s = String(value).trim().replace(/\s+/g, '');
    if (s === '') return null;
    if (s.indexOf(',') >= 0 && s.indexOf('.') >= 0) {
      // Formato 1.234,56
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(',', '.');
    }
    if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) return NaN;
    return parseFloat(s);
  }

  /** Separa os itens da coluna G e extrai o valor entre colchetes, ex.: [0,05]. */
  function parseItems(raw) {
    var t = text(raw);
    if (!t) return [];
    return t.split(/\r?\n/).map(function (line) {
      return line.trim();
    }).filter(function (line) {
      return line.length > 0;
    }).map(function (line) {
      var match = line.match(/\[\s*([-+]?\d+(?:[.,]\d+)?)\s*\]/);
      var value = match ? toNumber(match[1]) : null;
      var label = match ? line.replace(match[0], '').replace(/\s*;\s*$/, '').replace(/\s+;/, ';').trim() : line;
      return { text: label, value: value, raw: line };
    });
  }

  function round(n, d) {
    var f = Math.pow(10, d === undefined ? 2 : d);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  /**
   * Interpreta as linhas da aba (matriz de células) e valida as notas.
   * @param {Array<Array>} rows linhas da planilha
   * @param {string} fileName nome do arquivo
   */
  function parseRows(rows, fileName) {
    var result = {
      fileName: fileName || '',
      title: text(rows[0] && rows[0][COL.A]),
      sections: [],
      criteria: [],
      subcriteria: [],
      aspects: []
    };

    // Seções WSOS nas primeiras 15 linhas
    for (var r = 0; r < Math.min(15, rows.length); r++) {
      var row = rows[r] || [];
      var num = toNumber(row[COL.A]);
      var name = text(row[COL.B]);
      if (num !== null && !isNaN(num) && Math.floor(num) === num && num >= 1 && num <= 7 && name) {
        var weight = toNumber(row[COL.I]);
        result.sections.push({
          id: num,
          name: name,
          weight: (weight === null || isNaN(weight)) ? null : weight
        });
      }
    }

    var criteriaMap = {};
    var subMap = {};
    var currentSub = null;
    var currentJudgement = null;
    var errors = [];

    for (var i = 0; i < rows.length; i++) {
      var cells = rows[i] || [];
      var lineNo = i + 1;
      var colA = text(cells[COL.A]);
      var colB = text(cells[COL.B]);
      var type = text(cells[COL.D]).toUpperCase();

      // Critério: uma única letra na coluna A e nome na coluna B
      if (/^[A-Z]$/i.test(colA) && colB) {
        var cid = colA.toUpperCase();
        if (!criteriaMap[cid]) {
          criteriaMap[cid] = { id: cid, name: colB };
          result.criteria.push(criteriaMap[cid]);
        }
        currentJudgement = null;
        continue;
      }

      // Subcritério: letra + número (A1, B2...)
      if (/^[A-Z]\d+$/i.test(colA)) {
        var sid = colA.toUpperCase();
        currentSub = subMap[sid];
        if (!currentSub) {
          currentSub = { id: sid, name: colB, criterionId: sid.charAt(0) };
          subMap[sid] = currentSub;
          result.subcriteria.push(currentSub);
        }
        currentJudgement = null;
        continue;
      }

      // Aspecto de medição (M) ou julgamento (J)
      if (type === 'M' || type === 'J') {
        var max = toNumber(cells[COL.K]);
        var mark = toNumber(cells[COL.M]);
        var wsos = toNumber(cells[COL.I]);
        var subId = currentSub ? currentSub.id : '';

        if (max === null || isNaN(max)) {
          errors.push('Linha ' + lineNo + ': nota máxima (coluna K) ausente ou inválida.');
          max = 0;
        }
        if (mark !== null && isNaN(mark)) {
          errors.push('Linha ' + lineNo + ': a nota obtida (coluna M) "' + text(cells[COL.M]) + '" não é um número.');
          mark = null;
        } else if (mark !== null && mark < 0) {
          errors.push('Linha ' + lineNo + ': nota obtida (' + mark + ') menor que 0.');
        } else if (mark !== null && mark > max + EPS) {
          errors.push('Linha ' + lineNo + ': nota obtida (' + mark + ') maior que a nota máxima (' + max + ').');
        }

        var aspect = {
          row: lineNo,
          type: type,
          subId: subId,
          criterionId: subId ? subId.charAt(0) : '',
          description: text(cells[COL.E]),
          items: parseItems(cells[COL.G]),
          wsos: (wsos === null || isNaN(wsos)) ? null : wsos,
          max: max,
          mark: mark,
          scale: []
        };
        result.aspects.push(aspect);
        currentJudgement = type === 'J' ? aspect : null;
        continue;
      }

      // Linhas de escala (0 a 3) logo após um aspecto J
      if (currentJudgement && !type) {
        var score = toNumber(cells[COL.F]);
        var desc = text(cells[COL.G]);
        if (score !== null && !isNaN(score) && desc) {
          currentJudgement.scale.push({ score: score, description: desc });
        }
      }
    }

    // Validações
    if (result.aspects.length === 0) {
      throw new CISError('Nenhum aspecto de medição (M) ou julgamento (J) foi encontrado na coluna D da aba "' + SHEET_NAME + '". Verifique se o arquivo é uma CIS no padrão WorldSkills.');
    }
    var graded = result.aspects.filter(function (a) { return a.mark !== null; });
    if (errors.length) {
      var e = new CISError('Foram encontrados problemas nas notas da planilha:');
      e.details = errors;
      throw e;
    }
    if (graded.length === 0) {
      throw new CISError('Nenhuma nota foi lançada na coluna M (Total Mark). Este arquivo parece ser a CIS original, sem correção. Lance as notas do competidor e carregue o arquivo novamente.');
    }

    // Garante que critérios/subcritérios citados pelos aspectos existam
    result.aspects.forEach(function (a) {
      if (a.criterionId && !criteriaMap[a.criterionId]) {
        criteriaMap[a.criterionId] = { id: a.criterionId, name: 'Critério ' + a.criterionId };
        result.criteria.push(criteriaMap[a.criterionId]);
      }
    });

    // Nível de julgamento mais próximo da nota obtida
    result.aspects.forEach(function (a) {
      a.level = null;
      a.levelDescription = '';
      if (a.type === 'J' && a.mark !== null && a.max > 0 && a.scale.length) {
        var level = Math.round((a.mark / a.max) * 3);
        var best = a.scale[0];
        a.scale.forEach(function (s) {
          if (Math.abs(s.score - level) < Math.abs(best.score - level)) best = s;
        });
        a.level = level;
        a.levelDescription = best.description;
      }
    });

    return result;
  }

  /**
   * Lê o arquivo .xlsx (ArrayBuffer/Uint8Array) usando a SheetJS.
   */
  function parseWorkbook(data, fileName, XLSXLib) {
    var lib = XLSXLib || (typeof XLSX !== 'undefined' ? XLSX : null);
    if (!lib) throw new CISError('A biblioteca de leitura de Excel não foi carregada.');
    var wb;
    try {
      wb = lib.read(data, { type: data instanceof ArrayBuffer ? 'array' : 'buffer', cellFormula: true, cellHTML: false });
    } catch (err) {
      throw new CISError('Não foi possível abrir o arquivo. Verifique se ele é uma planilha Excel (.xlsx) válida e não está protegida por senha.');
    }
    var sheet = wb.Sheets[SHEET_NAME];
    if (!sheet) {
      var lower = SHEET_NAME.toLowerCase();
      var found = wb.SheetNames.filter(function (n) { return n.trim().toLowerCase() === lower; })[0];
      sheet = found ? wb.Sheets[found] : null;
    }
    if (!sheet) {
      throw new CISError('A aba "' + SHEET_NAME + '" não foi encontrada. Abas encontradas no arquivo: ' + wb.SheetNames.join(', ') + '.');
    }
    var rows = lib.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: true, blankrows: true });
    // sheet_to_json começa na primeira linha usada; ajusta para manter o número real da linha
    var ref = sheet['!ref'] ? lib.utils.decode_range(sheet['!ref']) : null;
    if (ref && ref.s.r > 0) {
      for (var k = 0; k < ref.s.r; k++) rows.unshift([]);
    }
    if (ref && ref.s.c > 0) {
      rows = rows.map(function (row) {
        var pad = new Array(ref.s.c).fill('');
        return pad.concat(row);
      });
    }
    // Fórmulas que somam um intervalo na coluna M (ex.: =SUM(L111:L163)) são
    // totais do critério colocados na linha de um aspecto, não notas obtidas.
    for (var r = 0; r < rows.length; r++) {
      var cell = sheet[lib.utils.encode_cell({ r: r, c: COL.M })];
      if (cell && cell.f && /\$?[A-Z]{1,3}\$?\d+:\$?[A-Z]{1,3}\$?\d+/i.test(cell.f) && rows[r]) {
        rows[r][COL.M] = '';
      }
    }
    return parseRows(rows, fileName);
  }

  return {
    SHEET_NAME: SHEET_NAME,
    CISError: CISError,
    toNumber: toNumber,
    parseItems: parseItems,
    parseRows: parseRows,
    parseWorkbook: parseWorkbook,
    round: round
  };
});
