# Changelog

Versions by component. Same snapshot, catalog and rules give the same result; on the reference snapshots the
findings did not change in this revision (12 on the mockup, 17 on the beta-test machine).

## Engine 0.4.0 (from 0.2.0)
- 0.3.0: uncertain elements limited to those in the evidence (or that make a component a source or a writer); R6
  confidence judged per instruction store; notes and "not evaluated" reasons in Italian.
- 0.4.0: a space declared "only I write here" lowers a finding by one level only when no exposed writer was found
  there; otherwise the finding records the contradiction and keeps its severity. Declarations never raise confidence.
- New `analysis` module: calibration questions and knowledge index (M1), interventions, what-if and plan by effect
  (M3), comparison with the previous scan and remedy outcomes (M4, M5), accepted risks valid at the scan date, weight
  of the data per space (M6), level over open causes.

## Rules 0.4.0 (from 0.2.0)
- Explanations limited to what the configuration shows (R1, R3, R8).
- Concrete remedies per platform: file, key, value, block to copy, space involved, effort (F1).
- `check`: what the next scan verifies to call a remedy applied (M5). Schema updated.

## Compliance 0.4.0 (from 0.2.0)
- A requirement is met only with a positive proof in the configuration; otherwise "not assessable". Components not
  visible from the machine are never counted. No percentages: "N of M checks verifiable from the configuration".
- No score while applicability is "to be determined".
- A reason for every mapping. PCI DSS 6.5.1 removed; GDPR Art. 5(2), ISO 42001 A.10.3 and the requirements without
  rules moved to "to verify outside the configuration".
- GDPR judged on the spaces declared to hold personal data of other people (M6).

## Collector 0.3.0 (from 0.2.0)
- For each file read: SHA-256 fingerprint, last modification and the keys used with their value (M7). Values of keys
  that may hold a secret, an address, a command, arguments or a URL are not kept.
- The home folder is written as `~` in every text of the snapshot, including permission rules and encoded project
  folder names: no user name in the snapshot.

## Report 0.4.0 (new component)
- 0.3.0 (phase 1): method and scope, severity scale and level formula, print and "expand all", evidence in Italian
  from structured fields, reasoning line, parallel accesses as lists, coverage aligned with "what we did not see",
  compliance without percentages, graph with wrapped labels, edges in free corridors, line styles, text list,
  `--redact`.
- 0.4.0 (phase 2): calibration questions and knowledge against evidence in the summary; data kinds per space;
  observed against declared in each cause; plan of actions by effect; what-if toggles under the graph; scenarios
  played on the graph; "what changed", remedy outcomes and trend; accepted risks (`accepted.json`); one-page summary
  for decision makers; appendix of evidence; exports `result.json` with schema and `findings.sarif`.
