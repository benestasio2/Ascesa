/* Questionnaire in the page: reads the answers from the form, recomputes the report with the same engine as the
   command line (window.ASCESA) and redraws every tab. Nothing is stored by the page: answers live while it is open,
   and are kept only if the user downloads them (answers.json, used by the next scan).
   Order (3.7): context, knowledge block, targeted questions. The targeted questions reveal the findings, so they stay
   hidden until the knowledge block is closed; closing it locks its answers. */
(function () {
  'use strict';
  const model = JSON.parse(document.getElementById('model').textContent);
  const A = window.ASCESA;
  // The language of the page, for the engine that redraws it and for the few words of this script.
  A.setLang(document.documentElement.lang === 'en' ? 'en' : 'it');
  const L = A.L;
  const $ = id => document.getElementById(id);
  let answers = model.answers || { version: 2 };
  // The scan without the answers: the questions come from it, so answering never changes the questions being answered.
  const base = { snap: model.snap, res: A.assess(model.snap, model.catalog, model.rules) };
  const ctx = () => ({ prev: model.prev, prints: model.prints, history: model.history, questions: model.questions, controls: model.controls, base });
  const analyse = (snap, res) => A.analyse(snap, model.catalog, model.rules, res, answers, ctx());
  const download = (obj, file) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
    a.download = file; document.body.append(a); a.click(); a.remove();
  };

  // Saved with the day and the anonymous id of the computer the report is about: the next scan takes from the downloads
  // folder only the answers that carry its own.
  const stamped = a => Object.assign({}, a, { meta: Object.assign({}, a.meta, { date: new Date().toISOString().slice(0, 10) }, model.env ? { env: model.env } : {}) });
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
    $('qcount').textContent = L(`Hai risposto a ${done.size} voci su ${names.size}.`, `You have answered ${done.size} items of ${names.size}.`);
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
    const an = analyse(snap, res);
    /* The anonymous summary exists only when the scan made one (it holds the anonymous id of the computer). It is made
       again with the answers and plan decisions given in the page, so what is sent matches what the page shows. */
    const c = $('contrib-data'), old = c ? JSON.parse(c.textContent) : undefined;
    const contribution = old ? A.contributionOf(snap, res, an, answers, old.env, { ascesa: old.versions.ascesa, report: old.versions.report }, model.catalog) : undefined;
    if (c && contribution) c.textContent = JSON.stringify(contribution);
    return new DOMParser().parseFromString(A.render(snap, res, model.rules, { css: '', js: '', redacted: !!model.redacted, prevTreatment: (model.answers || {}).treatment, ...(contribution ? { contribution } : {}) }, answers, an), 'text/html');
  }
  function recompute() {
    const doc = render();
    ['tab-sintesi', 'tab-piano', 'tab-stato', 'tab-rilievi', 'tab-rischi', 'tab-norme', 'tab-conoscenza', 'tab-contribuisci', 'tab-metodo'].forEach(id => { if ($(id) && doc.getElementById(id)) $(id).innerHTML = doc.getElementById(id).innerHTML; });
    // The questions depend on the answers (a gate switches norms on or off): the questionnaire is redrawn only when
    // the set of questions changes, so a field being filled in is not lost.
    const ids = root => [...root.querySelectorAll('[data-q]')].map(q => q.dataset.q).join('|');
    const fresh = doc.getElementById('qtab');
    if (fresh && ids(fresh) !== ids($('qtab'))) { $('qtab').innerHTML = fresh.innerHTML; bind(); }
    $('data').textContent = doc.getElementById('data').textContent;
    document.querySelector('header .meta').innerHTML = doc.querySelector('header .meta').innerHTML;
    // Norms and company controls enter the menu when the answer is that the agents are for work, and leave it otherwise.
    document.body.classList.toggle('company', doc.body.classList.contains('company'));
    steps(); count();
    if (window.ascesaGraph) window.ascesaGraph();
  }
  function bind() {
    $('qsave').onclick = () => {
      answers = stamped(answers); download(answers, 'answers.json');
      const m = $('qsaved'); if (m) { m.hidden = false; m.textContent = L('Scaricato answers.json. Ora rilancia la scansione (npx ascesa): lo prende dalla cartella dei download e il report e i confronti successivi useranno queste risposte.', 'answers.json downloaded. Now run the scan again (npx ascesa): it takes the file from the folder of your downloads, and the report and the next comparisons will use these answers.'); }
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
    answers = read(); recompute();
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
    const out = stamped(answers);
    if (Object.keys(t).length) out.treatment = t; else delete out.treatment;
    download(out, 'answers.json');
    const m = $('treat-msg'); if (m) m.textContent = L('Scaricato answers.json, con le risposte al questionario e le decisioni. Rilancia la scansione: le decisioni restano finché le azioni sono nel piano.', 'answers.json downloaded, with the answers to the questionnaire and the decisions. Run the scan again: the decisions stay as long as the actions are in the plan.');
  });
  // Going to the report opens the other tabs, which stay hidden until then.
  function toReport() {
    document.body.classList.remove('gated');
    const t = document.querySelector('[data-tab="sintesi"]'); if (t) t.click();
    window.scrollTo(0, 0);
  }
  bind(); steps(); count();
})();
