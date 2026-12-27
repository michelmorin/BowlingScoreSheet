## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (michelmorin/BowlingScoreSheet) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Skill ownership

The skills in this repo (`bowling-implement`, `bowling-code-review`, `screenshot`) are project-owned: edit them in place. In this repo, use `bowling-implement` and `bowling-code-review` instead of any generic `implement` or `code-review` skill. Both are forks of `mattpocock/skills`; each notes its upstream commit at its top. The other skills they call, such as `tdd`, are not kept here: they come from the maintainer's own setup.
