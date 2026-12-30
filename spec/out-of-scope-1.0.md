# Out of scope for 1.0

What is not in 1.0, with the reason. An item leaves this list only with a decision written in the changelog.

| What | Reason |
|---|---|
| Full risk management: risk owner, deadlines, reasons, review dates, transferred risk | ASCESA is a snapshot: it assesses and compares between scans. Risk is managed by whoever uses the tool (decision of 2026-11-15). Since report 0.17.0 the remediation plan offers only a basic treatment: remediated, accepted or not applicable, with the hypothetical situation (`method.md`, section 8). |
| Behaviour of agents during use (red teaming, live observation) | The tool reads the configuration only; observing execution takes other means and a different consent. |
| Starting clients or MCP servers to list their tools | Read-only by principle. A more invasive mode may come only as an explicit choice of the user. |
| Agents written in code by the user (LangGraph, CrewAI and similar), SaaS platforms beyond connectors, cloud IAM | Out of perimeter: one configuration format for each, not standard. |
| Collection from the cloud beyond the Claude account (Drive permissions, GitHub collaborators, other services) | It comes in only by declaration. The routines and the connectors of the Claude account are collected since 0.9 by the `ascesa-cloud` skill, when the person starts it; the analysis stays local and offline. |
| Features for organisations: several workstations, central console, API | The audience of 1.0 is whoever assesses their own environment. The aggregation of anonymous summaries (`aggregate`) covers the comparison between several assessments. |
| Observed maturity per domain | It needs a written grid that says which controls are worth which level; until there is one, the section does not appear. |
| Opinions on norms, certified compliance | Indicators, not opinions: the text of the norms is not reproduced and the review sheets by auditors or lawyers are not filled in yet. |
| Actual use versus capability (an edge "used" when the instructions call for it) | Reading the instructions to infer use is heuristic; 1.0 treats everything configured as usable and says so. |
| Statistical validation of the risk weights and of the knowledge index | It requires the pilot study (`docs/pilota/`); the weights are declared choices. |
| Report in other languages than Italian and English | Every sentence is written twice and checked by hand; a third language needs somebody who keeps it. |
| macOS and Linux verified on real machines | The paths are there, but the tests run on Windows and on fictitious data. In the backlog. |
