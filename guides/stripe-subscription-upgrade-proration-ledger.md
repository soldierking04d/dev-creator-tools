# Reconcile a Stripe subscription upgrade with signed proration lines

> Separate the unused-plan credit, replacement charge and cash collection. Replay a finalized invoice in PostgreSQL without recognizing the upgrade twice.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stripe-subscription-upgrade-proration-ledger#ledger-reconciler)

## A twelve dollar upgrade produces three different numbers

A customer changes plans midway through a billing period. The invoice shows a credit of twelve dollars for unused service and a charge of twenty four dollars for the new service. The support screen reports a twenty four dollar sale because it summed only positive lines. A second report shows twelve dollars collected even though the payment is still waiting for authentication.

Keep the plan change, invoice adjustments and cash settlement as separate facts. The example produces a net increase of twelve dollars in the amount billed before taxes or other adjustments. It says nothing about how much cash arrived. A credit balance could cover the invoice, a charge could fail or collection could happen on a later date.

Trace one subscription item through a test mode change. Capture the provider account, mode, subscription, item, prior price, replacement price, quantity and effective time. Record the invoice identifier after the update. A subscription with several items needs the existing item ID when replacing a price. An unintended extra item can look like a proration error while billing both prices.

## Compare the preview with the finalized lines

Preview the proposed change with a chosen `subscription_details.proration_date` and pass the corresponding `proration_date` on the subscription update. Use the same item, price and quantity. For an immediate invoice, review the effect of `proration_behavior=always_invoice` and the payment behavior for your integration. Creating prorations without invoicing them immediately can leave adjustments for a later invoice.

A preview is a quote. Store its inputs for explanation and import actual invoice lines only from a finalized billing record. Retrieve every page of lines and inspect the proration indicator under the parent details for the API version you pinned. Keep the service period and any references to credited lines. A negative adjustment by itself is insufficient evidence that the line is a subscription proration.

The SQL below uses a normalized fixture for one connected account in test mode. It stages signed minor units and repeats the import. The primary key preserves line identity across deliveries. The mismatch query catches an existing identity arriving with changed economic data, a case that indiscriminate conflict handling might otherwise conceal.

```sql
CREATE TEMP TABLE change_line (
  account text, live boolean, invoice text, line_id text,
  currency text NOT NULL, amount bigint NOT NULL,
  service_from date NOT NULL, service_to date NOT NULL,
  PRIMARY KEY (account, live, invoice, line_id)
);
CREATE TEMP TABLE incoming AS SELECT * FROM change_line WITH NO DATA;
INSERT INTO incoming VALUES
 ('acct_demo',false,'in_demo','il_old','usd',-1200,'2026-06-16','2026-07-01'),
 ('acct_demo',false,'in_demo','il_new','usd', 2400,'2026-06-16','2026-07-01');

INSERT INTO change_line SELECT * FROM incoming ON CONFLICT DO NOTHING;
INSERT INTO change_line SELECT * FROM incoming ON CONFLICT DO NOTHING;

SELECT i.line_id AS conflicting_line
FROM incoming i JOIN change_line c USING (account, live, invoice, line_id)
WHERE (i.currency, i.amount, i.service_from, i.service_to)
   IS DISTINCT FROM (c.currency, c.amount, c.service_from, c.service_to);

SELECT account, live, invoice, currency, count(*) AS lines, sum(amount) AS net
FROM change_line GROUP BY account, live, invoice, currency;
```

## Read the resulting entries as a billing journal

Expect two lines and a net amount of 1200 minor units. In a simplified accrual model the unused service credit reduces receivables by 1200 and reverses the associated deferred service amount. The new service charge increases receivables and the corresponding deferred amount by 2400. Actual account selection and revenue timing depend on the service and the accounting policy.

Balance each posting in its own currency. Keep tax, discounts, customer balance applications and unrelated invoice items visible when reconciling to the document total. The sum of the proration subset is rarely a safe substitute for the amount due. An invoice paid entirely by customer credit may have no new card charge.

In production, run the import and comparison in one transaction and abort on any mismatch before posting. Use a separate unique posting identity so two deliveries cannot generate duplicate journal entries from the same stored lines. Preserve the raw invoice reference and record subsequent credit notes as linked adjustments.

## Investigate an upgrade that was never collected

Check whether the previous invoice was unpaid at the time of the change. A credit for unused time can be calculated under the assumption that earlier service was paid. Review the provider’s guidance for unpaid invoices before issuing another credit or manually collecting an adjustment.

Simulate a payment requiring customer action. The billing journal should show the invoice and the collection record should remain unresolved until verified settlement evidence arrives. Apply your entitlement policy explicitly for pending upgrades. A successful API response to a subscription edit alone cannot tell support that money changed hands.

## Verification checklist

- Match the existing subscription item and quantity between the quote and the confirmed update.
- Retrieve every finalized invoice line and preserve its sign, currency, period and provider identity.
- Replay the import twice, then modify an incoming amount and confirm the conflict query exposes it.
- Reconcile the billing subtotal independently from tax, balance applications, payment attempts and actual cash settlement.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=stripe-subscription-upgrade-proration-ledger)

## Frequently asked questions

### Why is my manual half-month estimate wrong?

The actual service boundaries, effective second, quantity, discounts and billing mode affect the calculation. Compare a preview made at a fixed time with the final line periods. Dividing a monthly list price by thirty can produce a different result.

### Should a negative proration trigger a refund?

A negative adjustment can reduce an invoice or contribute to a credit balance. A refund is a separate movement against a payment. Inspect the invoice and customer balance before assuming the customer received cash.

### What if two webhooks describe the same adjustment?

Deduplicate the transport events for processing and also enforce uniqueness on the invoice line and posting identities. Separate events can legitimately describe the same document. Reload the billing record and investigate changed fields before recording any correction.

## Technical references

- [Stripe subscription prorations](https://docs.stripe.com/billing/subscriptions/prorations)

- [Stripe invoice preview](https://docs.stripe.com/api/invoices/create_preview)

- [Stripe subscription updates](https://docs.stripe.com/api/subscriptions/update)

## Related guides

- [A double-entry ledger schema for PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/double-entry-ledger-schema-postgresql.md)
- [Handle out-of-order Stripe webhooks without rolling back access](https://soldierking04d.github.io/dev-creator-tools/guides/handle-out-of-order-stripe-webhooks.md)
- [PostgreSQL advisory locks vs SELECT FOR UPDATE when a row is missing](https://soldierking04d.github.io/dev-creator-tools/guides/postgresql-advisory-locks-vs-select-for-update.md)
- [Expire idempotency keys in PostgreSQL without reopening old payments](https://soldierking04d.github.io/dev-creator-tools/guides/idempotency-key-expiration-cleanup-sql.md)
