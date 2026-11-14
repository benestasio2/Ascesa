/* Questionnaire in the page: reads the answers from the form, recomputes the report with the same engine as the
   command line (window.ASCESA) and redraws every tab but this one. Nothing is stored by the page: answers live
   while it is open, and are kept only if the user downloads them (answers.json, used by the next scan). */
(function () {
  'use strict';
  const model = JSON.parse(document.getElementById('model').textContent);
  const A = window.ASCESA;
  const $ = id => document.getElementById(id);
  let answers = model.answers || { version: 1 };
  // Accepted risks (M4): kept while the page is open, saved only by downloading accepted.json.
  let accepted = model.accepted || { version: 1, accepted: [] };
  const analyse = (snap, res) => A.analyse(snap, model.catalog, model.rules, res, answers, { prev: model.prev, accepted, history: model.history });
  const download = (obj, file) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    a.download = file; document.body.append(a); a.click(); a.remove();
  };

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
    const comp = A.compliance(res, model.map, A.contextOf(answers, model.snap));
    const doc = new DOMParser().parseFromString(A.render(snap, res, model.rules, comp, { css: '', js: '', redacted: !!model.redacted }, answers, analyse(snap, res)), 'text/html');
    ['tab-sintesi', 'tab-grafo', 'tab-inventario', 'tab-compliance', 'tab-dettagli'].forEach(id => { $(id).innerHTML = doc.getElementById(id).innerHTML; });
    $('data').textContent = doc.getElementById('data').textContent;
    document.querySelector('footer').innerHTML = doc.querySelector('footer').innerHTML;
    document.querySelector('header .meta').innerHTML = doc.querySelector('header .meta').innerHTML;
    if (window.ascesaGraph) window.ascesaGraph();
  }
  $('qform').addEventListener('change', () => { answers = read(); count(); recompute(); });
  $('qsave').onclick = () => download(answers, 'answers.json');
  // Accepting a risk, and saving the accepted ones. Delegated: the findings are redrawn after every change.
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-accept]');
    if (b) {
      const box = b.closest('.accform'), v = k => box.querySelector(`[data-acc="${k}"]`).value.trim();
      if (!v('reason') || !v('author') || !/^\d{4}-\d{2}-\d{2}$/.test(v('until'))) { alert('Servono motivazione, autore e scadenza.'); return; }
      accepted = { version: 1, accepted: [...accepted.accepted.filter(x => x.cause !== b.dataset.accept), { cause: b.dataset.accept, reason: v('reason'), author: v('author'), until: v('until') }] };
      recompute();
    }
    if (ev.target.id === 'accsave') download(accepted, 'accepted.json');
  });
  // What-if (M3): the chosen changes are applied to a copy of the configuration; only the graph and the counts change.
  document.addEventListener('change', ev => {
    if (!ev.target.dataset || !ev.target.dataset.iv) return;
    const ids = [...document.querySelectorAll('[data-iv]:checked')].map(i => i.dataset.iv);
    const base = A.applyAnswers(model.snap, answers), res0 = A.assess(base, model.catalog, model.rules);
    const snap = A.applyInterventions(base, ids, model.catalog), res = A.assess(snap, model.catalog, model.rules);
    const doc = new DOMParser().parseFromString(A.render(snap, res, model.rules, A.compliance(res, model.map, A.contextOf(answers, model.snap)), { css: '', js: '' }, answers), 'text/html');
    $('data').textContent = doc.getElementById('data').textContent;
    const lv = A.levelOf(res), lv0 = A.levelOf(res0), L = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Info', review: 'Info' };
    $('wiout').textContent = ids.length ? `Con queste modifiche: livello ${lv.severity ? L[lv.severity] + (lv.tentative ? ' (da confermare)' : '') : 'nessuna esposizione'} (ora ${lv0.severity ? L[lv0.severity] : 'nessuna esposizione'}), ${res.causes.length} cause (ora ${res0.causes.length}), ${res.findings.length} rilievi (ora ${res0.findings.length}). Il grafo mostra la situazione simulata.` : '';
    if (window.ascesaGraph) window.ascesaGraph();
  });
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
