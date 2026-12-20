# Reconcile a Stripe payout CSV with orders using SQL

> Normalize an itemized payout report, join settlement movements to orders and isolate missing records even when the bank total agrees.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=reconcile-stripe-payout-csv-with-orders-sql#ledger-reconciler)

## Explain a deposit that looks too small

An online store ships two orders for 120 dollars and 80 dollars. The bank receives 169 dollars. The owner expects 200 and asks which order failed. The itemized automatic payout report shows both sales, four dollars in fees on the first, two on the second and a refund of 25 dollars against an older order. Everything in that deposit can be explained without finding a failed payment.

The bank total is only the first control. A missing refund of 25 dollars and an unrelated missing credit of the same size would cancel in the aggregate. To verify completeness, examine individual balance movements, then compare their combined net amount with the payout and confirm the corresponding bank entry independently.

Choose one Stripe account, settlement currency and automatic payout ID for the first investigation. A date filter on order creation will miss older adjustments and can include sales whose funds are still pending. Stripe’s payout reconciliation report is designed for automatic payouts. A manual transfer requires a separate reconstruction of available balance activity and the amount selected for withdrawal.

## Normalize the report before joining orders

Download the itemized export with automatic payout ID, balance transaction ID, currency, gross, fee, net and relevant source identifiers. Preserve the original file and a record of its report parameters. Parse CSV fields by header using a CSV reader. A comma inside a quoted description can shift every numeric field in a naive split.

The report expresses these amounts in major currency units. Parse decimal text exactly, apply the verified scale for that currency and reject any nonintegral result before casting to a minor unit integer. For this dollar example, 116.00 becomes 11,600. Avoid multiplying API amounts by the same factor when they already use minor units. Normalize the fee sign explicitly so the imported convention is gross less fee equals net.

The query models a normalized CSV and an independently maintained order settlement table for one payout. Each side has exactly one row per balance transaction. The fixture deliberately omits the earlier refund from the local table. Substitute validated staging tables for the two value lists when working with your own export.

```sql
WITH report(tx, gross, fee, net) AS (
  VALUES ('sale_a',12000,400,11600),
         ('sale_b', 8000,200, 7800),
         ('refund_c',-2500,0,-2500)
), local_moves(tx, order_ref, gross, fee, net) AS (
  VALUES ('sale_a','order_51',12000,400,11600),
         ('sale_b','order_52', 8000,200, 7800)
), compared AS (
  SELECT coalesce(r.tx,l.tx) AS movement, l.order_ref,
         r.net AS report_net, l.net AS local_net,
         CASE
           WHEN r.tx IS NULL THEN 'local only'
           WHEN r.gross - r.fee <> r.net THEN 'check CSV signs'
           WHEN l.tx IS NULL THEN 'report only'
           WHEN (r.gross,r.fee,r.net) IS DISTINCT FROM
                (l.gross,l.fee,l.net) THEN 'amount mismatch'
         END AS issue
  FROM report r FULL JOIN local_moves l ON l.tx = r.tx
)
SELECT * FROM compared WHERE issue IS NOT NULL
ORDER BY movement;
```

## Investigate the unmatched refund

The result contains a single report-only movement for negative 2,500 cents. Trace its refund reference to the parent charge, then follow the stored charge mapping to the older order. Inspect the refund request history and any fulfillment records before adding the missing settlement entry. The customer may already have received the money. Initiating another refund would duplicate the remedy.

Once the local movement is recorded, rerun the exception query and compare the total net of 16,900 cents with the payout amount. Verify the actual bank credit separately using the payout reference, bank trace information when available and currency. A report date describes processing activity. Weekends, holidays and bank posting delays can move the deposit into another reporting period.

If a report row instead represents a reserve adjustment, platform transfer or standalone fee, classify it to the appropriate clearing account. Assigning every movement to the nearest order creates false links and distorts order profitability. Maintain an explicit list of supported categories and keep unfamiliar ones visible for review.

## Control join cardinality and repeated imports

A single charge can pay for several orders. Joining its entire net amount to every order multiplies the payout. Store one movement in the settlement table and a separate allocation table for individual orders. Check that allocated shares sum to the original movement, including any residual cent assigned by the rounding policy. Perform the movement comparison before expanding allocations.

For repeated downloads, enforce uniqueness on the account, mode and balance transaction reference in the normalized store. Keep import membership separately so overlapping exports can be explained. An identical repeated row is expected. A changed currency, amount or payout assignment under the same reference deserves a comparison with the original file and the processor record.

Check that the local population was scoped independently. If the local query starts by filtering to IDs present in the CSV, it cannot discover local-only rows. Use a recorded payout assignment or separately retrieved payout membership, and report unresolved assignments in another queue. A clean join means little if the selection logic removed its hardest cases.

## Verification checklist

- Reject blank movement identifiers, missing amounts and duplicate keys before comparing totals. Record the original row numbers for every rejected record.
- Add the missing refund to the local fixture and confirm that the exception list clears. Change equal amounts in gross and fee to exercise a mismatch with unchanged net.
- Reconcile each settlement currency independently and retain the bank reference alongside the payout evidence for the completed review.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=reconcile-stripe-payout-csv-with-orders-sql)

## Frequently asked questions

### Can I match a payment by amount and date?

Those fields help narrow a search when references are missing. Two customers can pay the same amount within seconds, so require independent evidence before persisting an order association.

### What if the customer paid in euros but I received dollars?

Compare the settlement amounts in dollars and retain the original euro values separately. Investigate the recorded conversion rate and any conversion fees before attributing a difference to the order.

### Why does the report omit a recent sale?

Check the balance transaction availability date, payout membership and report interval. A successful charge may enter a later payout. Keep the movement in clearing until its settlement can be identified.

## Technical references

- [Stripe payout reconciliation report columns](https://docs.stripe.com/reports/payout-reconciliation)

- [Stripe balance transaction fields](https://docs.stripe.com/api/balance_transactions/object)

- [PostgreSQL joined tables](https://www.postgresql.org/docs/current/queries-table-expressions.html)

## Related guides

- [Prevent AI credit wallet race conditions with SQL](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-credit-wallet-race-conditions-sql.md)
- [Handle out-of-order Stripe webhooks without rolling back access](https://soldierking04d.github.io/dev-creator-tools/guides/handle-out-of-order-stripe-webhooks.md)
