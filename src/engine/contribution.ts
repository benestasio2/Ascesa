/* Anonymous contribution (second version): what helps to improve ASCESA, from one scan, and nothing else. Built by
   listing the fields that go in, never by removing what should not: no name of a folder, file, account, project,
   server or agent, no path, no text written by the user, no answer. The only names in clear are those of packages
   started by a package manager and not known to the catalog, and of the catalog entries used to deduce capabilities:
   public names, shown to the user before anything is sent. ASCESA never sends it: the report shows it and the user
   copies it, opens an issue with it or downloads it. env: an anonymous id of the computer (from the local salt), so
   that two scans of the same computer count once. Pure and deterministic. */
import type { Analysis } from './analysis.ts';
import type { Answers } from './answers.ts';
import type { Result } from './engine.ts';
import type { Snapshot } from './types.ts';

export interface Contribution {
  $schema: string; schema_version: 1; env: string; date: string;
  versions: { ascesa: string; engine: string; rules: string; report: string; catalog: string };
  os: string;
  clients: { kind: string; version: string | null }[];
  unclassified: { packages: { name: string; runner: string; count: number }[]; other: Record<string, number> };
  coverage: { source: string; status: Record<string, number> }[];
  uncertain: { by_source: Record<string, number>; catalog_entries: string[] };
  findings: { rule: string; total: number; uncertain: number }[];
  questionnaire: { level: string; questions: { q: string; known: number; blind: number; overclaim: number; underclaim: number; forgotten: number; unverifiable: number }[] } | null;
}

/* Registries whose images are public by default; any other registry host may name a private organisation. */
const PUBLIC_REGISTRIES = ['docker.io', 'ghcr.io', 'mcr.microsoft.com', 'quay.io', 'public.ecr.aws'];
const RUNNERS = ['npx', 'uvx', 'bunx', 'pnpx', 'pipx', 'pnpm', 'yarn', 'docker', 'podman'];
/* A package name that is safe to show: npm (scoped or not), PyPI or an image of a public registry. */
const publicPackage = (cmd: string, pkg: string) => {
  if (cmd === 'docker' || cmd === 'podman') { const host = pkg.includes('/') && pkg.split('/')[0].includes('.') ? pkg.split('/')[0] : 'docker.io'; return PUBLIC_REGISTRIES.includes(host) && /^[a-z0-9][a-z0-9._/-]*$/.test(pkg); }
  return /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(pkg) && pkg.length <= 80;
};
const count = <T extends string>(xs: T[]) => Object.fromEntries([...new Set(xs)].sort().map(x => [x, xs.filter(y => y === x).length]));

export function contributionOf(snap: Snapshot, res: Result, an: Analysis, answers: Answers | undefined, env: string, versions: { ascesa: string; report: string }): Contribution {
  type Srv = { id: string; command?: string; package?: string; transport?: string; url_host?: string };
  // Items are named after the server (engine: <component>:<lower-case name>), so servers are found by name.
  const servers = new Map(((snap.mcp_servers ?? []) as (Srv & { name: string })[]).map(s => [s.name.toLowerCase(), s]));
  // Unclassified items once each, whatever the number of agents that use them.
  const items = [...new Map(res.agents.flatMap(a => a.items).filter(i => i.entry === null).map(i => [i.name.toLowerCase(), i])).values()];
  const pk = new Map<string, { name: string; runner: string; count: number }>();
  const other: string[] = [];
  for (const it of items) {
    const s = servers.get(it.name.toLowerCase());
    if (s?.package && s.command && RUNNERS.includes(s.command) && publicPackage(s.command, s.package)) {
      const k = `${s.command}|${s.package}`; const e = pk.get(k) ?? { name: s.package, runner: s.command, count: 0 }; e.count++; pk.set(k, e);
    } else other.push(!s ? 'tool-or-connector' : s.url_host || s.transport === 'http' || s.transport === 'sse' ? 'remote-server' : s.command === 'docker' || s.command === 'podman' ? 'container' : s.package ? 'private-package' : 'local-command');
  }
  const cov = new Map<string, string[]>();
  for (const c of (snap.coverage as { searched: { source: string; status: string }[] }).searched) cov.set(c.source, [...(cov.get(c.source) ?? []), c.status]);
  const all = res.agents.flatMap(a => a.items);
  const uniqItems = [...new Map(all.map(i => [i.name.toLowerCase() + '|' + i.source, i])).values()];
  const kitems = an.knowledge.answered ? an.knowledge.items : [];
  const qs = [...new Set(kitems.map(k => k.q))].sort().map(q => {
    const ks = kitems.filter(k => k.q === q);
    return { q, known: ks.filter(k => k.state === 'known').length, blind: ks.filter(k => k.state === 'blind').length,
      overclaim: ks.filter(k => k.state === 'wrong' && k.belief === 'yes').length, underclaim: ks.filter(k => k.state === 'wrong' && k.belief === 'no').length,
      forgotten: ks.filter(k => k.state === 'forgotten').length, unverifiable: ks.filter(k => k.state === 'unverifiable').length };
  });
  const answered = !!answers && Object.keys(answers).some(k => k !== 'version' && k !== 'meta');
  return {
    $schema: 'https://ascesa.dev/schemas/contribution/1', schema_version: 1, env,
    date: String((snap as { collected_at?: string }).collected_at ?? '').slice(0, 10),
    versions: { ascesa: versions.ascesa, engine: res.meta.engine_version, rules: res.meta.rules_version, report: versions.report, catalog: res.meta.catalog_hash.slice(0, 12) },
    os: snap.host.os,
    clients: [...snap.clients].map(c => ({ kind: c.kind, version: c.version ?? null })).sort((a, b) => (a.kind + (a.version ?? '')).localeCompare(b.kind + (b.version ?? ''))),
    unclassified: { packages: [...pk.values()].sort((a, b) => (a.runner + a.name).localeCompare(b.runner + b.name)), other: count(other) },
    coverage: [...cov.keys()].sort().map(source => ({ source, status: count(cov.get(source)!) })),
    uncertain: { by_source: count(uniqItems.filter(i => i.source !== 'config').map(i => i.source)),
      catalog_entries: [...new Set(uniqItems.filter(i => i.source === 'catalog' && i.entry).map(i => i.entry!))].sort() },
    findings: [...new Set(res.findings.map(f => f.rule))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))
      .map(rule => ({ rule, total: res.findings.filter(f => f.rule === rule).length, uncertain: res.findings.filter(f => f.rule === rule && f.confidence === 'uncertain').length })),
    questionnaire: answered ? { level: answers?.meta?.level ?? 'targeted', questions: qs } : null,
  };
}

