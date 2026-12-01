## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (michelmorin/BowlingScoreSheet) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Skill ownership

Skills in `skills-lock.json` are pinned to `mattpocock/skills`: change them upstream or by reinstalling. Every other skill is project-owned: edit it in place. To change a pinned skill, fork it like `implement`: remove it from `skills-lock.json` and note the upstream commit at its top.
