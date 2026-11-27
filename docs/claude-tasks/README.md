# Claude tasks

Tasks are planned in Claude chat and carried out by Claude Code.

- `NNN-name.md` — the task (written by chat)
- `NNN-name.report.md` — the report (written by Claude Code when done)

The first line of each file is the status:

`Status: ready | investigate | waiting | reported | done`

- **ready** — task can be started
- **investigate** — look into it and report back before changing code
- **waiting** — blocked, waiting for a decision
- **reported** — Claude Code finished and wrote the report
- **done** — reviewed and accepted

Rules for Claude Code:
- Every change to user-visible behaviour also updates the user documentation (README.md / in-app text).
- Write down in the report any decision you made yourself that the task didn't specify.
- No deployment notes; branches and releases are handled by Nabil.
