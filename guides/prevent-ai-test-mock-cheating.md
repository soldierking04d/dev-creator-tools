# Prevent AI-generated tests from passing when the implementation is broken

> Use a deliberate mutation, a real SQLite constraint and an observable balance to find tests that only verify their own mocks.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=prevent-ai-test-mock-cheating#agent-auditor)

## A duplicate refund survives a green suite

A generated refund handler calls a repository twice when a gateway retries a notification. The new test configures a mock repository to return success once and duplicate once. It asserts those two values and verifies the repository received two calls. Everything passes even if the real persistence layer applies the refund twice. The test supplied the very behavior the team wanted to prove.

Start with a statement that an operator could verify after the process exits. For one refund identifier and one amount, replaying the delivery should leave a single receipt and a single increase in the customer balance. A different identifier for the same amount must still succeed. That second clause catches a tempting implementation that deduplicates by value or refuses all future refunds.

Identify where the guarantee lives. If a unique constraint and a transaction enforce the rule, replacing the repository removes both mechanisms. A test double is still useful at the network edge where a real call would incur cost or require credentials. Feed a captured, sanitized payload through the actual parsing path in the application suite.

## Exercise the write boundary with a disposable database

Save this example as `test_refund.py` and run `python3 -m unittest -v test_refund`. It uses only the standard library. The connection context commits a successful transaction and rolls back on error. The final query checks two independent observations, the balance and the identities of accepted refunds.

The intentionally small model has a single account and assumes a validated positive integer amount. A real system needs tenant scope, currency checks and a decision for a repeated identifier with different parameters. If the application uses PostgreSQL, run the same contract against its migrations and transaction settings. SQLite provides a quick executable demonstration of the assertion, with different concurrency behavior.

```python
import sqlite3
import unittest
from contextlib import closing

def refund(db, ref, amount):
    with db:
        inserted = db.execute(
            "INSERT INTO receipt VALUES (?, ?) ON CONFLICT(ref) DO NOTHING",
            (ref, amount)
        ).rowcount
        if inserted:
            db.execute("UPDATE wallet SET balance = balance + ? WHERE id = 1",
                       (amount,))

class RefundContract(unittest.TestCase):
    def test_replay_preserves_balance(self):
        with closing(sqlite3.connect(":memory:")) as db:
            db.executescript("""
                CREATE TABLE receipt(ref TEXT PRIMARY KEY, amount INTEGER NOT NULL);
                CREATE TABLE wallet(id INTEGER PRIMARY KEY, balance INTEGER NOT NULL);
                INSERT INTO wallet VALUES (1, 0);
            """)
            for ref in ("A", "A", "B"):
                refund(db, ref, 250)
            self.assertEqual(db.execute("SELECT balance FROM wallet").fetchone(), (500,))
            self.assertEqual(db.execute(
                "SELECT ref, amount FROM receipt ORDER BY ref"
            ).fetchall(), [("A", 250), ("B", 250)])
```

## Make the failure visible on purpose

In a disposable copy, replace `if inserted:` with `if True:`. Leave the uniqueness constraint in place. The receipt count remains correct because the duplicate insert still does nothing. The balance rises to 750 instead of 500 because the update executes for every delivery. A test that checks only receipt count misses a real monetary error.

Next restore the guard and replace the second distinct identifier in the implementation with a constant by binding a fixed ID for every insert. The first credit succeeds, every later one conflicts and the ending balance is 250. These opposite mutations distinguish excessive crediting from an implementation that simply stops processing.

Run the normal suite after restoring the production file. Verify the failure message in each mutated run mentions a business assertion. A syntax error, a missing import or a disconnected test database can produce a red CI job without proving that any assertion detected the bug.

## Protect the test that is supposed to catch the regression

When reviewing the generated patch, inspect the diff for changed fixtures, decorators that skip tests, widened exception handling and new mock targets. A broad patch on the module being tested can replace the entry point itself. Compare the collected test names with the previous build and retain the output from the targeted case.

For a critical invariant, maintain a small independent contract suite in a protected job. Execute it against the installed candidate package so a local test helper cannot silently replace the implementation. Keep test setup deterministic and provision a separate database per run. A test that depends on another test seeding the balance is likely to fail only under parallel execution.

Ask for the smallest mutation that the new test kills in the review description. It gives the reviewer a reproducible question and avoids guessing the author’s intent from the number of mock objects.

## Verification checklist

- Run the unmodified example and record the exact name of the passing contract test.
- Remove the update guard and confirm that the balance assertion fails even though the unique receipt constraint holds.
- Force all deliveries to share one identifier and verify that the distinct refund is lost.
- Restore both changes and rerun the contract against the actual database adapter used in deployment.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=prevent-ai-test-mock-cheating)

## Frequently asked questions

### Should a review reject every use of mock?

No. A fake transport can supply a timeout or a duplicate payload on demand. Keep the code responsible for the guarantee in the execution path and verify the observable state after it runs. Mocking that state usually weakens the test.

### What if both calls happen concurrently?

A sequential replay covers one failure mode. Add a separate integration test with two independent database connections synchronized just before the insert. Wait for both commits and read the balance from a third connection to avoid observing uncommitted local state.

### Can coverage prove the assertion is useful?

Coverage can tell you that execution reached a line. The unconditional update mutation reaches the same line as the guarded version. Observing a specific incorrect balance after the change is much stronger evidence about the assertion’s sensitivity.

## Technical references

- [Python SQLite transaction handling](https://docs.python.org/3/library/sqlite3.html)

- [Python unittest assertions](https://docs.python.org/3/library/unittest.html)

## Related guides

- [CLAUDE.md rules that catch plausible but wrong code](https://soldierking04d.github.io/dev-creator-tools/guides/claude-md-anti-slop-rules.md)
- [A pre-completion test gate for coding agents](https://soldierking04d.github.io/dev-creator-tools/guides/ai-agent-pre-completion-test-gate.md)
- [Fix Cursor indexing gaps in a large monorepo without hiding source](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-large-monorepo-indexing-fix.md)
- [Compress MCP tool schemas without changing which calls are valid](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-tool-schema-token-compression.md)
