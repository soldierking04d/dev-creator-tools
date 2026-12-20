# Build a Git pre-commit size gate for AI-generated diffs

> Count staged additions, deletions and binary changes safely, including the first commit and filenames containing tabs. Reuse the same policy on a pull request in CI.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=git-pre-commit-ai-diff-size-gate#agent-auditor)

## A small fix arrives with a formatter rewrite

A generated patch corrects one off by one error and reformats an entire package. The review UI collapses the largest files. A reviewer sees the arithmetic change but misses a removed validation branch hundreds of lines away. A size gate can flag that situation before the commit leaves the workstation.

Define the budget in terms a reviewer can reproduce. This example counts added lines plus deleted lines and separately limits the number of paths. Replacing one line consumes two units. A change with three hundred additions and two hundred deletions costs five hundred even if the file grew by only one hundred lines. Net growth would conceal most of the review effort.

The values below are sample thresholds. Sample a few weeks of accepted changes in your own repository and separate routine fixes from migrations, generated clients and lockfile updates. Decide who can review a large change and how that approval is recorded. Avoid granting a permanent exception based on a filename that anyone can choose.

## Read the index as bytes

Save the executable below as `scripts/diff_budget.py` in the repository. Run it with Python 3 from the root. A local pre-commit hook can invoke `python3 scripts/diff_budget.py` and return its status. If the project already manages hooks, add the invocation to that chain and preserve existing checks.

Without arguments the script asks Git for the staged difference. On the first commit there is no parent, and Git shows all staged content. With two explicit commit IDs it compares the named trees. Disabling rename detection makes the accounting conservative and ensures every record has a single path. A large pure move will require review under this policy.

The zero byte delimiter preserves embedded newlines and tabs. Splitting at only the first two tabs leaves the rest of the filename intact. Binary files have dashes instead of line counts. The script reports them separately and fails closed because an unknown number of lines should never be silently added as zero.

```python
#!/usr/bin/env python3
import subprocess
import sys

args = sys.argv[1:]
if len(args) not in (0, 2):
    sys.exit("usage: diff_budget.py [BASE_SHA HEAD_SHA]")
revisions = args or ["--cached"]
data = subprocess.check_output([
    "git", "diff", "--numstat", "-z", "--no-renames",
    "--no-ext-diff", "--no-textconv", *revisions, "--"
])
lines = paths = 0
binary = []
for record in filter(None, data.split(b"\0")):
    added, removed, path = record.split(b"\t", 2)
    paths += 1
    if b"-" in (added, removed):
        binary.append(path)
    else:
        lines += int(added) + int(removed)
print(f"{paths} paths, {lines} changed lines, {len(binary)} binary")
for path in binary:
    print("binary review required:", repr(path))
sys.exit(int(paths > 12 or lines > 400 or bool(binary)))
```

## Test partial staging and surprising filenames

In a disposable repository create a small file, stage it, then append a thousand unstaged lines. The hook should still accept the small snapshot. Now stage the remaining lines and expect the budget failure. This catches wrappers that accidentally measure the working tree, which would block developers who deliberately split a large edit into several commits.

Create a file with a tab in its name using Python’s `Path("a\tb").write_text("x\n")` and stage it. The path count should increase by one. Stage a binary fixture containing a zero byte and confirm that its escaped name appears in the diagnostic. A mode-only change can have zero changed lines yet still consume a path under Git’s statistics.

Try removing a large source file. The deletion should trip the gate even though it makes the checkout smaller. Review the staged patch with `git diff --cached` and split independent renames from behavioral edits before trying again.

## Enforce the same accounting at the merge boundary

A local hook is convenient feedback and can be bypassed. In a protected build, resolve the target branch and candidate to trusted commit IDs. Compute `git merge-base` between them and pass that result and the candidate ID to a trusted copy of the script. Fail the job if the merge base cannot be found in a shallow checkout.

Comparing the entire branch catches a series of small commits that together produce an unreviewable patch. Keep the diagnostic counts in the build summary. When a large migration is intentional, attach the regeneration command and an independent review of the source change. A small diff still needs tests for correctness, permissions and destructive behavior.

## Verification checklist

- Check the first commit in an empty repository and a partially staged file after the initial commit.
- Verify the exact boundary with four hundred added lines and then one additional staged line.
- Exercise a deletion, a pure rename, a binary file and a filename containing a tab.
- Compare the merge base to the candidate in CI and confirm that multiple individually small commits can still exceed the branch budget.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=git-pre-commit-ai-diff-size-gate)

## Frequently asked questions

### Why does a pure rename look so expensive?

The example disables rename detection to keep accounting deterministic and parsing simple. If moves dominate your workload, implement the separate two-path record format used by rename detection and test both renamed and copied files before changing the command.

### Should generated files count?

They can hide real changes to shipped artifacts. Consider a separate job that regenerates them from reviewed inputs and compares the bytes. Keep mismatches visible and require review for changes to the generator or its dependencies.

### Does passing this hook prove the patch is safe?

One deleted permission check can cost a single line. The budget is a signal about review effort. Pair it with targeted regression tests and an independent review for sensitive paths, even when the reported count is tiny.

## Technical references

- [Git diff output formats](https://git-scm.com/docs/git-diff)

- [Git hook behavior](https://git-scm.com/docs/githooks)

## Related guides

- [Cursor rules for smaller, easier-to-review diffs](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-rules-minimal-diff-discipline.md)
- [A pre-completion test gate for coding agents](https://soldierking04d.github.io/dev-creator-tools/guides/ai-agent-pre-completion-test-gate.md)
- [Compress MCP tool schemas without changing which calls are valid](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-tool-schema-token-compression.md)
- [CLAUDE.md rules that catch plausible but wrong code](https://soldierking04d.github.io/dev-creator-tools/guides/claude-md-anti-slop-rules.md)
