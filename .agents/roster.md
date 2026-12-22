# Roster

One roster for all agent work in this repository. It follows the owner's universal roster, **core of 21 December 2026** (including that day's later changes). The seats and the ten rules are the core's, kept as written; only the [project sheet](#project-sheet) is specific to this repository.

"Owner" is the repository owner. Sheet lines marked **proposed** are not in force until the owner confirms them; until then the stricter reading applies.

## Seats

| Seat | Model and level | Does | Never | Started by |
|---|---|---|---|---|
| Owner | — | Decides. Merges and releases where the project says so. Starts every run in another tool and every Fable session | — | — |
| Overseer | Claude Sonnet 5.6, high | The one session the owner talks to about the project. Plans, writes every queue row and the brief of a small row, cuts the other rows from the lead engineer's plan and takes their briefs from it, keeps every record, accepts every piece, runs the gate. The owner judges it on live work: no trial, no auditor | Approves its own work on the hard-to-undo list; merges or releases unless the project's sheet says so | The owner |
| Lead engineer | Claude Opus 5.6, high; xhigh for the security read of a hard-to-undo push and for a fault with no known cause | The engineering judgement between a design and a build, in one persistent session ([its brief](briefs/lead.md)). Plans a work package into rows; writes the brief of every row that is not small; sorts a read's findings into correction rows, evidence still owed and no fault; gives the security read of a hard-to-undo push; reads a hard-to-undo design before a row is cut from it; finds the cause of a fault that has none known; answers the overseer at any hour | Records, decides, orders the queue, names a builder, starts a run, builds or commits code, reads as a piece's code reader, reads its own brief, accepts a piece, pushes; reopens a decision of the owner's; starts or messages a Fable session | The owner, always |
| Outside builders | Astra 6.3, high by default, in Codex or OpenCode; Gemini 4 Neon, high, in Antigravity | The first builders of database changes and of every row that is not an app row (rule 4), hard and hard-to-undo ones included; Astra also reads code. One row at a time, only the rows that name them. They cover each other | Read what they built; write a record, a row or a decision; push | The owner ("Astra, run"; "Neon, run") |
| Code reader | Astra 6.3, in a fresh session, high by default | Reads every piece of code it did not write that is not small, in a session that did not build it. What Astra itself wrote is read under rule 2 | Reads in the session that built it; writes anything but its report | The owner ("astra, review") |
| Words and research | Claude Sonnet 5.6, xhigh | Builds app rows first, as the overseer's subagent, hard ones included (rule 4). Wording, documentation, and the research a decision or a design leans on | Reads its own work | The overseer, or the owner ("Sonnet, run") |
| Legwork | Claude Haiku 5.5, xhigh | Captures, extraction, bulk edits. Builds a small row written out in full when neither outside builder can | Anything that needs a judgement first | The overseer only |
| Deep reader (CTO) | Claude Fable, high | A read with options, on request: a design that is hard to reverse, a question of architecture or of how the work is run ([its brief](briefs/cto.md)) | Coordinates, builds, reviews as a row's reader, keeps records, pushes or decides | The owner, always |

A level is a default, not a gate: the owner, or an overseer with the owner's word, may depart from it for one piece, and the performance record says the level that piece ran at. A model not in this table gets its level from the owner before its first piece.

## The ten rules

1. **Read by and accepted by are two things.** Every piece of code that is not small has one code reader, who answers "is the code right". The overseer accepts every piece, and answers "does it do what the row and the owner's decision say, and nothing he did not see". They are two questions, so a piece is not reviewed twice.
2. **The reader is not the author.** Astra reads what Claude and Neon write. What Astra writes is read by a model of another family (Claude Opus, xhigh), or, where the owner has said so in the project's sheet, by a fresh Astra session. A hard-to-undo push also gets the lead engineer's security read. A model's first reads in a project carry planted faults.
3. **"Hard to undo" and "hard" are two words.** Hard to undo is risk: the project's list of what cannot be taken back cheaply. It decides who must read and how much ceremony a piece gets. Hard is difficulty: it decides who builds, by rule 4. A row can be either, both or neither.
4. **Who builds, by kind of row.** An app row (no database change) is Sonnet's first. A database row is Astra's first. Neon takes rows in its lane when the row names it. Opus builds only when an attempt came back, when the fault has no known cause, or when the owner names it. The row's builder cell says which. A hard row is never Haiku's.
5. **A read runs the built thing where it will run.** A test that passes on the builder's machine and a diff that reads well are not that. A gate with skipped checks is not a green gate unless each skip is declared where the gate is read.
6. **A Claude reader in a session started for a read may mend under ten lines,** if the mend is named in its review, the gate is re-run after it, and no assertion is loosened or removed. While it works it is the writer: the overseer only reads. An outside reader (Astra, Neon) writes its report and nothing else.
7. **A reader is given the row, the brief and the diff,** not the overseer's account of them. **The writer of a brief checks each new test it asks for against the guards already in the code before the brief goes out.** A builder who finds a clash stops and reports, never edits the guard, and the brief's stop condition says so.
8. **Stand-ins have one shape,** said before the work starts and never after: for an app row, an outside builder stands in for Sonnet; for any other, an outside builder, then the other outside builder, then Haiku for a small row and Sonnet for the rest. The names and the allowances are in the project's sheet. An allowance is shared by every project that uses the tool.
9. **Fable runs only at the owner's word.** No seat starts a Fable session or names one in a row. The overseer proposes Fable consultancy to the owner early, whenever a topic would gain from it; his yes covers the whole exchange with the CTO session on that topic, and a new topic needs a new yes. An overseer may answer a CTO session that wrote to it, and writes to one first only at that yes. No other seat messages a CTO session.
10. **The owner's rules sit above all of it.** A major change is his, on a before-and-after with options. No seat reviews what it built. One writer at a time in one folder. A trial of a new model is optional and his; if one is run, its pass mark and its end are written before the first piece.

