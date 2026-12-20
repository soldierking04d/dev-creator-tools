# PostgreSQL advisory locks vs SELECT FOR UPDATE when a row is missing

> Reproduce a first-invoice race in two sessions, choose a stable lock target and preserve uniqueness even when another writer skips the locking convention.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=postgresql-advisory-locks-vs-select-for-update#ledger-reconciler)

## Two workers both lock an empty result

A billing job opens a transaction and selects the current invoice for an account with `FOR UPDATE`. It finds nothing, calculates the charges and inserts a draft. A second worker runs the same query during the calculation. It also finds nothing. Both workers believe they own the right to create the first invoice for that month.

The query locked every matching row. There were zero such rows. Under the usual Read Committed isolation level, a row lock on an empty result does not reserve a future key. A unique constraint on the business identity is the last line of defense. Coordination is useful when duplicate preparation is expensive or when several related writes must observe the same decision.

Write the identity down before choosing a lock. Here one invoice belongs to an account and the first calendar day of a billing month. This simplified example assumes a single currency and billing contract per account. A service with separate contracts or currencies must include those dimensions wherever the business identity is enforced.

## Run the same transaction in two connections

Use an empty scratch database and two independent sessions. Run the setup once in session A and commit it before starting either experiment. The first transaction demonstrates a lock on an existing parent account. Pause before the insert, then run the transaction in session B. A short lock timeout makes contention visible without leaving a second terminal hanging indefinitely.

The alternative transaction coordinates on an application chosen pair of integers. Both sessions must use the same convention for the same work. The first integer reserves a namespace for this operation and the second identifies the account. This deliberately serializes all months for one account. It does not lock an account row or prevent a writer that ignores the convention.

```sql
-- Setup once, in autocommit mode.
CREATE TABLE demo_account (id integer PRIMARY KEY);
CREATE TABLE demo_invoice (
  account_id integer REFERENCES demo_account,
  month_start date NOT NULL CHECK (extract(day FROM month_start) = 1),
  PRIMARY KEY (account_id, month_start)
);
INSERT INTO demo_account VALUES (42);

-- Experiment A. Run in each session, pausing the first after SELECT.
BEGIN;
SET LOCAL lock_timeout = '2s';
SELECT id FROM demo_account WHERE id = 42 FOR UPDATE;
INSERT INTO demo_invoice VALUES (42, DATE '2026-03-01')
ON CONFLICT DO NOTHING RETURNING *;
COMMIT;

-- Experiment B. Both workers use this version for April.
BEGIN;
SET LOCAL lock_timeout = '2s';
SELECT pg_advisory_xact_lock(701, 42);
INSERT INTO demo_invoice VALUES (42, DATE '2026-04-01')
ON CONFLICT DO NOTHING RETURNING *;
COMMIT;

SELECT * FROM demo_invoice ORDER BY month_start;
```

## Choose the smallest resource that really exists

Prefer the parent row when every invoice belongs to a durable account and the transaction must read its billing settings consistently. Check the returned row count before proceeding. A deleted account produces the same empty result problem as a missing invoice. The foreign key in the example also prevents a draft from referencing an absent parent.

An advisory lock is useful for work with no natural existing row or for a coordination rule spanning multiple tables. Use a documented key mapping that fits PostgreSQL’s supported integer signatures. A lossy hash can serialize unrelated accounts. An inconsistent mapping can let two workers enter the same critical section. Treat key changes as a migration that must cover mixed application versions.

At Read Committed, perform the dependent read in a separate statement after acquiring the lock so it can see a previous holder’s commit. A statement that both waits and reads may use a snapshot taken before the wait. Under stronger isolation levels, plan for serialization failures and retry the whole transaction with a bounded policy.

## Interpret a timeout and a conflict differently

If session B exceeds its lock timeout, roll back the failed transaction before retrying. If A commits and B subsequently acquires the lock, the second insert should return no row for the existing month. The application must interpret that result as already present and load the existing identifier. Never send a second invoice just because the SQL statement completed successfully.

Repeat the exercise without either explicit lock while keeping the unique key. A competing insert can still wait for the first writer to finish. After commit, the constraint prevents duplicate rows. For a single cheap insert this may be the simplest adequate design.

When one job touches multiple accounts, acquire locks in consistent account order. Keep external calls outside the transaction and record durable work for a later dispatcher. A transaction scoped advisory lock releases at transaction end, which makes it easier to reason about with pooled connections than a session lock that survives a commit.

## Verification checklist

- Reproduce the empty child lookup in two sessions before adding a stable lock target.
- Verify that a competing worker waits or times out and can retry after rolling back.
- Check that a repeated insert returns zero rows and that each account and month has only one draft.
- Test a writer that skips the coordination step and confirm the business key still prevents duplicates.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=postgresql-advisory-locks-vs-select-for-update)

## Frequently asked questions

### Can I use SKIP LOCKED to create missing invoices?

Skipping locked rows is useful when workers can choose another queued job. It cannot distinguish an absent invoice from a busy invoice in a lookup that returns nothing. Preserve uniqueness and use a separate queue if distributing work.

### Does a transaction lock work in autocommit mode?

The acquisition statement finishes its own transaction immediately, releasing the lock before subsequent statements run. Use an explicit transaction and ensure the connection pool keeps all statements on the same backend until commit or rollback.

### How can I see who is waiting?

Inspect `pg_stat_activity` and `pg_blocking_pids(pid)` from a third connection with appropriate visibility. Compare transaction start times and wait events. A long idle transaction holding the desired row often explains a timeout better than an expensive query plan.

## Technical references

- [PostgreSQL explicit locking](https://www.postgresql.org/docs/current/explicit-locking.html)

- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

## Related guides

- [A double-entry ledger schema for PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/double-entry-ledger-schema-postgresql.md)
- [Prevent AI credit wallet race conditions with SQL](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-credit-wallet-race-conditions-sql.md)
- [Record refunds, chargebacks and reversals in an immutable ledger](https://soldierking04d.github.io/dev-creator-tools/guides/chargeback-refund-reversal-immutable-ledger.md)
- [Reconcile a Stripe subscription upgrade with signed proration lines](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-subscription-upgrade-proration-ledger.md)
