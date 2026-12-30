/* Checks a report page in a real browser (headless Chrome, through the DevTools protocol): no script errors, and the
   questionnaire answered from start to end as a user would (context, knowledge block, lock, targeted and extended
   questions). After every click: the answer is still selected, and the questions change only when a context answer
   (profile, sector, data) switches norms on or off. At the end: the summary shows the knowledge index.
   Then how it looks, tab by tab with everything open: at 1280 pixels nothing is cut on the right, the text has the
   contrast WCAG asks for (4.5, 3 for large text) in both themes; on a phone the page does not scroll sideways.
   Usage: npm run page-check -- <report.html>   (needs Chrome or Edge installed; reads only the page) */
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const BROWSERS = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'];

/* Runs inside the page. */
const IN_PAGE = String(async function () {
  const out: { problems: string[]; clicks: number; questions: number; knowledge: string } = { problems: [], clicks: 0, questions: 0, knowledge: '' };
  const wait = () => new Promise(r => setTimeout(r, 30));
  const ids = () => [...document.querySelectorAll('#qtab [data-q]')].map(q => (q as HTMLElement).dataset.q).join('|');
  const pick = async (sel: string) => {
    const el = document.querySelector(sel) as HTMLInputElement | null;
    if (!el) return;
    const q = el.closest('[data-q]') as HTMLElement | null, gate = q?.dataset.q?.startsWith('gate:');
    const k = el.dataset.k, v = el.value, before = ids();
    el.click(); await wait(); out.clicks++;
    const again = [...document.querySelectorAll('#qtab input')].find(x => (x as HTMLInputElement).dataset.k === k && (x as HTMLInputElement).value === v) as HTMLInputElement | undefined;
    if (!again) out.problems.push(`after answering ${q?.dataset.q} (${v}) the option is gone`);
    else if (!again.checked) out.problems.push(`after answering ${q?.dataset.q} (${v}) the answer is not selected`);
    if (!gate && ids() !== before) out.problems.push(`answering ${q?.dataset.q} (${v}) changed the questions`);
  };
  const lv = document.querySelector('[data-level-pick][value="extended"]') as HTMLInputElement | null;
  if (lv) { lv.click(); await wait(); }
  for (const step of ['gate', 'knowledge', 'targeted', 'extended']) {
    if (step === 'targeted') { const lock = document.getElementById('qlock'); if (lock) { lock.click(); await wait(); } }
    document.querySelectorAll(`[data-step="${step}"] details`).forEach(d => { (d as HTMLDetailsElement).open = true; });
    const qs = [...document.querySelectorAll(`[data-step="${step}"] [data-q]`)].map(q => (q as HTMLElement).dataset.q!);
    for (const id of qs) {
      const q = [...document.querySelectorAll('#qtab [data-q]')].find(x => (x as HTMLElement).dataset.q === id);
      if (!q) continue;
      out.questions++;
      // One click per group of radio buttons (yes, no, unknown in turn), the first box of a list, text where asked.
      const names = [...new Set([...q.querySelectorAll('input[type=radio]')].map(r => (r as HTMLInputElement).name))];
      for (const [i, n] of names.entries()) {
        const opts = [...q.querySelectorAll(`input[type=radio][name="${n}"]`)] as HTMLInputElement[];
        if (opts.some(o => o.disabled)) continue;
        const o = opts[i % opts.length];
        await pick(`#qtab input[name="${n}"][value="${CSS.escape(o.value)}"]`);
      }
      const box = q.querySelector('input[type=checkbox]') as HTMLInputElement | null;
      if (box && !box.disabled && !box.checked) await pick(`#qtab [data-q="${CSS.escape(id)}"] input[type=checkbox][value="${CSS.escape(box.value)}"]`);
      for (const t of q.querySelectorAll('input[type=text]')) { (t as HTMLInputElement).value = 'Persona di prova'; t.dispatchEvent(new Event('change', { bubbles: true })); await wait(); }
    }
  }
  (document.getElementById('qdone') as HTMLElement | null)?.click(); await wait();
  const stat = [...document.querySelectorAll('#tab-sintesi .stat')].find(s => /indice di conoscenza|knowledge index/i.test(s.textContent!));
  out.knowledge = stat ? stat.textContent!.replace(/\s+/g, ' ').trim() : 'missing';
  if (!/\d\s*\/100/.test(out.knowledge)) out.problems.push(`no knowledge index in the summary after the whole questionnaire: ${out.knowledge}`);
  // After the redraw: the button for the AI text (in the header) is still there and the text is readable; the controls filter toggles.
  if (!document.querySelector('header [data-ai-download]')) out.problems.push('the button for the AI text is gone after the redraw');
  const ai = document.getElementById('ai-doc');
  if (ai && typeof JSON.parse(ai.textContent!) !== 'string') out.problems.push('the embedded AI text is not a string');
  // One click, one file, however many times the page was drawn again (first real use: 85 files at once).
  let saved = 0;
  const realCreate = URL.createObjectURL, realClick = HTMLAnchorElement.prototype.click;
  URL.createObjectURL = () => { saved++; return 'blob:check'; };
  HTMLAnchorElement.prototype.click = function () { /* no real download during the check */ };
  (document.querySelector('header [data-ai-download]') as HTMLElement | null)?.click(); await wait();
  URL.createObjectURL = realCreate; HTMLAnchorElement.prototype.click = realClick;
  if (saved !== 1) out.problems.push(`one click on the AI button saved ${saved} files`);
  const hidden = () => { const r = document.querySelector('#tab-norme .nodev'); return !!r && getComputedStyle(r).display === 'none'; };
  if (document.querySelector('#tab-norme .nodev')) {
    if (!hidden()) out.problems.push('controls without deviation shown by default');
    (document.querySelector('[data-cmpl=all]') as HTMLElement).click(); await wait();
    if (hidden()) out.problems.push('"everything" does not show the controls without deviation');
    (document.querySelector('[data-cmpl=dev]') as HTMLElement).click(); await wait();
    if (!hidden()) out.problems.push('"only the deviations" does not hide them again');
  }
  // After the page is drawn again: the thanks once, and the summary to send still there when the scan gave one.
  const thanks = document.querySelectorAll('#grazie').length;
  if (thanks !== 1) out.problems.push(`thanks shown ${thanks} times`);
  if (document.getElementById('contrib-data') && !document.querySelector('#tab-contribuisci [data-contrib="issue"]')) out.problems.push('the Contribuisci tab lost its buttons');
  return out;
});

