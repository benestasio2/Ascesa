/* Questionnaire in the page: reads the answers from the form, recomputes the report with the same engine as the
   command line (window.ASCESA) and redraws every tab but this one. Nothing is stored by the page: answers live
   while it is open, and are kept only if the user downloads them (answers.json, used by the next scan). */
(function () {
  'use strict';
  const model = JSON.parse(document.getElementById('model').textContent);
  const A = window.ASCESA;
  const $ = id => document.getElementById(id);
  let answers = model.answers || { version: 1 };

  const inputs = () => [...document.querySelectorAll('#qform input[data-k]')];
  function read() {
    const out = { version: 1 };
    const set = (k, v) => { let o = out; k.slice(0, -1).forEach(x => { o = o[x] = o[x] || {}; }); o[k[k.length - 1]] = v; };
    inputs().forEach(i => {
      const k = JSON.parse(i.dataset.k);
      if (i.dataset.multi) { if (i.checked) { const cur = k.reduce((o, x) => (o ? o[x] : undefined), out) || []; set(k, cur.concat(i.value)); } }
      else if (i.checked) set(k, i.value);
    });
    return out;
  }
  function count() {
    const names = new Set(inputs().map(i => i.dataset.k)), done = new Set(inputs().filter(i => i.checked).map(i => i.dataset.k));
    $('qcount').textContent = `Hai risposto a ${done.size} domande su ${names.size}.`;
  }
  function recompute() {
    const snap = A.applyAnswers(model.snap, answers);
    const res = A.assess(snap, model.catalog, model.rules);
    const comp = A.compliance(res, model.map, A.contextOf(answers));
    const doc = new DOMParser().parseFromString(A.render(snap, res, model.rules, comp, { css: '', js: '', redacted: !!model.redacted }, answers), 'text/html');
    ['tab-sintesi', 'tab-grafo', 'tab-inventario', 'tab-compliance', 'tab-dettagli'].forEach(id => { $(id).innerHTML = doc.getElementById(id).innerHTML; });
    $('data').textContent = doc.getElementById('data').textContent;
    document.querySelector('footer').innerHTML = doc.querySelector('footer').innerHTML;
    document.querySelector('header .meta').innerHTML = doc.querySelector('header .meta').innerHTML;
    if (window.ascesaGraph) window.ascesaGraph();
  }
  $('qform').addEventListener('change', () => { answers = read(); count(); recompute(); });
  $('qsave').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(answers, null, 2)], { type: 'application/json' }));
    a.download = 'answers.json'; document.body.append(a); a.click(); a.remove();
  };
  $('qclear').onclick = () => { answers = { version: 1 }; inputs().forEach(i => { i.checked = false; }); count(); recompute(); };
  // Going to the report opens the other tabs, which stay hidden until then.
  const toReport = () => {
    document.body.classList.remove('gated');
    const t = document.querySelector('[data-tab="sintesi"]'); if (t) t.click();
    window.scrollTo(0, 0);
  };
  $('qskip').onclick = toReport;
  $('qdone').onclick = toReport;
  count();
})();
