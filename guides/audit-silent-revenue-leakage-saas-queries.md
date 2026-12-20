# SQL queries to audit silent SaaS revenue leakage

> Compare contracted service periods with billed lines, separate collection problems from missing charges and quantify exceptions without double counting.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=audit-silent-revenue-leakage-saas-queries#ledger-reconciler)

## Start with what the customer was entitled to receive

A collaboration product reports steady active seats and no payment processor errors. Recurring billings still fall after a plan migration. The invoice dashboard looks healthy because every invoice that exists was paid. The missing customers never entered the invoice population. A report built only from invoices has no way to find them.

Construct an independent set of expected charges from signed subscription terms, effective seat history and service periods. For each workspace, identify the billable product, quantity, price revision, currency and any approved concession. Preserve the contract or approval reference behind each exception. An active workspace alone is insufficient evidence that money is owed. Trials, internal tenants and negotiated free periods can all grant real access.

Begin with a closed period and one currency. In this example three workspaces each owe 90 dollars after contractual adjustments. North has no matching billed line. East has two lines totaling 60 dollars. West has a complete 90 dollar invoice that remains unpaid. The first two cases suggest 120 dollars of potential underbilling. West belongs to collections and contributes nothing to that estimate.

## Compare both sides at the same level of detail

Choose a key shared by the contract calculation and the invoicing pipeline. The example uses one monthly plan per workspace, so workspace and period are enough. A real catalog often needs a subscription item, product dimension and currency as well. Carry those fields through the grouping and join. Keep invoice identifiers available in the underlying detail for investigation.

Aggregate legitimate split lines before comparing them with expected charges. Joining one expected line directly to two billed fragments duplicates the expectation. Separately validate the uniqueness of source line identifiers before aggregation. A duplicated import can make an underbilled account appear fully billed and hide the defect you hoped to find.

The first query compares finalized billable amounts with expectations. The second presents a separate collection queue using invoice balances. These sample values exclude tax, and all decisions use the same reporting cutoff. In production, normalize discounts, credits and prorations consistently on both sides and retain draft invoices in a separate timing report.

```sql
WITH expected(workspace, period, due) AS (
  VALUES ('north', DATE '2026-04-01', 9000),
         ('east',  DATE '2026-04-01', 9000),
         ('west',  DATE '2026-04-01', 9000)
), billed_line(workspace, period, cents) AS (
  VALUES ('east', DATE '2026-04-01', 4000),
         ('east', DATE '2026-04-01', 2000),
         ('west', DATE '2026-04-01', 9000)
), billed AS (
  SELECT workspace, period, sum(cents) AS actual
  FROM billed_line GROUP BY workspace, period
)
SELECT workspace, period, due, actual,
       coalesce(due,0) - coalesce(actual,0) AS gap,
       CASE WHEN due IS NULL THEN 'unexpected billing'
            WHEN actual IS NULL THEN 'missing line'
            WHEN actual < due THEN 'underbilled'
            ELSE 'overbilled' END AS issue
FROM expected FULL JOIN billed USING (workspace, period)
WHERE due IS DISTINCT FROM actual;

WITH invoices(workspace, status, due_on, remaining) AS (
  VALUES ('west','open',DATE '2026-05-05',9000)
)
SELECT * FROM invoices
WHERE status = 'open' AND remaining > 0
  AND due_on < DATE '2026-05-10';
```

## Trace the three exceptions to different owners

For North, follow the subscription item through the migration mapping, billing scheduler and invoice generation logs. If the old item was closed before the replacement became eligible, a gap in effective dates may explain the missing month. Check later invoices for a catch-up charge before requesting a correction. Save the exact affected period to prevent the repair from billing the current month twice.

For East, inspect the seat snapshots behind the two billed fragments. Suppose an administrator added seats halfway through the month and a migration dropped the corresponding proration. Recompute the period using the agreed day count and timezone. A missing approval record for a temporary discount can produce the same numerical gap, so compare the sales agreement before classifying the difference as recoverable.

For West, examine the remaining balance, due date, payment attempts and any pending settlement. A finalized invoice with a future due date is ordinary receivables. An overdue amount may require follow-up, while a credit already applied elsewhere can indicate a synchronization issue. Route these cases separately so collections staff never chase an amount that was never invoiced.

## Measure recovery without inflating the result

Save one case per business key and discrepancy type. Record the expected amount, observed amount, source evidence, detection date and responsible team. A nightly scan should update the observation history for an unresolved case. Summing every daily observation would turn one missing 90 dollar invoice into thousands of dollars of fictional opportunity.

Track confirmed contractual gaps, approved corrections, issued adjustments and collected cash as distinct measures. If an account receives a courtesy waiver after investigation, retain the original finding and the resolution. This keeps an operational defect visible even when recovery would be inappropriate. Record overbilling findings separately and prioritize customer remediation.

After repairing the migration, rerun the original closed period and at least one later period. Compare the affected population with an unchanged plan cohort. A repair that fills one missing month but adds a second recurring item will surface as an unexpected charge in the next cycle. Review the scope of the fix before running any automated billing action.

## Verification checklist

- Verify that North and East contribute gaps of 9,000 and 3,000 cents respectively. Confirm that West appears only in the overdue invoice query.
- Introduce an invoice for a workspace outside the contract population. The full join should expose the unexpected charge for review.
- Rebuild expectations from a frozen contract extract and compare the row count with independently recorded subscription items before trusting a clean report.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=audit-silent-revenue-leakage-saas-queries)

## Frequently asked questions

### Should an unpaid invoice count as lost revenue?

An unpaid invoice represents a different operational problem from a missing charge. Keep outstanding balances separate and follow the organization’s accounting policy for recognizing revenue, impairment or write-offs.

### How can I avoid false alerts during a billing run?

Use an explicit completion marker or a measured processing window for each billing cohort. Show pending drafts and delayed runs separately so a slow batch cannot silently suppress the audit indefinitely.

### What if the contract and invoice use different product identifiers?

Maintain an effective-dated crosswalk and report unmatched identifiers before comparing amounts. Review ambiguous mappings individually. A fallback based on similar product names can combine separate obligations or hide retired plans.

## Technical references

- [Stripe invoice status and remaining balance](https://docs.stripe.com/api/invoices/object)

- [PostgreSQL grouping and outer joins](https://www.postgresql.org/docs/current/queries-table-expressions.html)

## Related guides

- [Detect zombie subscriptions after missed or reordered webhooks](https://soldierking04d.github.io/dev-creator-tools/guides/detect-zombie-subscriptions-webhook-drift.md)
- [Database design for usage-based AI token billing](https://soldierking04d.github.io/dev-creator-tools/guides/usage-based-ai-token-billing-database-design.md)
- [Record refunds, chargebacks and reversals in an immutable ledger](https://soldierking04d.github.io/dev-creator-tools/guides/chargeback-refund-reversal-immutable-ledger.md)
