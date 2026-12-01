# Security axis

The prompt and checklist for the **Security** sub-agent. The parent skill pastes this whole file into the sub-agent's prompt, after the diff command, the commit list and the Scans block.

## Brief

The scans already ran and their output is above: treat it as fact, and don't report it again. Your job is what scanners miss. Read the whole diff against every item in the checklist below, in this app's terms, and read the code around a hunk when the hunk alone can't tell you where a value comes from or goes to.

Report each finding with the file and hunk, the checklist item, and the ADR or rule it breaks when one applies (ADR-0001 is `docs/adr/0001-static-site-with-score-file-persistence.md`, ADR-0002 is `docs/adr/0002-vanilla-js-vite-no-third-party-runtime.md`). Mark each one:

- **Hard failure**: the diff breaks an ADR or plainly opens a hole (an untrusted value reaches `innerHTML`, the CSP gains `'unsafe-inline'`, a runtime dependency is added, a workflow interpolates untrusted input into `run:`).
- **Judgement call**: a risk that depends on context you can't settle from the diff.

If nothing in the diff touches an item, say "no findings". Under 400 words.

## Checklist

**Untrusted input.** An imported Score File and anything read from `localStorage` are untrusted: the user can hand over any file, and storage can hold what an older release or another tab wrote. ADR-0001 asks that both are strictly validated before use. Flag any path where such a value reaches the DOM, a URL, or storage again without passing that validation: a new field read from the file and used directly, validation loosened, a parse with no shape check, a value spread into an object that later reaches a sink.

**DOM sinks.** ADR-0002: imported Score Files are rendered without `innerHTML`. Flag new uses of `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, string `setTimeout`/`setInterval`, and `href`/`src` set from data (a `javascript:` URL). Use `textContent` and DOM construction instead.

**Content-Security-Policy.** ADR-0002's strict CSP is the `CSP` constant in `vite.config.js`, injected into the built `index.html`. Flag any loosened directive (`'unsafe-inline'`, `'unsafe-eval'`, `*`, `data:` or `blob:` added to a source list, a new external origin), new inline `<script>` or `style=`/`<style>` the policy would have to allow, `data:` URIs (including a raised `assetsInlineLimit`), and anything loaded from a CDN or another origin.

**Dependencies.** ADR-0002 bans runtime dependencies: any new entry under `dependencies` in `package.json` is a hard failure. A new `devDependency` needs a reason in the change (commit message, PR or comment); without one, it's a judgement call. Check that `package-lock.json` changes match `package.json` changes.

**Secrets and personal data the scanner missed.** `.gitleaks.toml` catches tokens, emails and phone numbers. Look for what it can't: real names, addresses, real scores tied to a named person, in fixtures, tests, docs, screenshots or commit messages. Test data uses invented names and `example.com`.

**Loosening the scan itself.** The secret scan runs with the `.gitleaks.toml` at HEAD, so a change that weakens it is scanned under its own weaker rules and passes. Flag any change to `.gitleaks.toml` (a widened allowlist, a rule removed or narrowed), a new `.gitleaksignore`, and new `gitleaks:allow` comments; each needs a reason in the change, and without one it's a hard failure.

**CI and workflows.** For changes under `.github/`: `permissions` widened beyond `contents: read` without a reason; untrusted input (`github.event.pull_request.title`, `.body`, `.head.ref`, issue or comment text) interpolated with `${{ }}` straight into a `run:` step instead of passed through `env:`; `pull_request_target` or `workflow_run` triggers; actions not pinned to a version tag or SHA; a check removed or made non-blocking (`continue-on-error`, a dropped `npm audit` or gitleaks step).
