# Allocate rounding cents in a multi-currency PostgreSQL ledger

> Split signed invoice totals across lines without losing a minor unit. Compare USD, JPY and three-decimal accounting amounts with a deterministic remainder rule.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=multi-currency-cents-rounding-ledger-sql#ledger-reconciler)

## Three equal lines cannot all receive the same cent

A one dollar adjustment belongs equally to three order lines. Rounding the individual shares to thirty three cents yields a total of ninety nine. An engineer fixes the discrepancy by adding a penny to the last row returned by the database. The report balances until a different query plan changes which row comes last. A subsequent refund reverses a different allocation.

Decide which total is authoritative. For an imported invoice, preserve the provider’s signed integer amount in its stated unit. For an internally priced invoice, specify whether the contract rounds each line or the aggregate and how it handles a half unit. These policies can yield different correct totals. The allocation below begins after that decision has already been made.

Record the currency and unit convention with every amount. A value of one hundred means one dollar in ordinary USD cents and one hundred whole yen in JPY. A three decimal accounting currency uses a thousand minor units per major unit. Provider specific charge and payout rules can differ from the accounting convention. Validate each integration separately before moving a ledger quantity into an API request.

## Allocate integers using quotient and remainder

The SQL fixture assumes positive integer weights. It splits the absolute total by each weight, takes the whole quotient and retains the exact remainder of the division. The missing units go to the largest remainders first, with immutable line identifiers breaking ties. The original sign is applied only after allocation so a full reversal mirrors the original distribution.

For a hundred minor units and three equal weights, every initial share is thirty three and every remainder is one. Line ten wins the tie. For a negative hundred the same line receives minus thirty four. The last fixture uses unequal weights and an amount of one thousand and one minor units to expose cases where the largest line should receive the extra unit.

The example casts to `numeric` before taking the absolute value and multiplying. This keeps intermediate products outside the overflow limits of signed integer arithmetic and avoids floating point comparisons. The `div` and `mod` functions operate directly on the exact numerator and denominator. There is no intermediate decimal approximation of one third.

```sql
WITH items(doc, currency, total, line, weight) AS (
  VALUES ('sale','USD',100,10,1), ('sale','USD',100,20,1),
         ('sale','USD',100,30,1), ('undo','USD',-100,10,1),
         ('undo','USD',-100,20,1), ('undo','USD',-100,30,1),
         ('rail','JPY',1,10,1), ('rail','JPY',1,20,1),
         ('book','KWD',1001,10,1), ('book','KWD',1001,20,2)
), raw AS (
  SELECT *, abs(total::numeric) * weight AS numerator,
         sum(weight::numeric) OVER (PARTITION BY doc,currency) AS denom
  FROM items
), shares AS (
  SELECT *, div(numerator,denom) AS base, mod(numerator,denom) AS rem
  FROM raw
), ranked AS (
  SELECT *, abs(total::numeric) - sum(base) OVER w AS leftover,
         row_number() OVER (w ORDER BY rem DESC, line) AS priority
  FROM shares WINDOW w AS (PARTITION BY doc,currency)
), allocated AS (
  SELECT *, sign(total::numeric) *
    (base + CASE WHEN priority <= leftover THEN 1 ELSE 0 END) AS units
  FROM ranked
)
SELECT doc,currency,line,units,
       sum(units) OVER (PARTITION BY doc,currency) - total AS difference
FROM allocated ORDER BY doc,currency,line;
```

## Check the arithmetic and the ordering

The final column must be zero on every row. It compares the sum of allocated units with the original signed total within each document and currency. Reverse the physical order of the input rows and rerun. Every allocation should stay attached to the same line. A stable total alone would miss a tie breaking change.

Try a one unit total across five equal weights. Exactly one line should get the unit and four should get zero. Then try a zero total and verify every share is zero. Reject missing, negative or zero weights at the input boundary for this policy. If zero weight lines are valid in your business, define their treatment explicitly and reject an all zero denominator.

Make the document identity include tenant and provider scope in a shared database. Enforce unique line identifiers, one authoritative total per document and currency, and positive weights with constraints. The example repeats the total in each fixture row for readability. A production query can join immutable line weights to a single document header.

## Reverse the historical allocation

Store the awarded amounts, policy version and tie breaking identifiers with the original posting. If a refund reverses the whole transaction, negate the stored shares. Recomputing from updated product weights can move a cent to a different merchant even when the total still balances. For partial reversals, track prior refunds by line and cap each remaining refundable amount.

Keep exchange rate differences in separate postings with an explicit quote and timestamp. Summing minor units across currencies has no economic meaning. If settlement converts several source lines into one target amount, reconcile the provider’s target total in that currency and apply a documented allocation rule there as well.

## Verification checklist

- Check that every document balances in its own currency and that ties use a stable unique line key.
- Compare a full negative adjustment with the exact opposite of every original line allocation.
- Exercise a total smaller than the number of lines and reject invalid weights before division.
- Verify provider amount conventions independently for charges, refunds and payouts before serializing requests.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=multi-currency-cents-rounding-ledger-sql)

## Frequently asked questions

### Why avoid rounding each share with round()?

Independently rounding three equal shares of a hundred units produces ninety nine units. Rounding can be appropriate when the contract defines line totals independently. Here the document total has already been fixed and every unit must be assigned.

### Should the largest line always receive the extra unit?

The largest fractional remainder wins under this policy. In the example with 1001 units and weights one and two, the smaller line has the larger remainder and receives 334 units. The larger line receives 667.

### How do I display the result?

Use the currency metadata and a decimal formatter at the presentation boundary. Keep integer units and the unit convention available for reconciliation. Never parse a localized display string back into a settlement amount.

## Technical references

- [PostgreSQL numeric precision](https://www.postgresql.org/docs/current/datatype-numeric.html)

- [PostgreSQL mathematical functions](https://www.postgresql.org/docs/current/functions-math.html)

- [Stripe currency exceptions](https://docs.stripe.com/currencies)

## Related guides

- [Database design for usage-based AI token billing](https://soldierking04d.github.io/dev-creator-tools/guides/usage-based-ai-token-billing-database-design.md)
- [A double-entry ledger schema for PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/double-entry-ledger-schema-postgresql.md)
- [Detect zombie subscriptions after missed or reordered webhooks](https://soldierking04d.github.io/dev-creator-tools/guides/detect-zombie-subscriptions-webhook-drift.md)
- [Fix concurrent auto top-ups in a prepaid AI API wallet](https://soldierking04d.github.io/dev-creator-tools/guides/ai-api-prepaid-wallet-auto-topup-race-fix.md)