/* Runs inside the page, once per size and theme: what is cut on the right, and the text with too little contrast. */
const LOOK = String(async function (o: { cut: boolean; contrast: boolean }) {
  const out = new Map<string, string>();
  const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
  const seen = new Map<string, number[]>();
  /* Any colour the browser writes (rgb, color(srgb …) of color-mix) as red, green, blue and opacity. */
  const rgba = (c: string) => { if (!seen.has(c)) { px.clearRect(0, 0, 1, 1); px.fillStyle = c; px.fillRect(0, 0, 1, 1); const d = px.getImageData(0, 0, 1, 1).data; seen.set(c, [d[0], d[1], d[2], d[3] / 255]); } return seen.get(c)!; };
  const over = (a: number[], b: number[]) => [0, 1, 2].map(i => a[i] * a[3] + b[i] * (1 - a[3]));
  const lum = (c: number[]) => { const [r, g, b] = c.map(v => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const label = (e: Element) => { const c = typeof e.className === 'string' ? e.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(x => '.' + x).join('') : ''; return e.tagName.toLowerCase() + c; };
  const where = (e: Element) => `${e.parentElement ? label(e.parentElement) + ' > ' : ''}${label(e)}`;
  document.body.classList.remove('gated');
  for (const tab of [...document.querySelectorAll('[role=tab]')] as HTMLElement[]) {
    tab.click();
    document.querySelectorAll('[role=tabpanel]:not([hidden]) details').forEach(d => { (d as HTMLDetailsElement).open = true; });
    await new Promise(r => setTimeout(r, 40));
    const name = document.querySelector('.htitle h1')?.textContent?.trim() || tab.textContent!.trim();
    if (document.documentElement.scrollWidth > innerWidth + 1) out.set(`${name}: page`, `${name}: the page is ${document.documentElement.scrollWidth} px wide on a screen of ${innerWidth}`);
    if (o.cut) for (const e of document.querySelectorAll('main *')) {
      if (e.scrollWidth <= e.clientWidth + 1 || e.clientWidth <= 1 || e.matches('input,textarea,select') || !e.checkVisibility()) continue;
      const s = getComputedStyle(e);
      // A name shortened on purpose (with dots, the whole name on hover) is not cut.
      if (!/auto|scroll|hidden|clip/.test(s.overflowX) || s.textOverflow === 'ellipsis') continue;
      out.set(`${name}: ${where(e)}`, `${name}: ${where(e)} shows ${e.clientWidth} of ${e.scrollWidth} px`);
    }
    if (o.contrast) {
      const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), done = new Set<Element>();
      for (let n = w.nextNode(); n; n = w.nextNode()) {
        const e = n.parentElement;
        if (!e || done.has(e) || !n.textContent!.trim() || !e.checkVisibility({ visibilityProperty: true }) || e.closest('[aria-hidden=true],:disabled,script,style,option')) continue;
        done.add(e);
        const s = getComputedStyle(e), chain: Element[] = [];
        for (let x: Element | null = e; x; x = x.parentElement) chain.unshift(x);
        let back = [255, 255, 255], opacity = 1;
        for (const x of chain) { const y = getComputedStyle(x); back = over(rgba(y.backgroundColor), back); opacity *= Number(y.opacity); }
        // In a drawing the text lies on a shape written before it, not on its parents.
        if (e instanceof SVGElement) { const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
          for (let p = e.previousElementSibling; p; p = p.previousElementSibling) { const r = p.getBoundingClientRect(), f = getComputedStyle(p);
            if (/^(rect|circle|path)$/.test(p.tagName) && f.fill !== 'none' && r.left <= x && r.right >= x && r.top <= y && r.bottom >= y) { const c = rgba(f.fill); back = over([c[0], c[1], c[2], c[3] * Number(f.fillOpacity)], back); break; } } }
        const ink = rgba(e instanceof SVGElement ? s.fill : s.color), front = over([ink[0], ink[1], ink[2], ink[3] * opacity], back);
        const [hi, lo] = [lum(front), lum(back)].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05), size = parseFloat(s.fontSize);
        const need = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700) ? 3 : 4.5;
        if (ratio < need) { const k = `${where(e)} ${s.color} ${back.map(Math.round)}`; if (!out.has(k)) out.set(k, `${name}: contrast ${ratio.toFixed(1)} instead of ${need} in ${where(e)} («${n.textContent!.trim().slice(0, 40)}»)`); }
      }
    }
  }
  return [...out.values()];
});
/* The sizes and themes looked at. */
const LOOKS = [
  { name: 'light, 1280 px', width: 1280, height: 900, dark: false, cut: true, contrast: true },
  { name: 'dark, 1280 px', width: 1280, height: 900, dark: true, cut: false, contrast: true },
  { name: 'phone, 390 px', width: 390, height: 844, dark: false, cut: false, contrast: false },
];

