# Tasmee3 agent pack
Drop these files into the root of the NEW repo (`tasmee3-platform`), commit them, then give your coding agent (Antigravity) one phase at a time.

Prompt to paste for each phase (change N):
> Read AGENTS.md, then docs/SPEC.md, docs/SECURITY.md, docs/DESIGN.md and docs/CLI-RUNBOOK.md. Execute ONLY docs/phases/PHASE-N.md. Do not start the next phase. When finished, write docs/reports/PHASE-N.md using docs/REPORT-TEMPLATE.md and show me the summary. If something needs my hands (login, secret, dashboard toggle), stop and list the exact steps.

Order: 0 -> 1 -> 2 -> 3 -> 4 -> 5 (-> 6 optional). Send the report back to Claude for review before the next phase.
