/* The language of the report: the one asked with --lang, otherwise the one of the computer, Italian or, for every other,
   English. It changes only the words. What the commands print stays in English. */
import { LANGS, setLang } from '../engine/lang.ts';
import type { Lang } from '../engine/lang.ts';

const NAME: Record<Lang, string> = { it: 'Italian', en: 'English' };
export const systemLanguage = (locale: string): Lang => (/^it\b/i.test(locale) ? 'it' : 'en');
export function chooseLanguage(args: string[]): string {
  const at = args.indexOf('--lang'), asked = args[at + 1] as Lang;
  if (at >= 0 && !LANGS.includes(asked)) { console.error(`--lang takes ${LANGS.join(' or ')}`); process.exit(2); }
  const chosen = at >= 0 ? asked : systemLanguage(Intl.DateTimeFormat().resolvedOptions().locale), other = LANGS.find(l => l !== chosen)!;
  setLang(chosen);
  return `in ${NAME[chosen]}; --lang ${other} for ${NAME[other]}`;
}
