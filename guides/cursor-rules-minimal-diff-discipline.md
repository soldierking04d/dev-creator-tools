# Cursor rules for smaller, easier-to-review diffs

> Constrain a TypeScript pagination fix with a scoped project rule, then find formatting churn, missing files and unrelated edits before review.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=cursor-rules-minimal-diff-discipline#agent-auditor)

## What belongs in a one-line fix?

A catalog shows twenty items per page. With forty matching items, the second page offers a Next button that opens an empty third page. A generated change repairs the button but also alphabetizes several exports, rewrites quotes throughout the component and updates snapshots for the entire search screen. A reviewer now has to distinguish a boundary error from a possible redesign.

Begin by reproducing the exact multiple. If the code sets hasNext whenever a page is full, it cannot tell forty results from forty-one. Check what information the caller already has. An authoritative total lets a one-based page compare the number of items covered with the total. A service that returns only a list might need to fetch one extra item instead. Those are different repairs with very different review surfaces.

Write the intended behavior in the task before opening the editor. For page two, thirty-nine and forty results should both hide Next. Forty-one should show it. Existing behavior for an invalid page number must remain unchanged. These examples provide a better boundary for the patch than a maximum number of lines.

## Attach a project rule to the relevant code

Save the following example as .cursor/rules/catalog-pagination.mdc in a project that uses Cursor-style MDC rules. Adjust the glob to match the real catalog module. A pattern for TypeScript files may miss a component written in TSX. Verify that a representative file activates the rule in the editor you actually use.

The rule asks for a baseline because an existing checkout can contain work from more than one author. Imagine the customer has already edited the sort dropdown in the same component. A clean-looking patch created by restoring the entire file could erase that work. Record the existing hunks, make a surgical edit and compare the result with the original working copy.

Keep this guidance close to the module while it describes a catalog contract. A database migration or a generated client update may require a broader set of files. Applying the same restrictions to every task would reward an assistant for leaving dependent changes incomplete.

```mdc
---
description: Keep pagination fixes focused and preserve existing edits
globs: src/catalog/**/*.ts
alwaysApply: false
---

Before editing, inspect git status --short and both staged and unstaged diffs.
Trace the reported page through the public catalog entry point.
Preserve the existing public result shape and invalid-page behavior.
Use the repository's existing test runner and formatter scope.
Do not regenerate snapshots or lockfiles without a concrete dependency.
Explain every changed file, including new tests, in the final report.
Leave pre-existing work intact and flag overlapping edits for review.
```

## Read the diff in three passes

Start with the file list. Compare git status --short with the baseline and account for newly created files. Ordinary git diff does not display the contents of an untracked test file. Open it directly. Check git diff --cached separately because a staged change can be invisible in the default unstaged view. Use git diff HEAD when you need the combined tracked change against the current commit.

Then read the behavioral hunks. For a one-based page and a trusted total, the comparison page * pageSize < total handles the exact multiple. Verify how the caller numbers pages. A zero-based index of one represents the second page and needs different arithmetic. Read the test data for the same mistake, especially if the assistant wrote both the implementation and the assertions.

Finally, inspect mechanical changes. Compare the ordinary diff with git diff --ignore-space-change to locate formatting noise. Always return to the ordinary view before approving. Whitespace can affect templates and string literals. If an entire file changed line endings, check the repository attributes and editor settings before attempting another save.

## When the smallest correct change grows

Suppose the endpoint reports an estimated total while the UI presents it as exact. A local arithmetic change could still strand a customer on an empty page. Trace the response metadata and look for an existing continuation indicator. If the server owns pagination, prefer its documented signal and add a contract test at that boundary.

A larger change is justified when each additional file has a clear dependency on the repair. An endpoint fixture demonstrates the response, a selector interprets it, and a component test verifies the button. A rewritten typography snapshot still deserves a separate explanation. Ask for a short reason per file so a reviewer can challenge the dependency directly.

If the editor keeps touching unrelated files, identify the process responsible. Save a disposable copy with automated edits disabled, then enable formatting and import organization separately. A project rule can guide generated edits, but it cannot prevent an independent save hook from rewriting the file.

## Verification checklist

- Record existing tracked and untracked changes before editing, including work already staged for commit.
- Exercise the public catalog with totals immediately below, at and above the page boundary.
- Open the new regression test directly and confirm it covers the page numbering used by the caller.
- Check that every generated artifact has a documented reason to change and that unrelated edits survived.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=cursor-rules-minimal-diff-discipline)

## Frequently asked questions

### Should I set a hard line limit?

Use a size threshold to trigger review if your team finds it useful. A hard cutoff can encourage compressed code or missing tests. The key question is whether removing a hunk would weaken the demonstrated repair.

### Why is my rule ignored in a test file?

Check the file extension and directory against the glob. A separate tests folder may be outside the pattern. Include the relevant path through your editor’s rule controls or reference the rule explicitly for this task.

### Can I discard all formatting changes automatically?

Only when you can reliably distinguish them from the original work and meaningful whitespace. In a shared checkout, compare individual hunks with the captured baseline. Avoid a blanket restore that would discard somebody else’s edits.

## Technical references

- [Project rules and MDC format](https://cursor.com/docs/context/rules)

- [Git diff reference](https://git-scm.com/docs/git-diff)

- [Git status reference](https://git-scm.com/docs/git-status)

## Related guides

- [Fix Cursor indexing gaps in a large monorepo without hiding source](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-large-monorepo-indexing-fix.md)
- [Build a Git pre-commit size gate for AI-generated diffs](https://soldierking04d.github.io/dev-creator-tools/guides/git-pre-commit-ai-diff-size-gate.md)
- [CLAUDE.md rules that catch plausible but wrong code](https://soldierking04d.github.io/dev-creator-tools/guides/claude-md-anti-slop-rules.md)
- [Stateless agents with a write-ahead work log](https://soldierking04d.github.io/dev-creator-tools/guides/stateless-multi-agent-wal-memory.md)
