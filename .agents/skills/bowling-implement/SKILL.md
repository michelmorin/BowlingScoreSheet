---
name: bowling-implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

<!-- Project-owned: forked from mattpocock/skills@bbadaa631c37af594e5a05c9cefacd9956136b18 (skills/engineering/implement). -->

Implement the work described by the user in the spec or tickets. The **spec source** is the ticket reference or spec path the user passed.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Before changing anything, check that `git status --porcelain` prints nothing. If it prints anything, ask the user to commit or stash those files, and start once it prints nothing. Then record the current commit (`git rev-parse HEAD`). This is the run's **fixed point**.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

If you are on the default branch, create a feature branch from the fixed point (`git switch -c <name>`) before your first commit.

Run `npm run typecheck` regularly, single test files regularly, and the full test suite once at the end.

Once done, commit all your work to the feature branch, new files included, until `git status --porcelain` prints nothing. Name the spec source in the commit message. If the full test suite still fails, commit anyway, say so in the commit message, and tell the user which tests fail.

Then call the Skill tool with "bowling-code-review", passing the fixed point and the spec source. Fix what the review finds, run `npm run typecheck` and the full test suite again, and commit the fixes as follow-up commits.
