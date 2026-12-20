# Record refunds, chargebacks and reversals in an immutable ledger

> Trace a partial refund and a disputed balance through separate postings, then verify what was restored when the dispute closed.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=chargeback-refund-reversal-immutable-ledger#ledger-reconciler)

## Reconstruct the cash movements before changing an order

A merchant collects 150 dollars for a workshop and later refunds 30 for a canceled session. The customer disputes the remaining 120. The processor withdraws that amount and assesses a separate 15 dollar fee. Several weeks later the merchant wins and the processor restores 120. The fee in this example remains charged. Ignoring initial processing fees, the merchant has 105 dollars left.

An order row with a single status cannot explain this history. Setting it to refunded hides the dispute. Setting it to won hides the earlier refund and makes it easy to assume the full 150 is available. An engineer investigating a missing 45 dollars needs the original movements, the links between them and the specific amounts that returned.

Start with the processor balance activity for the charge and trace each associated refund, dispute and fee. Record the currency and account on every movement. The example assumes a single dollar balance with no conversion. When settlement currency differs from the customer payment currency, reconcile the two histories separately and retain the conversion details.

## Represent each movement with its own reference

The compact ledger below models every movement as a positive transfer between a debit account and a credit account. Each row therefore represents two equal postings. Processor clearing is an asset in this example. Debits increase it and credits decrease it. The other accounts illustrate how a merchant might track sales, returns, disputed funds and fees. Confirm the appropriate recognition policy for your books.

The dispute withdrawal moves value from processor clearing into a dispute suspense account while the case is unresolved. The reinstatement moves the same principal back. Its reference points to the withdrawal it offsets. The fee is recorded independently and remains visible after the principal returns. The original collection and refund never change.

Run the script in a fresh schema. The final query expands every transfer into signed account lines and calculates balances. The clearing result should be 10,500 cents and dispute suspense should be zero. The table models movements for a single account and currency. Add both dimensions to identifiers and foreign keys before using the pattern across merchant accounts.

```sql
CREATE TABLE money_move (
  movement text PRIMARY KEY,
  charge_ref text NOT NULL,
  related_to text REFERENCES money_move(movement),
  debit text NOT NULL,
  credit text NOT NULL,
  cents bigint NOT NULL CHECK (cents > 0),
  CHECK (debit <> credit),
  CHECK (related_to IS DISTINCT FROM movement)
);
INSERT INTO money_move VALUES
  ('sale','workshop',NULL,'clearing','sales',15000),
  ('refund','workshop','sale','returns','clearing',3000),
  ('withdrawal','workshop','sale','suspense','clearing',12000),
  ('case_fee','workshop','withdrawal','fees','clearing',1500),
  ('restored','workshop','withdrawal','clearing','suspense',12000);

WITH lines AS (
  SELECT charge_ref, debit AS account, cents AS signed_cents
  FROM money_move
  UNION ALL
  SELECT charge_ref, credit, -cents FROM money_move
)
SELECT charge_ref, account, sum(signed_cents) AS balance_cents
FROM lines GROUP BY charge_ref, account
ORDER BY charge_ref, account;
```

## Distinguish requested actions from posted money

A refund request can remain pending or fail. Keep the requested amount, approval and provider status in an operational record. Recognize actual processor balance movements when confirmed and link them back to that request. If money is removed and later returned following a failure, preserve both movements. A failed status alone does not tell you whether an earlier balance change needs an offset.

A dispute can also overlap a refund already in flight. Before initiating any further return, inspect the existing refund state, the disputed amount and the processor’s current options for that payment. Flag overlapping exposure for review. A local rule that blindly caps recorded withdrawals at the original sale amount can discard a real processor debit and leave clearing out of balance.

Use the provider movement identifier to suppress repeated imports. A case identifier alone is too coarse because one case may generate multiple withdrawals, fees and reinstatements. When one processor movement combines several components, store a parent movement and unique component references. Verify that their signed sum agrees with the parent before posting the batch.

## Close the case without erasing the loss

A favorable dispute decision is evidence about the case. Confirm the corresponding balance entry before declaring the money restored. If only 100 dollars returns against a withdrawal of 120, suspense still contains 20 dollars. Determine whether another installment is expected or whether a confirmed loss should be transferred to the designated expense account. Record the decision and supporting evidence.

Protect the ledger with an application role that can execute an approved posting routine and cannot update, delete or truncate historical entries. The sample foreign key confirms that a linked reference exists. The routine must also validate the original charge, movement type, currency and cumulative amount of corrections. Serialize competing allocations against the same source when enforcing those limits.

At close, group open suspense balances by case and age. Compare each group with processor activity and the latest case outcome. A zero overall balance can conceal equal unresolved amounts in different cases. Retain the original report alongside corrections so support can explain the timeline without reconstructing it from changing dashboard labels.

## Verification checklist

- Replay the reinstatement under the same movement reference. Confirm the primary key blocks a second restoration and the recorded clearing amount remains unchanged.
- Reduce the restored amount to 10,000 cents in a fresh fixture. Expect 2,000 cents in suspense and 8,500 cents in clearing.
- Model a separately confirmed fee return with a new debit to clearing and credit to fees. Verify that the original fee remains available for inspection.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=chargeback-refund-reversal-immutable-ledger)

## Frequently asked questions

### Does winning automatically return the dispute fee?

Fee treatment can depend on the applicable arrangement. Use the processor’s actual balance activity for the case and record a fee return only when supported by a distinct confirmed amount.

### What if the customer withdraws the dispute?

Keep tracking the case until the processor reports its resolution and any funds movement can be reconciled. A customer message is useful evidence but insufficient to establish the balance available for payout.

### How do I repair a duplicate historical refund entry?

First verify that only one external refund occurred. Post a linked compensating transfer against the erroneous local entry and preserve the investigation reference. A bookkeeping correction should never initiate another customer refund.

## Technical references

- [Stripe refund states and failed refunds](https://docs.stripe.com/refunds)

- [Stripe dispute lifecycle](https://docs.stripe.com/disputes/how-disputes-work)

- [Stripe balance transaction object](https://docs.stripe.com/api/balance_transactions/object)

## Related guides

- [SQL queries to audit silent SaaS revenue leakage](https://soldierking04d.github.io/dev-creator-tools/guides/audit-silent-revenue-leakage-saas-queries.md)
- [PostgreSQL advisory locks vs SELECT FOR UPDATE when a row is missing](https://soldierking04d.github.io/dev-creator-tools/guides/postgresql-advisory-locks-vs-select-for-update.md)
