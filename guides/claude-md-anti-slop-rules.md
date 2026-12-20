# CLAUDE.md rules that catch plausible but wrong code

> Use a broken CSV importer to turn vague quality demands into reviewable rules for validation, error handling and regression tests.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=claude-md-anti-slop-rules#agent-auditor)

## Start with the row that went missing

A warehouse clerk imports a three-row stock adjustment. The middle quantity is blank. A generated patch makes the crash disappear, and the command now reports three accepted rows. At first glance the change looks considerate. It adds a helper, handles an exception and includes a comment about resilience. A closer look shows that a blank quantity has become zero. The clerk has just recorded an inventory count that nobody made.

This is a useful definition of low-quality generated code for this repository. The program silently changes the meaning of input while appearing to work. A generic request for clean, maintainable code gives an assistant little guidance about which values matter. Write down the distinction that a reviewer would insist on preserving. Here, zero is a measurement and a blank is a missing measurement.

Find two pieces of evidence before editing the instructions. Read the command help to see what the operator was promised. Then find the code that counts rejected rows. If both already describe partial success, the repair has a clear target. If they disagree, resolve that product question before treating either implementation as the rule.

## Put decisions where they can change a patch

Use a short section in the repository’s CLAUDE.md for decisions that apply across importer changes. The example assumes a Python project with an existing RowError type and a public import command. Substitute real names from your project. Inventing a helper in the instructions can encourage the very extra abstraction you are trying to avoid.

Notice the narrow exception rule. Catching every exception around the entire loop would also swallow a failed write to storage. That failure means the importer cannot stand behind its acceptance count. A conversion failure belongs to the row. A storage failure belongs to the operation. Naming that boundary gives a coding assistant a reason to leave unexpected exceptions visible.

Keep one-off details in the task. The exact filename of the broken shipment and the date somebody noticed it will rarely help with another change. A durable instruction earns its place when it would alter a future implementation or its verification.

```markdown
# Importer changes

- Trace the public import command through parse_row before editing.
- Reuse RowError for malformed input. Keep its row number and field name.
- Preserve valid zero quantities. Reject an absent quantity or a blank cell.
- Catch conversion failures only where the conversion happens.
- Never include the raw row in a diagnostic.
- Add a public-command fixture with good rows on both sides of a bad row.
- Run python -m pytest -q tests/imports and report the outcome.
- If existing callers disagree on invalid rows, identify them before changing policy.
```

## Review the first patch as an operator

Create a small fixture with quantities 4, blank and 0 in that order. Give each row a distinct item identifier. Run the documented command with an empty test store and inspect both its output and the stored records. Expect two accepted items and one rejection. Confirm that the last item actually exists with a quantity of zero. A total of two alone could hide a swap between the blank and zero rows.

Next, repeat with spaces in the middle cell. Decide explicitly whether surrounding whitespace is stripped before validation. A common implementation checks for an empty string before trimming, then hands whitespace to a numeric converter. That can yield a different diagnostic for the same practical mistake. If the contract groups those cases together, assert the same field name and error category for both.

Finally, force the storage adapter to fail on a valid row in a controlled test. Look for a failed operation and an honest summary. The application may support transactions or documented partial writes. Pin the expected behavior that actually belongs to your system. Do not promise rollback in a message if earlier records remain committed.

## Diagnose why a rule had no effect

When a fresh patch still converts blanks to zero, inspect the loaded instructions with Claude Code’s /memory view. Check the directory you launched from and look for another rule that asks every import to succeed. Resolve the conflict at its source. Duplicating the new line in several places makes the next change harder to reason about.

If the instruction was visible, inspect the fixture. A test that calls only the helper can miss an earlier normalization step in the command. Move the assertion outward until it observes the value crossing the real boundary. If the test now fails before the repair and passes afterward, keep it as the permanent guard.

Revisit the instructions after a few reviews. Delete advice that merely paraphrases a formatter. Keep explanations of domain choices that cannot be inferred from syntax. Put executable guarantees in the test suite so they also protect changes made without an assistant.

## Verification checklist

- Compare the documented rejection policy with what the command actually writes to a clean test store.
- Check that the diagnostic identifies the field and source row without printing the whole record.
- Inspect the failure path for a write error and verify that its message cannot be confused with invalid input.
- Read the final diff for a second parser or an extra abstraction that duplicates an existing conversion function.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=claude-md-anti-slop-rules)

## Frequently asked questions

### Should I ban new helper functions?

A blanket ban can leave a genuinely complex parser tangled. Ask what distinct responsibility the helper owns and whether another caller or boundary benefits. A name that merely conceals a fallback deserves closer review.

### How can I tell whether the new instruction helped?

Give two fresh sessions the same small repair task against equivalent starting states. Compare how they handle zero, missing input and write failures. Treat the comparison as evidence about this task, then repeat it on a different importer before generalizing.

### What if bad rows must abort the entire file?

Change the rule and fixture together. Require an unsuccessful operation, check that no item was persisted, and verify an actionable diagnostic. The example’s partial-success policy is a business decision that should never migrate silently into a different importer.

## Technical references

- [Claude Code project memory](https://code.claude.com/docs/en/memory)

- [pytest exit codes](https://docs.pytest.org/en/stable/reference/exit-codes.html)

## Related guides

- [Prevent AI-generated tests from passing when the implementation is broken](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-test-mock-cheating.md)
- [Build a Git pre-commit size gate for AI-generated diffs](https://soldierking04d.github.io/dev-creator-tools/guides/git-pre-commit-ai-diff-size-gate.md)
- [Cursor rules for smaller, easier-to-review diffs](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-rules-minimal-diff-discipline.md)
