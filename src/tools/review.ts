/* When each entry of the catalog has to be reviewed again. A review counts for REVIEW_DAYS days (engine); after that the
   findings that rest on the entry are shown as not verified. Entries reviewed on the same day would all expire on the same
   day: when they are more than SAME_DAY they are split into groups, each due a month before the next, so the work is spread
   and nothing expires meanwhile. No date is written by hand: everything comes from the date of the last review.
   Usage: npm run review-due (exit code 1 when something is due within WARN_DAYS days; run twice a month on GitHub). */
import { REVIEW_DAYS } from '../engine/engine.ts';
import { loadCatalog } from '../engine/load.ts';
import type { CatalogEntry } from '../engine/types.ts';

export const SAME_DAY = 20, STEP_DAYS = 30, WARN_DAYS = 30;
const MOST_GROUPS = 5, DAY = 86_400_000;
/* First what changes most often: the tools and features of the platforms, then the connectors, then the servers. */
const ORDER: CatalogEntry['kind'][] = ['builtin-tool', 'client-feature', 'account-connector', 'mcp-server'];
const plus = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export interface Due { id: string; title: string; by: string }
export function reviewCalendar(entries: CatalogEntry[]): Due[] {
  const days = new Map<string, CatalogEntry[]>();
  for (const e of entries) if (e.status === 'reviewed') days.set(e.reviewed, [...(days.get(e.reviewed) ?? []), e]);
  const out = [...days].flatMap(([day, es]) => {
    const groups = Math.min(MOST_GROUPS, Math.ceil(es.length / SAME_DAY)), size = Math.ceil(es.length / groups);
    return es.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.id < b.id ? -1 : 1))
      .map((e, i) => ({ id: e.id, title: e.title, by: plus(day, REVIEW_DAYS - (groups - 1 - Math.floor(i / size)) * STEP_DAYS) }));
  });
  return out.sort((a, b) => (a.by === b.by ? (a.id < b.id ? -1 : 1) : a.by < b.by ? -1 : 1));
}
/* The entries to review by a date not further than WARN_DAYS days from today (a date, yyyy-mm-dd). */
export const dueSoon = (entries: CatalogEntry[], today: string): Due[] => reviewCalendar(entries).filter(d => d.by <= plus(today, WARN_DAYS));

if (process.argv[1]?.endsWith('review.ts')) {
  const all = reviewCalendar(loadCatalog()), soon = dueSoon(loadCatalog(), new Date().toISOString().slice(0, 10));
  for (const by of [...new Set(all.map(d => d.by))]) console.log(`by ${by}: ${all.filter(d => d.by === by).length} entries`);
  console.log(soon.length ? `\nTo review now (within ${WARN_DAYS} days):\n${soon.map(d => `- ${d.by} ${d.id}`).join('\n')}` : `\nNothing to review within ${WARN_DAYS} days.`);
  if (soon.length) process.exit(1);
}