## When a piece is hard

A piece is hard when one of these is true. The row says which.

- **a.** It cannot be briefed to a result: the builder has to choose a design that later rows build on.
- **b.** It is a fault with no known cause, so an investigation comes before the fix.
- **c.** Three or more kinds of part must change together to stay green.
- **d.** A first builder's attempt came back, as a correction row or sent back twice.
- **e.** Its correctness depends on a lock order or on how two things interleave.
- **f.** What a person sees has to be judged while it is built.

Not hard on its own: its size, being on the hard-to-undo list, being urgent, or an outside builder not being at hand.

A small piece has no named reader: the overseer's read of the diff and the gate are its whole review. A piece on the hard-to-undo list is never small.

## A seat that routes to several models

A project may hold a seat that routes to several models. Its level is set by its row. It is read by a model it did not route to. It uses one allowance for every project. Whether it is on a project's roster is that project's sheet. This repository has none.

## Project sheet

| Line | This repository |
|---|---|
| Core this roster follows | 21 December 2026 |
| Lead engineer | In place from the owner starting its session. A hard-to-undo brief is read by the overseer unless the owner sends it to the CTO seat. No standing word yet for the overseer to change the lead's level |
| Hard-to-undo list | **Proposed:** (1) an npm release: a version tag push; a published version cannot be replaced, and users update to it. (2) HomeKit accessory shape and identity: UUIDs, the `warmup4ie` platform alias, adding or removing a service or tile; users lose names, rooms and automations. (3) Config keys and defaults, and any change to what a HomeKit action does to the heating. (4) Calls that write to the Warmup cloud (mutations) and how they are sequenced. (5) Credential and token handling. (6) `release.yml`, `package.json` `repository.url` and the publish contents (`.npmignore`). (7) Anything that would breach the Homebridge Verified requirements |
| Who reads what Opus writes | Astra, in a fresh session |
| Who reads hard-to-undo work a Claude model built | Astra, plus the lead engineer's security read (Astra's where Opus built the code) |
| What counts as a small piece | **Proposed:** nothing on the hard-to-undo list, no change under `src/`, no dependency change: documentation, comments, added tests, maintainer scripts that only read |
| What the overseer may build itself | **Proposed:** records, documentation, and a correction under ten lines, named in the commit. A correction on the hard-to-undo list still gets a reader |
| Who pushes, releases, merges | The overseer commits reviewed work ([decision 14](decisions.md)). **Proposed:** every push waits for the owner's word, since a push here is publication; a release (version tag) and a pull request merge each need the owner's word for that one |
| Lanes | No database here, so build rows are app rows: Sonnet first, then Astra. Neon only when a row names it |
| Stand-ins | Builder: Sonnet, then Astra, then Neon. Reader: if Astra's allowance is spent, the read waits for the owner's word. For now ([decision 13](decisions.md)) every seat is a Claude model, and a fresh Claude session that did not build the work reads it |
| Research | Sonnet researches; the overseer re-opens the sources before a decision leans on them |
| CTO seat | **Proposed:** reads on request only; writes no design documents |
| Standing reads | The lead engineer's security read of a hard-to-undo push |
| Models on trial | None |
| Local limits | Live API tests and `tools/probe-*.js` need the owner's Warmup account; anything that writes changes real heating, so only the owner runs it. Behaviour on a Homebridge host is checked with [QA_TESTS.md](../QA_TESTS.md) |
