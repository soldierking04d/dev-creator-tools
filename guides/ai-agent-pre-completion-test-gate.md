# A pre-completion test gate for coding agents

> Require a named regression to run, catch skipped tests and distinguish a failed verification environment from a passing patch.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-agent-pre-completion-test-gate#agent-auditor)

## A successful command can prove too little

A command-line exporter produces an empty file whenever a date filter matches no records. A downstream spreadsheet expects a header even when there are no data rows. The patch moves header generation above the record loop. The assistant runs the unit suite and reports success. On a clean machine, the exported file is still empty.

Inspect the tests before changing the implementation again. In this example the unit suite exercises a serializer directly. The command has an earlier shortcut that creates an empty file and returns before constructing that serializer. A second problem hides the missing coverage. The command tests are skipped whenever an optional fixture is unavailable. A green process exit did not establish that the relevant behavior ran.

Define completion as a claim with an observable witness. The installed command must create a file containing exactly the expected column names, in order, when the filter matches nothing. The process must also exit successfully. Those requirements specify what a focused regression should observe, independent of how the exporter is organized internally.

## Require evidence from one named test

Write a test called test_empty_export_keeps_header in tests/test_cli.py. Give it an isolated output directory and a tiny input whose records all fall outside the filter. Run the public command using the same entry point a user invokes. Parse the output with a CSV reader and compare the resulting rows with a single expected header row. This catches both an empty file and an accidental blank data row.

The wrapper below runs that one unparameterized pytest test and requests a fresh JUnit XML report. It checks the process status, the selected case and the outcome reported for that case. Use the script from the repository root with the project’s Python environment. Adapt the node identifier to the actual regression before adopting it.

A temporary report directory prevents a previous success from satisfying the next run. Explicit checks remain active even when Python assertions are optimized away in the wrapper. The short timeout is a sample for a local command. Choose a value based on observed duration in the environment where the check will run.

```python
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
import subprocess
import sys

target = "tests/test_cli.py::test_empty_export_keeps_header"
with TemporaryDirectory() as tmp:
    report = Path(tmp) / "result.xml"
    try:
        run = subprocess.run(
            [sys.executable, "-m", "pytest", "-q", target,
             "--junitxml", str(report)], timeout=90
        )
    except subprocess.TimeoutExpired:
        sys.exit("BLOCKED: regression timed out")
    if run.returncode != 0:
        sys.exit(f"BLOCKED: pytest returned {run.returncode}")
    if not report.is_file():
        sys.exit("BLOCKED: missing test report")
    cases = ElementTree.parse(report).findall(".//testcase")
    if len(cases) != 1 or cases[0].get("name") != target.split("::")[-1]:
        sys.exit("BLOCKED: unexpected selection")
    if any(cases[0].find(tag) is not None for tag in ("skipped", "error", "failure")):
        sys.exit("BLOCKED: regression did not pass")
print("PASS: empty export regression")
```

## Prove that the gate can fail

Run the new regression against the old command in a disposable checkout. It should fail on the missing header. If it fails because the executable cannot be located, repair the test environment and repeat. A setup error demonstrates that the gate blocks work, but it provides no evidence that the test detects this specific defect.

Now run the repaired command. Inspect the output once yourself to verify the expected columns and delimiter. Then mark the test skipped temporarily in a disposable copy. The wrapper should reject the skip even if pytest exits successfully. Try a misspelled node identifier as well. A collection failure must block the completion claim.

Finally, add an ordinary export with one matching record to the broader test suite. Moving a header write into the command can accidentally leave another header write inside the serializer. A file containing only a header would pass the focused check even though every populated export now contains two. This neighboring case tests a distinct risk introduced by the repair.

## Connect the result to the right revision

Run the focused gate after the last relevant edit. If the agent changes the command or the fixture afterward, the previous evidence is stale. In continuous integration, attach the report to the tested revision and identify the environment that built the executable. A report for a different package installation can look perfectly convincing while exercising yesterday’s code.

Keep separate outcomes for a product failure and an unavailable environment. Both block a passing claim. They require different follow-up work. An assertion showing the wrong column order belongs with the implementation. A missing optional dependency belongs with environment setup. Report the observed reason and identify which checks remain outstanding.

Use the focused result alongside other required checks. A single passing example says little about supported operating systems, encoding behavior or very large files. Select broader checks from the affected surface and avoid expanding the final claim beyond the evidence available for that revision.

## Verification checklist

- Observe the original defect through the public command before treating the regression as a reliable signal.
- Force a skipped test and an invalid selection, then confirm that neither can produce a passing gate.
- Verify that a populated export still contains exactly one header and the expected data records.
- Associate the final result with the tested revision, interpreter and executable source.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-agent-pre-completion-test-gate)

## Frequently asked questions

### What if the test is parameterized?

The sample deliberately expects one exact case name. For a parameterized test, define the expected case identifiers and compare them with every reported result. Reject missing, skipped or unexpected cases according to the project’s policy.

### Should a flaky test be retried automatically?

Keep the first failure visible. A controlled retry can help diagnose an unstable dependency, but replacing the original outcome with the last green run hides uncertainty. Investigate the cause before using that check as a reliable gate.

### Can the agent mark the task complete when CI is unavailable?

It can accurately report that the patch is ready for verification and list local checks that passed. Leave any required remote result pending. This distinction lets the next person resume without guessing which environments were exercised.

## Technical references

- [pytest exit status reference](https://docs.pytest.org/en/stable/reference/exit-codes.html)

- [pytest XML reporting](https://docs.pytest.org/en/stable/how-to/output.html)

- [Python subprocess execution](https://docs.python.org/3/library/subprocess.html)

## Related guides

- [Codex CLI noninteractive CI recipes for dependable JSON reviews](https://soldierking04d.github.io/dev-creator-tools/guides/codex-cli-noninteractive-ci-recipes.md)
- [Prevent AI-generated tests from passing when the implementation is broken](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-test-mock-cheating.md)
- [Build a Git pre-commit size gate for AI-generated diffs](https://soldierking04d.github.io/dev-creator-tools/guides/git-pre-commit-ai-diff-size-gate.md)
- [Build a token budget for noisy MCP tools](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-server-token-cost-circuit-breaker.md)
- [A production refactor checklist for a vibe-coded app](https://soldierking04d.github.io/dev-creator-tools/guides/vibe-coding-production-refactor-checklist.md)
