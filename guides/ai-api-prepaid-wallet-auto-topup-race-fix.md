# Fix concurrent auto top-ups in a prepaid AI API wallet

> Serialize the low-balance decision, reserve one pending payment and credit the wallet once when a verified success races with a retry.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-api-prepaid-wallet-auto-topup-race-fix#ledger-reconciler)

## Ten inference workers notice the same low balance

A prepaid API account has four dollars left. The customer authorized a twenty dollar refill when the balance falls below five. Ten inference workers finish in parallel and each reads the same low balance. All ten send a charge. The usage ledger can be perfectly accurate while the customer receives ten unwanted payments.

Separate consumption from replenishment. A usage reservation controls how much work the account can start. A refill request records permission to attempt a payment. A successful payment creates spendable credit. Pending funds should never increase available capacity. A failed or uncertain payment must leave a visible decision for the next worker.

Pick one authoritative wallet row for the account and currency. Store the threshold, refill amount, enabled flag and spending controls alongside a versioned customer authorization. The example uses a single USD wallet and integer cents. It assumes the balance is already net of usage reservations. In a system with separate holds, calculate available funds under the same synchronization rule.

## Reserve the refill before talking to the provider

Run the setup once in a disposable database. Run the reservation block in two sessions and pause the first after locking the wallet. The second should wait, then see the first open refill. A partial unique index independently prevents more than one unresolved refill for the same wallet. The generated request ID is the durable operation identity.

Commit that reservation before making any network call. A dispatcher can claim queued rows using a short lease, persist the provider reference and reuse a stable idempotency key derived from the account and refill ID. The row itself serves as durable work if the original process exits immediately after commit. Use the same payment parameters on every permitted retry.

The final block simulates a verified successful payment for the first request in this fresh fixture. It checks the wallet, request, amount and currency. It changes the request state, inserts one credit and increments the wallet inside a single transaction. The wallet lock comes first in both paths to reduce deadlock risk. A repeated success finds no eligible transition and adds nothing.

```sql
CREATE TABLE prepaid (
  id integer PRIMARY KEY, currency text NOT NULL, available bigint NOT NULL,
  threshold bigint NOT NULL, refill bigint NOT NULL CHECK (refill > 0),
  enabled boolean NOT NULL
);
CREATE TABLE funding (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  wallet integer NOT NULL REFERENCES prepaid, amount bigint NOT NULL,
  currency text NOT NULL, state text NOT NULL
    CHECK (state IN ('queued','sent','unknown','paid','declined')),
  payment text UNIQUE
);
CREATE UNIQUE INDEX one_open ON funding(wallet)
  WHERE state IN ('queued','sent','unknown');
CREATE TABLE credit (
  funding_id bigint PRIMARY KEY REFERENCES funding,
  wallet integer NOT NULL REFERENCES prepaid, amount bigint NOT NULL
);
INSERT INTO prepaid VALUES (7,'usd',400,500,2000,true);

-- Reservation, safe to repeat.
BEGIN;
SELECT id FROM prepaid WHERE id=7 FOR UPDATE;
INSERT INTO funding(wallet,amount,currency,state)
SELECT id,refill,currency,'queued' FROM prepaid
WHERE id=7 AND enabled AND available < threshold
ON CONFLICT (wallet) WHERE state IN ('queued','sent','unknown')
DO NOTHING RETURNING id;
COMMIT;

-- Verified success fixture, safe to replay.
BEGIN;
SELECT id FROM prepaid WHERE id=7 FOR UPDATE;
WITH settled AS (
  UPDATE funding SET state='paid',payment='pay_demo'
  WHERE id=1 AND wallet=7 AND amount=2000 AND currency='usd'
    AND (payment IS NULL OR payment='pay_demo')
    AND state IN ('queued','sent','unknown')
  RETURNING id,wallet,amount
), posted AS (
  INSERT INTO credit SELECT id,wallet,amount FROM settled
  RETURNING wallet,amount
)
UPDATE prepaid p SET available=p.available+c.amount
FROM posted c WHERE p.id=c.wallet RETURNING p.available;
COMMIT;
SELECT available,(SELECT count(*) FROM credit WHERE wallet=7) AS credits
FROM prepaid WHERE id=7;
```

## Walk through the ambiguous outcomes

After the first reservation the balance should still be 400. The second reservation should return zero rows. The first verified settlement raises the balance to 2400. Replay exactly the same success and check that the wallet remains at 2400 and only one credit exists. Try a different amount before the first successful settlement and verify that no credit is created.

In production, validate the webhook signature and reconcile the actual provider object, account, environment, captured amount and currency against the stored request. Bind the provider payment identity uniquely within its scope. The SQL uses a fixed provider reference for demonstration. A zero row transition needs investigation unless an identical completed payment already explains it.

A timeout after dispatch is the dangerous case. Keep the request unresolved and retrieve the existing payment before attempting anything new. If provider idempotency protection may have expired, stop automatic resubmission until the previous outcome is known. Never turn an expired worker lease into permission to create a second payment.

## Bound legitimate repeated refills

One pending payment per wallet prevents concurrent duplicates. It does not prevent a sequence of successful refills during a traffic spike. Enforce a daily amount cap, cooldown and customer opt out under the wallet lock. Include unsettled reservations when calculating cap usage and store the effective policy with each decision.

After a confirmed decline, stop rapid retries and surface a payment action to the customer. Track the age of unresolved requests, repeated declines and credit mismatches. Reconcile the wallet projection against immutable usage and credit records. This example isolates the concurrency mechanism. A deployed billing system also needs authorization checks, a complete journal and separate handling for reversals and disputes.

## Verification checklist

- Start competing reservation transactions and confirm that exactly one unresolved request survives.
- Verify that queued funds cannot finance a new inference request and a wrong amount cannot settle the refill.
- Replay a confirmed success and check both the wallet total and the immutable credit count.
- Simulate a dispatcher crash after payment submission and require reconciliation before any replacement charge.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=ai-api-prepaid-wallet-auto-topup-race-fix)

## Frequently asked questions

### Why not use a random key on each retry?

A fresh key describes a different operation to the provider. Persist the refill identity before dispatch and reuse the same key and parameters across transport retries while the provider still protects that key.

### What if the webhook arrives before the API response?

Include the durable operation reference in permitted provider metadata and verify it against the actual payment. Apply the guarded transition once. A later API response should attach matching evidence without moving a paid request back to a pending state.

### Can I release a stuck request after ten minutes?

A timeout is a reason to investigate. A payment can succeed while the response is lost. Reclaim the worker lease separately, look up the provider state and require definitive failure or an explicit reviewed resolution before opening a replacement request.

## Technical references

- [PostgreSQL partial indexes](https://www.postgresql.org/docs/current/indexes-partial.html)

- [Stripe PaymentIntent lifecycle](https://docs.stripe.com/payments/payment-intents)

- [Stripe idempotent retry behavior](https://docs.stripe.com/api/idempotent_requests)

## Related guides

- [Prevent AI credit wallet race conditions with SQL](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-credit-wallet-race-conditions-sql.md)
- [Stripe webhook idempotency in PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-webhook-idempotency-postgresql.md)
- [Allocate rounding cents in a multi-currency PostgreSQL ledger](https://soldierking04d.github.io/dev-creator-tools/guides/multi-currency-cents-rounding-ledger-sql.md)
