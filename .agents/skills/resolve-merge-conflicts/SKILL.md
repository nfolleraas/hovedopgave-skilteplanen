---

name: resolve-merge-conflicts
description: >-
Resolves in-progress git merge conflicts so this branch keeps its
functionality and the incoming branch (usually Staging) is not regressed.
Use only when the user invokes /resolveMergeConflicts or resolve-merge-conflicts.
disable-model-invocation: true
---

# Resolve PR Conflict

When merging a branch in, mostly from staging, i want this skille to fix the merge conflict, where the primary task is to make sure that changes made to this branch, keeps its functionallity, but doesnt apply changes that causes regressions on the branch merging from

Invoking this skill is go-ahead to edit conflicted files. Do not start a merge. Do not commit, stage unrelated files, push, or abort the merge unless the user asks.

## Goal

This branch (HEAD / the PR) must keep working as intended.

Incoming (MERGE_HEAD, usually `Staging`) must not lose its fixes or behavior.

Never take `--ours` or `--theirs` for a whole file as the default. Combine both intents. Stop and ask only when they cannot both be kept.

## Setup (read first)

```
Task Progress:
- [ ] Confirm an in-progress merge with conflicted files
- [ ] Identify this branch vs incoming
- [ ] Inventory every conflicted file
- [ ] Resolve each file by combining intents
- [ ] Recheck: no markers, both sides' behavior kept
- [ ] Mark only resolved conflict files with git add
- [ ] Summarize decisions and leftover risk
```

1. Confirm a merge/rebase/cherry-pick is in progress (`git status`). If there is no conflict, stop and say so.
2. Label sides:
   - **This branch** = HEAD (the checked-out PR / feature branch)
   - **Incoming** = MERGE_HEAD (or rebase/`CHERRY_PICK_HEAD` equivalent). Default incoming name is `Staging` if that is what was merged.
3. List conflicts: `git diff --name-only --diff-filter=U`
4. For each file, inspect both versions before editing:
   - `git show :2:path` (this branch)
   - `git show :3:path` (incoming)
   - `git show :1:path` when the merge base helps (optional)

Do not run Playwright, Prisma, builds, or billing-system writes while resolving unless the user explicitly asked.

## Resolution rules

For every hunk, decide what each side was trying to do (feature, fix, rename, delete, formatting).

| Situation                                                                | Action                                                                                                  |
| ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Only this branch changed behavior here                                   | Keep this branch                                                                                        |
| Only incoming changed behavior here                                      | Keep incoming                                                                                           |
| Both changed different concerns in the same file                         | Keep both; weave them together                                                                          |
| Both changed the same behavior                                           | Keep this branch's user-visible/functional outcome **and** incoming's fix/guard/API if they can coexist |
| Incoming would undo this branch's feature                                | Do not take that incoming hunk                                                                          |
| This branch would drop an incoming bugfix, test, schema, or API contract | Keep the incoming fix; re-apply this branch's feature on top of it                                      |
| File added on both sides                                                 | Merge contents; do not pick one file blindly                                                            |
| Deleted incoming / modified this branch (or reverse)                     | Keep the side that still has the needed behavior; if unsure, ask                                        |

Hard rules:

- Do not "simplify" incoming refactors away if that would reintroduce a staging bug.
- Do not drop this branch's new UI, API, tests, or translations to make the merge quieter.
- Do not keep conflict markers, debug leftovers, or duplicated blocks from a sloppy both-keep.
- Follow existing project rules in the repo (no Prisma migration files, no staging/commit unless asked, no Playwright/Prisma commands unless asked).
- If both `prisma/schema.prisma` and `backend/prisma/schema.prisma` conflict, resolve them the same way so they stay in sync.

## After each file

1. Search the file for `<<<<<<<`, `=======`, `>>>>>>>`. None may remain.
2. Confirm the resolved file still contains this branch's functional change and incoming's non-conflicting fixes.
3. `git add` **only** that conflicted file (needed to mark it resolved). Do not `git add -A`. Do not commit.

## When to stop and ask

- The two sides implement incompatible products/behavior and a product choice is required.
- A delete vs keep would drop data, a public route, or a billing/auth path.
- Binary files or generated lockfiles where combining is not meaningful — say which side you would take and why, then wait.

## Report (required)

After resolving, list every conflicted file:

- What this branch was doing
- What incoming was doing
- What you kept from each
- Any leftover risk (untested path, possible type error)

Do not start the merge. Do not commit. Leave `git status` in a "all conflicts resolved, merge to be committed" state when that is true, or say which files are still unresolved.
