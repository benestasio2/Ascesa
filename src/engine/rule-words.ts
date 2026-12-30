/* The words of a rule in the language of the report. The rule itself is written once, in technical English, for the
   specification; its `it` and `en` blocks say the same to a person who is not of the field. */
import { L, lang } from './lang.ts';
import type { Rule } from './types.ts';

type Remedy = NonNullable<NonNullable<Rule['it']>['fixes']>[0];
export interface RuleWords { title: string; summary: string; remediation: string; fix: string; check?: string; effort?: 'low' | 'medium' | 'high'; fixes?: Remedy[] }
/* What the person has to write in the place of a placeholder, in the text to paste. */
const FILL: [string, string][] = [['<percorso del file con la credenziale>', '<path of the file with the credential>'], ['<nome>', '<name>']];
const inWords = (fx: Remedy): Remedy => (lang() !== 'en' ? fx : { ...fx, ...Object.fromEntries((['file', 'block'] as const).flatMap(k => (fx[k] ? [[k, FILL.reduce((t, [it, en]) => t.split(it).join(en), fx[k]!)]] : []))) });
export const ruleWords = (r: Rule): RuleWords => {
  const w = (lang() === 'en' ? r.en : r.it) ?? { title: r.title, summary: r.summary, remediation: r.remediation };
  return { fix: r.title, ...w, ...(r.it?.effort ? { effort: r.it.effort } : {}), ...(r.it?.fixes ? { fixes: r.it.fixes.map(inWords) } : {}) };
};
/* What to know when applying a remedy. {spazio} stands for the space involved. */
export const remedyNote = (fx: Remedy, space: string): string => L(fx.note, fx.note_en ?? fx.note).split('{spazio}').join(space);
