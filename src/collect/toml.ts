/* A small TOML reader for client configuration files (Codex CLI). It covers what those files use: tables and
   dotted table headers, dotted and quoted keys, strings (basic, literal, multi-line), numbers, booleans, arrays (also
   on several lines) and inline tables. Anything else makes the file unparsable rather than half read (fail closed).
   No dependency: the collector stays small and offline. */

type V = string | number | boolean | V[] | { [k: string]: V };
type T = { [k: string]: V };

export function parseToml(text: string): T {
  const root: T = {};
  let cur: T = root;
  let i = 0;
  const s = text.replace(/\r\n?/g, '\n');
  const err = (m: string): never => { throw new Error(`toml: ${m} at ${i}`); };
  const ws = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++; };
  const wsnl = () => { for (;;) { ws(); if (s[i] === '#') { while (i < s.length && s[i] !== '\n') i++; } if (s[i] === '\n') { i++; continue; } break; } };
  const eol = () => { ws(); if (s[i] === '#') while (i < s.length && s[i] !== '\n') i++; if (i < s.length && s[i] !== '\n') err('end of line expected'); };

  const basic = (): string => {
    if (s.startsWith('"""', i)) { i += 3; if (s[i] === '\n') i++; const e = s.indexOf('"""', i); if (e < 0) err('unterminated string'); const v = s.slice(i, e); i = e + 3; return unescape(v); }
    i++; let v = '';
    while (i < s.length && s[i] !== '"') { if (s[i] === '\n') err('newline in string'); if (s[i] === '\\') { v += s.slice(i, i + 2); i += 2; } else v += s[i++]; }
    if (s[i] !== '"') err('unterminated string'); i++; return unescape(v);
  };
  const literal = (): string => {
    if (s.startsWith("'''", i)) { i += 3; if (s[i] === '\n') i++; const e = s.indexOf("'''", i); if (e < 0) err('unterminated string'); const v = s.slice(i, e); i = e + 3; return v; }
    i++; const e = s.indexOf("'", i); if (e < 0 || s.slice(i, e).includes('\n')) err('unterminated string'); const v = s.slice(i, e); i = e + 1; return v;
  };
  const key = (): string[] => {
    const parts: string[] = [];
    for (;;) {
      ws();
      if (s[i] === '"') parts.push(basic()); else if (s[i] === "'") parts.push(literal());
      else { const m = /^[A-Za-z0-9_-]+/.exec(s.slice(i)); if (!m) err('key expected'); parts.push(m![0]); i += m![0].length; }
      ws(); if (s[i] === '.') { i++; continue; } return parts;
    }
  };
  const value = (): V => {
    ws();
    const c = s[i];
    if (c === '"') return basic();
    if (c === "'") return literal();
    if (c === '[') {
      i++; const arr: V[] = [];
      for (;;) { wsnl(); if (s[i] === ']') { i++; return arr; } arr.push(value()); wsnl(); if (s[i] === ',') { i++; continue; } wsnl(); if (s[i] === ']') { i++; return arr; } err('array'); }
    }
    if (c === '{') {
      i++; const t: T = {}; ws(); if (s[i] === '}') { i++; return t; }
      for (;;) { const k = key(); ws(); if (s[i] !== '=') err('= expected'); i++; set(t, k, value()); ws(); if (s[i] === ',') { i++; continue; } if (s[i] === '}') { i++; return t; } err('inline table'); }
    }
    const m = /^(true|false|[+-]?(\d[\d_]*)(\.\d[\d_]*)?([eE][+-]?\d+)?)(?=[\s,\]}#]|$)/.exec(s.slice(i));
    if (!m) err('value expected');
    i += m![0].length;
    return m![1] === 'true' ? true : m![1] === 'false' ? false : Number(m![1].replace(/_/g, ''));
  };
  const table = (t: T, path: string[], arrayItem = false): T => {
    let o = t;
    path.forEach((p, n) => {
      const last = n === path.length - 1;
      if (last && arrayItem) { const a = (o[p] ??= []) as V[]; if (!Array.isArray(a)) err('not an array'); const x: T = {}; a.push(x); o = x; return; }
      let next = o[p];
      if (Array.isArray(next)) next = next[next.length - 1];
      if (next === undefined) { next = {}; o[p] = next; }
      if (typeof next !== 'object' || next === null) err('key is not a table');
      o = next as T;
    });
    return o;
  };
  const set = (t: T, k: string[], v: V) => { const o = table(t, k.slice(0, -1)); const last = k[k.length - 1]; if (last in o) err('duplicate key'); o[last] = v; };

  for (;;) {
    wsnl();
    if (i >= s.length) return root;
    if (s[i] === '[') {
      const arr = s[i + 1] === '['; i += arr ? 2 : 1;
      const k = key(); if (s[i] !== ']' || (arr && s[i + 1] !== ']')) err('] expected'); i += arr ? 2 : 1;
      cur = table(root, k, arr); eol(); continue;
    }
    const k = key(); ws(); if (s[i] !== '=') err('= expected'); i++;
    set(cur, k, value()); eol();
  }
}

function unescape(v: string): string {
  return v.replace(/\\(u[0-9a-fA-F]{4}|U[0-9a-fA-F]{8}|.)/g, (_, e: string) => e[0] === 'u' || e[0] === 'U' ? String.fromCodePoint(parseInt(e.slice(1), 16))
    : ({ n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', b: '\b', f: '\f' } as Record<string, string>)[e] ?? e);
}
