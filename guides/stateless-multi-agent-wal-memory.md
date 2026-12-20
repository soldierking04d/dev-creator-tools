# Stateless agents with a write-ahead work log

> Record intent before a job runs, reject stale claims and recover an interrupted export without blindly repeating its effects.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stateless-multi-agent-wal-memory#agent-auditor)

## A worker disappeared after writing the export

Two agents take turns building a regional atlas. The first renders a large archive and then loses its session. The second sees a note saying that rendering had started. Should it build again, publish the existing file or wait? A transcript can tell you what the first worker intended. It cannot establish whether the archive was finished or whether anyone already received it.

Design the handoff around that uncertainty. Give the job a stable identity, record the intended edition before expensive work begins, and store evidence after each externally observable step. A new worker should be able to answer three questions without the original conversation. Which edition was requested? Which worker still has authority to finish it? What durable evidence exists for the last completed action?

Two different logs are involved in this example. SQLite’s write-ahead log supports database transactions. The application’s events table records the meaning of a job transition. Enabling the database feature alone cannot tell a future assistant that an atlas was supposed to contain seven regional maps.

## Claim a version before starting work

Use the example with a local SQLite database that supports RETURNING. Setup creates a current-state row and a history table. The claim succeeds only when the observed version and state are still current. If two processes both saw version zero, the first successful transaction moves the job forward. The next update matches nothing. That worker should read the new state before deciding what to do.

Consume the returned rows before committing. Treat a database exception as a failed attempt, roll back the transaction and do no external work. The changes() check relies on the immediately preceding update on the same connection. Do not insert another write between those statements. In application code you can instead inspect the returned row and insert its event explicitly inside the transaction.

Keep the transaction short. Commit the intent before starting the renderer. Holding the write lock while producing a large archive would delay every other writer, even one handling a completely different edition.

```sql
-- SQLite. Run the setup once on a local database.
PRAGMA journal_mode = WAL;
CREATE TABLE jobs (
  job TEXT PRIMARY KEY NOT NULL,
  version INTEGER NOT NULL,
  state TEXT NOT NULL
);
CREATE TABLE events (
  job TEXT NOT NULL,
  version INTEGER NOT NULL,
  kind TEXT NOT NULL,
  detail TEXT NOT NULL,
  PRIMARY KEY (job, version)
);
INSERT INTO jobs VALUES ('atlas', 0, 'ready');

-- Claim. A second run should return no row from UPDATE.
BEGIN IMMEDIATE;
UPDATE jobs SET version = version + 1, state = 'running'
 WHERE job = 'atlas' AND version = 0 AND state = 'ready'
 RETURNING job, version;
INSERT INTO events
 SELECT job, version, 'intent', 'build atlas edition 7'
 FROM jobs WHERE job = 'atlas' AND changes() = 1;
COMMIT;
-- Start work only after one returned claim AND successful commit.
```

## Recover from each possible interruption

First simulate a crash after the claim but before rendering. There is an intent event and no candidate archive. A recovery coordinator checks whether the original worker is still alive. If the worker is gone, the coordinator can authorize a replacement by advancing the version and recording the takeover. The sample deliberately leaves that policy to the application.

Next, interrupt the worker during rendering. Write candidates under a name containing the job and attempt version. A replacement can then distinguish a partial file from an accepted release. Open the candidate with the real archive reader, verify the expected map list and compare its source edition with the job. File size alone cannot prove that every region was included.

The difficult case comes after delivery but before recording the receipt. Look up the release by a stable delivery identifier at the destination. If the destination confirms the same edition, record the receipt and skip redelivery. If it cannot answer, mark delivery uncertain and route it for reconciliation. Repeating an irreversible effect on the strength of an expired timer can produce duplicates.

## Fence off a worker that comes back late

A delayed first worker can resume after the replacement has already finished. Require every completion update to match the version granted at claim time and the expected running state. Insert the matching completion event in the same transaction. An update affecting zero rows means the result is stale. Keep the candidate separate for inspection and leave the accepted edition alone.

That database guard protects database state. An old process with direct permission to overwrite the public archive can still cause damage. Give renderers permission to create versioned candidates only. Let a single publisher verify the accepted version and use a destination that supports conditional publication or deduplication.

If the local database reports contention, inspect transaction duration and retry busy claims with a bounded delay. For workers on separate hosts, move coordination behind an appropriate service. SQLite’s WAL mode depends on shared memory and is unsuitable for coordinating machines through an ordinary network file share.

## Verification checklist

- Open two connections and confirm that exactly one can claim the same ready version.
- Interrupt rendering and verify that an incomplete candidate never appears as an accepted edition.
- Resume an obsolete worker and make sure its completion update affects zero rows.
- Remove the simulated delivery receipt and check that recovery reconciles before sending anything again.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stateless-multi-agent-wal-memory)

## Frequently asked questions

### Can I use a Markdown handoff instead?

For one writer and low-impact tasks, a short file with evidence links may be sufficient. Concurrent claims need a reliable arbitration mechanism. Two writers replacing the same summary can silently lose each other’s decisions.

### Does a lease guarantee that only one worker runs?

No. Slow workers may continue after a lease expires. Treat the lease as a signal for recovery and use a version check wherever a stale action could change accepted state.

### How much history should the next agent load?

Begin with the current job row, the latest accepted evidence and any unresolved intent. Read earlier events only to investigate a mismatch. Keeping history durable does not require copying the entire history into each new session.

## Technical references

- [SQLite transactions](https://www.sqlite.org/lang_transaction.html)

- [SQLite write-ahead logging](https://www.sqlite.org/wal.html)

- [SQLite RETURNING](https://www.sqlite.org/lang_returning.html)

## Related guides

- [Claude Code subagent context isolation when two reviewers disagree](https://soldierking04d.github.io/dev-creator-tools/guides/claude-code-subagent-context-isolation.md)
- [Cursor rules for smaller, easier-to-review diffs](https://soldierking04d.github.io/dev-creator-tools/guides/cursor-rules-minimal-diff-discipline.md)
- [Share AGENTS.md between Codex and Claude Code](https://soldierking04d.github.io/dev-creator-tools/guides/agents-md-codex-claude-shared-config.md)
