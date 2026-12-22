# AGENTS.md

Project memory lives in [CLAUDE.md](./CLAUDE.md). Agent seats, working rules and the queue live in [.agents/](./.agents/README.md); read both before working here.

This repository is public: follow [the public-repository rule](./.agents/working-rules.md#public-repository).

"Astra, run" and "Neon, run": take every ready row of [the queue](./.agents/queue.md) that names your model, in order, each behind the gate. "Astra, review": read every built row awaiting your read, and write only your report, as [.agents/handoffs/astra-read.md](./.agents/handoffs/astra-read.md) says.

Do not duplicate project knowledge here. When architecture notes, known issues, workflow details, or release history need updating, edit `CLAUDE.md` and `CHANGELOG.md` only.
