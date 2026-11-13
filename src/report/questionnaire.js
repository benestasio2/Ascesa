/* Questionnaire in the page: reads the answers from the form, keeps them in the browser, recomputes the
   report with the same engine as the command line (window.ASCESA) and redraws every tab but this one. */
(function () {
  'use strict';
  const model = JSON.parse(document.getElementById('model').textContent);
  const A = window.ASCESA, KEY = 'ascesa-answers';
  const $ = id => document.getElementById(id);
  const store = { get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private mode: answers live until the page closes */ } },
    clear() { try { localStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ } } };

  // The newest between the answers saved in the browser and those embedded at scan time.
  const saved = store.get(), embedded = model.answers;
  let answers = saved && (!embedded || (saved.saved_at || '') > (embedded.saved_at || '')) ? saved : (embedded || { version: 1 });

  const inputs = () => [...document.querySelectorAll('#qform input[data-k]')];
  function fill() {
    const get = k => k.reduce((o, x) => (o && typeof o === 'object' ? o[x] : undefined), answers);
    inputs().forEach(i => { const v = get(JSON.parse(i.dataset.k)); i.checked = i.dataset.multi ? Array.isArray(v) && v.includes(i.value) : v === i.value; });
  }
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
    const doc = new DOMParser().parseFromString(A.render(snap, res, model.rules, comp, { css: '', js: '' }, answers), 'text/html');
    ['tab-sintesi', 'tab-grafo', 'tab-inventario', 'tab-compliance', 'tab-dettagli'].forEach(id => { $(id).innerHTML = doc.getElementById(id).innerHTML; });
    $('data').textContent = doc.getElementById('data').textContent;
    document.querySelector('footer').innerHTML = doc.querySelector('footer').innerHTML;
    if (window.ascesaGraph) window.ascesaGraph();
  }
  $('qform').addEventListener('change', () => { answers = Object.assign(read(), { saved_at: new Date().toISOString() }); store.set(answers); count(); recompute(); });
  $('qsave').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(answers, null, 2)], { type: 'application/json' }));
    a.download = 'answers.json'; document.body.append(a); a.click(); a.remove();
  };
  const toReport = () => { const t = document.querySelector('[data-tab="sintesi"]'); if (t) t.click(); window.scrollTo(0, 0); };
  $('qskip').onclick = () => { try { localStorage.setItem('ascesa-skip', '1'); } catch (e) { /* no storage */ } toReport(); };
  $('qdone').onclick = toReport;
  $('qclear').onclick =() => { answers = { version: 1 }; store.clear(); fill(); count(); recompute(); };
  fill(); count();
  // Answers newer than those of the scan are in the browser only: apply them now.
  if (answers === saved) recompute();
})();
