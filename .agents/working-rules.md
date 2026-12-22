# Working rules

These sit beside the [ten rules of the roster](roster.md#the-ten-rules) and the repository rules in [CLAUDE.md](../CLAUDE.md#working-rules-for-this-repo).

## The owner decides major changes

- **A yes covers what the owner saw.** Approving a plan, a sketch or a sample is not a yes to anything it did not show. Say what a yes covers before building on it.
- **Major changes go to the owner, with options.** A feature added, hidden or removed, or a change to how HomeKit, the config or a rule behaves, needs a yes on a before-and-after description, with two or three options where more than one would do. An agent's notes or review are not the owner's decision.
- **The reviewer is not the decider.** Review against the owner's decisions and these rules, not against the brief that filled the gaps. List what the old version did and where each thing went.
- **A standing permission does not stretch.** A push or release that carries a major change waits until the owner has seen the result.
- **Limited usage is a reason to do less, not to decide more.**
- **Do not turn control into homework.** Fix what the owner flagged and bring the major choices as options. Details inside approved work are the agent's call.

## Public repository

Everything committed here is public, and history is hard to take back.

- Write committed files, commit messages and pull request text in professional, neutral English. State what was decided and why, not how the conversation went.
- Never commit: verbatim chat or instructions, session titles or ids, agent performance notes, state notes, account names, emails, passwords, tokens, device serials, location ids, or names of private projects.
- Those logs belong in `.agents/local/`, which is git-ignored and excluded from the npm package:
  - `decisions-log.md`: the owner's words for each decision, with the date
  - `performance.md`: one line per piece and per read (seat, model, level, kind of job, outcome, whether the report held, time), with a summary by seat
  - `lead-state.md`: the lead engineer's state note
- `.agents/local/` exists only on the owner's machine and git does not back it up.

## Git and writing

- One folder, one writer at a time. No worktrees for build work. `git status` first; uncommitted changes that are not yours mean another seat is mid-piece.
- Stage files by name. Commit or push only as the [project sheet](roster.md#project-sheet) allows.
- Every agent commit names its seat with a `Seat:` line above the co-author line (`Seat: overseer`, `Seat: lead`, `Seat: reviewer`, `Seat: Sonnet, subagent`, `Seat: Astra, run`).

## Gate

A piece is committed after all of these pass:

```sh
npm run lint && npm test && npm run smoke
```

A skipped check is named where the result is reported. Live tests are skipped unless the owner runs them. After a push, read the CI run: a green local gate is not a green build.

## Records

- One fact, one home: update the document that owns it.
- A decision of the owner's gets a row in [decisions.md](decisions.md) (neutral wording) and an entry in the local log, the same turn. A decision relayed from another session is confirmed with the owner before the roster changes.
- Anything found and not acted on becomes a row in [the queue](queue.md) the same turn.
- A run takes its own rows, commits each when its gate is green and ends with one report that says first what was not done. It writes no decision, no queue row and no review of itself, and it does not push.
