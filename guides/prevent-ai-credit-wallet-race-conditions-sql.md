# Prevent AI credit wallet race conditions with SQL

> Reserve credits before starting model work, handle concurrent requests and recover abandoned holds without spending the same credits twice.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=prevent-ai-credit-wallet-race-conditions-sql#ledger-reconciler)

## Reproduce the overspend with two browser tabs

An illustration service offers a team 100 rendering credits. Two designers submit different jobs costing up to 70 credits each. Both API workers read 100 available, approve their jobs and send work to the renderer. A minute later the service has promised 140 credits and only collected enough for 100.

Look at the balance after both handlers finish. A value of 30 suggests that each handler wrote its independently calculated answer over the previous one. A value of negative 40 suggests that both deductions were applied after a separate availability check. These symptoms have different arithmetic but the same cause. The decision to admit a job happened outside the operation that secured its budget.

Reproduce the issue with a barrier between reading the balance and submitting work. Give the jobs distinct request identifiers so duplicate suppression cannot accidentally hide the race. Record both admission results and the number of renderer submissions. A dashboard showing a plausible balance can conceal a second expensive job already running.

## Turn admission into a conditional debit

Represent available credits as a nonnegative integer. Each accepted job owns a reservation for its maximum authorized cost. A single conditional update deducts that amount only if enough credits remain. At PostgreSQL Read Committed isolation, a conflicting updater waits and checks the condition again against the committed row. After the first reservation leaves 30 available, the second request for 70 affects no rows.

The example also handles retries. It inserts the reservation key first, so two copies of the same request cannot both deduct credits. A failed balance check raises an exception and rolls back the new reservation. A matching retry returns the existing state. Reusing a key with a different amount raises an error because the caller has changed the operation.

Use a stable job identifier owned by the authenticated team. Bind it to a request fingerprint as well when model selection, output dimensions or other options can change without changing the quoted price. Only a newly accepted reservation should produce a dispatch record.

```sql
CREATE TABLE wallet (
  team text PRIMARY KEY,
  available bigint NOT NULL CHECK (available >= 0)
);
CREATE TABLE render_hold (
  team text REFERENCES wallet, job text,
  ceiling bigint NOT NULL CHECK (ceiling > 0),
  state text NOT NULL DEFAULT 'held',
  PRIMARY KEY (team, job)
);
CREATE FUNCTION reserve_render(t text, j text, n bigint)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE prior render_hold%ROWTYPE;
BEGIN
  INSERT INTO render_hold(team, job, ceiling) VALUES (t, j, n)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN
    SELECT * INTO STRICT prior FROM render_hold
      WHERE team = t AND job = j;
    IF prior.ceiling IS DISTINCT FROM n THEN
      RAISE EXCEPTION 'Changed quote for existing job';
    END IF;
    RETURN 'existing: ' || prior.state;
  END IF;
  UPDATE wallet SET available = available - n
    WHERE team = t AND available >= n;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Insufficient credits';
  END IF;
  RETURN 'new reservation';
END;
$$;
INSERT INTO wallet VALUES ('design', 100);
SELECT reserve_render('design', 'landscape', 70);
SELECT reserve_render('design', 'landscape', 70);
SELECT available FROM wallet WHERE team = 'design';
```

## Settle the hold exactly once

Suppose the accepted render actually uses 46 credits. The reservation already removed 70 from availability. In one transaction, change the reservation from held to settled, store the final consumption and return the unused 24 to the wallet. The team now has 54 credits available. Deducting another 46 at completion would charge some usage twice.

Guard the transition with a condition on the current state and return the changed row. Only a successful transition may release the difference. A duplicate completion should find the recorded result and leave the wallet alone. A second completion claiming 51 credits deserves investigation against the provider record. Save enough information to reconstruct the original quote and settlement.

A maximum quote protects the system only when execution respects it. Enforce model output limits, account for additional tools and stop or obtain a new reservation before exceeding the authorized budget. Decide in advance who absorbs any cost the provider can impose beyond the limit. The balance constraint cannot recover money already spent upstream.

## Recover from dispatch and cancellation failures

Write an outbox item in the admission transaction and dispatch it after commit. If the worker crashes before sending anything, another worker can safely find pending work. If it crashes after sending but before recording the provider response, determine whether the provider accepted the job before resubmitting it. A local reservation protects customer credits while a repeated remote submission can still increase infrastructure costs.

Treat an expired hold as a request to investigate. A long render may continue after an HTTP timeout. Releasing all expired holds immediately gives the team a chance to spend credits still backing live work. Query the provider using a durable job reference, record confirmed cancellation or completion, and route ambiguous cases to a bounded review queue.

For high traffic teams, measure lock wait time separately from inference latency. Keep each transaction short, acquire multiple wallet locks in a consistent order and retry complete transactions on serialization failures. Never hold a database lock while generating the image. A slow provider should consume reservation time without monopolizing the wallet row.

## Verification checklist

- Pause a transaction after its first reservation and submit a different job from another connection. Commit the first transaction and verify the second request fails.
- Roll back the first transaction in a separate run. Verify the waiting job succeeds and the abandoned reservation disappears.
- Submit simultaneous cancellation and completion callbacks. Confirm only one transition from held succeeds and reconcile its credit movement to the final wallet.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=prevent-ai-credit-wallet-race-conditions-sql)

## Frequently asked questions

### What should the API return for insufficient credits?

Map the known reservation failure to a clear business response with a refreshed available balance. Keep lock timeouts and connectivity errors distinguishable so clients can retry uncertain operations with their original identifiers.

### Can a Redis lock replace the conditional update?

A lock can reduce contention, but a lease may expire during a pause. Keep the durable balance check wherever the money is committed so a delayed worker cannot bypass the budget.

### Should rejected requests keep their identifiers?

This example rolls them back, which permits a later retry after a top up. Products promising permanent replay of the original rejection need a separate durable request outcome and an explicit retry policy.

## Technical references

- [PostgreSQL Read Committed behavior](https://www.postgresql.org/docs/current/transaction-iso.html)

- [PostgreSQL row locks and deadlocks](https://www.postgresql.org/docs/current/explicit-locking.html)

## Related guides

- [PostgreSQL advisory locks vs SELECT FOR UPDATE when a row is missing](https://soldierking04d.github.io/dev-creator-tools/guides/postgresql-advisory-locks-vs-select-for-update.md)
- [Expire idempotency keys in PostgreSQL without reopening old payments](https://soldierking04d.github.io/dev-creator-tools/guides/idempotency-key-expiration-cleanup-sql.md)
- [Fix concurrent auto top-ups in a prepaid AI API wallet](https://soldierking04d.github.io/dev-creator-tools/guides/ai-api-prepaid-wallet-auto-topup-race-fix.md)
- [A double-entry ledger schema for PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/double-entry-ledger-schema-postgresql.md)
- [Reconcile a Stripe payout CSV with orders using SQL](https://soldierking04d.github.io/dev-creator-tools/guides/reconcile-stripe-payout-csv-with-orders-sql.md)
