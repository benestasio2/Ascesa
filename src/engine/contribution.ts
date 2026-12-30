/* Anonymous contribution (second version): what helps to improve ASCESA, from one scan, and nothing else. Built by
   listing the fields that go in, never by removing what should not: no name of a folder, file, account, project,
   server or agent, no path, no text written by the user, no answer. The only names in clear are those of packages
   started by a package manager and not known to the catalog (not the ones of an unknown owner, @owner/…: counted), and of the catalog entries used to deduce capabilities:
   public names, shown to the user before anything is sent. ASCESA never sends it: the report shows it and the user
   copies it, opens an issue with it or downloads it. env: an anonymous id of the computer (from the local salt), so
   that two scans of the same computer count once. Pure and deterministic.
   Version 2 (2026-12-13) adds, still without names: the risk (level, risks by level and by confidence), the connector
   traces compared with the answers, the folder grants (how many point to folders that no longer exist) and the plan
   decisions by rule. No question is asked for it: everything comes from the scan and from answers already given. */
import type { Analysis } from './analysis.ts';
import { connectorKey } from './engine.ts';
import { schemaName } from './schema-name.ts';
import type { Answers } from './answers.ts';
import type { Result } from './engine.ts';
import type { CatalogEntry, Snapshot } from './types.ts';

export interface Contribution {
  $schema: string; schema_version: 1 | 2; env: string; date: string;
  versions: { ascesa: string; engine: string; rules: string; report: string; catalog: string };
  os: string;
  clients: { kind: string; version: string | null }[];
  unclassified: { packages: { name: string; runner: string; count: number }[]; other: Record<string, number> };
  coverage: { source: string; status: Record<string, number> }[];
  uncertain: { by_source: Record<string, number>; catalog_entries: string[] };
  findings: { rule: string; total: number; uncertain: number }[];
  questionnaire: { level: string; questions: { q: string; known: number; blind: number; overclaim: number; underclaim: number; forgotten: number; unverifiable: number }[] } | null;
  /* Version 2. Is the level of ASCESA well calibrated: level, level from confirmed risks, risks by level and by confidence. */
  risk?: { level: string | null; tentative: boolean; confirmed: string | null; by_level: Record<string, number>; by_confidence: Record<string, number>; worst_case: number; experimental: number; traces?: number };
  /* How much a connector seen only as a trace on the machine is worth: traces confirmed, denied or not known by the answers. */
  connector_traces?: { traces: number; confirmed: number; denied: number; unknown: number; not_in_answers: number; declared_without_trace: number };
  /* Grants of folders to remote sessions and cloud routines: how many are leftovers on folders that no longer exist. */
  grants?: { total: number; by_kind: Record<string, number>; folder_missing: number };
  /* Plan decisions by rule: many "not applicable" on one rule, across computers, point to false alarms. */
  plan?: { decided: number; undecided: number; by_rule: { rule: string; remediated: number; accepted: number; not_applicable: number }[] };
}

const RUNNERS = ['npx', 'uvx', 'bunx', 'pnpx', 'pipx', 'pnpm', 'yarn', 'docker', 'podman'];
/* Who publishes a package, when its name says it: the scope of npm (@owner), the path of an image before its name. */
const ownerOf = (pkg: string) => pkg.slice(0, Math.max(0, pkg.startsWith('@') ? pkg.indexOf('/') : pkg.lastIndexOf('/'))).toLowerCase();
/* A package name that is safe to show. The private packages and images of a company carry its name as the owner, and an
   image without an owner can be one built on this computer: both are shown only when the catalog already has something
   of that owner. The placeholder of a redacted report says nothing. */
const publicPackage = (cmd: string, pkg: string, owners: Set<string>) => {
  const image = cmd === 'docker' || cmd === 'podman';
  if (/(?:^|[^a-z0-9])(?:nome|name)[0-9a-f]{6,}/i.test(pkg) || ((image || pkg.startsWith('@')) && !owners.has(ownerOf(pkg)))) return false;
  if (image) return /^[a-z0-9][a-z0-9._/-]*$/.test(pkg);
  return /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(pkg) && pkg.length <= 80;
};
const count = <T extends string>(xs: T[]) => Object.fromEntries([...new Set(xs)].sort().map(x => [x, xs.filter(y => y === x).length]));

