# A production refactor checklist for a vibe-coded app

> Turn a working workshop signup demo into a testable service that handles concurrent reservations, retries and safe rollout.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=vibe-coding-production-refactor-checklist#agent-auditor)

## Start with two people clicking the same seat

A workshop signup demo looks finished. A visitor picks a seat, taps Reserve and sees a confirmation. The screen disables that seat for the next visitor. Open the same workshop in two browsers before either visitor reserves anything. Both see seat four available. Submit from both windows together. If both receive a confirmation, the most important production defect is already visible.

Trace the request from the button to storage. Many prototypes first read the seat list, decide that the selected seat is available and then append a reservation. Two requests can both pass that check before either writes. Disabling a button reduces repeated clicks in one browser. It cannot coordinate independent clients or a retry after a network interruption.

Write the business conditions in precise terms before restructuring the code. In this example a workshop seat can have one active owner and a member can reserve one seat per workshop. A repeat request for the same successful reservation should show that reservation again. Changing seats requires a separate operation. These choices determine the database constraints and what the interface must say when requests collide.

## Put the invariant in storage

The sample uses PostgreSQL and assumes a fresh development database. The primary key protects each workshop and seat pair. The separate unique constraint prevents one member from taking two seats in a workshop. The positive seat check catches one class of invalid input. It does not establish that the workshop exists or that seat ninety belongs to a room with twenty chairs.

In a real schema, reference the workshop’s inventory of valid seats and the appropriate member records. Derive the member identity from the authenticated session. Verify permission to join the workshop on the server. Treat the numeric identifiers in the example as test data. A client should never be allowed to choose another member’s identity just by changing a request field.

An insert that returns a row created a reservation. A conflict that returns nothing still needs interpretation. Check the authenticated member’s existing reservation in a subsequent read using a suitable transaction policy. Return the original success when it matches the requested seat. If the member has a different seat, offer the documented change workflow. Otherwise refresh availability without disclosing who took the seat.

```sql
-- PostgreSQL example for a fresh development database.
CREATE TABLE reservations (
    workshop_id bigint NOT NULL,
    seat_no integer NOT NULL CHECK (seat_no > 0),
    member_id bigint NOT NULL,
    PRIMARY KEY (workshop_id, seat_no),
    UNIQUE (workshop_id, member_id)
);

-- Run the same statement from two sessions with different member IDs.
INSERT INTO reservations (workshop_id, seat_no, member_id)
VALUES (17, 4, 81)
ON CONFLICT DO NOTHING
RETURNING workshop_id, seat_no, member_id;

-- A conflict needs classification using the authenticated member.
SELECT seat_no FROM reservations
WHERE workshop_id = 17 AND member_id = 81;
```

## Test retries, contention and interrupted responses

Use two independent database connections in a test environment. Begin a transaction in the first, reserve the seat and leave the transaction open briefly. In the second, attempt the same seat with another member. Commit the first transaction and inspect the second result. Repeat with the first transaction rolled back. A blocked request may have to wait for the competing transaction to finish before its outcome is known.

Move outward to the real service. Simulate a lost response after the database commits, then retry as the same member. Expect one stored reservation and a consistent confirmation. Repeat with the same member requesting a different seat. This distinguishes an accidental retry from a new intent. Exercise these through the browser as well, including a stale tab that was opened before the winning reservation.

If the service sends a notification, count those separately. The unique reservation protects the row, but a retry can still send a second message. Consider recording one notification event alongside the successful insert in the same transaction. Have a worker reconcile deliveries using a stable event identifier and the destination’s supported deduplication behavior.

## Plan the migration before changing live behavior

Inspect existing data for duplicate workshop seats and members with multiple reservations. Do that before applying uniqueness constraints to a populated table. Preserve the affected records and establish a resolution policy with the people responsible for the workshops. Automatically keeping the earliest row could invalidate a legitimate transfer or a later correction.

Rehearse the migration on a representative copy with sensitive data removed. Measure how long writes are blocked and check that both the old and new application versions handle conflicts during the rollout. Decide how to stop new bookings temporarily if a rollback would reintroduce unsafe writes. A code rollback cannot undo confirmations already seen by customers.

Watch the outcomes that matter after release. Count confirmed reservations, conflicting requests, repeat successes and unexplained errors separately. Compare stored reservations with the confirmations users received in the test environment. A rise in conflicts may simply reflect a popular event. Two successful owners for one seat, however, should stop the rollout immediately.

## Verification checklist

- Verify one owner per valid seat and one seat per authenticated member within each workshop.
- Repeat the same reservation after a simulated lost response and inspect both stored rows and notification attempts.
- Exercise a stale browser tab and confirm the losing visitor gets a useful choice without seeing another member’s details.
- Rehearse duplicate resolution, migration timing and the fallback procedure before applying constraints to existing data.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=vibe-coding-production-refactor-checklist)

## Frequently asked questions

### Should I rewrite the whole prototype first?

Keep the working user journey and add a test that reproduces the collision. Fix the storage boundary and its error handling first. Extract additional components when doing so makes a specific behavior easier to test or change.

### How would cancellations affect this schema?

The example stores current reservations only. If cancelled records must remain in the same table, design uniqueness around active rows or separate current ownership from history. Test cancellation and rebooking together before choosing the migration.

### Why might two users still see success with a unique constraint?

The service may treat every completed SQL statement as success. An insert using conflict handling can complete without inserting a row. Check the returned result and the authenticated member’s actual reservation before displaying confirmation.

## Technical references

- [PostgreSQL constraints](https://www.postgresql.org/docs/current/ddl-constraints.html)

- [PostgreSQL INSERT and conflicts](https://www.postgresql.org/docs/current/sql-insert.html)

## Related guides

- [A pre-completion test gate for coding agents](https://soldierking04d.github.io/dev-creator-tools/guides/ai-agent-pre-completion-test-gate.md)
- [Claude Code subagent context isolation when two reviewers disagree](https://soldierking04d.github.io/dev-creator-tools/guides/claude-code-subagent-context-isolation.md)
