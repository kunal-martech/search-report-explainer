(function () {
  'use strict';
  var SRE = window.SearchReportExplainer;
  var $ = function (id) { return document.getElementById(id); };
  var lastReport = null;

  var SAMPLE_FILES = {
    'cur-queries': 'samples/current-Queries.csv',
    'prev-queries': 'samples/previous-Queries.csv',
    'cur-pages': 'samples/current-Pages.csv',
    'prev-pages': 'samples/previous-Pages.csv'
  };

  function el(tag, opts, children) {
    var e = document.createElement(tag);
    opts = opts || {};
    if (opts.text != null) e.textContent = opts.text;
    if (opts.cls) e.className = opts.cls;
    if (opts.scope) e.setAttribute('scope', opts.scope);
    (children || []).forEach(function (c) { e.appendChild(c); });
    return e;
  }

  function setStatus(msg) { $('status').textContent = msg; }
  function showError(msg) {
    var e = $('error');
    e.textContent = msg || '';
    e.hidden = !msg;
  }

  // ---------- reading inputs ----------
  function readFileText(file) {
    if (file.text) return file.text();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(new Error('Could not read ' + file.name)); };
      r.readAsText(file);
    });
  }
  function readFileBuffer(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(new Error('Could not read ' + file.name)); };
      r.readAsArrayBuffer(file);
    });
  }

  function assignKind(name, text) {
    var n = name.toLowerCase();
    if (n.indexOf('quer') !== -1) return 'queries';
    if (n.indexOf('page') !== -1) return 'pages';
    try { return SRE.parseTable(text).kind; } catch (e) { return null; }
  }

  // Returns {queries, pages, notes[]} from the files of one period.
  async function collectFiles(files) {
    var out = { queries: null, pages: null, notes: [] };
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var lower = f.name.toLowerCase();
      if (/\.xlsx?$/.test(lower)) {
        out.notes.push(f.name + ': Excel files are not supported. Export CSV instead.');
        continue;
      }
      if (/\.zip$/.test(lower)) {
        var entries = await SRE.readZip(await readFileBuffer(f));
        entries.forEach(function (en) {
          var nm = en.name.toLowerCase();
          if (/queries\.csv$/.test(nm)) out.queries = en.text;
          else if (/pages\.csv$/.test(nm)) out.pages = en.text;
        });
        if (!out.queries && !out.pages) out.notes.push(f.name + ': no Queries.csv or Pages.csv found inside.');
        continue;
      }
      var text = await readFileText(f);
      var kind = assignKind(f.name, text);
      if (kind === 'queries') out.queries = text;
      else if (kind === 'pages') out.pages = text;
      else out.notes.push(f.name + ': could not tell whether this is a Queries or Pages table.');
    }
    return out;
  }

  function listFiles(inputId, listId) {
    var files = $(inputId).files;
    var names = [];
    for (var i = 0; i < files.length; i++) names.push(files[i].name);
    $(listId).textContent = names.length ? 'Selected: ' + names.join(', ') : '';
  }

  async function gatherPeriod(prefix) {
    var files = $(prefix + '-files').files;
    var got = await collectFiles(files);
    var q = got.queries || $(prefix + '-queries').value.trim() || null;
    var p = got.pages || $(prefix + '-pages').value.trim() || null;
    return { queries: q, pages: p, notes: got.notes };
  }

  // ---------- rendering ----------
  var fmtN = function (n) { return SRE.formatNumber(n); };
  var fmtP = function (n) { return n == null ? 'n/a' : SRE.formatPct(n); };
  var fmtPos = function (n) { return n == null ? 'n/a' : (Math.round(n * 10) / 10).toFixed(1); };
  function signed(n) { return n == null ? 'n/a' : (n > 0 ? '+' : n < 0 ? '-' : '') + fmtN(Math.abs(n)); }

  function renderSummary(report) {
    var s = SRE.summaryText(report);
    var box = $('summary');
    box.textContent = '';
    box.appendChild(el('p', { text: s.paragraph }));
    var ul = el('ul');
    s.bullets.forEach(function (b) { ul.appendChild(el('li', { text: b })); });
    box.appendChild(ul);
    return s;
  }

  function stat(label, value, delta, good) {
    var d = el('div', { cls: 'delta' + (good === true ? ' up' : good === false ? ' down' : ''), text: delta });
    return el('div', { cls: 'stat' }, [
      el('div', { cls: 'label', text: label }),
      el('div', { cls: 'value', text: value }),
      d
    ]);
  }

  function pctTxt(f) { return f == null ? '' : ' (' + (f >= 0 ? '+' : '-') + SRE.formatPct(Math.abs(f)) + ')'; }

  function renderTotals(report) {
    var box = $('totals');
    box.textContent = '';
    var t = report.totals;
    if (!t) return;
    var src = report.totalsSource === 'pages' ? ' (from pages)' : ' (from queries)';
    var c = t.clicks, im = t.impressions, ct = t.ctr, ps = t.position;
    box.appendChild(stat('Clicks' + src, fmtN(c.current), signed(c.change) + pctTxt(c.pct) + ' vs previous', c.change == null ? null : c.change >= 0));
    box.appendChild(stat('Impressions', fmtN(im.current), signed(im.change) + pctTxt(im.pct) + ' vs previous', im.change == null ? null : im.change >= 0));
    box.appendChild(stat('Click-through rate', fmtP(ct.current), (ct.changePts == null ? 'n/a' : (ct.changePts >= 0 ? '+' : '') + SRE.formatNumber(ct.changePts, 1) + ' pts') + ' vs previous', ct.changePts == null ? null : ct.changePts >= 0));
    var flatPos = ps.change != null && Math.abs(ps.change) < 0.05;
    box.appendChild(stat('Average position', fmtPos(ps.current), ps.change == null ? 'n/a' : flatPos ? 'Essentially unchanged' : (ps.improved ? 'Improved by ' : 'Dropped by ') + fmtPos(Math.abs(ps.change)), ps.change == null || flatPos ? null : ps.improved));
  }

  function renderList(boxId, listId, items) {
    var box = $(boxId), ul = $(listId);
    ul.textContent = '';
    (items || []).forEach(function (t) { ul.appendChild(el('li', { text: t })); });
    box.hidden = !(items && items.length);
  }

  function makeTable(caption, cols, rows, emptyText) {
    var frag = document.createDocumentFragment();
    if (!rows || !rows.length) {
      frag.appendChild(el('h3', { text: caption }));
      frag.appendChild(el('p', { cls: 'empty', text: emptyText || 'Nothing to show for this section.' }));
      return frag;
    }
    var headRow = el('tr');
    cols.forEach(function (c) { headRow.appendChild(el('th', { text: c.label, scope: 'col', cls: c.num ? 'num' : '' })); });
    var tbody = el('tbody');
    rows.forEach(function (r) {
      var tr = el('tr');
      cols.forEach(function (c) {
        var v = c.get(r);
        var cell = c.key ? el('th', { text: v, scope: 'row', cls: 'key' }) : el('td', { text: v, cls: c.num ? 'num' : '' });
        tr.appendChild(cell);
      });
      tbody.appendChild(tr);
    });
    var table = el('table', {}, [el('caption', { text: caption }), el('thead', {}, [headRow]), tbody]);
    frag.appendChild(el('div', { cls: 'table-wrap' }, [table]));
    return frag;
  }

  function diffCols(keyLabel) {
    return [
      { label: keyLabel, key: true, get: function (r) { return r.key; } },
      { label: 'Clicks now', num: true, get: function (r) { return r.current ? fmtN(r.current.clicks) : '0'; } },
      { label: 'Clicks before', num: true, get: function (r) { return r.previous ? fmtN(r.previous.clicks) : '0'; } },
      { label: 'Change', num: true, get: function (r) { return signed(r.clickChange); } },
      { label: 'Position now', num: true, get: function (r) { return r.current ? fmtPos(r.current.position) : 'n/a'; } },
      { label: 'Position before', num: true, get: function (r) { return r.previous ? fmtPos(r.previous.position) : 'n/a'; } }
    ];
  }
  function newCols(keyLabel, side) {
    return [
      { label: keyLabel, key: true, get: function (r) { return r.key; } },
      { label: 'Clicks', num: true, get: function (r) { return fmtN(r[side].clicks); } },
      { label: 'Impressions', num: true, get: function (r) { return fmtN(r[side].impressions); } },
      { label: 'Position', num: true, get: function (r) { return fmtPos(r[side].position); } }
    ];
  }
  function rawCols(keyLabel) {
    return [
      { label: keyLabel, key: true, get: function (r) { return r.key; } },
      { label: 'Impressions', num: true, get: function (r) { return fmtN(r.impressions); } },
      { label: 'Clicks', num: true, get: function (r) { return fmtN(r.clicks); } },
      { label: 'CTR', num: true, get: function (r) { return fmtP(r.ctr); } },
      { label: 'Position', num: true, get: function (r) { return fmtPos(r.position); } }
    ];
  }
  var lowCtrCols = rawCols('Page').concat([
    { label: 'Expected CTR', num: true, get: function (r) { return fmtP(r.expectedCtr); } },
    { label: 'Missed clicks (est.)', num: true, get: function (r) { return fmtN(r.missedClicks); } }
  ]);

  function renderTables(report) {
    var box = $('tables');
    box.textContent = '';
    var q = report.queries, p = report.pages;
    if (q) {
      box.appendChild(makeTable('Queries: biggest gainers (clicks)', diffCols('Query'), q.gainers));
      box.appendChild(makeTable('Queries: biggest losers (clicks)', diffCols('Query'), q.losers));
      box.appendChild(makeTable('Queries: new (not in previous export)', newCols('Query', 'current'), q.newItems));
      box.appendChild(makeTable('Queries: lost (not in current export)', newCols('Query', 'previous'), q.lostItems));
      box.appendChild(makeTable('Queries: almost on page one (positions 8 to 20, high impressions)', rawCols('Query'), q.almostPageOne));
    }
    if (p) {
      box.appendChild(makeTable('Pages: biggest gainers (clicks)', diffCols('Page'), p.gainers));
      box.appendChild(makeTable('Pages: biggest losers (clicks)', diffCols('Page'), p.losers));
      box.appendChild(makeTable('Pages: new (not in previous export)', newCols('Page', 'current'), p.newItems));
      box.appendChild(makeTable('Pages: lost (not in current export)', newCols('Page', 'previous'), p.lostItems));
      var note = $('ctr-note');
      note.textContent = SRE.CURVE_NOTE || 'Expected CTR comes from an illustrative curve, not Google data.';
      note.hidden = false;
      box.appendChild(makeTable('Pages: lower click-through than expected for their position', lowCtrCols, p.lowCtr));
    } else {
      $('ctr-note').hidden = true;
    }
  }

  // ---------- main action ----------
  async function explain() {
    showError('');
    $('results').hidden = true;
    lastReport = null;
    var t0 = performance.now();
    setStatus('Working...');
    try {
      var cur = await gatherPeriod('cur');
      var prev = await gatherPeriod('prev');
      var notes = cur.notes.concat(prev.notes);
      var input = {
        currentQueries: cur.queries, previousQueries: prev.queries,
        currentPages: cur.pages, previousPages: prev.pages
      };
      var report = SRE.buildReport(input);
      lastReport = report;
      var s = renderSummary(report);
      renderTotals(report);
      renderList('caveats-box', 'caveats', report.caveats);
      renderList('warnings-box', 'warnings', (report.warnings || []).concat(notes));
      renderTables(report);
      $('results').hidden = false;
      $('results-h').focus();
      var ms = Math.round(performance.now() - t0);
      setStatus('Done. Processed in ' + ms + ' ms in your browser.');
      void s;
    } catch (e) {
      setStatus('');
      showError(e && e.message ? e.message : 'Something went wrong reading the files.');
    }
  }

  // ---------- sample data ----------
  async function loadSample() {
    showError('');
    setStatus('Loading sample data...');
    try {
      var ids = Object.keys(SAMPLE_FILES);
      var texts = await Promise.all(ids.map(function (id) {
        return fetch(SAMPLE_FILES[id]).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        });
      }));
      ids.forEach(function (id, i) { $(id).value = texts[i]; });
      ['cur-files', 'prev-files'].forEach(function (id) { $(id).value = ''; });
      listFiles('cur-files', 'cur-files-list');
      listFiles('prev-files', 'prev-files-list');
      await explain();
    } catch (e) {
      setStatus('');
      showError('Could not load the sample data. If you opened this page as a file on your computer, the browser blocks this. Run a local server (for example "python3 -m http.server" in this folder) or use the live site: https://kunal-martech.github.io/search-report-explainer/');
    }
  }

  function clearAll() {
    ['cur-queries', 'cur-pages', 'prev-queries', 'prev-pages', 'cur-files', 'prev-files'].forEach(function (id) { $(id).value = ''; });
    listFiles('cur-files', 'cur-files-list');
    listFiles('prev-files', 'prev-files-list');
    $('results').hidden = true;
    lastReport = null;
    showError('');
    setStatus('Cleared.');
  }

  // ---------- copy and download ----------
  function flashCopied(msg) {
    var s = $('copy-status');
    s.textContent = msg;
    setTimeout(function () { s.textContent = ''; }, 3000);
  }
  function fallbackCopy(text) {
    var ta = $('copy-fallback');
    ta.value = text;
    ta.select();
    var ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.value = '';
    return ok;
  }
  async function copySummary() {
    if (!lastReport) return;
    var s = SRE.summaryText(lastReport);
    var text = s.paragraph + '\n\n' + s.bullets.map(function (b) { return '- ' + b; }).join('\n');
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        flashCopied('Copied');
        return;
      }
    } catch (e) { /* fall through */ }
    flashCopied(fallbackCopy(text) ? 'Copied' : 'Copy failed. Select the summary and copy it manually.');
  }
  function download(name, mime, text) {
    var blob = new Blob([text], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // ---------- wiring ----------
  $('explain-btn').addEventListener('click', explain);
  $('sample-btn').addEventListener('click', loadSample);
  $('clear-btn').addEventListener('click', clearAll);
  $('copy-btn').addEventListener('click', copySummary);
  $('md-btn').addEventListener('click', function () { if (lastReport) download('search-report.md', 'text/markdown;charset=utf-8', SRE.toMarkdown(lastReport)); });
  $('csv-btn').addEventListener('click', function () { if (lastReport) download('search-report.csv', 'text/csv;charset=utf-8', SRE.toCSV(lastReport)); });
  $('cur-files').addEventListener('change', function () { listFiles('cur-files', 'cur-files-list'); });
  $('prev-files').addEventListener('change', function () { listFiles('prev-files', 'prev-files-list'); });
})();
