# A double-entry ledger schema for PostgreSQL

> Build a balanced journal with immutable postings, composite currency keys and a deferred constraint that catches incomplete entries at commit.

[Test Your Own CSV Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=double-entry-ledger-schema-postgresql#ledger-reconciler)

## Follow the missing three dollars

A marketplace collects 100 dollars for a seller. The processor retains three dollars and increases the platform balance by 97. The seller agreement makes the platform responsible for the fee, so the seller is still owed 100. A transfer table with a single amount forces a choice between what the seller earned and what the platform received. Either choice leaves one report unexplained.

Record the collection as one journal with three lines. Using positive numbers for debits and negative numbers for credits, debit processor clearing by 9,700 cents, debit processing expense by 300 and credit seller payable by 10,000. The signed total is zero. A later bank deposit moves value from clearing to cash in another journal. The deposit has no effect on seller payable.

This example assumes one legal entity, one currency per journal and a fixed interpretation of the seller agreement. Different contracts can change which accounts absorb fees. Write down the economic explanation for each line and review it with the person responsible for the books before adopting an account mapping.

## Put the invariant at the transaction boundary

Each posting knows its journal, account, currency and signed amount. Two composite foreign keys force the currency to agree with both parent records. Repeating the currency on the posting gives the database a straightforward way to reject a dollar posting against a euro account. A unique external reference protects the journal against accidental replay.

A row check can reject zero amounts. Balance depends on every line, including lines that have yet to arrive during a transaction. The deferred constraint trigger below reads the completed journal at commit. A second trigger on header creation catches empty journals. Both assume an append-only application role that cannot update, delete or truncate these tables.

Run the script as a schema owner in an isolated database. The sample deliberately separates the insertion of the header from the insertion of its lines. Turn off any client behavior that commits each statement independently inside an explicit transaction.

```sql
CREATE TABLE book_account (
  account text, currency text,
  PRIMARY KEY (account, currency)
);
CREATE TABLE journal (
  ref text PRIMARY KEY,
  currency text NOT NULL,
  UNIQUE (ref, currency)
);
CREATE TABLE posting (
  ref text, line integer, currency text NOT NULL,
  account text NOT NULL, cents bigint NOT NULL CHECK (cents <> 0),
  PRIMARY KEY (ref, line),
  FOREIGN KEY (ref, currency) REFERENCES journal (ref, currency),
  FOREIGN KEY (account, currency) REFERENCES book_account
);
CREATE FUNCTION check_balance() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF (SELECT count(*) < 2 OR sum(cents) <> 0
      FROM posting WHERE ref = NEW.ref) THEN
    RAISE EXCEPTION 'Unbalanced journal %', NEW.ref;
  END IF;
  RETURN NULL;
END;
$$;
CREATE CONSTRAINT TRIGGER check_header AFTER INSERT ON journal
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION check_balance();
CREATE CONSTRAINT TRIGGER check_line AFTER INSERT ON posting
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
  EXECUTE FUNCTION check_balance();

BEGIN;
INSERT INTO book_account VALUES
  ('clearing','USD'), ('expense','USD'), ('seller','USD');
INSERT INTO journal VALUES ('collection_8','USD');
INSERT INTO posting VALUES
  ('collection_8',1,'USD','clearing',9700),
  ('collection_8',2,'USD','expense',300),
  ('collection_8',3,'USD','seller',-10000);
COMMIT;
```

## Keep a balanced journal closed

The example enforces balance for inserts. By itself it allows a later pair of balanced lines to be added to an existing journal. If a journal must be permanently sealed, expose a posting function that always creates a new header, accepts all lines together and rejects an existing reference. Revoke direct writes from ordinary application roles. Grant only the execution privileges needed for that function and secure its object lookup path.

A unique reference also deserves a content comparison. If the same collection arrives with a fee of 350 cents on retry, treating the conflict as success hides a material discrepancy. Compare the incoming normalized lines with the recorded set and retain the mismatch for review. A confirmed fee correction belongs in a new journal with its own source reference.

Deferred row triggers may scan a large journal repeatedly. The primary key beginning with the journal reference helps those scans, but the work still increases rapidly with line count. Benchmark representative settlements before loading an entire month into one header. Small journals per source movement often make investigations easier too.

## Trace balances back to their sources

Sum signed postings by account and currency to produce a trial balance. In this convention the liability appears as negative 10,000. A seller dashboard can display a positive amount owed by reversing that sign at presentation time. Keep the original accounting convention consistent across exports so the totals can be reconstructed without guessing which screen generated each number.

A balanced journal can still describe the wrong seller or duplicate a real payment under a new reference. Compare clearing movements to external statements and reconcile liabilities to the seller subledger. For the example, a bank deposit of 9,700 cents should clear the processor asset while leaving the seller liability untouched. If the liability falls when the deposit arrives, inspect the destination account mapping.

For historical reports, add both economic effective time and database recording time. An adjustment entered today for an earlier period changes a restated balance. Retaining both timestamps lets a reviewer reconstruct what operators actually knew when they closed that period.

## Verification checklist

- Remove the expense line in a fresh run. The commit should fail and leave no partial collection in the database.
- Attempt a posting against the same account name in an unregistered currency. Confirm that the foreign key rejects it immediately.
- Connect with the application role and verify that updates, deletes, truncation and direct additions to sealed journals all fail.

[Payment Ledger, Webhook Idempotency & AI-Credit Billing · $99 Production Kit](https://soldierking8.gumroad.com/l/mskxvc?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=double-entry-ledger-schema-postgresql)

## Frequently asked questions

### Why store signed amounts instead of debit and credit columns?

A signed amount makes summation simple and prevents a line from containing both sides. Two columns also work if a constraint requires exactly one positive side and the other side to be zero.

### Can one journal record a foreign exchange conversion?

This design uses a separate balanced journal for each currency. Link the journals with a conversion reference and retain the agreed rate, fee and rounding details. Never add nominal amounts across currencies.

### How do I correct a posting to the wrong seller?

Record a linked correction that removes the obligation from the incorrect payable account and establishes it on the correct one. Check for prior disbursements before allowing either seller to withdraw funds.

## Technical references

- [PostgreSQL constraints and foreign keys](https://www.postgresql.org/docs/current/ddl-constraints.html)

- [PostgreSQL deferred constraint triggers](https://www.postgresql.org/docs/current/sql-createtrigger.html)

## Related guides

- [PostgreSQL advisory locks vs SELECT FOR UPDATE when a row is missing](https://soldierking04d.github.io/dev-creator-tools/guides/postgresql-advisory-locks-vs-select-for-update.md)
- [Reconcile a Stripe subscription upgrade with signed proration lines](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-subscription-upgrade-proration-ledger.md)
- [Allocate rounding cents in a multi-currency PostgreSQL ledger](https://soldierking04d.github.io/dev-creator-tools/guides/multi-currency-cents-rounding-ledger-sql.md)
- [Stripe webhook idempotency in PostgreSQL](https://soldierking04d.github.io/dev-creator-tools/guides/stripe-webhook-idempotency-postgresql.md)
- [Prevent AI credit wallet race conditions with SQL](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-credit-wallet-race-conditions-sql.md)
