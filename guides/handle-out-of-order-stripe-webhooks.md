# Handle out-of-order Stripe webhooks without rolling back access

> Use a per-subscription refresh queue and a generation check to prevent stale API responses from overwriting newer billing state.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=handle-out-of-order-stripe-webhooks#ledger-reconciler)

## How a paid renewal became overdue again

At 09:00 a subscription renewal attempt fails. The customer updates a card and pays at 09:04. The application processes the successful payment first and restores access. Five minutes later an older failure notification arrives. A handler copies the old invoice status into the customer record and sends a collection message to someone who has already paid.

Check the event IDs before assuming duplicate delivery. Both events are legitimate and each may have arrived exactly once. The problem is the meaning assigned to an old snapshot. It tells you what Stripe observed when the event was created. It cannot establish that the same condition still holds when a worker finally runs.

Sorting the messages by creation time introduces another failure. Distinct Stripe snapshot events can share a creation second, and an application cannot know whether an older delivery is still in transit. Event IDs distinguish receipts but do not provide a documented sequence for sorting changes. Preserve the historical facts and refresh the current access decision separately.

## Make each new receipt request a refresh

Choose the object that owns the decision. Here a subscription controls access to one workspace. Resolve invoice and subscription notifications to the same subscription key using the verified account context and the relevant API version. A customer with several subscriptions must never lose every workspace because one renewal failed.

The queue below stores a requested generation and the last applied generation. A verified, previously unseen receipt increments the requested value in the same transaction as receipt persistence. A worker reads that value, releases the database connection and retrieves the current subscription and any necessary invoice details from Stripe. It then attempts a conditional update using the generation it originally read.

The script simulates two notifications and two responses arriving in reverse order. The first worker holds generation one. The second worker applies generation two before the older worker finishes. The final update affects zero rows. The stored decision remains active. These numbers track local refresh requests and have no relationship to Stripe event timestamps.

```sql
CREATE TABLE access_refresh (
  scope text, subscription text,
  requested bigint NOT NULL DEFAULT 1,
  applied bigint NOT NULL DEFAULT 0,
  decision text,
  PRIMARY KEY (scope, subscription),
  CHECK (applied BETWEEN 0 AND requested)
);
-- First receipt. Worker A reads generation 1.
INSERT INTO access_refresh(scope, subscription)
VALUES ('shop_test','sub_42')
ON CONFLICT (scope, subscription) DO UPDATE
SET requested = access_refresh.requested + 1
RETURNING requested;

-- A second distinct receipt arrives while A is fetching.
UPDATE access_refresh SET requested = requested + 1
WHERE scope = 'shop_test' AND subscription = 'sub_42'
RETURNING requested;

-- Worker B commits its refresh first.
UPDATE access_refresh SET decision = 'active', applied = 2
WHERE scope = 'shop_test' AND subscription = 'sub_42'
  AND requested = 2 AND applied < 2
RETURNING decision;

-- Worker A's stale response must affect zero rows.
UPDATE access_refresh SET decision = 'overdue', applied = 1
WHERE scope = 'shop_test' AND subscription = 'sub_42'
  AND requested = 1 AND applied < 1
RETURNING decision;

SELECT * FROM access_refresh WHERE requested > applied;
```

## Handle races that the generation cannot see

An update affecting zero rows can mean another worker already completed the generation or that a newer receipt arrived during the API call. Read the row again. When requested exceeds applied, arrange another refresh. A periodic scan of outstanding rows makes the system recoverable if a queue notification disappears after the database commit.

A generation check cannot establish that a remote read reflects a change you have yet to hear about. Stripe can change the subscription after a worker retrieves it and before the local write. A later notification normally requests another refresh. Run a reconciliation sweep over recently changed subscriptions and a slower sweep over the rest to detect missed deliveries.

Multiple workers may fetch the same generation. The condition allowing only one successful write prevents repeated updates but does not guarantee that the freshest of those responses wins. Coalesce concurrent reads with a short worker lease if duplicate requests become common. Record the retrieval time and source identifiers so suspicious decisions can be reproduced.

## Separate customer messages from access changes

A payment failure can merit a useful message even when the subscription still has a grace period. Store the failed attempt as history. Before dispatching an overdue reminder, confirm that the relevant invoice still requires payment and that its subscription belongs to the expected workspace. Give each reminder a unique key containing the invoice and the reminder stage.

Handle lookup failures explicitly. A timeout should leave the refresh outstanding with a retry schedule. An unexpected missing resource may mean an account mapping error, a test event routed into production or a legitimately removed object. Check verified deletion evidence and account scope before interpreting absence as cancellation. Document how long existing access can continue while a lookup remains unresolved.

Finally, test an invoice payment that arrives before any local subscription record exists. Create a pending association from trusted references, fetch the missing dependencies and attach the workspace only after validating ownership. Alert on associations that remain unresolved past the support target. Losing the first notification during signup is especially painful because the customer has paid and has never been able to use the product.

## Verification checklist

- Replay a failure after a successful payment and verify the customer retains access when the current subscription still qualifies.
- Delay the first API response until the second worker commits. Assert that the first worker produces neither an overwrite nor a reminder.
- Simulate a worker crash after incrementing the requested generation. Confirm that the outstanding row can be discovered and completed without another event.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=handle-out-of-order-stripe-webhooks)

## Frequently asked questions

### Why not assign a permanent rank to each status?

A subscription can move from overdue back to active and later become overdue again. A fixed ordering of status names prevents legitimate recovery or hides a later failure.

### Do all webhooks require another API request?

Historical records can often be stored from verified snapshots. Refresh the resources that determine current decisions, and combine closely spaced requests when the business tolerates a short delay.

### What should happen when two invoices overlap?

Keep payment history and reminder policy per invoice. Evaluate workspace access using the subscription and contract terms, including the relevant service period, instead of treating whichever invoice arrived last as authoritative.

## Technical references

- [Stripe event ordering and delivery](https://docs.stripe.com/webhooks)

- [Stripe subscription webhook events](https://docs.stripe.com/billing/subscriptions/webhooks)

- [PostgreSQL transaction isolation](https://www.postgresql.org/docs/current/transaction-iso.html)

## Related guides

- [Reconcile a Stripe subscription upgrade with signed proration lines](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-subscription-upgrade-proration-ledger.md)
- [Detect zombie subscriptions after missed or reordered webhooks](https://soldierking04d.github.io/dev-creator-tools/guides/detect-zombie-subscriptions-webhook-drift.md)
- [Reconcile a Stripe payout CSV with orders using SQL](https://soldierking04d.github.io/dev-creator-tools/guides/reconcile-stripe-payout-csv-with-orders-sql.md)
- [Database design for usage-based AI token billing](https://soldierking04d.github.io/dev-creator-tools/guides/usage-based-ai-token-billing-database-design.md)
