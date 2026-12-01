---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

<!-- Project-owned: forked from mattpocock/skills@bbadaa631c37af594e5a05c9cefacd9956136b18 (skills/engineering/implement). Edit here; not in skills-lock.json. -->

Implement the work described by the user in the spec or tickets.

If the user passes a ticket reference, fetch it from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

If you are on the default branch, create a feature branch before your first commit.

Run `npm run typecheck` regularly, single test files regularly, and the full test suite once at the end.

Once done, call the Skill tool with "code-review" to review the work.

Commit your work to the feature branch.
