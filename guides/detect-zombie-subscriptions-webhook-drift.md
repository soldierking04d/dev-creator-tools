# Detect zombie subscriptions after missed or reordered webhooks

> Compare a complete Stripe snapshot with local entitlements, isolate paid users without access and avoid revoking customers on a partial sync.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=detect-zombie-subscriptions-webhook-drift#ledger-reconciler)

## One customer keeps access and another loses it

Support receives two tickets on the same morning. A former customer can still export reports after cancellation. A paying customer receives an upgrade prompt on every page. Replaying the latest webhook for each account might repair those records while leaving the rest of the affected cohort invisible. A useful audit compares the actual access decision with an independent source of billing state.

Define the unit of comparison carefully. A subscription ID belongs to a provider account and a mode. A customer can own several subscriptions and a workspace can receive access through a contract outside the provider. Compare individual subscription grants first. Recompute the combined workspace entitlement only after inspecting every eligible grant.

This walkthrough assumes a narrow plan where active and trialing subscriptions grant access and canceled or unpaid subscriptions do not. Past due, paused, incomplete and other states require a separate policy review. A subscription scheduled to cancel at period end can remain active until the effective cutoff. A cancellation request alone should never be treated as proof that the cutoff has passed.

## Build a snapshot with a completeness record

Fetch the intended account and mode using the provider’s pagination mechanism. Stripe’s subscription list excludes canceled subscriptions by default. Request the status coverage you need, such as `status=all`, and keep the run incomplete until every page succeeds. Record the run start, finish, cursor history and a row count. Mark a failed page or an interrupted export as incomplete.

The fixture below represents one completed run with a fixed start time. It compares a local table of individual grants to a staged provider snapshot. The join includes the provider account and mode even in this small example. In a real database include a run identifier in staging so overlapping collectors cannot mix different snapshots.

The cases deliberately separate an absent row from a confirmed status conflict. A subscription present only at the provider may indicate a failed provisioning job. A grant present only locally can be a stale mapping, an omitted page or a migrated account. Neither observation alone establishes what the workspace should be allowed to do.

```sql
WITH run(complete, started) AS (
  VALUES (true, TIMESTAMPTZ '2026-07-01 12:00:00+00')
), grants(acct, live, sub, enabled, changed) AS (
  SELECT 'shop', false, id, flag,
         TIMESTAMPTZ '2026-07-01 12:00:00+00' + delta * interval '1 minute'
  FROM (VALUES ('a',true,-5),('b',false,-5),('c',true,-5),
               ('d',true,1),('e',true,-5)) v(id,flag,delta)
), remote(acct, live, sub, status) AS (
  SELECT 'shop', false, id, state
  FROM (VALUES ('a','canceled'),('b','active'),('d','canceled'),
               ('e','trialing'),('f','active')) v(id,state)
), audit AS (
  SELECT acct, live, sub, g.enabled, r.status,
    CASE
      WHEN g.changed >= started THEN 'recheck recent change'
      WHEN r.sub IS NULL AND NOT complete THEN 'incomplete scan'
      WHEN r.sub IS NULL THEN 'absent from snapshot'
      WHEN g.sub IS NULL THEN 'missing local mapping'
      WHEN r.status IN ('canceled','unpaid') AND g.enabled THEN 'stale grant'
      WHEN r.status IN ('active','trialing') AND NOT g.enabled THEN 'missing grant'
      WHEN r.status NOT IN ('canceled','unpaid','active','trialing') THEN 'policy review'
    END AS reason
  FROM grants g FULL JOIN remote r USING (acct,live,sub)
  CROSS JOIN run
)
SELECT * FROM audit WHERE reason IS NOT NULL ORDER BY sub;
```

## Read the exception list before making changes

The example should produce a stale grant, a missing grant, a local record absent from the scan, a provider record without a local mapping and one recent change. The matching trial should disappear from the result. Flip the completeness flag to false and verify that the missing remote record becomes an incomplete scan warning.

The recent change is particularly important. A provider scan can span several minutes and its pages do not necessarily describe one instant. A webhook processed locally after the scan started may be newer than the corresponding staged row. Recheck those objects directly and compare their current state before deciding whether a repair is still needed.

For each confirmed mismatch, retrieve the current provider record, read the local version and compute the expected grant using the same versioned policy as the application. Submit a repair that succeeds only if the local version still matches. A concurrent webhook should invalidate the proposed update and trigger another comparison.

## Make a recurring audit useful to support

Log the original grant, observed provider status, effective date, policy version and resulting decision. Keep a separate count for unresolved identities so a broken importer cannot appear to improve drift merely by losing records. Track the time from a confirmed discrepancy to a verified repair and distinguish lost access from excess access.

Start in report only mode and compare a sample of cases against support history. Verify a repaired subscription through the actual authorization path, including session caches and feature flags. A corrected database row may take time to reach a cached workspace decision. If many mismatches share one event type or deployment window, inspect delivery failures and consumer acknowledgements before replaying the backlog.

## Verification checklist

- Confirm the provider account, mode, pagination completion and inclusion of canceled subscriptions.
- Test matching grants, both directions of drift, unknown mappings and a local change during collection.
- Simulate an interrupted scan and prohibit automated repairs based on missing rows from that run.
- Recheck current provider state and local version before a repair, then verify access through the application.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=detect-zombie-subscriptions-webhook-drift)

## Frequently asked questions

### Can I revoke everything missing from the export?

A missing row can result from pagination failure, a status filter, an account migration or a mapping error. Retrieve the individual object in the correct account and check alternative grants before considering a revocation.

### How should a grace period appear in the audit?

Persist the effective cutoff and policy version alongside the grant. Compare the audit time with that cutoff in a consistent time zone. A past due subscription still inside an approved grace period is an expected exception.

### What if all webhook deliveries show success?

A successful response can mean that the endpoint accepted an event while a downstream worker later failed. Trace the event through durable storage, processing attempts, grant updates and cache invalidation. Compare the final authorization decision with the provider record.

## Technical references

- [Stripe subscription list filters](https://docs.stripe.com/api/subscriptions/list)

- [Stripe webhook delivery behavior](https://docs.stripe.com/webhooks)

## Related guides

- [Handle out-of-order Stripe webhooks without rolling back access](https://soldierking04d.github.io/dev-creator-tools/guides/handle-out-of-order-stripe-webhooks.md)
- [SQL queries to audit silent SaaS revenue leakage](https://soldierking04d.github.io/dev-creator-tools/guides/audit-silent-revenue-leakage-saas-queries.md)
- [Expire idempotency keys in PostgreSQL without reopening old payments](https://soldierking04d.github.io/dev-creator-tools/guides/idempotency-key-expiration-cleanup-sql.md)
- [Allocate rounding cents in a multi-currency PostgreSQL ledger](https://soldierking04d.github.io/dev-creator-tools/guides/multi-currency-cents-rounding-ledger-sql.md)
