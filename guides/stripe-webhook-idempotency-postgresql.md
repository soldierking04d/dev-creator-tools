# Stripe webhook idempotency in PostgreSQL

> Accept repeat deliveries safely, distinguish a Stripe event from a paid invoice, and recover a stalled credit grant without granting it twice.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stripe-webhook-idempotency-postgresql#ledger-reconciler)

## Why a single invoice produced two credit grants

A design studio buys a monthly allowance of 400 exports. Its dashboard shows 800 after renewal. The payment processor shows a single invoice and the correct charge. An engineer compares the two successful database commits and sees the same invoice ID, two different worker IDs and a gap of eleven seconds. Refunding the payment would create a second incident. The duplicate is in the entitlement service.

Start with the identifiers attached to each grant. If both carry the same Stripe event ID, a repeated delivery or queue retry passed through the handler. If the IDs differ, follow each event to the economic action it represents. Two routes in the application might both award the same allowance. Each route can have a perfect record of handling every event once and still issue two grants.

For this product one eligible renewal invoice buys exactly one allowance. That rule determines the second unique key. A product offering several independent plans per invoice should identify each qualifying line or service period separately. Decide that scope before designing the insert.

## Commit the receipt and queue entry together

Verify the signature against the raw request body with the appropriate endpoint secret before trusting identifiers. Resolve the owning account from verified context, distinguish test from live data, and validate the event type. The example uses a synthetic test account. A production handler supplies bound values from the verified event and records enough information to retrieve the invoice later.

The first statement after table creation inserts the receipt and queues the new work in a single operation. A repeated receipt produces no returned row, so nothing flows into the queue. Wait for the transaction to commit before returning a successful HTTP response. If persistence fails, leave delivery eligible for retry. Keep invoice lookups and expensive downstream calls outside the request.

The separate grant table is the authoritative local list of awards. Its key represents the product rule. The worker example assumes that a trusted lookup has already established eligibility and the amount. Use this example in a fresh schema and run the two operations again to observe the different conflict boundaries.

```sql
CREATE TABLE stripe_receipt (
  account_ref text, live boolean, event_ref text,
  invoice_ref text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_ref, live, event_ref)
);
CREATE TABLE award_job (
  account_ref text, live boolean, event_ref text,
  PRIMARY KEY (account_ref, live, event_ref),
  FOREIGN KEY (account_ref, live, event_ref)
    REFERENCES stripe_receipt
);
CREATE TABLE export_grant (
  account_ref text, live boolean, invoice_ref text,
  exports integer NOT NULL CHECK (exports > 0),
  PRIMARY KEY (account_ref, live, invoice_ref)
);

WITH fresh AS (
  INSERT INTO stripe_receipt
    (account_ref, live, event_ref, invoice_ref)
  VALUES ('studio', false, 'event_7', 'invoice_12')
  ON CONFLICT DO NOTHING
  RETURNING account_ref, live, event_ref
)
INSERT INTO award_job SELECT * FROM fresh
RETURNING *;

-- Worker, after checking the invoice and plan
INSERT INTO export_grant VALUES ('studio', false, 'invoice_12', 400)
ON CONFLICT DO NOTHING
RETURNING *;
```

## Read a conflict before marking work complete

A worker retrieves the invoice in the correct Stripe account, checks the customer mapping and paid status, and maps the applicable price to the allowance promised at purchase. Persist the customer and pricing decision alongside the grant in a real implementation. Treat unmatched prices and missing account mappings as explicit review cases. A default allowance can turn a catalog migration into a costly mass grant.

If the grant insert returns no row, read the existing grant in a subsequent statement under Read Committed. Compare its beneficiary, amount and reason against the intended action. An exact match completes the job. A disagreement needs investigation. Record that outcome and the queue transition in the same transaction as the insert. The example leaves the queue entry intact so you can inspect it during replay.

A worker can die after committing a grant but before acknowledging a broker message. On redelivery the grant key still exists. If another service must apply the award, write an outbox record with the grant in the same transaction and pass a stable operation identifier to that service. Each consumer needs a durable way to recognize its own completed work.

## Recover an invoice without deleting evidence

During an incident, group grants by account, mode and invoice, then inspect the receipt history and queue state for the affected group. A receipt without a job can indicate that an earlier implementation committed those writes separately. A job without a grant can represent an ineligible invoice, a worker failure or a lookup still in progress. Distinguish these outcomes before replaying anything.

Repair a missing job from a verified receipt through an audited recovery path. Replaying the original HTTP request alone will hit the receipt constraint and skip the queue insert. If an extra grant already exists in a legacy table, record a compensating adjustment linked to that grant and account for any exports already consumed. Preserve the original records for support.

Track the age of the oldest unresolved eligible invoice alongside duplicate receipt counts. A burst of duplicates during a service restart may be harmless. A single old paid invoice with no award represents a customer waiting for something they purchased.

## Verification checklist

- Submit the same verified event concurrently from two sessions. Confirm that one receipt and one pending job remain after both commits.
- Change only the event reference and repeat the worker operation. Expect two receipts and exactly 400 exports in total.
- Interrupt processing after the receipt commit. Verify that a restarted worker discovers the pending invoice without another webhook delivery.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stripe-webhook-idempotency-postgresql)

## Frequently asked questions

### Can I use the Stripe API idempotency key here?

An outbound request key helps Stripe recognize a repeated API operation. Your webhook endpoint still needs its own durable receipt and your application needs a rule for uniquely identifying each award.

### Should I keep complete webhook payloads forever?

Keep the fields required for replay and investigation under an explicit retention policy. Restrict access to any retained payloads and preserve business identifiers for as long as duplicate grants remain possible.

### What if a customer pays two invoices on the same day?

Two qualifying invoices create two awards under this policy. If the contract caps exports per calendar month, use a separately enforced customer and period key and define the applicable timezone.

## Technical references

- [Stripe webhook delivery and duplicate handling](https://docs.stripe.com/webhooks)

- [PostgreSQL INSERT and ON CONFLICT](https://www.postgresql.org/docs/current/sql-insert.html)

## Related guides

- [Expire idempotency keys in PostgreSQL without reopening old payments](https://soldierking04d.github.io/dev-creator-tools/guides/idempotency-key-expiration-cleanup-sql.md)
- [Fix concurrent auto top-ups in a prepaid AI API wallet](https://soldierking04d.github.io/dev-creator-tools/guides/ai-api-prepaid-wallet-auto-topup-race-fix.md)
- [A double-entry ledger schema for PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/double-entry-ledger-schema-postgresql.md)
