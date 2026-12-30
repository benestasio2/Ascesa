/* The two languages of the report (0.9), Italian and English. The words stand next to each other where they are used:
   L('Rischi', 'Risks'). One language at a time, set before the analysis. It changes only the words: findings, risks,
   levels, ids and fingerprints are the same in both. A table of words goes through words(): it is read when it is
   needed, not when the file loads. */
export type Lang = 'it' | 'en';
export const LANGS: Lang[] = ['it', 'en'];
let now: Lang = 'it';
export const setLang = (l: Lang): void => { now = l; };
export const lang = (): Lang => now;
export const L = <T>(it: T, en: T): T => (now === 'en' ? en : it);
export const words = <T extends object>(it: T, en: T): T => new Proxy(it, { get: (_t, k) => Reflect.get(now === 'en' ? en : it, k) as unknown });
/* For dates: the name of the months, never the order of day and month. */
export const locale = (): string => (now === 'en' ? 'en-GB' : 'it-IT');
/* "a, b e c", "a, b and c". */
export const list = (a: string[]): string => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + (now === 'en' ? ' and ' : ' e ') + a[a.length - 1]);
export const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/* Two names the scan gives itself, in English like the whole snapshot (in Italian until 0.8): the home folder and the
   account in which the agents of the cloud run. Every other name is the one the person sees on the computer. */
export const HOME_NAME = 'Home folder', ACCOUNT_NAME = 'Claude account (cloud)';
export const spaceName = (s: { label?: string; location: string }): string => (s.label === HOME_NAME || s.label === 'Cartella utente' ? L('Cartella utente', HOME_NAME) : s.label ?? s.location);
export const platformName = (c: { label?: string; kind: string }): string => (c.kind === 'claude-account' ? L('Account Claude (cloud)', ACCOUNT_NAME) : c.label ?? c.kind);
