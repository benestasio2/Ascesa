/* Machine-readable export of the findings (M7): SARIF 2.1.0, next to the HTML report and result.json.
   Findings have no source file and line: each one carries logical locations (component, path) and the ASCESA
   fields (cause, confidence, basis) as properties. */
import type { Result } from '../engine/engine.ts';
import type { RuleSet, Severity } from '../engine/types.ts';
import { L } from '../engine/lang.ts';
import { ruleWords } from '../engine/rule-words.ts';

const LEVEL: Record<Severity, 'error' | 'warning' | 'note'> = { critical: 'error', high: 'error', medium: 'warning', low: 'note', review: 'note' };

export function sarif(res: Result, rules: RuleSet, version: string): Record<string, unknown> {
  const name = new Map(res.graph.nodes.map(n => [n.id, n.label])), title = new Map(rules.rules.map(r => [r.id, ruleWords(r).title]));
  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [{
      tool: { driver: { name: 'ASCESA', version, informationUri: 'https://github.com/benestasio2/ascesa',
        rules: rules.rules.map(r => ({ id: r.id, name: r.check, shortDescription: { text: ruleWords(r).title }, fullDescription: { text: ruleWords(r).summary },
          help: { text: ruleWords(r).remediation }, defaultConfiguration: { level: LEVEL[r.severity] }, properties: { severity: r.severity, status: r.status ?? 'stable', refs: r.refs ?? [] } })) } },
      results: res.findings.map(f => ({
        ruleId: f.rule, level: LEVEL[f.severity],
        // An uncertain finding is not a demonstrated vulnerability: the level stays, the message says so first.
        message: { text: `${f.confidence === 'uncertain' ? L('Da confermare (non dimostrato, poggia su elementi incerti): ', 'To be confirmed (not proven, it rests on uncertain elements): ') : ''}${title.get(f.rule) ?? f.title}: ${f.path.map(p => name.get(p) ?? p).join(' → ')}` },
        locations: [{ logicalLocations: [{ name: name.get(f.agent ?? '') ?? f.agent ?? f.path[0], fullyQualifiedName: f.path.join('/'), kind: 'module' }] }],
        partialFingerprints: { ascesaFinding: f.id, ascesaCause: `${f.rule}|${f.cause}` },
        properties: { severity: f.severity, base_severity: f.base_severity, confidence: f.confidence, basis: f.basis, cause: f.cause, evidence: f.evidence, ...(f.experimental ? { experimental: true } : {}), ...(f.unverified ? { unverified_catalog_entries: f.unverified } : {}), ...(f.worst_case && f.worst_case.length > (f.traces?.length ?? 0) ? { worst_case_components: f.worst_case.filter(x => !f.traces?.includes(x)) } : {}), ...(f.traces ? { cloud_traces: f.traces } : {}) },
      })),
    }],
  };
}
