/* The report page in plain Markdown, tab by tab, for the document for an AI assistant (2026-12-12): the assistant
   gets everything the person sees in the dashboard, and the two cannot drift apart since the text comes from the page
   itself. Only the HTML that render() writes is read: no nested tables, attributes in double quotes. Controls (buttons,
   menus, Play), scripts and drawings are left out; the graph is there in its text version. Empty cells take their
   tooltip, which holds their meaning (the tables in Stato attuale). Pure and deterministic. */
import { L } from '../engine/lang.ts';

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rarr: '→', larr: '←', darr: '↓', times: '×', middot: '·' };
const decode = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) =>
  e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENT[e] ?? m);
/* Read text goes back into the page as text: «<path of the file>» inside a block must not look like a tag to the next step. */
const asText = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (tag: string, name: string) => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? decode(m[1]) : null; };
const flat = (s: string) => asText(decode(s.replace(/<br\s*\/?>/gi, '; ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim());

/* Text of a table cell: its text, or its tooltip when it has none. */
const cellText = (open: string, inner: string) => {
  const t = flat(inner);
  if (t) return t.replace(/\|/g, '/');
  const tip = attr(open, 'title') ?? (/<[^>]+\stitle="[^"]*"/.exec(inner) ? attr(/<[^>]+\stitle="[^"]*"/.exec(inner)![0], 'title') : null);
  // The tooltip names row and column first ("Agente · R1 …: Critica"): the table already says them.
  return asText((tip ?? '').slice((tip ?? '').lastIndexOf(': ') + 1).trim().replace(/\|/g, '/'));
};

function table(html: string): string {
  const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map(r => [...r[1].matchAll(/<(t[hd])([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].map(c => cellText(`<${c[1]}${c[2]}>`, c[3])));
  const body = rows.filter(r => r.length);
  if (!body.length) return '';
  const w = Math.max(...body.map(r => r.length));
  const line = (r: string[]) => `| ${[...r, ...Array(w - r.length).fill('')].join(' | ')} |`;
  return `\n\n${line(body[0])}\n|${' --- |'.repeat(w)}\n${body.slice(1).map(line).join('\n')}\n\n`;
}

export function htmlToMarkdown(html: string, depth = 3): string {
  let s = html
    .replace(/<!--[\s\S]*?-->|<wbr>/g, '')
    // Not part of the assessment: the thanks and the anonymous contribution. The text to paste is already in the document, with the plan.
    .replace(/<section id="(grazie|contribuisci|testo-unico)"[\s\S]*?<\/section>/g, '')
    // A block to paste is code: «<path of the file>» in it is a word to fill in, not a tag.
    .replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_m, t: string) => ` \`${t.replace(/<[^>]+>/g, '')}\` `)
    .replace(/<(script|style|svg|template)\b[\s\S]*?<\/\1>/gi, '')
    // A menu shows the choice made; other controls are left out (buttons of the lists of paths and choke points hold text).
    .replace(/<select\b[\s\S]*?<\/select>/gi, m => { const o = /<option[^>]*\sselected[^>]*>([\s\S]*?)<\/option>/i.exec(m); return o ? ` ${flat(o[1])} ` : ''; })
    .replace(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi, (_m, a: string, inner: string) => (/class="[^"]*\bgitem\b/.test(a) ? ` ${inner} ` : ''))
    .replace(/<(input|textarea)\b[^>]*>/gi, '')
    .replace(/<(span|i)\b[^>]*aria-hidden="true"[^>]*>[^<]*<\/\1>/gi, '')
    .replace(/<p class="[^"]*\b(ghelp|gcap)\b[^"]*"[^>]*>[\s\S]*?<\/p>/gi, '')
    .replace(/<span class="gclick">[\s\S]*?<\/span>/gi, '')
    // The tile of a component: one line of a list, its parts separated; an element that is not there is only dimmed.
    .replace(/<span class="leg [upe]"[^>]*>[^<]*<\/span>/g, '')
    .replace(/<a class="tile\b[^>]*>([\s\S]*?)<\/a>/gi, (_m, inner: string) => `<li>${inner.replace(/<\/span>\s*<span class="(?!tn)/gi, m => `</span> · ${m.slice(7).trim()}`)}</li>`);
  s = s.replace(/<table\b[\s\S]*?<\/table>/gi, table);
  const h = (n: number) => '#'.repeat(Math.min(6, depth + n - 2));
  s = s
    .replace(/<h([1-4])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, t: string) => `\n\n${+n >= 4 ? `**${flat(t)}**` : `${h(+n)} ${flat(t)}`}\n\n`)
    .replace(/<summary[^>]*>([\s\S]*?)<\/summary>/gi, (_m, t: string) => `\n\n**${flat(t)}**\n\n`)
    .replace(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/gi, (_m, k: string, v: string) => `\n- **${flat(k)}**: ${flat(v)}\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, t: string) => `\n- ${flat(t)}\n`)
    .replace(/<\/?(p|div|section|ul|ol|dl|details|figure|figcaption|header|footer|article|nav|main)\b[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<(b|strong)>([\s\S]*?)<\/\1>/gi, (_m, _x: string, t: string) => (flat(t) ? `**${flat(t)}**` : ''));
  s = decode(s.replace(/<[^>]+>/g, ' '));
  return s.split('\n').map(l => (l.startsWith('|') ? l.trimEnd() : l.replace(/[ \t]+/g, ' ').trim())).join('\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

/* The tabs of the page in the order of the menu, each under its own heading; the questionnaire is left out (its
   answers are in the annex of About). */
export function reportAsMarkdown(page: string, skip: string[] = ['tab-questionario']): string {
  const out: string[] = [];
  const tabs = [...page.matchAll(/<div id="(tab-[a-z]+)" role="tabpanel" data-title="([^"]*)">/g)];
  tabs.forEach((m, i) => {
    if (skip.includes(m[1])) return;
    const from = m.index! + m[0].length, to = i + 1 < tabs.length ? tabs[i + 1].index! : page.indexOf('</main>', from);
    const md = htmlToMarkdown(page.slice(from, to < 0 ? undefined : to));
    if (md) out.push(`## ${L(`Scheda «${decode(m[2])}»`, `Tab “${decode(m[2])}”`)}`, '', md, '');
  });
  return out.join('\n');
}
