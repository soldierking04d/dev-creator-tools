# Codex CLI noninteractive CI recipes for dependable JSON reviews

> Capture a structured final answer from codex exec, separate event logs from decisions and make CI reject missing, stale or malformed review artifacts.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=codex-cli-noninteractive-ci-recipes#agent-auditor)

## The green job that never produced a review

A pull request changes a database migration. The review job prints several JSON objects and exits successfully, yet its report is empty. A typical wrapper pipes the command into a formatter and checks the last process in the pipeline. If the producer fails after emitting a startup event, the formatter can still finish normally. Another common failure reads yesterday’s report from a reused build directory.

Treat the invocation, the response format and the review decision as three separate checks. The first answers whether the process completed. The second establishes that downstream code can read the final response. The third applies team policy. Keeping those failures distinct matters when an infrastructure retry could accidentally turn a genuine finding into an approval.

Use this job for a trusted checkout after deterministic tests. Run the CLI from the repository root with an approved authentication method already provisioned by the runner. Pin the CLI version in the runner image and record `codex --version` with the build metadata. Check `codex exec --help` before adopting flags from another release.

## Capture the final message in a fresh directory

Save the script outside the proposed change or load it from a protected CI configuration. It requires Bash, Python 3 and a Git checkout with both the current commit and its first parent available. The example reviews the last commit only. For a pull request, resolve the intended base and head from trusted build metadata and give the reviewer that exact range.

The event stream goes to a separate JSON Lines file. The schema requests an object containing a decision and a list of findings. The local reader independently checks the shape and rejects conflicting combinations. A clean report must have an empty list and a blocking report must explain at least one issue. Reserve exit code two for an inconclusive run and one for findings.

```bash
#!/usr/bin/env bash
set -eu
git rev-parse --verify HEAD^ >/dev/null || exit 2
d=$(mktemp -d) || exit 2
trap 'rm -rf "$d"' EXIT
cat >"$d/schema.json" <<'JSON'
{"type":"object","additionalProperties":false,
 "properties":{"decision":{"type":"string","enum":["clean","block"]},
 "findings":{"type":"array","items":{"type":"string"}}},
 "required":["decision","findings"]}
JSON
if ! codex exec --sandbox read-only --json \
    --output-schema "$d/schema.json" -o "$d/report.json" \
    'Review git diff HEAD^ HEAD. Block on concrete defects or inability to inspect. Give file and reason per finding.' \
    >"$d/events.jsonl" 2>"$d/errors.log"; then
  echo 'Review process failed' >&2
  exit 2
fi
python3 - "$d/report.json" <<'PY'
import json, sys
try:
    with open(sys.argv[1], encoding="utf-8") as f:
        r = json.load(f)
except (OSError, ValueError):
    sys.exit(2)
if type(r) is not dict or set(r) != {"decision", "findings"}:
    sys.exit(2)
items = r["findings"]
if type(items) is not list or any(type(x) is not str or not x.strip() for x in items):
    sys.exit(2)
if r["decision"] == "clean" and not items:
    sys.exit(0)
sys.exit(1 if r["decision"] == "block" and items else 2)
PY
```

## Test the wrapper without spending a model call

In a temporary test directory, put a shell stub named `codex` first on the test process’s search path. Have it scan arguments for `-o`, write a fixture to the next argument and exit zero. Try a clean object, a blocking object with one explanation and an empty file. Expect statuses zero, one and two respectively. Then make the stub write a clean response and exit seven. The wrapper must still return two.

Repeat with a truncated array, a JSON string instead of an array, and a list containing an empty string. A consumer that checks only the top level decision will miss several of these cases. Running the fixture suite on every change to the wrapper catches a broken contract even when the external service is unavailable.

## Keep review evidence separate from deployment authority

A sandbox that limits filesystem writes helps protect a checkout. Review text can still contain misleading suggestions, source excerpts or strings that look like workflow commands. Never evaluate that text as a shell command. Keep raw output away from public job logs and restrict access to any retained artifacts. The example deletes the temporary directory when the shell exits.

Configure a job timeout in the CI system and fail the required check if the job is cancelled or skipped. For untrusted contributions, keep secrets out of the checkout job and avoid running any proposed scripts with privileged credentials. Review the data transfer policy before sending source to a model. A passing automated review offers a second opinion alongside branch protection, tests and accountable human approval.

## Verification checklist

- Record the checked out commit and verify that the base exists before invoking the reviewer.
- Require a fresh output path and prove that a producer failure wins over a valid looking file.
- Exercise clean, blocking, malformed and missing reports with a stub before enabling the required check.
- Verify that a timeout cannot permit deployment and that raw events stay out of public artifacts.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=codex-cli-noninteractive-ci-recipes)

## Frequently asked questions

### Why can’t I parse the last line of standard output?

With JSON streaming enabled, the final event can describe turn completion or usage. Its fields serve a different purpose from the application response. Use the final message file for the decision and the event stream for diagnostics.

### How should I handle a shallow clone?

Fetch the explicitly selected base in the checkout step or increase depth until the comparison resolves. For merge commits, confirm whether the first parent is actually the branch you intended to compare. Print the two resolved commit IDs before the review.

### Can I rerun only failed reviews?

Retry a bounded number of transport failures after checking the service status. Preserve the original result and revision on every attempt. A concrete defect should remain visible until someone fixes it or records why the finding does not apply.

## Technical references

- [OpenAI Codex non-interactive mode](https://developers.openai.com/codex/noninteractive/)

- [Git revision syntax](https://git-scm.com/docs/gitrevisions)

## Related guides

- [Share AGENTS.md between Codex and Claude Code](https://soldierking04d.github.io/dev-creator-tools/guides/agents-md-codex-claude-shared-config.md)
- [A pre-completion test gate for coding agents](https://soldierking04d.github.io/dev-creator-tools/guides/ai-agent-pre-completion-test-gate.md)
- [Claude Code subagent context isolation when two reviewers disagree](https://soldierking04d.github.io/dev-creator-tools/guides/claude-code-subagent-context-isolation.md)
- [Fix Cursor indexing gaps in a large monorepo without hiding source](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-large-monorepo-indexing-fix.md)
