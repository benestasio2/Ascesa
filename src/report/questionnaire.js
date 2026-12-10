/* Questionnaire in the page: reads the answers from the form, recomputes the report with the same engine as the
   command line (window.ASCESA) and redraws every tab. Nothing is stored by the page: answers live while it is open,
   and are kept only if the user downloads them (answers.json, used by the next scan).
   Order (3.7): context, knowledge block, targeted questions. The targeted questions reveal the findings, so they stay
   hidden until the knowledge block is closed; closing it locks its answers. */
(function () {
  'use strict';
  const model = JSON.parse(document.getElementById('model').textContent);
  const A = window.ASCESA;
  const $ = id => document.getElementById(id);
  let answers = model.answers || { version: 2 };
  // The scan without the answers: the questions come from it, so answering never changes the questions being answered.
  const base = { snap: model.snap, res: A.assess(model.snap, model.catalog, model.rules) };
  const ctx = () => ({ prev: model.prev, history: model.history, questions: model.questions, controls: model.controls, base });
  const analyse = (snap, res) => A.analyse(snap, model.catalog, model.rules, res, answers, ctx());
  const download = (obj, file) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    a.download = file; document.body.append(a); a.click(); a.remove();
  };

  const inputs = () => [...document.querySelectorAll('#qtab input[data-k]')];
  function read() {
    const out = { version: 2, meta: Object.assign({}, answers.meta || {}) };
    const set = (k, v) => { let o = out; k.slice(0, -1).forEach(x => { o = o[x] = o[x] || {}; }); o[k[k.length - 1]] = v; };
    inputs().forEach(i => {
      const k = JSON.parse(i.dataset.k);
      if (i.dataset.text) { if (i.value.trim()) set(k, i.value.trim()); }
      else if (i.dataset.multi) { if (i.checked) { const cur = k.reduce((o, x) => (o ? o[x] : undefined), out) || []; set(k, cur.concat(i.value)); } }
      else if (i.checked) set(k, i.value);
    });
    const lv = document.querySelector('[data-level-pick]:checked');
    if (lv) out.meta.level = lv.value;
    if (answers.treatment) out.treatment = answers.treatment;
    return out;
  }
  function count() {
    const names = new Set(inputs().filter(i => !i.dataset.text).map(i => i.dataset.k)), done = new Set(inputs().filter(i => i.checked).map(i => i.dataset.k));
    $('qcount').textContent = `Hai risposto a ${done.size} voci su ${names.size}.`;
    // Progress per level: a question counts as answered when at least one of its items is.
    document.querySelectorAll('[data-qp]').forEach(tile => {
      const lv = tile.dataset.qp, qs = [...document.querySelectorAll('#qform .q')].filter(q => (q.dataset.level === 'targeted' || q.dataset.level === 'extended' ? q.dataset.level : 'base') === lv);
      const ok = qs.filter(q => [...q.querySelectorAll('input,select,textarea')].some(i => (i.type === 'radio' || i.type === 'checkbox') ? i.checked : i.value)).length;
      tile.querySelector('b').textContent = ok;
      tile.querySelector('i').style.width = (qs.length ? ok / qs.length * 100 : 0).toFixed(0) + '%';
    });
  }
  // Steps shown for the chosen level; the targeted ones only once the knowledge block is locked.
  function steps() {
    const level = (answers.meta && answers.meta.level) || 'targeted', locked = !!(answers.meta && answers.meta.locked);
    document.querySelectorAll('.qstep').forEach(s => {
      const st = s.dataset.step;
      s.hidden = st === 'targeted' ? !(locked && level !== 'base') : st === 'extended' ? !(locked && level === 'extended') : false;
    });
  }
  function render() {
    const snap = A.applyAnswers(model.snap, answers);
    const res = A.assess(snap, model.catalog, model.rules);
    return new DOMParser().parseFromString(A.render(snap, res, model.rules, { css: '', js: '', redacted: !!model.redacted, prevTreatment: (model.answers || {}).treatment }, answers, analyse(snap, res)), 'text/html');
  }
  function recompute() {
    const doc = render();
    ['tab-sintesi', 'tab-piano', 'tab-stato', 'tab-rilievi', 'tab-rischi', 'tab-norme', 'tab-conoscenza', 'tab-metodo'].forEach(id => { if ($(id) && doc.getElementById(id)) $(id).innerHTML = doc.getElementById(id).innerHTML; });
    // The questions depend on the answers (a gate switches norms on or off): the questionnaire is redrawn only when
    // the set of questions changes, so a field being filled in is not lost.
    const ids = root => [...root.querySelectorAll('[data-q]')].map(q => q.dataset.q).join('|');
    const fresh = doc.getElementById('qtab');
    if (fresh && ids(fresh) !== ids($('qtab'))) { $('qtab').innerHTML = fresh.innerHTML; bind(); }
    $('data').textContent = doc.getElementById('data').textContent;
    document.querySelector('footer').innerHTML = doc.querySelector('footer').innerHTML;
    document.querySelector('header .meta').innerHTML = doc.querySelector('header .meta').innerHTML;
    steps(); count();
    if (window.ascesaGraph) window.ascesaGraph();
  }
  function bind() {
    $('qsave').onclick = () => {
      answers.meta = Object.assign({}, answers.meta, { date: new Date().toISOString().slice(0, 10) }); download(answers, 'answers.json');
      const m = $('qsaved'); if (m) { m.hidden = false; m.textContent = 'Scaricato answers.json. Ora rilancia la scansione (npm run scan): lo prende dalla cartella dei download e il report e i confronti successivi useranno queste risposte.'; }
    };
    $('qclear').onclick = () => { answers = { version: 2 }; inputs().forEach(i => { i.checked = false; if (i.dataset.text) i.value = ''; }); recompute(); };
    $('qskip').onclick = toReport;
    $('qdone').onclick = toReport;
    // Closing the knowledge block locks it: those answers were given before seeing the targeted questions.
    const lock = $('qlock');
    if (lock) lock.onclick = () => {
      answers = read(); answers.meta.locked = true;
      document.querySelectorAll('[data-step="knowledge"] input').forEach(i => { i.disabled = true; });
      lock.remove(); recompute();
    };
  }
  $('qtab').addEventListener('change', ev => {
    if (ev.target.dataset && ev.target.dataset.iv) return;
    answers = read(); recompute();
  });
  // What-if (M3): the chosen changes are applied to a copy of the configuration; only the graph and the counts change.
  document.addEventListener('change', ev => {
    if (!ev.target.dataset || !ev.target.dataset.iv) return;
    const ids = [...document.querySelectorAll('[data-iv]:checked')].map(i => i.dataset.iv);
    const base = A.applyAnswers(model.snap, answers), res0 = A.assess(base, model.catalog, model.rules);
    const snap = A.applyInterventions(base, ids, model.catalog), res = A.assess(snap, model.catalog, model.rules);
    const doc = new DOMParser().parseFromString(A.render(snap, res, model.rules, { css: '', js: '' }, answers), 'text/html');
    $('data').textContent = doc.getElementById('data').textContent;
    const lv = A.levelOf(res), lv0 = A.levelOf(res0), L = { critical: 'Critico', high: 'Alto', medium: 'Medio', low: 'Info', review: 'Info' };
    $('wiout').textContent = ids.length ? `Con queste modifiche: livello ${lv.severity ? L[lv.severity] + (lv.tentative ? ' (da confermare)' : '') : 'nessuna esposizione'} (ora ${lv0.severity ? L[lv0.severity] : 'nessuna esposizione'}), ${res.causes.length} cause (ora ${res0.causes.length}), ${res.findings.length} rilievi (ora ${res0.findings.length}). Il grafo mostra la situazione simulata.` : '';
    if (window.ascesaGraph) window.ascesaGraph();
  });
  // Remediation plan: a decision on an action recomputes the hypothetical situation; nothing is kept unless saved.
  document.addEventListener('change', ev => {
    if (!ev.target.dataset || ev.target.dataset.treat === undefined) return;
    const t = Object.assign({}, answers.treatment || {});
    if (ev.target.value) t[ev.target.dataset.treat] = ev.target.value; else delete t[ev.target.dataset.treat];
    answers = Object.assign({}, answers, { treatment: t });
    if (!Object.keys(t).length) delete answers.treatment;
    recompute();
  });
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('[data-treat-save]');
    if (!b) return;
    // Only decisions on actions still in the plan: the others belong to causes that are gone.
    const keys = new Set([...document.querySelectorAll('[data-treat]')].map(i => i.dataset.treat));
    const t = Object.fromEntries(Object.entries(answers.treatment || {}).filter(([k]) => keys.has(k)));
    const out = Object.assign({}, answers, { meta: Object.assign({}, answers.meta, { date: new Date().toISOString().slice(0, 10) }) });
    if (Object.keys(t).length) out.treatment = t; else delete out.treatment;
    download(out, 'answers.json');
    const m = $('treat-msg'); if (m) m.textContent = 'Scaricato answers.json, con le risposte al questionario e le decisioni. Rilancia la scansione: le decisioni restano finché le azioni sono nel piano.';
  });
  // Going to the report opens the other tabs, which stay hidden until then.
  function toReport() {
    document.body.classList.remove('gated');
    const t = document.querySelector('[data-tab="sintesi"]'); if (t) t.click();
    window.scrollTo(0, 0);
  }
  bind(); steps(); count();
})();