/* For the maintainers: many contributions joined into one Markdown page. Duplicates of the same computer count once
   (the latest by date). What to do with each part: unknown packages → catalog entries; coverage problems → collector;
   catalog entries used to deduce → entries to check; questions with repeated discrepancies → question or tool to review. */
export function aggregateContributions(list: Contribution[]): string {
  const byEnv = new Map<string, Contribution>();
  for (const c of [...list].sort((a, b) => (a.date + a.env).localeCompare(b.date + b.env))) byEnv.set(c.env, c);
  const cs = [...byEnv.values()];
  const tally = (xs: string[]) => [...new Set(xs)].map(x => [x, xs.filter(y => y === x).length] as const).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const L: string[] = [];
  const p = (...xs: string[]) => L.push(...xs);
  p('# ASCESA: contributi anonimi', '', `${list.length} contributi, ${cs.length} computer diversi (per ogni computer conta l’ultimo).`, '');
  p('## Versioni', '', ...tally(cs.map(c => `ASCESA ${c.versions.ascesa}, regole ${c.versions.rules}`)).map(([k, n]) => `- ${k}: ${n}`),
    ...tally(cs.map(c => c.os)).map(([k, n]) => `- sistema ${k}: ${n}`), '');
  p('## Client trovati', '', ...tally(cs.flatMap(c => [...new Set(c.clients.map(k => `${k.kind}${k.version ? ' ' + k.version : ''}`))])).map(([k, n]) => `- ${k}: ${n} computer`), '');
  const pk = tally(cs.flatMap(c => c.unclassified.packages.map(x => `${x.runner} ${x.name}`)));
  p('## Pacchetti non classificati (voci di catalogo da scrivere)', '', ...(pk.length ? pk.map(([k, n]) => `- \`${k}\`: ${n} computer`) : ['Nessuno.']), '');
  const oth = tally(cs.flatMap(c => Object.entries(c.unclassified.other).flatMap(([k, n]) => Array(n).fill(k) as string[])));
  p('## Altri elementi non classificati (senza nome pubblico)', '', ...(oth.length ? oth.map(([k, n]) => `- ${k}: ${n}`) : ['Nessuno.']), '');
  const bad = tally(cs.flatMap(c => c.coverage.flatMap(v => Object.keys(v.status).filter(s => s !== 'found' && s !== 'absent').map(s => `${v.source}: ${s}`))));
  p('## Copertura: dove ASCESA fa fatica', '', ...(bad.length ? bad.map(([k, n]) => `- ${k}: ${n} computer`) : ['Nessun file illeggibile, non interpretabile o non supportato.']), '');
  const ce = tally(cs.flatMap(c => c.uncertain.catalog_entries));
  p('## Capacità dedotte dal catalogo (voci da verificare)', '', ...(ce.length ? ce.map(([k, n]) => `- \`${k}\`: ${n} computer`) : ['Nessuna.']), '');
  const rules = [...new Set(cs.flatMap(c => c.findings.map(f => f.rule)))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  p('## Rilievi per regola', '', '| Regola | Computer | Rilievi | Incerti |', '|---|---|---|---|',
    ...rules.map(r => { const fs = cs.flatMap(c => c.findings.filter(f => f.rule === r)); return `| ${r} | ${fs.length} | ${fs.reduce((s, f) => s + f.total, 0)} | ${fs.reduce((s, f) => s + f.uncertain, 0)} |`; }), '');
  const qc = cs.filter(c => c.questionnaire);
  const qs = [...new Set(qc.flatMap(c => c.questionnaire!.questions.map(q => q.q)))].sort();
  p('## Questionario: discrepanze che si ripetono', '', `${qc.length} computer con il questionario. Una risposta singola non dice chi ha ragione: conta lo schema che si ripete.`, '',
    ...(qs.length ? ['| Domanda | Computer | Sovrastime | Sottostime | Non so | Dimenticati |', '|---|---|---|---|---|---|',
      ...qs.map(q => { const xs = qc.flatMap(c => c.questionnaire!.questions.filter(y => y.q === q)); const s = (k: 'overclaim' | 'underclaim' | 'blind' | 'forgotten') => xs.reduce((t, y) => t + y[k], 0);
        return `| ${q} | ${xs.length} | ${s('overclaim')} | ${s('underclaim')} | ${s('blind')} | ${s('forgotten')} |`; })] : []), '');
  return L.join('\n');
}
