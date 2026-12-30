/* Builds the browser copy of the engine, compliance, answers and report modules, so that the page recomputes
   with the same code as the command line (no duplicated logic). Node's own type stripping, no bundler:
   each module becomes a function returning its exports; value imports read earlier modules. */
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { root } from '../engine/load.ts';

const MODULES: [string, string][] = [
  ['lang', 'src/engine/lang.ts'], ['rule-words', 'src/engine/rule-words.ts'], ['sha256', 'src/engine/sha256.ts'], ['permissions', 'src/engine/permissions.ts'], ['engine', 'src/engine/engine.ts'], ['questions', 'src/engine/questions.ts'], ['answers', 'src/engine/answers.ts'], ['risk', 'src/engine/risk.ts'], ['controls', 'src/engine/controls.ts'], ['settings', 'src/engine/settings.ts'], ['analysis', 'src/engine/analysis.ts'], ['schema-name', 'src/engine/schema-name.ts'], ['contribution', 'src/engine/contribution.ts'],
  ...['glossary', 'basis', 'scope', 'view', 'changes', 'inventory', 'questionnaire-view', 'summary-view', 'plan-view', 'risks-view', 'evidence', 'findings-view', 'state-view', 'knowledge-view', 'norms-view', 'contribute-view', 'about-view', 'render'].map((m): [string, string] => [m, `src/report/${m}.ts`]),
];

/* stripTypeScriptTypes prints an "experimental" warning on every run: not useful to someone running a scan. */
function quiet<T>(f: () => T): T {
  const emit = process.emitWarning;
  process.emitWarning = ((w: string | Error, ...rest: unknown[]) => {
    if (!String(typeof w === 'string' ? w : w.message).includes('stripTypeScriptTypes')) (emit as (...a: unknown[]) => void).call(process, w, ...rest);
  }) as typeof process.emitWarning;
  try { return f(); } finally { process.emitWarning = emit; }
}

/* The same text for every page of a run: built once. */
let built: string | undefined;
export const browserModules = (): string => (built ??= build());
function build(): string {
  const given = new Map<string, string[]>();
  const parts = MODULES.map(([name, file]) => {
    let js = quiet(() => stripTypeScriptTypes(readFileSync(join(root, file), 'utf8')));
    const exported = [...js.matchAll(/^export\s+(?:const|function|let|class)\s+([A-Za-z_$][\w$]*)/gm)].map(m => m[1]);
    js = js.replace(/^import\s*\{([^}]*)\}\s*from\s*'\.\.?\/(?:[\w/]*\/)?([\w-]+)\.ts';?$/gm, (_m, names: string, mod: string) => {
      // A name the module read before does not give would be undefined only in the browser: said here, at once.
      const missing = names.split(',').map(x => x.trim()).filter(x => x && !given.get(mod)?.includes(x));
      if (missing.length) throw new Error(`${file}: the browser copy has no ${missing.join(', ')} in ${mod} (exports one by one, no alias, and in the list before the modules that use it)`);
      return `const {${names}} = M[${JSON.stringify(mod)}];`;
    })
      .replace(/^export\s+/gm, '');
    if (/^import\s/m.test(js)) throw new Error(`${file}: an import the browser copy cannot resolve`);
    given.set(name, exported);
    return `M[${JSON.stringify(name)}] = (() => {\n${js}\nreturn { ${exported.join(', ')} };\n})();`;
  });
  // Inline in the page: a literal "</script" in the code would end the script element, so it is escaped.
  return `const M = {};\n${parts.join('\n')}\nwindow.ASCESA = Object.assign({}, ...Object.values(M));`.replace(/<\/(script)/gi, '<\\/$1');
}
