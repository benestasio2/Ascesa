/* Report page script: tabs, data-flow graph, shared stores view, Play of one agent's run.
   Plain browser JavaScript, no dependencies, no network. Reads its data from <script id="data">. */
window.ascesaGraph = function () {
  'use strict';
  const D = JSON.parse(document.getElementById('data').textContent);
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const list = a => { a = [...new Set(a)]; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; };

  // Tabs
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const show = id => tabs.forEach(t => { const on = t.dataset.tab === id; t.setAttribute('aria-selected', on); $('tab-' + t.dataset.tab).hidden = !on; });
  tabs.forEach(t => { t.onclick = () => { show(t.dataset.tab); try { history.replaceState(null, '', '#' + t.dataset.tab); } catch (e) { /* file: URLs */ } }; });
  // First visit: the questionnaire, unless it was answered or skipped; on a redraw, stay on the current tab.
  const current = tabs.find(t => t.getAttribute('aria-selected') === 'true');
  let skipped = false, saved = false;
  try { skipped = !!localStorage.getItem('ascesa-skip'); saved = !!localStorage.getItem('ascesa-answers'); } catch (e) { /* no storage */ }
  const start = skipped || saved ? 'sintesi' : document.querySelector('[role=tablist]').dataset.start;
  show(tabs.some(t => '#' + t.dataset.tab === location.hash) ? location.hash.slice(1) : current ? current.dataset.tab : start);
  document.querySelectorAll('[data-goto]').forEach(a => { a.onclick = ev => { ev.preventDefault(); show(a.dataset.goto); if (a.dataset.agent) { view = a.dataset.agent; pick(); draw(); } window.scrollTo(0, 0); }; });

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
  for (const k in nodes) { const g = nodes[k]; g.label = g.n + ' ' + (g.gkind === 'routine' ? (g.n > 1 ? 'routine cloud' : 'routine cloud') : g.gkind === 'remote-session' ? (g.n > 1 ? 'sessioni remote' : 'sessione remota') : g.gkind === 'other' ? 'altri scrittori (dichiarato)' : g.gkind); g.tainted = true; }
  D.graph.nodes.filter(n => n.kind !== 'grantee').forEach(n => { nodes[n.id] = Object.assign({}, n); });
  const direct = D.agents.filter(a => a.ingress === 'direct');
  if (direct.length) nodes.ext = { id: 'ext', kind: 'source', label: 'Contenuti esterni', tainted: true };
  const seen = new Set();
  const addE = (from, to, type) => { const k = from + '>' + to + '>' + type; if (!seen.has(k)) { seen.add(k); edges.push({ from, to, type }); } };
  direct.forEach(a => addE('ext', a.id, 'untrusted'));
  D.graph.edges.forEach(e => addE(gmap[e.from] || e.from, e.to, e.type));
  const name = id => (nodes[id] ? nodes[id].label : id);
  const capItems = (a, c) => a.items.filter(i => i.caps.includes(c)).map(i => i.name);

  // Views
  const ALL = '__all', SHARED = '__shared';
  let view = ALL;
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
    D.findings.filter(f => f.agent === a.id).forEach(f => f.path.forEach(n => v.add(gmap[n] || n)));
    a.instruction_stores.forEach(s => edges.filter(e => e.to === s && e.type === 'writes').forEach(e => v.add(e.from)));
    return v;
  };
  const lit = vis => {
    if (!vis) return null;
    if (view === SHARED) { const sh = sharedStores(); return new Set(edges.filter(e => sh[e.from] || sh[e.to]).map(e => e.from + '>' + e.to)); }
    return new Set(edges.filter(e => vis.has(e.from) && vis.has(e.to) && (e.from === view || e.to === view || nodes[e.from].kind !== 'agent' || nodes[e.to].kind !== 'agent' || e.type === 'delegates')).map(e => e.from + '>' + e.to));
  };

  function layout(vis) {
    const cols = [[], [], [], [], []];
    Object.values(nodes).filter(n => !vis || vis.has(n.id)).sort((x, y) => (x.label < y.label ? -1 : 1)).forEach(n => {
      if (n.kind === 'source' || n.kind === 'grantee') cols[0].push(n);
      else if (n.kind === 'agent') cols[A[n.id].ingress === 'direct' && !A[n.id].parent ? 1 : 3].push(n);
      else if (n.kind === 'store') cols[2].push(n);
      else cols[4].push(n);
    });
    const X = [92, 296, 500, 704, 908], rows = Math.max(1, ...cols.map(c => c.length)), H = Math.max(260, rows * 70 + 40), pos = {};
    cols.forEach((c, i) => { const gap = (H - 40) / Math.max(c.length, 1); c.forEach((n, j) => { pos[n.id] = { x: X[i], y: 20 + gap * (j + 0.5), n }; }); });
    return { pos, H };
  }

  const NW = 172, NH = 44;
  function draw() {
    const vis = visible(), on = lit(vis), svg = $('graph'), { pos, H } = layout(vis);
    svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 1000 ${H}`); svg.classList.remove('playing');
    const defs = el('defs', {}, svg);
    ['dat', 'unt', 'ins', 'egr'].forEach(k => { const m = el('marker', { id: 'm-' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs); el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'mk ' + k }, m); });
    const ge = el('g', {}, svg);
    // Reading and writing the same store is drawn as one line with two arrowheads.
    // Two folders synced with the same repository, likewise.
    const rw = t => t === 'reads' || t === 'writes';
    const both = e => (rw(e.type) && edges.some(x => x.from === e.to && x.to === e.from && rw(x.type))) || (e.type === 'syncs' && edges.some(x => x.from === e.to && x.to === e.from && x.type === 'syncs'));
    edges.forEach(e => {
      const a = pos[e.from], b = pos[e.to];
      if (!a || !b || (on && !on.has(e.from + '>' + e.to))) return;
      // In the whole graph the parent is in each sub-agent's subtitle; the delegation lines would only cross everything.
      if (view === ALL && e.type === 'delegates') return;
      if (both(e) && (e.type === 'syncs' ? e.from > e.to : nodes[e.from].kind === 'store')) return;
      let d;
      if (Math.abs(a.x - b.x) < 5) { const xa = a.x - NW / 2; d = `M${xa},${a.y} C${xa - 60},${a.y} ${xa - 60},${b.y} ${xa},${b.y}`; }
      else if (b.x > a.x) { const xa = a.x + NW / 2, xb = b.x - NW / 2; d = `M${xa},${a.y} C${xa + 60},${a.y} ${xb - 60},${b.y} ${xb},${b.y}`; }
      else { const xa = a.x - NW / 2, xb = b.x + NW / 2; d = `M${xa},${a.y + 8} C${xa - 70},${a.y + 34} ${xb + 70},${b.y + 34} ${xb},${b.y + 8}`; }
      const k = e.type === 'instructs' ? 'ins' : e.type === 'egress' ? 'egr' : (nodes[e.from].tainted ? 'unt' : 'dat');
      const two = both(e);
      const p = el('path', Object.assign({ d, class: 'ge ' + k, 'marker-end': `url(#m-${k})` }, two ? { 'marker-start': `url(#m-${k})` } : {}), ge);
      p.dataset.k = e.from + '>' + e.to;
      if (two) p.dataset.k2 = e.to + '>' + e.from;
      el('title', {}, p, two ? `${name(e.from)} legge e scrive ${name(e.to)}` : `${name(e.from)} → ${name(e.to)}: ${D.edgeIt[e.type] || e.type}`);
    });
    const gn = el('g', {}, svg);
    Object.values(pos).forEach(({ x, y, n }) => {
      const sev = n.kind === 'agent' ? sevOf(n.id) : null;
      const g = el('g', { class: 'gn ' + n.kind + (n.tainted ? ' tainted' : '') + (n.id === view ? ' focus' : '') }, gn);
      g.dataset.id = n.id;
      el('rect', { x: x - NW / 2, y: y - NH / 2, width: NW, height: NH, rx: n.kind === 'agent' ? 22 : 6 }, g);
      el('text', { x, y: y - 3, 'text-anchor': 'middle', class: 'gt' }, g, n.label.length > 24 ? n.label.slice(0, 23) + '…' : n.label);
      const sub = n.kind === 'agent' ? (A[n.id].parent ? 'dentro ' + name(A[n.id].parent) : 'agente') + (sev ? ' · ' + D.sevIt[sev].toLowerCase() : '')
        : n.kind === 'store' ? (n.tainted ? 'raggiungibile da estranei' : 'spazio di lavoro')
        : n.kind === 'grantee' ? 'accesso dal cloud' : n.kind === 'source' ? 'web, email, pagine' : 'uscita dei dati';
      el('text', { x, y: y + 13, 'text-anchor': 'middle', class: 'gs' + (sev === 'critical' ? ' crit' : '') }, g, sub);
      el('title', {}, g, n.kind === 'grantee' ? n.label + ': ' + n.refs.join(', ') : n.label);
      if (A[n.id]) { g.style.cursor = 'pointer'; g.onclick = () => { view = n.id; pick(); draw(); }; }
    });
    stopPlay(); steps = null;
    $('playbar').hidden = !A[view];
    $('pstep').textContent = A[view] ? 'Premi Play per seguire, passo dopo passo, cosa fa questo agente ogni volta che lavora.' : '';
    $('gcap').textContent = caption();
  }
  function caption() {
    if (view === ALL) return 'Tutti gli agenti e i loro flussi. Clicca un agente, o scegli una vista qui sopra.';
    if (view === SHARED) {
      const sh = sharedStores(), ks = Object.keys(sh);
      return ks.length ? ks.map(k => `${name(k)}: ci scrive ${list(sh[k].w.map(name))}, lo legge ${list(sh[k].r.map(name)) || 'nessun altro agente'}`).join(' · ') + '. Gli agenti non si parlano direttamente: si incontrano qui, e quello che uno scrive gli altri lo leggono.'
        : 'Nessuno spazio è usato da più di un agente.';
    }
    const a = A[view];
    return `${a.name}: ${a.ingress === 'direct' ? 'legge direttamente contenuti esterni' : a.ingress === 'indirect' ? 'riceve contenuti esterni da altri' : 'nessun contenuto esterno'}${a.caps.includes('E') ? ', può inviare dati fuori' : ''}. Sono mostrati solo i nodi dei suoi flussi.`;
  }
  function pick() {
    const p = $('pick'); p.replaceChildren();
    [[ALL, 'Tutto'], [SHARED, 'Spazi condivisi'], ...D.agents.map(a => [a.id, a.name])].forEach(([k, t]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', k === view);
      b.onclick = () => { view = k; pick(); draw(); }; p.append(b);
    });
  }

  // Play: one run of the selected agent, step by step.
  // A redraw after an answer must not leave the previous Play running.
  clearInterval(window.ascesaTimer);
  let steps = null, at = -1, timer = null;
  function stepsFor(a) {
    const S = [], key = (f, t) => f + '>' + t;
    const ins = edges.filter(e => e.to === a.id && e.type === 'instructs');
    const r6 = D.findings.filter(f => f.agent === a.id && f.rule === 'R6');
    if (ins.length) S.push({ k: ins.map(e => key(e.from, e.to)), n: [a.id, ...ins.map(e => e.from)], t: `Parte e carica le istruzioni da ${list(ins.map(e => name(e.from)))}.` + (r6.length ? ` Attenzione: ci può scrivere anche ${list(r6.flatMap(f => f.evidence.slice(1)).map(x => name(gmap[x] || x)))}.` : '') });
    const del = edges.filter(e => e.to === a.id && e.type === 'delegates');
    if (del.length) S.push({ k: del.map(e => key(e.from, e.to)), n: [a.id, ...del.map(e => e.from)], t: `Riceve il compito da ${list(del.map(e => name(e.from)))}: quello che l’altro agente ha letto può arrivare fin qui.` });
    if (a.ingress === 'direct') S.push({ k: [key('ext', a.id)], n: [a.id, 'ext'], t: `Legge contenuti scritti da estranei con ${list(capItems(a, 'U'))}. Possono contenere istruzioni nascoste.` });
    edges.filter(e => e.to === a.id && e.type === 'reads').forEach(e => {
      const by = edges.filter(x => x.to === e.from && x.type === 'writes' && x.from !== a.id).map(x => x.from);
      const bad = by.filter(x => nodes[x] && nodes[x].tainted);
      S.push({ k: [key(e.from, e.to), ...bad.map(x => key(x, e.from))], n: [a.id, e.from, ...bad], t: `Legge ${name(e.from)}.` + (bad.length ? ` Ci scrive anche ${list(bad.map(name))}, che è esposto: i contenuti esterni possono arrivare qui.` : '') });
    });
    edges.filter(e => e.from === a.id && e.type === 'writes').forEach(e => {
      const rd = edges.filter(x => x.from === e.to && (x.type === 'reads' || x.type === 'instructs') && x.to !== a.id);
      S.push({ k: [key(e.from, e.to), ...rd.map(x => key(x.from, x.to))], n: [a.id, e.to, ...rd.map(x => x.to)], t: `Scrive in ${name(e.to)}.` + (rd.length ? ` Lo legge ${list(rd.map(x => name(x.to)))}${rd.some(x => x.type === 'instructs') ? ' come istruzioni' : ''}: così questo agente può influenzarl${rd.length > 1 ? 'i' : 'o'}.` : '') });
    });
    if (a.caps.includes('E')) S.push({ k: [key(a.id, 'internet')], n: [a.id, 'internet'], t: `Può inviare dati fuori con ${list(capItems(a, 'E'))}.` });
    const sev = sevOf(a.id);
    S.push({ k: S.flatMap(s => s.k), n: S.flatMap(s => s.n), t: `Fine. ${sev ? 'Esposizione ' + D.sevIt[sev].toLowerCase() + ': ' : ''}${a.ingress === 'none' ? 'nessun contenuto esterno lo raggiunge' : a.ingress === 'direct' ? 'i contenuti esterni lo raggiungono direttamente' : 'i contenuti esterni lo raggiungono attraverso altri'}${a.caps.includes('E') ? ' e può inviare dati fuori.' : ', ma non può inviare dati fuori.'}` });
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
    $('play').textContent = '❚❚ Pausa'; step(at + 1);
    timer = window.ascesaTimer = setInterval(() => { if (at >= steps.length - 1) { stopPlay(); return; } step(at + 1); }, 3200);
  };
  $('pnext').onclick = () => { stopPlay(); step(steps ? at + 1 : 0); };
  $('pprev').onclick = () => { stopPlay(); step(steps ? at - 1 : 0); };
  pick(); draw();
};
window.ascesaGraph();
