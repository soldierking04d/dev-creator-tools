# Expire idempotency keys in PostgreSQL without reopening old payments

> Purge cached responses in locked batches, preserve durable operation identities and test a retry that arrives after the response retention window.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=idempotency-key-expiration-cleanup-sql#ledger-reconciler)

## The duplicate charge that appeared after housekeeping

An API caches each payment response for a day. A phone goes offline after submitting an order and retries two days later with the original key. The cleanup job has deleted the cache row, so the handler treats the request as new. The original payment still exists at the processor. The expensive mistake was giving a temporary response cache sole responsibility for a permanent business decision.

Decide which promise expires. A server may stop returning the exact original HTTP body after a documented interval. That does not imply that an already settled order should be charged again. Keep a durable operation identity such as the tenant, order and payment attempt number. Bind the request key to that operation and to a digest of normalized parameters.

Define the replay behavior before writing the deletion query. A known operation with identical parameters can return the current resource or an explicit response explaining that the original body expired. Reusing the key with a different amount should fail. An operation with an unknown provider outcome needs reconciliation even if its last update is several days old.

## Separate operation records from disposable responses

The SQL creates a permanent logical identity and a short lived response table in an empty scratch database. The sample digest values are labels for test inputs. In an application compute a deterministic digest over the validated request fields including currency, amount and destination. Exclude transport details that change between legitimate retries.

The candidate query chooses only completed or definitively declined operations whose cached bodies have expired. It orders by expiry and identity, limits each transaction and locks the selected cache rows. Other cleanup workers can skip those rows and process a different batch. The example assumes completed and declined are terminal states that cannot become pending again.

The final join simulates a late retry. The operation still exists and its body is absent. The pending record retains its body even though its expiry is in the past. Production systems may need a separate privacy policy for pending payloads. Keep the minimum normalized facts needed to resolve an ambiguous payment and avoid storing sensitive card data in any cache.

```sql
CREATE TABLE payment_operation (
  tenant integer, request_key text, order_id text NOT NULL,
  attempt integer NOT NULL, digest text NOT NULL,
  state text NOT NULL CHECK (state IN ('pending','completed','declined')),
  PRIMARY KEY (tenant, request_key), UNIQUE (tenant, order_id, attempt)
);
CREATE TABLE response_cache (
  tenant integer, request_key text, expires_at timestamptz NOT NULL,
  body jsonb NOT NULL, PRIMARY KEY (tenant, request_key),
  FOREIGN KEY (tenant, request_key) REFERENCES payment_operation
);
CREATE INDEX cache_expiry ON response_cache(expires_at, tenant, request_key);
INSERT INTO payment_operation VALUES
 (1,'a','sale1',1,'inputA','completed'), (1,'b','sale2',1,'inputB','pending');
INSERT INTO response_cache
SELECT tenant, request_key, now() - interval '1 hour', '{}'::jsonb
FROM payment_operation;

WITH batch AS (
  SELECT c.tenant, c.request_key
  FROM response_cache c JOIN payment_operation p USING (tenant, request_key)
  WHERE c.expires_at <= statement_timestamp()
    AND p.state IN ('completed','declined')
  ORDER BY c.expires_at, c.tenant, c.request_key
  LIMIT 100 FOR UPDATE OF c SKIP LOCKED
)
DELETE FROM response_cache c USING batch b
WHERE (c.tenant,c.request_key) = (b.tenant,b.request_key)
RETURNING c.request_key;

SELECT p.request_key, p.state, p.digest, c.body IS NULL AS expired
FROM payment_operation p LEFT JOIN response_cache c USING (tenant, request_key)
ORDER BY p.request_key;
```

## Exercise the cleanup and replay races

Run the fixture once and inspect the deleted key. Repeat only the cleanup statement. It should return no additional rows. Insert several hundred eligible cache entries and run two workers in explicit transactions. Pause the first before commit and verify that the second chooses different keys. Roll back the first worker and confirm its rows become eligible again.

A concurrent reader may observe the response immediately before deletion or see only the durable record immediately afterward. Both paths must resolve to the same operation. Create that identity with a unique constraint before dispatching work and reject conflicting parameters. Do not hold a database transaction open while waiting for the payment provider.

A second key for the same order and attempt should also hit the durable uniqueness rule. When a customer intentionally starts a new attempt after a confirmed decline, allocate a new attempt number through a controlled state transition. A client timeout alone is insufficient evidence that the first attempt failed.

## Choose retention from actual retry behavior

Measure delayed mobile requests, queue redeliveries and manual support replays separately. Compare their ages with the provider’s documented idempotency window. For example, Stripe API v1 keys may be removed after at least twenty four hours. An internal retry policy that outlives that protection needs its own business identity and a resolution path for uncertain results.

Monitor deleted rows, the age of the oldest eligible response and the number of unresolved operations. A batch returning zero can mean that another worker holds the locks. With a large backlog, inspect the execution plan on representative data and watch dead tuples, vacuum progress and WAL volume. Tune the batch size and pause between transactions before raising concurrency.

## Verification checklist

- Verify that only the completed fixture loses its cached body and both durable operations remain queryable.
- Replay the original key with the same fields and then with a changed amount after expiration.
- Test an alternate key for the same business attempt and confirm that it cannot dispatch another payment.
- Exercise concurrent cleanup, rollback and a delayed provider response before enabling a scheduled purge.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=idempotency-key-expiration-cleanup-sql)

## Frequently asked questions

### Can I use a partial unique index with now()?

Index predicates must be immutable. A moving clock changes which rows qualify without a corresponding write. Use an ordinary expiry index for cleanup and an explicit lifecycle or durable business key for uniqueness.

### Should a pending operation ever expire?

A worker lease can expire and allow another worker to investigate. That does not prove the remote payment failed. Look up the provider object or reconcile against settlement evidence before authorizing a new attempt.

### Does deleting rows immediately shrink the database?

Ordinary deletes leave dead tuples until vacuum can reclaim space for reuse. Disk files may remain the same size. Measure table growth and vacuum behavior over several cleanup cycles before deciding whether partitioning is warranted.

## Technical references

- [PostgreSQL row locking and SKIP LOCKED](https://www.postgresql.org/docs/current/sql-select.html)

- [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests)

## Related guides

- [Stripe webhook idempotency in PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-webhook-idempotency-postgresql.md)
- [Prevent AI credit wallet race conditions with SQL](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-credit-wallet-race-conditions-sql.md)
- [Reconcile a Stripe subscription upgrade with signed proration lines](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-subscription-upgrade-proration-ledger.md)
- [Detect zombie subscriptions after missed or reordered webhooks](https://soldierking04d.github.io/dev-creator-tools/guides/detect-zombie-subscriptions-webhook-drift.md)
