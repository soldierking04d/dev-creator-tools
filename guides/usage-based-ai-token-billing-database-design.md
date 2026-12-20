# Database design for usage-based AI token billing

> Capture model usage by category, preserve historical rates and calculate invoice totals without rounding small requests out of existence.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=usage-based-ai-token-billing-database-design#ledger-reconciler)

## Find the requests that disappeared at rounding time

A document assistant processes ten thousand short summaries during a month. Each summary uses 800 ordinary input tokens, 200 cached input tokens and 150 output tokens. The contract charges two dollars per million ordinary inputs, fifty cents per million cached inputs and eight dollars per million outputs. These illustrative rates belong to the customer contract and are independent of provider pricing.

One summary costs 0.0016 dollars for ordinary input, 0.0001 for cached input and 0.0012 for output. Together they cost 0.0029 dollars. Rounding each request to the nearest cent produces a bill of zero. Keeping the fractional amounts through aggregation produces 29 dollars. Both calculations can appear perfectly consistent when inspected one request at a time.

Before investigating missing webhooks or provider outages, compare the total measured quantities with the total rated charges at full precision. If quantities match and small jobs consistently generate zero revenue, inspect the first conversion to integer cents. The earliest rounding boundary often explains the entire discrepancy.

## Keep observed usage separate from the price decision

Create an immutable usage fact per billable attempt and category. Store a customer reference, internal operation, provider attempt, event time, measurement source and pricing revision. Decide whether the customer pays for every provider attempt or only one successful user operation. Infrastructure retries still belong in cost reporting even when they are excluded from customer billing.

A provider may return a total input count that already includes cached input. Under that convention, 1,000 total inputs with 200 cached means 800 ordinary inputs. Preserve the reported fields and the normalization rule so a future adapter change can be audited. Reject negative differences and quarantine unknown measurement categories until their meaning is established.

The example uses exact decimal dollars per million tokens. It generates ten thousand synthetic requests and joins every category to an immutable rate revision. A left join keeps missing prices visible. The final amount remains null if any price is absent. This is a deliberate stop for invoice review because an incomplete rate card should never silently create free usage.

```sql
WITH rates(rev, category, usd_per_million) AS (
  VALUES (1,'ordinary',2.00::numeric),
         (1,'cached',0.50::numeric),
         (1,'output',8.00::numeric)
), usage_fact AS (
  SELECT job, 1 AS rev, u.category, u.qty
  FROM generate_series(1,10000) AS jobs(job)
  CROSS JOIN (VALUES ('ordinary',800),('cached',200),('output',150))
    AS u(category,qty)
), rated AS (
  SELECT f.*, r.usd_per_million,
         f.qty * r.usd_per_million AS millionths_usd
  FROM usage_fact f
  LEFT JOIN rates r USING (rev, category)
)
SELECT count(DISTINCT job) AS requests,
       count(*) FILTER (WHERE usd_per_million IS NULL) AS unpriced,
       CASE WHEN count(*) = count(usd_per_million)
            THEN round(sum(millionths_usd) / 1000000, 2)
       END AS invoice_usd
FROM rated;
```

## Freeze the right revision and invoice period

Select the applicable pricing revision using the contract and the time the usage occurred. A report rebuilt after a price increase must still reproduce an earlier invoice. Keep old rate rows available, limit modification privileges and require a new revision for a change. If an amendment applies retroactively, record the adjustment and the agreement that authorized it.

Specify the billing timezone and use a period starting at an inclusive instant and ending at an exclusive instant. Persist both occurrence time and ingestion time. A stream that starts before midnight and completes after midnight needs an explicit allocation rule. For example, the contract might attribute all usage to completion time. Apply that same rule to reconciliation and support exports.

At close, save the included usage identifiers, normalized quantities, applied rates and rounding policy. A later measurement can then be recognized as a late arrival instead of changing a previously issued invoice in place. Define whether such usage goes into the next statement or requires a separately approved correction.

## Compare the meter with the invoice

If Stripe handles metering, decide which system owns rating. Sending raw category quantities to separately priced meters is one option. Maintain a mapping between your internal category and the configured meter, including any aggregation behavior. Sending an already calculated monetary amount into a meter priced per token can multiply the charge a second time.

Generate stable export identifiers, record accepted submissions and reconcile them to the usage facts they represent. Stripe processes meter events asynchronously. An immediate difference between an accepted submission and a summary can reflect processing delay. Compare quantities again after the chosen observation window and investigate explicit validation failures independently.

Streaming creates a different blind spot. A disconnected client may miss the final usage message even when upstream work completed. Record an unresolved measurement, recover the authoritative usage where possible and track its age. Substituting zero hides provider cost. Substituting the maximum quote can overcharge the customer. Keep estimates clearly separate from final billable facts and document the correction process.

## Verification checklist

- Remove the cached rate from the fixture. Expect ten thousand unpriced facts and a null invoice amount, with no silent reduction in the billed quantity.
- Enforce a unique rate per revision and category in the production table. Duplicate rate rows multiply usage even when all facts are unique.
- Compare one large operation with equivalent smaller operations under aggregate rounding. Confirm both produce the same total for a linear price schedule.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=usage-based-ai-token-billing-database-design)

## Frequently asked questions

### Should I use floating point for fractional cents?

Exact decimal arithmetic or a sufficiently fine integer unit makes monetary calculations reproducible. Select precision for the smallest contractual price and the largest expected aggregation, then document how ties are rounded.

### How should free allowances be represented?

Preserve all measured usage. Allocate the included quantity using a deterministic order and store that allocation separately. This lets a customer reconcile total activity with the smaller quantity that reached the paid tier.

### Can I deduplicate using the user prompt?

Identical prompts can represent legitimate separate purchases. Use explicit operation and attempt identifiers. Avoid retaining sensitive prompt content in billing tables when identifiers and measured quantities answer the accounting question.

## Technical references

- [PostgreSQL exact numeric types](https://www.postgresql.org/docs/current/datatype-numeric.html)

- [Stripe recording usage and meter processing](https://docs.stripe.com/billing/subscriptions/usage-based/recording-usage-api)

## Related guides

- [Allocate rounding cents in a multi-currency PostgreSQL ledger](https://soldierking04d.github.io/dev-creator-tools/guides/multi-currency-cents-rounding-ledger-sql.md)
- [Handle out-of-order Stripe webhooks without rolling back access](https://soldierking04d.github.io/dev-creator-tools/guides/handle-out-of-order-stripe-webhooks.md)
- [SQL queries to audit silent SaaS revenue leakage](https://soldierking04d.github.io/dev-creator-tools/guides/audit-silent-revenue-leakage-saas-queries.md)
