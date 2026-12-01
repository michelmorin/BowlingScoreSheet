---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

<!-- Project-owned: forked from mattpocock/skills@bbadaa631c37af594e5a05c9cefacd9956136b18 (skills/engineering/implement). -->

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Before changing anything, check that `git status --porcelain` prints nothing; if it prints anything, ask the user what to do with those files. Then record the current commit (`git rev-parse HEAD`). This is the run's **fixed point**.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

If you are on the default branch, create a feature branch before your first commit.

Run `npm run typecheck` regularly, single test files regularly, and the full test suite once at the end.

Once the full test suite passes, commit all your work to the feature branch, new files included, until `git status --porcelain` prints nothing. Reference the ticket in the commit message.

Then call the Skill tool with "code-review", passing the fixed point and the ticket reference. Commit fixes from the review as follow-up commits.
