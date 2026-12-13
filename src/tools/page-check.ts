/* Checks a report page in a real browser (headless Chrome, through the DevTools protocol): no script errors, and the
   questionnaire answered from start to end as a user would (context, knowledge block, lock, targeted and extended
   questions). After every click: the answer is still selected, and the questions change only when a context answer
   (profile, sector, data) switches norms on or off. At the end: the summary shows the knowledge index.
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
  const stat = [...document.querySelectorAll('#tab-sintesi .stat')].find(s => s.textContent!.toLowerCase().includes('indice di conoscenza'));
  out.knowledge = stat ? stat.textContent!.replace(/\s+/g, ' ').trim() : 'missing';
  if (/questionario non compilato/.test(out.knowledge)) out.problems.push('the summary says the questionnaire was not filled in');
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
    const r = await Promise.race([send('Runtime.evaluate', { expression: `(${IN_PAGE})()`, awaitPromise: true, returnByValue: true }),
      new Promise((_, no) => setTimeout(() => no(new Error(`the page did not finish the check within ${LIMIT / 1000} s`)), LIMIT).unref())]) as { result: { value?: { problems: string[]; clicks: number; questions: number; knowledge: string } }; exceptionDetails?: unknown };
    ws.close();
    const v = r.result.value;
    if (!v) throw new Error('page script failed: ' + JSON.stringify(r.exceptionDetails ?? r).slice(0, 400));
    const problems = [...new Set([...errors.map(e => 'script error: ' + e.split('\n')[0]), ...dialogs, ...v.problems])];
    console.log(`${v.questions} questions, ${v.clicks} answers clicked. Summary: ${v.knowledge}`);
    console.log(problems.length ? `PROBLEMS:\n- ${problems.join('\n- ')}` : 'no problems');
    process.exitCode = problems.length ? 1 : 0;
  } finally { ch.kill(); await new Promise(r => setTimeout(r, 300)); rmSync(profile, { recursive: true, force: true }); }
}
main().catch(e => { console.error(e.message); process.exit(1); });
