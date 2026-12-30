/* The ascesa command. Usage:
     ascesa [scan] [--out <folder>] [--lang it|en] [--cloud <cloud.json>] [--no-open]   scan this computer and open the report
     ascesa report <snapshot.json> [<out.html>] [--answers <answers.json>] [--lang it|en]
     ascesa aggregate <summary.json> [...] [--out <page.html>]
     ascesa sign keygen|manifest|sign|verify ...
     ascesa --help | --version */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { root } from '../engine/load.ts';

const HELP = `ASCESA: exposure self-assessment for AI agents (read-only, offline).

  ascesa [scan] [--out <folder>] [--lang it|en] [--cloud <cloud.json>] [--no-open]
      Reads the configuration of the AI agents on this computer, writes snapshot.json, result.json
      and report.html in <folder> (default: ./ascesa-report) and opens the report.
      Nothing is sent anywhere; secret values and file contents are never kept.
      Optional questionnaire answers saved as <folder>/answers.json are used.
      So is the state of your Claude account (routines and connectors), if you collected it in Claude Code
      with the ascesa-cloud skill: <folder>/cloud.json, or the file named with --cloud.
      The report is in Italian on a computer in Italian, in English on every other: --lang chooses.

  ascesa report <snapshot.json> [<out.html>] [--answers <answers.json>] [--lang it|en]
      Builds the report from a saved snapshot.

  ascesa scan --summary
      Also writes summary.json: an anonymous summary (scores, counts, dates, profile; no names or paths).

  ascesa aggregate <summary.json> [...] [--out <page.html>]
      Joins anonymous summaries of several assessments: first session against latest, distribution and median.

  ascesa sign keygen <name> | manifest [--out MANIFEST.json] | sign <file> --key <name>.key.pem | verify <file> [--pub <name>.pub.pem]
      Optional Ed25519 signatures of a report or of the release manifest (SHA-256 of catalog, rules, controls,
      questions, archive of known vulnerabilities and schemas). Offline.

  ascesa --help | --version
`;

const cmd = process.argv[2];
if (cmd === '--help' || cmd === '-h' || cmd === 'help') console.log(HELP);
else if (cmd === '--version' || cmd === '-v') console.log((JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string }).version);
else if (cmd === 'report') { process.argv.splice(2, 1); await import('./report.ts'); }
else if (cmd === 'aggregate') { process.argv.splice(2, 1); await import('./aggregate.ts'); }
else if (cmd === 'sign') { process.argv.splice(2, 1); await import('./sign.ts'); }
else { if (cmd === 'scan') process.argv.splice(2, 1); await import('./scan.ts'); }
