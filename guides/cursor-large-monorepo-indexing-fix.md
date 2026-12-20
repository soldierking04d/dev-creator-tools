# Fix Cursor indexing gaps in a large monorepo without hiding source

> Measure tracked file hot spots, narrow generated directories with .cursorindexingignore and prove that representative definitions still appear in codebase search.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=cursor-large-monorepo-indexing-fix#agent-auditor)

## A search that keeps returning the compiled client

Suppose the editor finds forty copies of a generated TypeScript client but cannot locate the original request validator. Rebuilding the index may reproduce the same result. Before changing settings, identify whether the file is missing from the workspace, excluded from indexing, or present but losing to near duplicates in retrieval. Each cause needs a different repair.

Pick three anchors in different packages. Use one uncommon exported symbol in hand written code, one interface in a shared schema and one generated constant. Record their paths and one distinctive line each. Use ordinary file search to open them by path, then run a codebase query for each symbol in a fresh chat without attaching the file. A successful explicit attachment says very little about automatic discovery.

Check the workspace boundary first. A window opened at `apps/web` may exclude sibling packages even if the package manager resolves them through links. Open the repository root for this experiment. Confirm the active checkout with `git rev-parse --show-toplevel` in the integrated terminal and check for a nested repository or a submodule at the missing path.

## Count the tree before choosing an exclusion

Run this Python script from the Git root. It groups tracked files by the first three directory components, reports their on-disk sizes and counts missing entries separately. It reads no source contents and avoids following a final symlink. A sparse checkout can therefore show a large missing count even when the local index is perfectly healthy.

The output is a candidate list. It cannot report which files Cursor indexed or the cost of embedding each language. Ignored caches and untracked output will also be absent. Compare the largest groups against the editor’s included file list where available. Inspect untracked directories separately with `git status --short --untracked-files=normal` before drawing conclusions about disk churn.

```python
from collections import defaultdict
from pathlib import Path
import os, stat, subprocess

groups = defaultdict(lambda: [0, 0, 0])
paths = subprocess.check_output(["git", "ls-files", "-z"]).split(b"\0")
for raw in filter(None, paths):
    p = Path(os.fsdecode(raw))
    key = "/".join(p.parts[:-1][:3]) or "."
    row = groups[key]
    try:
        info = p.lstat()
    except FileNotFoundError:
        row[2] += 1
        continue
    if stat.S_ISREG(info.st_mode):
        row[0] += 1
        row[1] += info.st_size
print("files  MiB  missing  directory")
for key, (count, size, missing) in sorted(
        groups.items(), key=lambda pair: -pair[1][1])[:20]:
    print(count, round(size / 2**20, 2), missing, repr(key))
```

## Exclude one source of duplication at a time

Imagine that `packages/sdk/dist` contains thousands of emitted files and `packages/sdk/src` holds the authoritative implementation. Add the single rooted pattern `/packages/sdk/dist/` to a workspace root `.cursorindexingignore` in editor versions that support it. Preserve existing rules. Leave schema sources and any generated declarations that serve as the only public contract available until you have tested their use.

Indexing exclusions affect retrieval. The broader `.cursorignore` can also affect how files are supplied to AI features. Neither is a safe place to enforce access control for secrets that other tools can read. Check the documentation for the installed release and inspect parent ignore files. Use `git check-ignore -v --no-index -- path/to/file` to explain Git patterns only. That command cannot evaluate Cursor’s own configuration.

## Distinguish a missing definition from a slow refresh

Let the editor finish refreshing after the change. Repeat the same three queries in clean conversations and require a path and a short matching expression. The validator and interface should still be discoverable. The emitted duplicate should no longer dominate semantic results. A direct text search or an explicitly attached generated file can still find it.

Change a harmless comment beside the validator in a disposable branch and introduce a unique search term. Record the time until the editor can retrieve the new line. Repeat after a branch switch. If only the old text appears, investigate refresh state and file watchers before excluding more folders. If the correct file appears with an unrelated answer, capture the retrieved excerpt and simplify the query.

Keep the before and after patterns in a small reviewable commit. Removing one pattern is much easier than reconstructing which of forty exclusions broke navigation for another team.

## Verification checklist

- Confirm that the missing source physically exists inside the open workspace on the expected branch.
- Record three anchor queries and the source locations returned before touching ignore rules.
- Compare the largest tracked directories against actual generated outputs and keep hand maintained schemas available.
- Repeat the anchor queries after indexing settles, then test a new symbol and a branch change.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=cursor-large-monorepo-indexing-fix)

## Frequently asked questions

### Should I exclude every generated directory?

Some projects publish generated types as their only stable API. Remove duplicated build products first. Ask a consumer package to resolve a method signature before and after the exclusion so you can observe the cost of losing those declarations.

### Why did the script report almost nothing?

It counts tracked regular files in the current repository. A nested submodule appears as a Git link and needs its own inventory. Build caches created after checkout can consume disk space without ever entering the tracked file list.

### When is a fresh index justified?

Consider it after confirming that the file is included, readable and within scope, while an old version remains retrievable after a completed refresh. Save the anchor results and current settings so a rebuild has a measurable success condition.

## Technical references

- [Cursor ignore files](https://cursor.com/docs/context/ignore-files)

- [Git tracked file inventory](https://git-scm.com/docs/git-ls-files)

## Related guides

- [Cursor rules for smaller, easier-to-review diffs](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-rules-minimal-diff-discipline.md)
- [Use a 3 KB handoff to reduce context drift](https://soldierking04d.github.io/dev-creator-tools/guides/stop-llm-context-rot-3kb-budget.md)
- [Codex CLI noninteractive CI recipes for dependable JSON reviews](https://soldierking04d.github.io/dev-creator-tools/guides/codex-cli-noninteractive-ci-recipes.md)
- [Prevent AI-generated tests from passing when the implementation is broken](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-test-mock-cheating.md)
