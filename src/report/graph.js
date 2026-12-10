/* Report page script: tabs, data-flow graph, shared stores view, Play of one agent's run, print and expand.
   Plain browser JavaScript, no dependencies, no network. Reads its data from <script id="data">. */
window.ascesaGraph = function () {
  'use strict';
  const D = JSON.parse(document.getElementById('data').textContent);
  const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent, text) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (text != null) e.textContent = text; if (parent) parent.appendChild(e); return e; };
  const list = a => { a = [...new Set(a)]; return a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1]; };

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
    for (let d = t; d; d = d.parentElement) if (d.tagName === 'DETAILS') d.open = true;
    t.scrollIntoView({ block: 'start' });
  };
  document.querySelectorAll('[data-goto], a[data-scroll]').forEach(a => {
    a.onclick = ev => {
      ev.preventDefault();
      if (a.dataset.goto) show(a.dataset.goto);
      if (a.dataset.agent) { setView(a.dataset.agent); pick(); draw(); }
      // A scenario (M8) plays exactly its path on the graph.
      if (a.dataset.scenario) { steps = scenarioSteps(D.scenarios[+a.dataset.scenario]); at = -1; window.scrollTo(0, 0); $('play').click(); return; }
      reveal(a.dataset.scroll);
    };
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
      if (!el) { alert('Questo report non contiene il testo per l’assistente AI: rilancia la scansione con npm run scan.'); return; }
      const url = URL.createObjectURL(new Blob([JSON.parse(el.textContent)], { type: 'text/markdown;charset=utf-8' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: 'ascesa-per-assistente-ai.md' });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    // Anonymous contribution: nothing leaves the page and no file is written unless the person clicks.
    document.addEventListener('click', e => {
      const b = e.target.closest && e.target.closest('[data-contrib]');
      const el = document.getElementById('contrib-data');
      if (!b || !el) return;
      const text = JSON.stringify(JSON.parse(el.textContent), null, 2), msg = document.getElementById('contrib-msg');
      const say = t => { if (msg) msg.textContent = t; };
      if (b.dataset.contrib === 'copy') {
        const fallback = () => { const ta = Object.assign(document.createElement('textarea'), { value: text }); document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); say(ok ? 'Riepilogo copiato.' : 'Copia non riuscita: apri «Contenuto esatto» e copialo a mano.'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => say('Riepilogo copiato.'), fallback); else fallback();
      } else if (b.dataset.contrib === 'download') {
        const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'application/json;charset=utf-8' }));
        const a = Object.assign(document.createElement('a'), { href: url, download: 'contributo.json' });
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        say('File contributo.json scaricato.');
      } else if (b.dataset.contrib === 'issue') {
        // Issue form of the repository, with the summary already in its field; GitHub accepts addresses up to about 8000 characters.
        const url = 'https://github.com/benestasio2/Ascesa/issues/new?template=contributo.yml&title=' + encodeURIComponent('Contributo anonimo') + '&contribution=' + encodeURIComponent(JSON.stringify(JSON.parse(el.textContent)));
        if (url.length > 8000) { say('Il riepilogo è troppo lungo per una segnalazione: usa «Copia il riepilogo» o «Scarica il file».'); return; }
        window.open(url, '_blank', 'noopener');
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
  D.graph.nodes.filter(n => n.kind !== 'grantee').forEach(n => { nodes[n.id] = Object.assign({}, n); });
  const direct = D.agents.filter(a => a.ingress === 'direct');
  if (direct.length) nodes.ext = { id: 'ext', kind: 'source', label: 'Contenuti non fidati', tainted: true };
  const seen = new Set();
  const addE = (from, to, type) => { const k = from + '>' + to + '>' + type; if (!seen.has(k)) { seen.add(k); edges.push({ from, to, type }); } };
  direct.forEach(a => addE('ext', a.id, 'untrusted'));
  D.graph.edges.forEach(e => addE(gmap[e.from] || e.from, e.to, e.type));
  const name = id => (nodes[id] ? nodes[id].label : id);
  const capItems = (a, c) => a.items.filter(i => i.caps.includes(c)).map(i => i.name);
  const subOf = n => {
    const sev = n.kind === 'agent' ? sevOf(n.id) : null;
    return n.kind === 'agent' ? (A[n.id].parent ? 'agente su ' + name(A[n.id].parent) : (D.products && D.products[n.id]) || 'piattaforma') + (sev ? ' · ' + D.sevIt[sev].toLowerCase() : '')
      : n.kind === 'store' ? (n.tainted ? 'raggiungibile da contenuti non fidati' : 'spazio')
      : n.kind === 'grantee' ? 'accesso dal cloud' : n.kind === 'source' ? 'pagine web, email, file' : 'invio all’esterno';
  };

  // Views
  const ALL = '__all', SHARED = '__shared';
  // The view survives a redraw (answers, what-if) when it still exists.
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
    D.findings.filter(f => f.agent === a.id).forEach(f => f.path.forEach(n => v.add(gmap[n] || n)));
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

  // Layout (dashboard): four columns with a heading (cloud and outside content, folders, platforms and Internet,
  // agents), one row per element; curved lines coloured by kind of relation, each kind can be switched off.
  const NW = 190, NH = 36, GAP = 14, TOP = 46, GUT = 130;
  const SC = { critical: 'crit', high: 'high', medium: 'med', low: 'info', review: 'info' };
  const COLS = ['Cloud e contenuti esterni', 'Cartelle', 'Piattaforme e Internet', 'Agenti'];
  const colOf = n => (n.kind === 'source' || n.kind === 'grantee' ? 0 : n.kind === 'store' ? 1 : n.kind === 'agent' && A[n.id].parent ? 3 : 2);
  const ET = { unt: 'contenuti non fidati', scr: 'scrive', let: 'viene letta da', ins: 'dà istruzioni', del: 'esegue l’agente', egr: 'invia all’esterno', syn: 'sincronizzata con' };
  const kindOf = e => ({ untrusted: 'unt', writes: 'scr', reads: 'let', instructs: 'ins', delegates: 'del', egress: 'egr', syncs: 'syn' }[e.type] || 'let');
  const off = window.ascesaOff = window.ascesaOff || new Set();
  const sevRank = n => (n.kind === 'agent' && sevOf(n.id) ? D.sevOrder.indexOf(sevOf(n.id)) : 9);
  const short = (s, max) => (String(s).length > max ? String(s).slice(0, max - 1) + '…' : String(s));
  function layout(ids) {
    const cols = [[], [], [], []];
    ids.map(id => nodes[id]).sort((x, y) => sevRank(x) - sevRank(y) || (x.label < y.label ? -1 : 1)).forEach(n => cols[colOf(n)].push(n));
    const used = [0, 1, 2, 3].filter(i => cols[i].length), xOf = {};
    used.forEach((c, j) => { xOf[c] = 20 + NW / 2 + j * (NW + GUT); });
    const W = Math.max(640, 40 + used.length * NW + Math.max(0, used.length - 1) * GUT);
    const rows = Math.max(1, ...cols.map(c => c.length)), pos = {};
    cols.forEach((c, i) => { const o = (rows - c.length) / 2; c.forEach((n, j) => { pos[n.id] = { x: xOf[i], y: TOP + (o + j) * (NH + GAP) + NH / 2, c: i, n }; }); });
    return { pos, W, H: TOP + rows * (NH + GAP) + 6, used, xOf };
  }

  // The text list of the connections (E6) mirrors the drawn edges; hovering or focusing an item lights its edge.
  const verb = (e, two) => (two ? (e.type === 'syncs' ? 'si sincronizza con' : 'legge e scrive') : D.edgeIt[e.type] || e.type);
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
    const { pos, W, H, used, xOf } = layout(ids);
    svg.replaceChildren(); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.classList.remove('playing');
    const defs = el('defs', {}, svg);
    Object.keys(ET).forEach(k => { const m = el('marker', { id: 'm-' + k, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse' }, defs); el('path', { d: 'M0,0 L10,5 L0,10 z', class: 'mk ' + k }, m); });
    used.forEach(c => el('text', { x: xOf[c], y: 16, 'text-anchor': 'middle', class: 'gh' }, svg, COLS[c].toUpperCase()));
    const ge = el('g', {}, svg), items = [];
    es.forEach(e => {
      const a = pos[e.from], b = pos[e.to], k = kindOf(e), two = both(e);
      let d;
      if (a.c === b.c) { const x = a.x + NW / 2; d = `M${x},${a.y} C${x + 70},${a.y} ${x + 70},${b.y} ${x},${b.y}`; }
      else { const fw = b.c > a.c, xa = a.x + (fw ? NW / 2 : -NW / 2), xb = b.x + (fw ? -NW / 2 : NW / 2), m = (xb - xa) / 2; d = `M${xa},${a.y} C${xa + m},${a.y} ${xb - m},${b.y} ${xb},${b.y}`; }
      const p = el('path', Object.assign({ d, class: 'ge ' + k, 'marker-end': `url(#m-${k})` }, two ? { 'marker-start': `url(#m-${k})` } : {}), ge);
      p.dataset.k = e.from + '>' + e.to; p.dataset.a = e.from; p.dataset.b = e.to;
      if (two) p.dataset.k2 = e.to + '>' + e.from;
      const txt = `${name(e.from)} ${verb(e, two)} ${name(e.to)}`;
      el('title', {}, p, txt);
      items.push({ k: p.dataset.k, txt, kind: k });
    });
    const gn = el('g', {}, svg);
    // Hovering an element lights only its relations.
    const focus = id => { svg.classList.toggle('hover', !!id); svg.querySelectorAll('.ge').forEach(p => p.classList.toggle('hl', !!id && (p.dataset.a === id || p.dataset.b === id))); };
    Object.values(pos).forEach(({ x, y, n }) => {
      const sev = n.kind === 'agent' ? sevOf(n.id) : null;
      const g = el('g', { class: 'gn ' + n.kind + (n.tainted ? ' tainted' : '') + (n.id === view ? ' focus' : '') + (sev ? ' s-' + SC[sev] : '') }, gn);
      g.dataset.id = n.id;
      el('rect', { x: x - NW / 2, y: y - NH / 2, width: NW, height: NH, rx: n.kind === 'grantee' || n.kind === 'source' || n.kind === 'egress' ? NH / 2 : 8 }, g);
      if (sev) el('circle', { cx: x - NW / 2 + 13, cy: y, r: 4.5, class: 'dot s-' + SC[sev] }, g);
      el('text', { x: x - NW / 2 + (sev ? 24 : 12), y: y + 4.5, class: 'gt' }, g, short(n.label, 24));
      el('title', {}, g, (n.kind === 'grantee' ? n.label + ': ' + n.refs.join(', ') : n.label) + ' · ' + subOf(n));
      g.onmouseenter = () => focus(n.id); g.onmouseleave = () => focus(null);
      if (A[n.id]) { g.style.cursor = 'pointer'; g.onclick = () => { setView(n.id); pick(); draw(); }; }
    });

    svg.setAttribute('aria-label', `Grafo: ${Object.keys(pos).length} elementi e ${items.length} collegamenti.`);
    const ul = $('gpaths') || document.createElement('ul'); ul.replaceChildren();
    const KIND = ET;
    items.forEach(it => {
      const li = document.createElement('li'); li.tabIndex = 0; li.textContent = `${it.txt} (${KIND[it.kind]})`;
      const hl = v => svg.querySelectorAll('.ge').forEach(p => p.classList.toggle('hl', v && (p.dataset.k === it.k)));
      li.onmouseenter = li.onfocus = () => hl(true); li.onmouseleave = li.onblur = () => hl(false);
      ul.append(li);
    });
    // With a single kind of line, a sentence says it.
    const present = new Set(items.map(it => it.kind));
    const one = present.size === 1 ? `Tutti i collegamenti di questa vista sono di tipo “${KIND[[...present][0]]}”. ` : '';
    $('gisol').textContent = one + (isolated.length ? `Senza collegamenti in questa vista: ${list(isolated.map(name))}. Non leggono né scrivono spazi usati da altri componenti${view === ALL ? ', oppure le loro capacità non sono visibili dal PC' : ''}.` : '');
    stopPlay(); steps = null;
    $('playbar').hidden = !A[view];
    $('pstep').textContent = A[view] ? `Premi Play per seguire, passo dopo passo, cosa potrebbe fare ${A[view].parent ? 'questo agente' : 'questa piattaforma'} quando lavora.` : '';
    $('gcap').textContent = caption();
  }
  function caption() {
    if (view === ALL) return 'Tutte le piattaforme e gli agenti con i loro flussi. Clicca un nodo, o scegli una vista qui sopra.';
    if (view === SHARED) {
      const sh = sharedStores(), ks = Object.keys(sh);
      return ks.length ? ks.map(k => `${name(k)}: ci scrive ${list(sh[k].w.map(name))}, lo legge ${list(sh[k].r.map(name)) || 'nessun altro agente'}`).join(' · ') + '. Gli agenti non si parlano direttamente: si incontrano qui, e quello che uno scrive gli altri lo leggono.'
        : 'Nessuno spazio è usato da più di un agente.';
    }
    const a = A[view];
    return `${a.name}: ${a.ingress === 'direct' ? 'legge direttamente contenuti non fidati' : a.ingress === 'indirect' ? 'riceve contenuti non fidati in modo indiretto' : 'nessun contenuto non fidato'}${a.caps.includes('E') ? ', può inviare dati all’esterno' : ''}. Sono mostrati solo i nodi dei suoi flussi.`;
  }
  function pick() {
    const p = $('pick'); p.replaceChildren();
    [[ALL, 'Tutto'], [SHARED, 'Spazi condivisi'], ...D.agents.map(a => [a.id, a.name])].forEach(([k, t]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', k === view);
      b.onclick = () => { setView(k); pick(); draw(); }; p.append(b);
    });
    // Reset: back to the starting view, whatever was clicked or played.
    const r = document.createElement('button'); r.type = 'button'; r.className = 'reset'; r.textContent = '↺ Reset';
    r.onclick = () => { stopPlay(); $('graph').classList.remove('playing'); steps = null; at = -1; setView(ALL); pick(); draw(); }; p.append(r);
  }

  // Play: one run of the selected agent, step by step.
  // A redraw after an answer must not leave the previous Play running.
  clearInterval(window.ascesaTimer);
  let steps = null, at = -1, timer = null;
  function stepsFor(a) {
    const S = [], key = (f, t) => f + '>' + t;
    const ins = edges.filter(e => e.to === a.id && e.type === 'instructs');
    const r6 = D.findings.filter(f => f.agent === a.id && f.rule === 'R6');
    if (ins.length) S.push({ k: ins.map(e => key(e.from, e.to)), n: [a.id, ...ins.map(e => e.from)], t: `All’avvio carica le istruzioni da ${list(ins.map(e => name(e.from)))}.` + (r6.length ? ` Attenzione: ci può scrivere anche ${list(r6.flatMap(f => f.evidence.slice(1)).map(x => name(gmap[x] || x)))}.` : '') });
    const del = edges.filter(e => e.to === a.id && e.type === 'delegates');
    if (del.length) S.push({ k: del.map(e => key(e.from, e.to)), n: [a.id, ...del.map(e => e.from)], t: `Riceve il compito da ${list(del.map(e => name(e.from)))}: quello che l’altro componente ha letto può arrivare fin qui.` });
    if (a.ingress === 'direct') S.push({ k: [key('ext', a.id)], n: [a.id, 'ext'], t: `Può leggere contenuti non fidati con ${list(capItems(a, 'U'))}. Possono contenere istruzioni nascoste.` });
    edges.filter(e => e.to === a.id && e.type === 'reads').forEach(e => {
      const by = edges.filter(x => x.to === e.from && x.type === 'writes' && x.from !== a.id).map(x => x.from);
      const bad = by.filter(x => nodes[x] && nodes[x].tainted);
      S.push({ k: [key(e.from, e.to), ...bad.map(x => key(x, e.from))], n: [a.id, e.from, ...bad], t: `Può leggere ${name(e.from)}.` + (bad.length ? ` Ci scrive anche ${list(bad.map(name))}, che è esposto: i contenuti non fidati possono arrivare qui.` : '') });
    });
    edges.filter(e => e.from === a.id && e.type === 'writes').forEach(e => {
      const rd = edges.filter(x => x.from === e.to && (x.type === 'reads' || x.type === 'instructs') && x.to !== a.id);
      S.push({ k: [key(e.from, e.to), ...rd.map(x => key(x.from, x.to))], n: [a.id, e.to, ...rd.map(x => x.to)], t: `Può scrivere in ${name(e.to)}.` + (rd.length ? ` Lo legge ${list(rd.map(x => name(x.to)))}${rd.some(x => x.type === 'instructs') ? ' come istruzioni' : ''}: così può influenzarl${rd.length > 1 ? 'i' : 'o'}.` : '') });
    });
    if (a.caps.includes('E')) S.push({ k: [key(a.id, 'internet')], n: [a.id, 'internet'], t: `Può inviare dati all’esterno con ${list(capItems(a, 'E'))}.` });
    const sev = sevOf(a.id);
    S.push({ k: S.flatMap(s => s.k), n: S.flatMap(s => s.n), t: `Fine. ${sev ? 'Esposizione ' + D.sevIt[sev].toLowerCase() + ': ' : ''}${a.ingress === 'none' ? 'nessun contenuto non fidato lo raggiunge' : a.ingress === 'direct' ? 'i contenuti non fidati lo raggiungono direttamente' : 'i contenuti non fidati lo raggiungono attraverso altri componenti'}${a.caps.includes('E') ? ' e può inviare dati all’esterno.' : ', ma non può inviare dati all’esterno.'}` });
    return S;
  }
  // Steps of a scenario: one per sentence; a sentence tied to an edge lights it, with the nodes at its ends.
  function scenarioSteps(sc) {
    const id = x => (x ? gmap[x] || x : null);
    const S = sc.steps.map(st => { const f = id(st.from), t = id(st.to); return { k: f && t ? [f + '>' + t] : [], n: [sc.agent, ...(f ? [f] : []), ...(t ? [t] : [])], t: st.t }; });
    S.push({ k: S.flatMap(s => s.k), n: S.flatMap(s => s.n), t: 'Fine dello scenario.' });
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