export function contributionOf(snap: Snapshot, res: Result, an: Analysis, answers: Answers | undefined, env: string, versions: { ascesa: string; report: string }, catalog: CatalogEntry[] = []): Contribution {
  const owners = new Set(catalog.flatMap(e => e.match.packages ?? []).map(ownerOf).filter(Boolean));
  type Srv = { id: string; command?: string; package?: string; transport?: string; url_host?: string };
  // Items are named after the server (engine: <component>:<lower-case name>), so servers are found by name.
  const servers = new Map(((snap.mcp_servers ?? []) as (Srv & { name: string })[]).map(s => [s.name.toLowerCase(), s]));
  // Unclassified items once each, whatever the number of agents that use them.
  const items = [...new Map(res.agents.flatMap(a => a.items).filter(i => i.entry === null).map(i => [i.name.toLowerCase(), i])).values()];
  const pk = new Map<string, { name: string; runner: string; count: number }>();
  const other: string[] = [];
  for (const it of items) {
    const s = servers.get(it.name.toLowerCase());
    if (s?.package && s.command && RUNNERS.includes(s.command) && publicPackage(s.command, s.package, owners)) {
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
  /* Connector traces against what the person said: the question on each trace and, before it, the knowledge block
     ("which connectors are active"). A yes or no wins over "I do not know"; the question on the trace wins over the
     block. Matched whatever the spelling. Connectors said active with no trace are those the computer cannot show. */
  const pairs = (o: Record<string, unknown> | undefined) => Object.entries(o ?? {}).filter(([, v]) => v === 'yes' || v === 'no' || v === 'unknown').map(([k, v]) => [connectorKey(k), v as string] as const);
  const asked = pairs(answers?.connectors), believed = pairs(answers?.calibration?.connectors as Record<string, unknown> | undefined);
  const traces = [...new Set(snap.clients.flatMap(c => c.account_connectors ?? []).filter(k => k.evidence === 'trace' || k.evidence === 'declared').map(k => connectorKey(k.name)))];
  const find = (xs: typeof asked, k: string, sure: boolean) => xs.find(([x, v]) => x === k && (v !== 'unknown') === sure)?.[1];
  const answerOf = (k: string) => find(asked, k, true) ?? find(believed, k, true) ?? find(asked, k, false) ?? find(believed, k, false);
  const said = [...new Set([...asked, ...believed].filter(([, v]) => v === 'yes').map(([k]) => k))];
  // Grants: writers declared in the questionnaire are not grants of a client.
  const grants = (snap.grants ?? []).filter(g => g.grantee.kind !== 'other');
  // As rule R9: a folder is gone when the first store at or under it (by id) is marked missing.
  const key = (p: string) => { const x = p.replace(/\\/g, '/').replace(/\/+$/, ''); return snap.host.os === 'linux' ? x : x.toLowerCase(); };
  const stores = [...(snap.stores ?? [])].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
  const gone = (f: string) => stores.find(s => key(s.location) === key(f) || key(s.location).startsWith(key(f) + '/'))?.missing === true;
  // Plan decisions by rule: the rules of the causes each decided row closes.
  const ruleOf = new Map(res.causes.map(c => [c.id, c.rule]));
  const dec = an.treatment.decisions;
  const byRule = new Map<string, { rule: string; remediated: number; accepted: number; not_applicable: number }>();
  for (const row of an.remediation) {
    const d = dec[row.key];
    if (!d) continue;
    for (const rule of [...new Set(row.closes.map(id => ruleOf.get(id)).filter((x): x is string => !!x))]) {
      const e = byRule.get(rule) ?? { rule, remediated: 0, accepted: 0, not_applicable: 0 };
      if (d === 'remediated') e.remediated++; else if (d === 'accepted') e.accepted++; else e.not_applicable++;
      byRule.set(rule, e);
    }
  }
  const rk = an.risk;
  return {
    $schema: schemaName('contribution', 2), schema_version: 2, env,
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
    risk: { level: rk.level, tentative: rk.tentative, confirmed: rk.confirmed, by_level: count(an.risks.map(r => r.level)), by_confidence: count(an.risks.map(r => r.confidence.level)),
      worst_case: an.risks.filter(r => r.worst_case && !r.traces).length, experimental: rk.experimental, traces: an.risks.filter(r => r.traces).length },
    connector_traces: { traces: traces.length, confirmed: traces.filter(k => answerOf(k) === 'yes').length, denied: traces.filter(k => answerOf(k) === 'no').length,
      unknown: traces.filter(k => answerOf(k) === 'unknown').length, not_in_answers: traces.filter(k => answerOf(k) === undefined).length,
      declared_without_trace: said.filter(k => !traces.includes(k) && answerOf(k) === 'yes').length },
    grants: { total: grants.length, by_kind: count(grants.map(g => g.grantee.kind)), folder_missing: grants.filter(g => g.folders.some(gone)).length },
    plan: { decided: Object.keys(dec).length, undecided: an.treatment.undecided, by_rule: [...byRule.values()].sort((a, b) => Number(a.rule.slice(1)) - Number(b.rule.slice(1))) },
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
  // Version 2: only the contributions that carry each part.
  const rc = cs.filter(c => c.risk);
  if (rc.length) {
    const sum = (xs: Record<string, number>[], k: string) => xs.reduce((t, x) => t + (x[k] ?? 0), 0);
    p('## Rischio: il livello è calibrato?', '', `${rc.length} computer. Livello del report e livello dei soli rischi confermati: se divergono spesso, pesano troppo i rischi incerti.`, '',
      ...tally(rc.map(c => `${c.risk!.level ?? 'nessuno'}${c.risk!.tentative ? ' (provvisorio)' : ''} → confermati ${c.risk!.confirmed ?? 'nessuno'}`)).map(([k, n]) => `- ${k}: ${n} computer`), '',
      '| | Critici | Alti | Medi | Bassi |', '|---|---|---|---|---|',
      `| Rischi per livello | ${['critical', 'high', 'medium', 'low'].map(k => sum(rc.map(c => c.risk!.by_level), k)).join(' | ')} |`, '',
      '| | Alta | Media | Bassa |', '|---|---|---|---|',
      `| Rischi per affidabilità | ${['high', 'medium', 'low'].map(k => sum(rc.map(c => c.risk!.by_confidence), k)).join(' | ')} |`, '',
      `Rischi da componenti sconosciuti: ${rc.reduce((t, c) => t + c.risk!.worst_case, 0)}; da tracce del cloud: ${rc.reduce((t, c) => t + (c.risk!.traces ?? 0), 0)}; da regole sperimentali: ${rc.reduce((t, c) => t + c.risk!.experimental, 0)}.`, '');
  }
  const kc = cs.filter(c => c.connector_traces);
  if (kc.length) {
    const s = (k: keyof NonNullable<Contribution['connector_traces']>) => kc.reduce((t, c) => t + c.connector_traces![k], 0);
    p('## Connettori visti solo come traccia', '', `${kc.length} computer. Quanto vale una traccia sul disco: quante le risposte confermano o smentiscono.`, '',
      '| Tracce | Confermate | Smentite | Non so | Senza risposta | Dichiarati senza traccia |', '|---|---|---|---|---|---|',
      `| ${s('traces')} | ${s('confirmed')} | ${s('denied')} | ${s('unknown')} | ${s('not_in_answers')} | ${s('declared_without_trace')} |`, '');
  }
  const gc = cs.filter(c => c.grants);
  if (gc.length) {
    p('## Permessi alle cartelle', '', `${gc.length} computer.`, '',
      ...tally(gc.flatMap(c => Object.entries(c.grants!.by_kind).flatMap(([k, n]) => Array(n).fill(k) as string[]))).map(([k, n]) => `- ${k}: ${n} permessi`),
      `- su cartelle che non esistono più: ${gc.reduce((t, c) => t + c.grants!.folder_missing, 0)} di ${gc.reduce((t, c) => t + c.grants!.total, 0)}`, '');
  }
  const pc = cs.filter(c => c.plan && c.plan.decided);
  if (cs.some(c => c.plan)) {
    const pr = [...new Set(pc.flatMap(c => c.plan!.by_rule.map(r => r.rule)))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    p('## Piano: decisioni per regola', '', `${pc.length} computer con decisioni. Molti "non applicabile" sulla stessa regola indicano un falso allarme da studiare.`, '',
      ...(pr.length ? ['| Regola | Computer | Risolti | Accettati | Non applicabili |', '|---|---|---|---|---|',
        ...pr.map(r => { const xs = pc.flatMap(c => c.plan!.by_rule.filter(y => y.rule === r)); const s = (k: 'remediated' | 'accepted' | 'not_applicable') => xs.reduce((t, y) => t + y[k], 0);
          return `| ${r} | ${xs.length} | ${s('remediated')} | ${s('accepted')} | ${s('not_applicable')} |`; })] : ['Nessuna decisione.']), '');
  }
  return L.join('\n');
}
