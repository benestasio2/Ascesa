/* Report page script: tabs, data-flow graph, shared stores view, Play of one agent's run, print and expand.
   Plain browser JavaScript, no dependencies, no network. Reads its data from <script id="data">. */
window.ascesaGraph = function () {
  'use strict';
  const D = JSON.parse(document.getElementById('data').textContent);
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  // The words in the language of the page (<html lang>).
  const L = (it, en) => (document.documentElement.lang === 'en' ? en : it);
  const list = a => { a = [...new Set(a)]; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + L(' e ', ' and ') + a[a.length - 1]; };

  // Tooltips: the title of a page element shown at once in a box, also on keyboard focus. The browser's own appears
  // late or not at all in some viewers. While the box is shown the title moves to data-tip, so the two do not overlap;
  // it comes back when the pointer leaves. Elements of the graph keep their SVG <title>. Installed once.
  if (!window.ascesaTip) {
    const box = window.ascesaTip = document.createElement('div');
    box.className = 'tip'; box.setAttribute('role', 'tooltip'); box.hidden = true; document.body.appendChild(box);
    let cur = null;
    const hide = () => { box.hidden = true; if (cur) { cur.setAttribute('title', cur.dataset.tip); delete cur.dataset.tip; cur = null; } };
    const open = ev => {
      const t = ev.target instanceof Element ? ev.target.closest('[title]') : null;
      if (!t || t === cur || t instanceof SVGElement || !t.getAttribute('title')) return;
      hide(); cur = t; t.dataset.tip = t.getAttribute('title'); t.removeAttribute('title');
      box.textContent = t.dataset.tip; box.hidden = false;
      const r = t.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
      box.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
      box.style.top = (r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
    };
    const close = ev => { if (cur && !(ev.relatedTarget instanceof Node && cur.contains(ev.relatedTarget))) hide(); };
    document.addEventListener('mouseover', open); document.addEventListener('focusin', open);
    document.addEventListener('mouseout', close); document.addEventListener('focusout', close);
    addEventListener('scroll', hide, true);
  }

  // Tabs
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const show = id => { tabs.forEach(t => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', on); $('tab-' + t.dataset.tab).hidden = !on; });
    // The header names the tab shown.
    const p = $('tab-' + id); if ($('vtitle') && p) $('vtitle').textContent = p.dataset.title; };
  tabs.forEach(t => { t.onclick = () => { show(t.dataset.tab); window.scrollTo(0, 0); try { history.replaceState(null, '', '#' + t.dataset.tab); } catch (e) { /* file: URLs */ } }; });
  // Severity filter of the findings: after a redraw the buttons show the choice still on the body.
  const sevf = document.body.dataset.sevf || '';
  document.querySelectorAll('[data-sevf]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.sevf === sevf)));
  // The other filters too (plan, compliance, component): the choice sits on the body and is shown again after a redraw.
  const planf = document.body.dataset.planf || '';
  document.querySelectorAll('[data-planf]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.planf === planf)));
  const all = document.body.classList.contains('cmpl-all');
  document.querySelectorAll('[data-cmpl]').forEach(x => x.setAttribute('aria-pressed', String((x.dataset.cmpl === 'all') === all)));
  window.ascesaCompf = () => { const v = document.body.dataset.compf || '';
    document.querySelectorAll('[data-compf]').forEach(s => { s.value = v; });
    document.querySelectorAll('details[data-ents]').forEach(d => d.classList.toggle('compoff', !!v && !d.dataset.ents.split(' ').includes(v))); };
  window.ascesaCompf();
  // Header buttons: light or dark theme (the system one until chosen), print.
  if ($('theme')) $('theme').onclick = () => { const r = document.documentElement, dark = r.dataset.theme ? r.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; r.dataset.theme = dark ? 'light' : 'dark'; };
  if ($('print')) $('print').onclick = () => window.print();
  // While the report is gated only the questionnaire shows; on a redraw, stay on the current tab.
  const current = tabs.find(t => t.getAttribute('aria-selected') === 'true');
  const gated = document.body.classList.contains('gated');
  const start = document.querySelector('[role=tablist]').dataset.start;
  show(gated ? 'questionario' : tabs.some(t => '#' + t.dataset.tab === location.hash) ? location.hash.slice(1) : current ? current.dataset.tab : start);
  // A tab named in the address opens at its top, also where a section inside it has the same id.
  if (!current && tabs.some(t => '#' + t.dataset.tab === location.hash)) setTimeout(() => window.scrollTo(0, 0), 0);
  // Links to a tab, optionally to an element in it (a cause, the method): the element is opened and scrolled to.
  const reveal = id => {
    const t = id && $(id);
    if (!t) { window.scrollTo(0, 0); return; }
    // A link to something hidden by the "only deviations" filter shows everything.
    if (t.closest('#tab-norme .nodev')) document.body.classList.add('cmpl-all');
    for (let d = t; d; d = d.parentElement) { if (d.tagName === 'DETAILS') d.open = true; if (d.classList.contains('fold')) fold(d, true); }
    t.scrollIntoView({ block: 'start' });
  };
  document.querySelectorAll('[data-goto], a[data-scroll]').forEach(a => {
    a.onclick = ev => {
      ev.preventDefault();
      if (a.dataset.goto) show(a.dataset.goto);
      if (a.dataset.agent) { setLens(null); setView(a.dataset.agent); pick(); marks(); draw(); }
      // Linked views: a plan row, a risk or a cause opens the graph on its paths, or simulates its change.
      if (a.dataset.paths || a.dataset.chokeLink) {
        const l = a.dataset.chokeLink ? { kind: 'choke', id: a.dataset.chokeLink } : { kind: 'paths', ids: a.dataset.paths.split(' ') };
        if (lensOk(l)) { stopPlay(); setLens(l); setView(ALL); pick(); marks(); draw(); }
      }
      // A scenario (M8) plays exactly its path on the graph.
      if (a.dataset.scenario) { steps = scenarioSteps(D.scenarios[+a.dataset.scenario]); at = -1; window.scrollTo(0, 0); $('play').click(); return; }
      reveal(a.dataset.scroll);
    };
  });
  // On a phone the long tabs show the titles of their sections (the first one open): one touch opens them. The ones
  // opened stay open after a redraw. The rule that hides is in the style, for narrow screens only.
  const opened = window.ascesaFolds = window.ascesaFolds || new Set();
  const fold = (s, open) => { s.classList.toggle('open', open); s.querySelector('.foldb').setAttribute('aria-expanded', String(open)); };
  if (matchMedia('(max-width: 600px)').matches) [['tab-stato', 1], ['tab-norme', 1], ['tab-metodo', 0]].forEach(([id, first]) => {
    const tab = $(id); if (!tab) return;
    [...tab.children].filter(s => s.tagName === 'SECTION' && s.firstElementChild && s.firstElementChild.tagName === 'H2').forEach((s, i) => {
      const h = s.firstElementChild, b = document.createElement('button'), key = id + ':' + h.textContent;
      b.type = 'button'; b.className = 'foldb'; b.append(...h.childNodes); h.append(b); s.classList.add('fold');
      fold(s, i < first || opened.has(key));
      b.onclick = () => { const open = !s.classList.contains('open'); fold(s, open); if (open) opened.add(key); else opened.delete(key); };
    });
  });
  document.querySelectorAll('[data-expand]').forEach(b => {
    b.onclick = () => b.closest('[role=tabpanel]').querySelectorAll('details').forEach(d => { d.open = b.dataset.expand === 'open'; });
  });
  // Delegated on the document, so they work on the parts drawn again when the questionnaire changes. This function
  // runs again at every redraw: the listeners are added once only (else one click would act once per redraw).
  if (!window.ascesaDelegated) {
    window.ascesaDelegated = true;
    // Controls and norms: only the deviations, or everything. The choice sits on the body, so it survives a new render.
    document.addEventListener('change', e => {
      if (e.target.matches && e.target.matches('[data-compf]')) { document.body.dataset.compf = e.target.value; window.ascesaCompf(); }
    });
    document.addEventListener('click', e => {
      const sf = e.target.closest && e.target.closest('[data-sevf]');
      if (sf) { document.body.dataset.sevf = sf.dataset.sevf; document.querySelectorAll('[data-sevf]').forEach(x => x.setAttribute('aria-pressed', String(x === sf))); }
      const b = e.target.closest && e.target.closest('[data-cmpl]');
      if (b) { document.body.classList.toggle('cmpl-all', b.dataset.cmpl === 'all'); document.querySelectorAll('[data-cmpl]').forEach(x => x.setAttribute('aria-pressed', String(x.dataset.cmpl === b.dataset.cmpl))); }
      const pf = e.target.closest && e.target.closest('[data-planf]');
      if (pf) { document.body.dataset.planf = pf.dataset.planf; document.querySelectorAll('[data-planf]').forEach(x => x.setAttribute('aria-pressed', String(x === pf))); }
      // OWASP table: a reference opens the list of its causes below its row.
      const o = e.target.closest && e.target.closest('[data-asi]');
      const row = o && document.getElementById('asi-' + o.dataset.asi);
      if (row) { row.hidden = !row.hidden; o.setAttribute('aria-expanded', String(!row.hidden)); }
    });
    // The report for an AI assistant (anonymous in a page built to be shared), embedded in the page, saved as a file.
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-ai-download]');
      if (!b) return;
      const id = b.dataset.aiDownload, el = document.getElementById(id);
      if (!el) { alert(L('Questo report non contiene il testo per l’assistente AI: rilancia la scansione con npx ascesa.', 'This report does not hold the text for the AI assistant: run the scan again with npx ascesa.')); return; }
      const url = URL.createObjectURL(new Blob([JSON.parse(el.textContent)], { type: 'text/markdown;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'ascesa-for-ai-assistant.md' });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    // Text to the clipboard, also where the page is a local file and the browser refuses the newer way.
    const copyText = (text, said) => {
      const fallback = () => { const ta = Object.assign(document.createElement('textarea'), { value: text }); document.body.appendChild(ta); ta.select(); const done = document.execCommand('copy'); ta.remove(); said(done); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => said(true), fallback); else fallback();
    };
    // The changes of the plan as text.
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-copy]'), el = b && document.getElementById(b.dataset.copy), msg = document.getElementById('copy-msg');
      if (el) copyText(el.textContent, done => { if (msg) msg.textContent = done ? L('Copiato.', 'Copied.') : L('Copia non riuscita: seleziona il testo e copialo a mano.', 'The copy did not work: select the text and copy it by hand.'); });
    });
    // Anonymous contribution: nothing leaves the page and no file is written unless the person clicks.
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-contrib]');
      const el = document.getElementById('contrib-data');
      if (!b || !el) return;
      const text = JSON.stringify(JSON.parse(el.textContent), null, 2), msg = document.getElementById('contrib-msg');
      const say = t => { if (msg) msg.textContent = t; };
      const copy = (ok, ko) => copyText(text, done => say(done ? ok : ko));
      if (b.dataset.contrib === 'copy') {
        copy(L('Riepilogo copiato.', 'Summary copied.'), L('Copia non riuscita: apri «Cosa invii» e copia a mano il contenuto esatto.', 'The copy did not work: open “What you send” and copy the exact content by hand.'));
      } else if (b.dataset.contrib === 'download') {
        const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'application/json;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'contributo.json' });
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        say(L('File contributo.json scaricato.', 'File contributo.json downloaded.'));
      } else if (b.dataset.contrib === 'issue') {
        // Issue form of the repository, with the summary already in its field. GitHub accepts addresses up to about
        // 8000 characters: a longer summary is copied and the form opens empty, to paste it into.
        const form = 'https://github.com/benestasio2/Ascesa/issues/new?template=contributo.yml&title=' + encodeURIComponent(L('Contributo anonimo', 'Anonymous contribution'));
        const url = form + '&contribution=' + encodeURIComponent(JSON.stringify(JSON.parse(el.textContent)));
        if (url.length <= 7500) { window.open(url, '_blank', 'noopener'); return; }
        copy(L('Il riepilogo è lungo: l’ho copiato. Incollalo nel campo «Riepilogo» del modulo che si è aperto.', 'The summary is long: it has been copied. Paste it in the field “Summary” of the form that has opened.'), L('Il riepilogo è lungo e la copia non è riuscita: apri «Cosa invii», copia il contenuto esatto e incollalo nel modulo.', 'The summary is long and the copy did not work: open “What you send”, copy the exact content and paste it in the form.'));
        window.open(form, '_blank', 'noopener');
      }
    });
  }
  // Print: every tab in sequence (style.css), every finding open, the graph still; restored afterwards.
  let closed = [];
  window.onbeforeprint = () => { stopPlay(); $('graph').classList.remove('playing'); closed = [...document.querySelectorAll('details:not([open])')]; closed.forEach(d => { d.open = true; }); };
  window.onafterprint = () => { closed.forEach(d => { d.open = false; }); closed = []; };

  // Graph model: engine nodes and edges, plus a virtual source for agents that read outside content directly,
  // and grantees of the same kind on the same folders merged into one node.
  const A = Object.fromEntries(D.agents.map(a => [a.id, a]));
  const nodes = {}, edges = [];
  const sevOf = id => D.findings.filter(f => f.agent === id).map(f => f.severity).sort((x, y) => D.sevOrder.indexOf(x) - D.sevOrder.indexOf(y))[0];
  const gmap = {};
  const grantees = D.graph.nodes.filter(n => n.kind === 'grantee');
  for (const g of grantees) {
    const targets = D.graph.edges.filter(e => e.from === g.id).map(e => e.to).sort().join(',');
    const kind = g.label.split(' ')[0];
    const key = 'gg:' + kind + ':' + targets;
    gmap[g.id] = key;
    nodes[key] = nodes[key] || { id: key, kind: 'grantee', n: 0, gkind: kind, refs: [] };
    nodes[key].n++; nodes[key].refs.push(g.label.split(' ').slice(1).join(' '));
  }
  for (const k in nodes) { const g = nodes[k]; g.label = g.n + ' ' + (g.gkind === 'routine' ? 'routine cloud' : g.gkind === 'remote-session' ? (g.n > 1 ? 'sessioni remote' : 'sessione remota') : g.gkind === 'other' ? 'altri scrittori (conosciuto)' : g.gkind); g.tainted = true; }
  // Credentials of the same component in one node (phase 6): what matters is that it can read them.
  const secrets = D.graph.nodes.filter(n => n.kind === 'secret');
  for (const x of secrets) {
    const who = (D.graph.edges.find(e => e.to === x.id && e.type === 'reaches') || {}).from || '', key = 'sec:' + who;
    gmap[x.id] = key;
    nodes[key] = nodes[key] || { id: key, kind: 'secret', n: 0, refs: [], tainted: false };
    nodes[key].n++; nodes[key].refs.push(x.label); nodes[key].tainted = nodes[key].tainted || x.tainted;
  }
  for (const k in nodes) if (nodes[k].kind === 'secret') nodes[k].label = nodes[k].n === 1 ? nodes[k].refs[0] : nodes[k].n + L(' credenziali', ' credentials');
  D.graph.nodes.filter(n => n.kind !== 'grantee' && n.kind !== 'secret').forEach(n => { nodes[n.id] = Object.assign({}, n); });
  const direct = D.agents.filter(a => a.ingress === 'direct');
  if (direct.length) nodes.ext = { id: 'ext', kind: 'source', label: L('Contenuti non fidati', 'Untrusted content'), tainted: true };
  const seen = new Set();
  const addE = (from, to, type) => { const k = from + '>' + to + '>' + type; if (!seen.has(k)) { seen.add(k); edges.push({ from, to, type }); } };
  direct.forEach(a => addE('ext', a.id, 'untrusted'));
  D.graph.edges.forEach(e => addE(gmap[e.from] || e.from, gmap[e.to] || e.to, e.type));
  /* Exits by channel (2026-12-14): the engine has one exit; here each agent goes to the channels of its tools that send
     data out: web, messages to people, sharing and publishing. A channel not known keeps the node "Internet". Findings
     and paths still end in "internet": xk and xn translate them to the exits of the agent before it. */
  const CHN = ['web', 'message', 'share', 'unknown'];
  const exitId = c => (c === 'unknown' ? 'internet' : 'exit:' + c);
  const exitsOf = id => {
    const a = A[id], cs = a ? [...new Set(a.items.filter(i => i.caps.includes('E')).flatMap(i => i.channels || ['unknown']))] : [];
    return (cs.length ? CHN.filter(c => cs.includes(c)) : ['unknown']).map(exitId);
  };
  if (nodes.internet) {
    const EXN = { web: 'Web', message: 'Messaggi a persone', share: 'Condivisione e pubblicazione' };
    edges.filter(e => e.to === 'internet' && e.type === 'egress').forEach(e => {
      const xs = exitsOf(e.from);
      // The edge stays when a channel is not known; the others are added.
      if (!xs.includes('internet')) edges.splice(edges.indexOf(e), 1);
      xs.filter(x => x !== 'internet').forEach(x => { if (!nodes[x]) nodes[x] = { id: x, kind: 'egress', label: EXN[x.slice(5)] || 'Internet', tainted: false }; addE(e.from, x, 'egress'); });
    });
    if (!edges.some(e => e.to === 'internet')) delete nodes.internet;
  }
  const xk = (f, t) => (t === 'internet' ? exitsOf(f).map(x => f + '>' + x) : [f + '>' + t]);
  const xn = (ids, map) => ids.flatMap((n, i) => (n === 'internet' ? exitsOf(ids[i - 1]) : [map ? map(n) : n]));
  const name = id => (nodes[id] ? nodes[id].label : id);
  const capItems = (a, c) => a.items.filter(i => i.caps.includes(c)).map(i => i.name);
  // Nobody in front of the screen (phase 6): agents that run as cloud routines, and routines granted cloud access.
  const alone = n => (n.kind === 'agent' && A[n.id] && (A[n.id].runs_on || []).includes('cloud-routine')) || (n.kind === 'grantee' && n.gkind === 'routine');
  const subOf = n => {
    const sev = n.kind === 'agent' ? sevOf(n.id) : null;
    return (n.kind === 'agent' ? (A[n.id].parent ? L('agente su ', 'agent on ') + name(A[n.id].parent) : (D.products && D.products[n.id]) || L('piattaforma', 'platform')) + (sev ? ' · ' + D.sevIt[sev].toLowerCase() : '')
      : n.kind === 'store' ? (n.tainted ? L('raggiungibile da contenuti non fidati', 'within reach of untrusted content') : L('spazio', 'space'))
      : n.kind === 'grantee' ? L('accesso dal cloud', 'access from the cloud') : n.kind === 'source' ? L('pagine web, email, file', 'web pages, email, files')
      : n.kind === 'secret' ? (n.tainted ? L('leggibile da un componente esposto', 'readable by an exposed component') : L('credenziale leggibile', 'readable credential'))
      : n.kind === 'identity' ? L('account usato da più agenti', 'account used by more than one agent') : ({ 'exit:web': L('richieste a qualsiasi indirizzo', 'requests to any address'), 'exit:message': L('email, chat, commenti, inviti', 'email, chat, comments, invitations'), 'exit:share': L('permessi, link pubblici, pubblicazione', 'permissions, public links, publishing') }[n.id] || L('invio all’esterno, canale non noto', 'sending data out, unknown channel'))) + (alone(n) ? L(' · lavora da solo, senza nessuno davanti allo schermo', ' · works alone, with nobody in front of the screen') : '');
  };

  // Views
  const ALL = '__all', SHARED = '__shared';
  // The view survives a redraw (answers) when it still exists.
  let view = window.ascesaView && (window.ascesaView === SHARED || A[window.ascesaView]) ? window.ascesaView : ALL;
  const setView = v => { view = window.ascesaView = v; };
  const sharedStores = () => {
    const out = {};
    Object.values(nodes).filter(n => n.kind === 'store').forEach(s => {
      const w = new Set(edges.filter(e => e.to === s.id && e.type === 'writes').map(e => e.from));
      const r = new Set(edges.filter(e => e.from === s.id && (e.type === 'reads' || e.type === 'instructs')).map(e => e.to));
      if (new Set([...w, ...r]).size > 1 && w.size) out[s.id] = { w: [...w], r: [...r] };
    });
    return out;
  };
  const visible = () => {
    if (view === ALL) return null;
    if (view === SHARED) { const sh = sharedStores(), v = new Set(Object.keys(sh)); Object.values(sh).forEach(x => [...x.w, ...x.r].forEach(n => v.add(n))); return v; }
    const a = A[view], v = new Set([a.id]);
    edges.forEach(e => { if (e.from === a.id) v.add(e.to); if (e.to === a.id) v.add(e.from); });
    [...a.taint_path, ...a.indirect_path].forEach(n => v.add(gmap[n] || n));
    D.findings.filter(f => f.agent === a.id).forEach(f => xn(f.path, n => gmap[n] || n).forEach(n => v.add(n)));
    a.instruction_stores.forEach(s => edges.filter(e => e.to === s && e.type === 'writes').forEach(e => v.add(e.from)));
    return v;
  };
  const lit = vis => {
    if (!vis) return null;
    if (view === SHARED) { const sh = sharedStores(); return new Set(edges.filter(e => sh[e.from] || sh[e.to]).map(e => e.from + '>' + e.to)); }
    return new Set(edges.filter(e => vis.has(e.from) && vis.has(e.to) && (e.from === view || e.to === view || nodes[e.from].kind !== 'agent' || nodes[e.to].kind !== 'agent' || e.type === 'delegates')).map(e => e.from + '>' + e.to));
  };
  // Reading and writing the same store is drawn as one line with two arrowheads; two synced folders, likewise.
  const rw = t => t === 'reads' || t === 'writes';
  const both = e => (rw(e.type) && edges.some(x => x.from === e.to && x.to === e.from && rw(x.type))) || (e.type === 'syncs' && edges.some(x => x.from === e.to && x.to === e.from && x.type === 'syncs'));
  const drawable = (vis, on) => edges.filter(e => {
    if (vis && !(vis.has(e.from) && vis.has(e.to))) return false;
    if (on && !on.has(e.from + '>' + e.to)) return false;
    // In the whole graph the parent is in each sub-agent's subtitle; the delegation lines would only cross everything.
    return !(both(e) && (e.type === 'syncs' ? e.from > e.to : nodes[e.from].kind === 'store'));
  });

  // Layout (2026-12-12): five columns with a heading, from where untrusted content enters to where data goes out;
  // one row per element; curved lines coloured by kind of relation, each kind can be switched off. Dark panel.
  const NW = 178, NH = 46, GAP = 18, TOP = 40, GUT = 92;
  const SC = { critical: 'crit', high: 'high', medium: 'med', low: 'info', review: 'info' };
  const COLS = L(['Da dove entra', 'Piattaforme', 'Spazi', 'Agenti', 'Dove esce'], ['Where it gets in', 'Platforms', 'Spaces', 'Agents', 'Where it gets out']);
  const colOf = n => (n.kind === 'source' || n.kind === 'grantee' ? 0 : n.kind === 'store' || n.kind === 'secret' ? 2 : n.kind === 'egress' || n.kind === 'identity' ? 4 : n.kind === 'agent' && A[n.id] && A[n.id].parent ? 3 : 1);
  const ET = L({ unt: 'contenuti non fidati', scr: 'scrive', let: 'viene letta da', ins: 'dà istruzioni', del: 'esegue l’agente', egr: 'invia all’esterno', syn: 'sincronizzata con', cred: 'può leggere la credenziale', act: 'agisce come' },
    { unt: 'untrusted content', scr: 'writes', let: 'is read by', ins: 'gives instructions', del: 'runs the agent', egr: 'sends data out', syn: 'in sync with', cred: 'can read the credential', act: 'acts as' });
  const kindOf = e => ({ untrusted: 'unt', writes: 'scr', reads: 'let', instructs: 'ins', delegates: 'del', egress: 'egr', syncs: 'syn', reaches: 'cred', 'acts-as': 'act' }[e.type] || 'let');
  const off = window.ascesaOff = window.ascesaOff || new Set();
  const sevRank = n => (n.kind === 'agent' && sevOf(n.id) ? D.sevOrder.indexOf(sevOf(n.id)) : 9);
  // Names cut to the width they have, not to a number of letters: a box is as wide for «iiii» as for «MMMM». Measured
  // on a canvas, because the drawing may be in a tab not shown yet.
  const pen = document.createElement('canvas').getContext('2d'), FACE = getComputedStyle(document.body).fontFamily;
  const fit = (s, max, font) => { pen.font = `${font} ${FACE}`; let t = String(s); if (pen.measureText(t).width <= max) return t;
    while (t.length > 1 && pen.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; };
  function layout(ids, nw, nh, gap, gut, top) {
    const cols = [[], [], [], [], []];
    ids.map(id => nodes[id]).sort((x, y) => sevRank(x) - sevRank(y) || (x.label < y.label ? -1 : 1)).forEach(n => cols[colOf(n)].push(n));
    const used = [0, 1, 2, 3, 4].filter(i => cols[i].length), xOf = {};
    used.forEach((c, j) => { xOf[c] = 16 + nw / 2 + j * (nw + gut); });
    const W = Math.max(560, 32 + used.length * nw + Math.max(0, used.length - 1) * gut);
    const rows = Math.max(1, ...cols.map(c => c.length)), pos = {};
    cols.forEach((c, i) => { const o = (rows - c.length) / 2; c.forEach((n, j) => { pos[n.id] = { x: xOf[i], y: top + (o + j) * (nh + gap) + nh / 2, c: i, n }; }); });
    return { pos, W, H: top + rows * (nh + gap) + 4, used, xOf };
  }
  // A line that jumps over columns runs through the free space between their nodes (phase 5), so that it touches only
  // its two ends: at every column in between it passes at the gap nearest to the straight line, then curves on.
  function route(a, b, nw, nh, pos) {
    const fw = b.c > a.c, side = fw ? 1 : -1, xa = a.x + side * nw / 2, xb = b.x - side * nw / 2;
    const cols = {};
    Object.values(pos).forEach(p => { (cols[p.c] = cols[p.c] || []).push(p); });
    const mid = Object.keys(cols).map(Number).filter(c => (fw ? c > a.c && c < b.c : c < a.c && c > b.c)).sort((x, y) => (fw ? x - y : y - x));
    const pts = [[xa, a.y]];
    mid.forEach(c => {
      const ns = cols[c].sort((p, q) => p.y - q.y), x = ns[0].x;
      const want = a.y + (b.y - a.y) * (x - xa) / (xb - xa);
      // Free lanes: above the first node, between two nodes, below the last one.
      const lanes = [ns[0].y - nh / 2 - 9, ...ns.slice(1).map((p, i) => (ns[i].y + p.y) / 2), ns[ns.length - 1].y + nh / 2 + 9];
      const y = lanes.reduce((best, l) => (Math.abs(l - want) < Math.abs(best - want) ? l : best), lanes[0]);
      pts.push([x - side * (nw / 2 + 6), y], [x + side * (nw / 2 + 6), y]);
    });
    pts.push([xb, b.y]);
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (y0 === y1) { d += ` L${x1},${y1}`; continue; }
      const m = (x1 - x0) / 2; d += ` C${x0 + m},${y0} ${x1 - m},${y1} ${x1},${y1}`;
    }
    return d;
  }
  // Draws nodes and edges into an svg: shared by the graph and its preview in the summary.
  const CAPS = ['U', 'P', 'E', 'W', 'A'];
  function paint(svg, ids, es, o) {
    const nw = o.mini ? 150 : NW, nh = o.mini ? 30 : NH, { pos, W, H, used, xOf } = layout(ids, nw, nh, o.mini ? 8 : GAP, o.mini ? 60 : GUT, o.mini ? 30 : TOP);
    svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.classList.remove('playing', 'lens');
    const defs = el('defs', {}, svg);
    Object.keys(ET).forEach(k => { const m = el('marker', { id: (o.mini ? 'mm-' : 'm-') + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs); el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'mk ' + k }, m); });
    used.forEach(c => el('text', { x: xOf[c] - nw / 2, y: o.mini ? 14 : 18, class: 'gh' }, svg, COLS[c].toUpperCase()));
    const ge = el('g', {}, svg), gn = el('g', {}, svg), items = [];
    es.forEach(e => {
      const a = pos[e.from], b = pos[e.to]; if (!a || !b) return;
      const k = kindOf(e), two = both(e);
      let d;
      if (a.c === b.c) { const x = a.x + nw / 2; d = `M${x},${a.y} C${x + 60},${a.y} ${x + 60},${b.y} ${x},${b.y}`; }
      else d = route(a, b, nw, nh, pos);
      const mk = `url(#${o.mini ? 'mm-' : 'm-'}${k})`;
      const p = el('path', Object.assign({ d, class: 'ge ' + k, 'marker-end': mk }, two ? { 'marker-start': mk } : {}), ge);
      p.dataset.k = e.from + '>' + e.to; p.dataset.a = e.from; p.dataset.b = e.to;
      if (two) p.dataset.k2 = e.to + '>' + e.from;
      const txt = `${name(e.from)} ${verb(e, two)} ${name(e.to)}`;
      el('title', {}, p, txt);
      items.push({ k: p.dataset.k, txt, kind: k });
    });
    Object.values(pos).forEach(({ x, y, n }) => {
      const sev = n.kind === 'agent' ? sevOf(n.id) : null;
      const g = el('g', { class: 'gn ' + n.kind + (n.tainted ? ' tainted' : '') + (n.id === view && !o.mini ? ' focus' : '') + (sev ? ' s-' + SC[sev] : '') }, gn);
      g.dataset.id = n.id;
      el('rect', { x: x - nw / 2, y: y - nh / 2, width: nw, height: nh, rx: 9 }, g);
      el('circle', { cx: x - nw / 2 + 12, cy: o.mini ? y : y - 8, r: 4, class: 'dot k-' + (n.kind === 'agent' && A[n.id] && A[n.id].parent ? 'sub' : n.kind) + (sev ? ' s-' + SC[sev] : '') }, g);
      el('text', { x: x - nw / 2 + 22, y: o.mini ? y + 4 : y - 4, class: 'gt' }, g, fit(n.label, nw - 32, o.mini ? '600 11.5px' : '600 12.5px'));
      if (!o.mini) {
        const caps = n.kind === 'agent' && A[n.id] ? CAPS.filter(c => A[n.id].caps.includes(c)) : [];
        if (alone(n)) { const bx = x + nw / 2 - 52; el('rect', { x: bx, y: y + 3, width: 46, height: 14, rx: 3, class: 'alone' }, g); el('text', { x: bx + 23, y: y + 13.5, 'text-anchor': 'middle', class: 'alonet' }, g, L('da solo', 'alone')); }
        if (caps.length) caps.forEach((c, i) => { const cx = x - nw / 2 + 22 + i * 19; el('rect', { x: cx, y: y + 3, width: 16, height: 14, rx: 3, class: 'cap c-' + c.toLowerCase() }, g); el('text', { x: cx + 8, y: y + 13.5, 'text-anchor': 'middle', class: 'capt' }, g, c); });
        else el('text', { x: x - nw / 2 + 22, y: y + 14, class: 'gs' }, g, fit(subOf(n).split(' · ')[0], nw - 32 - (alone(n) ? 50 : 0), '400 10.5px'));
      }
      el('title', {}, g, (n.kind === 'grantee' || (n.kind === 'secret' && n.n > 1) ? n.label + ': ' + n.refs.join(', ') : n.label) + ' · ' + subOf(n) + (n.kind === 'agent' && A[n.id] && A[n.id].caps.length ? L(' · capacità: ', ' · capabilities: ') + A[n.id].caps.join(' ') : ''));
    });
    return { pos, items, W, H };
  }

  // What a lens lights up: the edges (by key) and the nodes of a path, of the paths a change closes, or around a node.
  const gm = x => gmap[x] || x;
  const pathKeys = p => { const ks = p.edges.flatMap(e => xk(gm(e.from), gm(e.to))); if (p.entry.length && nodes.ext) ks.push('ext>' + gm(p.nodes[0])); return ks; };
  const pathNodes = p => [...xn(p.nodes, gm), ...(p.entry.length && nodes.ext ? ['ext'] : [])];
  const reachOf = (start, dir) => {
    const seen = new Set([start]), q = [start];
    while (q.length) { const cur = q.shift(); for (const e of edges) { const nx = dir > 0 ? (e.from === cur ? e.to : null) : (e.to === cur ? e.from : null); if (nx && !seen.has(nx)) { seen.add(nx); q.push(nx); } } }
    seen.delete(start); return seen;
  };
  // A lens survives a redraw only if what it shows is still there.
  function lensOk(l) {
    if (!l) return false;
    if (l.kind === 'path') return (D.paths || []).some(p => p.id === l.id);
    if (l.kind === 'paths') return (D.paths || []).some(p => l.ids.includes(p.id));
    if (l.kind === 'choke') return (D.chokes || []).some(c => c.id === l.id);
    return l.kind === 'node' && !!nodes[l.id];
  }
  let lens = lensOk(window.ascesaLens) ? window.ascesaLens : null;
  const setLens = l => { lens = window.ascesaLens = l; };
  function lensSets() {
    if (!lens) return null;
    if (lens.kind === 'path' || lens.kind === 'paths') { const ps = D.paths.filter(x => lens.kind === 'path' ? x.id === lens.id : lens.ids.includes(x.id)); return { k: new Set(ps.flatMap(pathKeys)), n: new Set(ps.flatMap(pathNodes)), cut: new Set(), unc: ps.every(p => !p.counted) }; }
    if (lens.kind === 'choke') {
      const c = D.chokes.find(x => x.id === lens.id), ps = D.paths.filter(p => c.closes.includes(p.id) || c.lowers.includes(p.id));
      return { k: new Set(ps.flatMap(pathKeys)), n: new Set(ps.flatMap(pathNodes)), cut: new Set(c.cuts.flatMap(e => xk(gm(e.from), gm(e.to)))) };
    }
    const f = reachOf(lens.id, 1), b = reachOf(lens.id, -1), n = new Set([lens.id, ...f, ...b]);
    return { k: new Set(edges.filter(e => n.has(e.from) && n.has(e.to) && (e.from === lens.id || e.to === lens.id || f.has(e.from) || b.has(e.to))).map(e => e.from + '>' + e.to)), n, cut: new Set(), f, b };
  }

  // The text list of the connections (E6) mirrors the drawn edges; hovering or focusing an item lights its edge.
  const verb = (e, two) => (two ? (e.type === 'syncs' ? L('si sincronizza con', 'is in sync with') : L('legge e scrive', 'reads and writes')) : D.edgeIt[e.type] || e.type);
  function draw() {
    const vis = visible(), on = lit(vis), svg = $('graph');
    const all = drawable(vis, on), es = all.filter(e => !off.has(kindOf(e)));
    // Kinds of relation in this view: one chip each, to switch it off and on.
    const gt = $('gtypes');
    if (gt) {
      gt.replaceChildren();
      const lab = document.createElement('span'); lab.className = 'small'; lab.textContent = 'Relazioni:'; gt.append(lab);
      Object.keys(ET).filter(k => all.some(e => kindOf(e) === k)).forEach(k => {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'gtype ' + k; b.setAttribute('aria-pressed', String(!off.has(k)));
        const s = document.createElementNS(NS, 'svg'); s.setAttribute('width', '22'); s.setAttribute('height', '8'); s.setAttribute('aria-hidden', 'true'); el('line', { x1: 1, y1: 4, x2: 21, y2: 4, class: 'ge ' + k }, s);
        b.append(s, ' ' + ET[k]); b.onclick = () => { if (off.has(k)) off.delete(k); else off.add(k); draw(); }; gt.append(b);
      });
    }
    const linked = new Set(es.flatMap(e => [e.from, e.to]));
    const ids = Object.keys(nodes).filter(id => (!vis || vis.has(id)) && (linked.has(id) || id === view));
    const isolated = Object.keys(nodes).filter(id => (!vis || vis.has(id)) && !ids.includes(id));
    const { pos, items } = paint(svg, ids, es, {});
    // Hovering an element lights only its relations.
    const focus = id => { svg.classList.toggle('hover', !!id); svg.querySelectorAll('.ge').forEach(p => p.classList.toggle('hl', !!id && (p.dataset.a === id || p.dataset.b === id))); };
    svg.querySelectorAll('.gn').forEach(g => {
      const id = g.dataset.id;
      g.onmouseenter = () => focus(id); g.onmouseleave = () => focus(null);
      g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button'); g.setAttribute('aria-label', `${name(id)}, ${subOf(nodes[id])}. ${A[id] ? L('Apri la sua vista', 'Open its view') : L('Mostra da dove riceve e dove arriva', 'Show where it receives from and where it gets to')}.`);
      const act = () => { stopPlay(); if (A[id]) { setLens(null); setView(id); pick(); } else setLens(lens && lens.kind === 'node' && lens.id === id ? null : { kind: 'node', id }); marks(); draw(); };
      g.onclick = act; g.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); act(); } };
    });
    // The lens: what it lights, the edges a change cuts (red, with a cross), the level after a simulated change.
    const ls = lensSets();
    if (ls) {
      svg.classList.add('lens');
      const has = (p, s) => s.has(p.dataset.k) || (!!p.dataset.k2 && s.has(p.dataset.k2));
      svg.querySelectorAll('.ge').forEach(p => { p.classList.toggle('on', has(p, ls.k)); p.classList.toggle('unc', !!ls.unc && has(p, ls.k)); p.classList.toggle('cut', has(p, ls.cut)); });
      svg.querySelectorAll('.gn').forEach(g => g.classList.toggle('on', ls.n.has(g.dataset.id)));
      svg.querySelectorAll('.ge.cut').forEach(p => { const len = p.getTotalLength ? p.getTotalLength() : 0; if (!len) return; const m = p.getPointAtLength(len / 2), g = el('g', { class: 'gx' }, svg); el('circle', { cx: m.x, cy: m.y, r: 10 }, g); el('text', { x: m.x, y: m.y + 4.5, 'text-anchor': 'middle' }, g, '×'); el('title', {}, g, L('Collegamento tolto dalla modifica', 'Link removed by the change')); });
    }
    const lv = $('glevel');
    if (lv && D.level) { const c = lens && lens.kind === 'choke' ? D.chokes.find(x => x.id === lens.id) : null, l = c ? c.level : D.level;
      lv.replaceChildren(l ? D.levelIt[l] : L('Nessuno', 'None'));
      if (l && (c ? c.tentative : D.tentative)) { const t = document.createElement('small'); t.className = 'tent-i'; t.textContent = L('da confermare', 'to be confirmed'); lv.append(' ', t); }
      if (c || !l) lv.append(L(' · simulato', ' · simulated'));
      lv.className = l ? D.levelClass[l] : 'ok'; }
    // Around a node: where things come from and where they can go.
    const sel = $('gsel'), around = ls && ls.f ? ls : A[view] && !lens ? { f: reachOf(view, 1), b: reachOf(view, -1) } : null;
    if (sel) { sel.hidden = !around; sel.replaceChildren();
      if (around) [[L('Ci arrivano', 'What gets here'), around.b], [L('Può arrivare a', 'Where it can get to'), around.f]].forEach(([h, s]) => { const d = document.createElement('div'), t = document.createElement('div'); t.className = 'gh2'; t.textContent = h; d.append(t, [...s].map(name).sort().join(' · ') || L('nessuno', 'none')); sel.append(d); }); }

    svg.setAttribute('aria-label', L(`Grafo: ${Object.keys(pos).length} elementi e ${items.length} collegamenti. L’elenco dei collegamenti segue in testo.`, `Graph: ${Object.keys(pos).length} elements and ${items.length} links. The list of the links follows as text.`));
    // The same graph in words (E6), for screen readers and for whoever prefers to read: one line per element.
    const gtx = $('gtext');
    if (gtx) {
      gtx.replaceChildren();
      const h = document.createElement('p'); h.textContent = L(`Il grafo in testo (${caption()}):`, `The graph as text (${caption()}):`); gtx.append(h);
      const ul = document.createElement('ul');
      // Each connection once, under the element it starts from; an element with none says where it is reached from.
      const OUT = L({ untrusted: 'arriva a', writes: 'scrive in', reads: 'viene letto da', instructs: 'dà istruzioni a', delegates: 'delega il compito a', egress: 'invia dati a', syncs: 'si sincronizza con', reaches: 'può leggere la credenziale', 'acts-as': 'agisce come' },
        { untrusted: 'gets to', writes: 'writes in', reads: 'is read by', instructs: 'gives instructions to', delegates: 'delegates the task to', egress: 'sends data to', syncs: 'is in sync with', reaches: 'can read the credential', 'acts-as': 'acts as' });
      Object.keys(pos).sort((x, y) => (name(x) < name(y) ? -1 : 1)).forEach(id => {
        const out = es.filter(e => e.from === id), inn = es.filter(e => e.to === id);
        const li = document.createElement('li');
        li.textContent = `${name(id)} (${subOf(nodes[id])}): ` + (out.length ? out.map(e => `${both(e) ? (e.type === 'syncs' ? L('si sincronizza con', 'is in sync with') : L('legge e scrive', 'reads and writes')) : OUT[e.type] || e.type} ${name(e.to)}`).join('; ')
          : inn.length ? L('lo raggiungono ', 'it is reached from ') + list(inn.map(e => name(e.from))) : L('nessun collegamento', 'no link')) + '.';
        ul.append(li);
      });
      gtx.append(ul);
    }
    const KIND = ET;
    // With a single kind of line, a sentence says it.
    const present = new Set(items.map(it => it.kind));
    const one = present.size === 1 ? L(`Tutti i collegamenti di questa vista sono di tipo “${KIND[[...present][0]]}”. `, `All the links of this view are of the kind “${KIND[[...present][0]]}”. `) : '';
    $('gisol').textContent = one + (isolated.length ? L(`Senza collegamenti in questa vista: ${list(isolated.map(name))}. Non leggono né scrivono spazi usati da altri componenti${view === ALL ? ', oppure le loro capacità non sono visibili dal PC' : ''}.`, `Without links in this view: ${list(isolated.map(name))}. They neither read nor write spaces used by other components${view === ALL ? ', or what they can do cannot be seen from the computer' : ''}.`) : '');
    stopPlay(); steps = null;
    $('playbar').hidden = !A[view] || !!lens;
    $('pstep').textContent = A[view] ? L(`Premi Play per seguire, passo dopo passo, cosa potrebbe fare ${A[view].parent ? 'questo agente' : 'questa piattaforma'} quando lavora.`, `Press Play to follow, step by step, what this ${A[view].parent ? 'agent' : 'platform'} could do while it works.`) : '';
    $('gcap').textContent = caption();
  }
  const itemName = id => { for (const a of D.agents) { const it = a.items.find(i => i.id === id); if (it) return it.name; } return id; };
  function caption() {
    if (lens && lens.kind === 'paths') {
      const ps = D.paths.filter(x => lens.ids.includes(x.id));
      if (ps.length > 1) return L(`${ps.length} percorsi: ${ps.map(p => p.nodes.map(x => name(gm(x))).join(' → ')).join(' · ')}.`, `${ps.length} paths: ${ps.map(p => p.nodes.map(x => name(gm(x))).join(' → ')).join(' · ')}.`);
    }
    if (lens && (lens.kind === 'path' || lens.kind === 'paths')) {
      const p = D.paths.find(x => lens.kind === 'path' ? x.id === lens.id : lens.ids.includes(x.id));
      return `${D.ruleIt[p.rule] || p.rule}: ${p.nodes.map(x => name(gm(x))).join(' → ')}.` + (p.entry.length ? L(` Entra con ${list(p.entry.map(itemName))}.`, ` It gets in with ${list(p.entry.map(itemName))}.`) : '') + (p.exit.length ? L(` Esce con ${list(p.exit.map(itemName))}.`, ` It gets out with ${list(p.exit.map(itemName))}.`) : '')
        + (p.counted ? '' : L(` Non conta nel livello: ${p.experimental ? 'la regola è sperimentale' : 'poggia sul caso peggiore di un componente sconosciuto'}.`, ` It does not count in the level: ${p.experimental ? 'the rule is experimental' : 'it rests on the worst case of an unknown component'}.`));
    }
    if (lens && lens.kind === 'choke') {
      const c = D.chokes.find(x => x.id === lens.id), n = D.paths.filter(p => p.counted).length;
      return L(`Simulazione: ${c.label}. Chiude ${c.counted} ${c.counted === 1 ? 'percorso' : 'percorsi'} su ${n}${c.closes.length > c.counted ? ` (e ${c.closes.length - c.counted} che non contano)` : ''}${c.lowers.length ? `, ne attenua ${c.lowers.length}` : ''}; ${!c.level ? 'dopo non resta nessun rischio' : c.level === D.level ? `il livello resta ${D.levelIt[c.level].toLowerCase()}` : `il livello scende a ${D.levelIt[c.level].toLowerCase()}`}.`, `Simulation: ${c.label}. It closes ${c.counted} ${c.counted === 1 ? 'path' : 'paths'} out of ${n}${c.closes.length > c.counted ? ` (and ${c.closes.length - c.counted} that do not count)` : ''}${c.lowers.length ? `, makes ${c.lowers.length} less severe` : ''}; ${!c.level ? 'after it no risk is left' : c.level === D.level ? `the level stays ${D.levelIt[c.level].toLowerCase()}` : `the level goes down to ${D.levelIt[c.level].toLowerCase()}`}.`)
        + (c.cuts.length ? L(' Con la croce rossa i collegamenti che la modifica toglie; illuminati i percorsi che chiude o attenua.', ' With the red cross the links the change removes; lit the paths it closes or makes less severe.') : L(' Non toglie collegamenti: cambia cosa può fare un componente. Illuminati i percorsi che chiude o attenua.', ' It removes no links: it changes what a component can do. Lit the paths it closes or makes less severe.'));
    }
    if (lens && lens.kind === 'node') return L(`${name(lens.id)}: può arrivare a ${plural(reachOf(lens.id, 1).size)}, ci arrivano ${plural(reachOf(lens.id, -1).size)}. Clicca di nuovo per tornare alla vista.`, `${name(lens.id)}: it can get to ${plural(reachOf(lens.id, 1).size)}, it is reached by ${plural(reachOf(lens.id, -1).size)}. Click again to go back to the view.`);
    if (view === ALL) return (D.paths && D.paths.length ? L(`${D.paths.length} ${D.paths.length === 1 ? 'percorso pericoloso' : 'percorsi pericolosi'}: sceglilo nell’elenco sotto il grafo, o simula una modifica. `, `${D.paths.length} dangerous ${D.paths.length === 1 ? 'path' : 'paths'}: choose one in the list below the graph, or simulate a change. `) : '') + L('Tutte le piattaforme e gli agenti con i loro flussi. Clicca un nodo, o scegli una vista qui sopra.', 'All the platforms and the agents with their flows. Click a node, or choose a view above.');
    if (view === SHARED) {
      const sh = sharedStores(), ks = Object.keys(sh);
      return ks.length ? ks.map(k => L(`${name(k)}: ci scrive ${list(sh[k].w.map(name))}, lo legge ${list(sh[k].r.map(name)) || 'nessun altro agente'}`, `${name(k)}: written by ${list(sh[k].w.map(name))}, read by ${list(sh[k].r.map(name)) || 'no other agent'}`)).join(' · ') + L('. Gli agenti non si parlano direttamente: si incontrano qui, e quello che uno scrive gli altri lo leggono.', '. The agents do not talk to each other directly: they meet here, and what one writes the others read.')
        : L('Nessuno spazio è usato da più di un agente.', 'No space is used by more than one agent.');
    }
    const a = A[view];
    return L(`${a.name}: ${a.ingress === 'direct' ? 'legge direttamente contenuti non fidati' : a.ingress === 'indirect' ? 'riceve contenuti non fidati in modo indiretto' : 'nessun contenuto non fidato'}${a.caps.includes('E') ? ', può inviare dati all’esterno' : ''}. Sono mostrati solo i nodi dei suoi flussi.`, `${a.name}: ${a.ingress === 'direct' ? 'it reads untrusted content directly' : a.ingress === 'indirect' ? 'it receives untrusted content indirectly' : 'no untrusted content'}${a.caps.includes('E') ? ', it can send data out' : ''}. Only the nodes of its flows are shown.`);
  }
  const plural = n => n + (n === 1 ? L(' elemento', ' element') : L(' elementi', ' elements'));
  // The lists of paths and choke points under the graph: one pressed at a time, and it shows in the graph.
  function marks() { document.querySelectorAll('[data-path],[data-choke]').forEach(b => b.setAttribute('aria-pressed', String(!!lens && ((lens.kind === 'path' && b.dataset.path === lens.id) || (lens.kind === 'paths' && lens.ids.includes(b.dataset.path)) || (lens.kind === 'choke' && b.dataset.choke === lens.id))))); }
  document.querySelectorAll('[data-path],[data-choke]').forEach(b => {
    b.onclick = () => {
      const l = b.dataset.path ? { kind: 'path', id: b.dataset.path } : { kind: 'choke', id: b.dataset.choke };
      // A link whose path or change is not in the data (an old link after a redraw): nothing to show.
      if (!lensOk(l)) return;
      stopPlay(); setLens(lens && lens.kind === l.kind && lens.id === l.id ? null : l); setView(ALL); pick(); marks(); draw();
      const f = $('graph'); if (f && f.scrollIntoView) f.closest('.gpanel').scrollIntoView({ block: 'start', behavior: 'smooth' });
    };
  });
  function pick() {
    const p = $('pick'); p.replaceChildren();
    [[ALL, L('Tutto', 'Everything')], [SHARED, L('Spazi condivisi', 'Shared spaces')], ...D.agents.map(a => [a.id, a.name])].forEach(([k, t]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', k === view);
      b.onclick = () => { setLens(null); setView(k); pick(); marks(); draw(); }; p.append(b);
    });
    // Reset: back to the starting view, whatever was clicked or played.
    const r = document.createElement('button'); r.type = 'button'; r.className = 'reset'; r.textContent = '↺ Reset';
    r.onclick = () => { stopPlay(); $('graph').classList.remove('playing'); steps = null; at = -1; setLens(null); setView(ALL); pick(); marks(); draw(); }; p.append(r);
  }

  // Play: one run of the selected agent, step by step.
  // A redraw after an answer must not leave the previous Play running.
  clearInterval(window.ascesaTimer);
  let steps = null, at = -1, timer = null;
  function stepsFor(a) {
    const S = [], key = (f, t) => f + '>' + t;
    const ins = edges.filter(e => e.to === a.id && e.type === 'instructs');
    const r6 = D.findings.filter(f => f.agent === a.id && f.rule === 'R6');
    if (ins.length) S.push({ k: ins.map(e => key(e.from, e.to)), n: [a.id, ...ins.map(e => e.from)], t: L(`All’avvio carica le istruzioni da ${list(ins.map(e => name(e.from)))}.`, `At start it loads its instructions from ${list(ins.map(e => name(e.from)))}.`) + (r6.length ? L(` Attenzione: ci può scrivere anche ${list(r6.flatMap(f => f.evidence.slice(1)).map(x => name(gmap[x] || x)))}.`, ` Watch out: ${list(r6.flatMap(f => f.evidence.slice(1)).map(x => name(gmap[x] || x)))} can write there too.`) : '') });
    const del = edges.filter(e => e.to === a.id && e.type === 'delegates');
    if (del.length) S.push({ k: del.map(e => key(e.from, e.to)), n: [a.id, ...del.map(e => e.from)], t: L(`Riceve il compito da ${list(del.map(e => name(e.from)))}: quello che l’altro componente ha letto può arrivare fin qui.`, `It receives its task from ${list(del.map(e => name(e.from)))}: what the other component has read can get here.`) });
    if (a.ingress === 'direct') S.push({ k: [key('ext', a.id)], n: [a.id, 'ext'], t: L(`Può leggere contenuti non fidati con ${list(capItems(a, 'U'))}. Possono contenere istruzioni nascoste.`, `It can read untrusted content with ${list(capItems(a, 'U'))}. It can hold hidden instructions.`) });
    edges.filter(e => e.to === a.id && e.type === 'reads').forEach(e => {
      const by = edges.filter(x => x.to === e.from && x.type === 'writes' && x.from !== a.id).map(x => x.from);
      const bad = by.filter(x => nodes[x] && nodes[x].tainted);
      S.push({ k: [key(e.from, e.to), ...bad.map(x => key(x, e.from))], n: [a.id, e.from, ...bad], t: L(`Può leggere ${name(e.from)}.`, `It can read ${name(e.from)}.`) + (bad.length ? L(` Ci scrive anche ${list(bad.map(name))}, che è esposto: i contenuti non fidati possono arrivare qui.`, ` ${list(bad.map(name))}, which is exposed, writes there too: untrusted content can get here.`) : '') });
    });
    edges.filter(e => e.from === a.id && e.type === 'writes').forEach(e => {
      const rd = edges.filter(x => x.from === e.to && (x.type === 'reads' || x.type === 'instructs') && x.to !== a.id);
      S.push({ k: [key(e.from, e.to), ...rd.map(x => key(x.from, x.to))], n: [a.id, e.to, ...rd.map(x => x.to)], t: L(`Può scrivere in ${name(e.to)}.`, `It can write in ${name(e.to)}.`) + (rd.length ? L(` Lo legge ${list(rd.map(x => name(x.to)))}${rd.some(x => x.type === 'instructs') ? ' come istruzioni' : ''}: così può influenzarl${rd.length > 1 ? 'i' : 'o'}.`, ` Read by ${list(rd.map(x => name(x.to)))}${rd.some(x => x.type === 'instructs') ? ' as instructions' : ''}: this way it can influence ${rd.length > 1 ? 'them' : 'it'}.`) : '') });
    });
    const cr = edges.filter(e => e.from === a.id && e.type === 'reaches');
    if (cr.length) S.push({ k: cr.map(e => key(e.from, e.to)), n: [a.id, ...cr.map(e => e.to)], t: L(`Può leggere ${list(cr.map(e => name(e.to)))}: chi lo manipola può usarle.`, `It can read ${list(cr.map(e => name(e.to)))}: whoever manipulates it can use them.`) });
    const ac = edges.filter(e => e.from === a.id && e.type === 'acts-as');
    if (ac.length) S.push({ k: ac.map(e => key(e.from, e.to)), n: [a.id, ...ac.map(e => e.to)], t: L(`Agisce come ${list(ac.map(e => name(e.to)))}, lo stesso account di altri agenti: non si potrebbe dire chi ha fatto cosa.`, `It acts as ${list(ac.map(e => name(e.to)))}, the same account as other agents: nobody could say who did what.`) });
    if (a.caps.includes('E')) {
      const ex = exitsOf(a.id), how = { 'exit:web': L('verso qualsiasi indirizzo web', 'to any web address'), 'exit:message': L('con messaggi a persone', 'with messages to people'), 'exit:share': L('condividendo o pubblicando', 'by sharing or publishing'), internet: L('da un canale non noto', 'through an unknown channel') };
      S.push({ k: ex.map(x => key(a.id, x)), n: [a.id, ...ex], t: L(`Può inviare dati all’esterno ${list(ex.map(x => how[x]))}, con ${list(capItems(a, 'E'))}.`, `It can send data out ${list(ex.map(x => how[x]))}, with ${list(capItems(a, 'E'))}.`) });
    }
    const sev = sevOf(a.id);
    S.push({ k: S.flatMap(s => s.k), n: S.flatMap(s => s.n), t: L(`Fine. ${sev ? 'Esposizione ' + D.sevIt[sev].toLowerCase() + ': ' : ''}${a.ingress === 'none' ? 'nessun contenuto non fidato lo raggiunge' : a.ingress === 'direct' ? 'i contenuti non fidati lo raggiungono direttamente' : 'i contenuti non fidati lo raggiungono attraverso altri componenti'}${a.caps.includes('E') ? ' e può inviare dati all’esterno.' : ', ma non può inviare dati all’esterno.'}`, `End. ${sev ? 'Exposure ' + D.sevIt[sev].toLowerCase() + ': ' : ''}${a.ingress === 'none' ? 'no untrusted content reaches it' : a.ingress === 'direct' ? 'untrusted content reaches it directly' : 'untrusted content reaches it through other components'}${a.caps.includes('E') ? ' and it can send data out.' : ', but it cannot send data out.'}`) });
    return S;
  }
  // Steps of a scenario: one per sentence; a sentence tied to an edge lights it, with the nodes at its ends.
  function scenarioSteps(sc) {
    const id = x => (x ? gmap[x] || x : null);
    const S = sc.steps.map(st => { const f = id(st.from), t = id(st.to); return { k: f && t ? xk(f, t) : [], n: [sc.agent, ...xn([f, t].filter(Boolean))], t: st.t }; });
    S.push({ k: S.flatMap(s => s.k), n: S.flatMap(s => s.n), t: L('Fine dello scenario.', 'End of the scenario.') });
    return S;
  }
  function step(i) {
    const svg = $('graph'), a = A[view]; if (!a) return;
    steps = steps || stepsFor(a); at = Math.max(0, Math.min(i, steps.length - 1));
    const cur = steps[at], past = steps.slice(0, at);
    const kN = new Set(cur.k), kP = new Set(past.flatMap(s => s.k)), nN = new Set(cur.n), nP = new Set(past.flatMap(s => s.n));
    svg.classList.add('playing');
    svg.querySelectorAll('.ge').forEach(p => { const has = s => s.has(p.dataset.k) || (p.dataset.k2 && s.has(p.dataset.k2)); p.classList.toggle('pl', has(kN)); p.classList.toggle('pv', has(kP)); });
    svg.querySelectorAll('.gn').forEach(g => { g.classList.toggle('pl', nN.has(g.dataset.id)); g.classList.toggle('pv', nP.has(g.dataset.id)); });
    const s = $('pstep'), b = document.createElement('b'); b.textContent = `${at + 1}/${steps.length}`; s.replaceChildren(b, ' ' + cur.t);
  }
  function stopPlay() { clearInterval(timer); timer = null; $('play').textContent = '▶ Play'; }
  $('play').onclick = () => {
    if (timer) { stopPlay(); return; }
    if (!steps || at >= steps.length - 1) at = -1;
    $('play').textContent = L('❚❚ Pausa', '❚❚ Pause'); step(at + 1);
    timer = window.ascesaTimer = setInterval(() => { if (at >= steps.length - 1) { stopPlay(); return; } step(at + 1); }, 3200);
  };
  $('pnext').onclick = () => { stopPlay(); step(steps ? at + 1 : 0); };
  $('pprev').onclick = () => { stopPlay(); step(steps ? at - 1 : 0); };
  pick(); marks(); draw();
};
window.ascesaGraph();