const LIMIT = 120_000;

async function main() {
  const file = process.argv[2];
  if (!file) { console.error('usage: npm run page-check -- <report.html>'); process.exit(2); }
  const exe = BROWSERS.find(existsSync);
  if (!exe) { console.error('Chrome or Edge not found'); process.exit(2); }
  const profile = mkdtempSync(join(tmpdir(), 'ascesa-page-'));
  const port = 9300 + Math.floor(Math.random() * 500);
  const ch = spawn(exe, ['--headless=new', '--disable-gpu', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', pathToFileURL(resolve(file)).href], { stdio: 'ignore' });
  try {
    let target: { webSocketDebuggerUrl: string; url: string } | undefined;
    for (let i = 0; i < 50 && !target; i++) {
      await new Promise(r => setTimeout(r, 200));
      try { target = ((await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as { type: string; url: string; webSocketDebuggerUrl: string }[]).find(t => t.type === 'page' && t.url.startsWith('file:')); } catch { /* not up yet */ }
    }
    if (!target) throw new Error('the browser did not open the page');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise(r => ws.addEventListener('open', r, { once: true }));
    let id = 0;
    const pending = new Map<number, (v: unknown) => void>();
    const errors: string[] = [], dialogs: string[] = [];
    ws.addEventListener('message', ev => {
      const m = JSON.parse(String(ev.data));
      if (m.id && pending.has(m.id)) { pending.get(m.id)!(m.result); pending.delete(m.id); }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      // A dialog (alert, confirm) stops the page until someone closes it: close it and count it as a problem.
      if (m.method === 'Page.javascriptDialogOpening') { dialogs.push(`dialog opened: ${m.params.message}`); ws.send(JSON.stringify({ id: ++id, method: 'Page.handleJavaScriptDialog', params: { accept: true } })); }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a: { value?: string; description?: string }) => a.value ?? a.description).join(' '));
    });
    const send = (method: string, params = {}) => new Promise<unknown>(r => { pending.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    await send('Runtime.enable');
    await send('Page.enable');
    await send('Page.reload');
    await new Promise(r => setTimeout(r, 1500));
    // A page that never finishes (a dialog not seen, a loop) ends the check with an error instead of waiting for ever.
    const run = async <T>(expression: string) => {
      const r = await Promise.race([send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }),
        new Promise((_, no) => setTimeout(() => no(new Error(`the page did not finish the check within ${LIMIT / 1000} s`)), LIMIT).unref())]) as { result: { value?: T }; exceptionDetails?: unknown };
      if (!r.result.value) throw new Error('page script failed: ' + JSON.stringify(r.exceptionDetails ?? r).slice(0, 400));
      return r.result.value;
    };
    const v = await run<{ problems: string[]; clicks: number; questions: number; knowledge: string }>(`(${IN_PAGE})()`);
    const looks: string[] = [];
    for (const l of LOOKS) {
      await send('Emulation.setDeviceMetricsOverride', { width: l.width, height: l.height, deviceScaleFactor: 1, mobile: l.width < 600 });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: l.dark ? 'dark' : 'light' }] });
      looks.push(...(await run<string[]>(`(${LOOK})(${JSON.stringify({ cut: l.cut, contrast: l.contrast })})`)).map(x => `[${l.name}] ${x}`));
    }
    ws.close();
    const problems = [...new Set([...errors.map(e => 'script error: ' + e.split('\n')[0]), ...dialogs, ...v.problems, ...looks])];
    console.log(`${v.questions} questions, ${v.clicks} answers clicked. Summary: ${v.knowledge}`);
    console.log(problems.length ? `PROBLEMS:\n- ${problems.join('\n- ')}` : 'no problems');
    process.exitCode = problems.length ? 1 : 0;
  } finally {
    const closed = new Promise(r => ch.once('exit', r));
    ch.kill();
    await Promise.race([closed, new Promise(r => setTimeout(r, 3000))]);
    // The other processes of the browser let go of their files a moment later. A temporary folder left behind says nothing of the page.
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left to the system */ }
  }
}
main().catch(e => { console.error(e.message); process.exit(1); });
