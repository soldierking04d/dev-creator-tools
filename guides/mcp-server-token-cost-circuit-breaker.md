# Build a token budget for noisy MCP tools

> Bound repeated search calls and oversized results before they enter the model context, then test the limits with a fake tool.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=mcp-server-token-cost-circuit-breaker#agent-auditor)

## Follow one search through the host

An assistant looking for the owner of a release flag calls a documentation search tool. The server returns forty long snippets, including copies of the same archived manual. The assistant asks for another page, receives the first page again and asks once more. The search endpoint reports a small number of successful requests. The model sees several copies of a large document.

Trace what actually crosses the boundary into the model request. An MCP tool result can carry text and structured content. A host may render one representation, both representations or a transformed summary. Counting only the number of documents on the server can miss duplication introduced by the adapter. Capture lengths and identifiers at each stage using a synthetic query that contains no sensitive data.

A useful first safeguard is a budget for the text returned by one tool during one task. It limits a specific source of context growth. The model also receives instructions, tool definitions, conversation history and other results. Those inputs and the generated response require their own accounting if the goal is to control total spend.

## Decide when a search should stop

The Python wrapper below allows four distinct calls and a combined allowance of 2,400 result tokens. These figures are illustrative. Supply the tokenizer appropriate for the model-facing text and a fetch adapter that validates the server response. Create one wrapper per task and reuse it for every search in that task. Each call receives the original query and a page identifier.

A repeated query and page opens the circuit before the network request. An oversized response opens it after the request but before the result is handed to the model. The wrapper remembers the stop reason, so switching to a new query cannot quietly reset an exhausted budget. The caller should catch BudgetExceeded and return a short status through a separately bounded control path.

The example runs sequentially. For a host with concurrent tools, reserve capacity atomically before dispatch and reconcile it after each response. Two workers reading the same remaining allowance can otherwise admit more text than the task permits.

```python
class BudgetExceeded(RuntimeError):
    pass

class SearchBudget:
    def __init__(self, count_tokens, calls=4, tokens=2400):
        self.count = count_tokens
        self.calls = calls
        self.remaining = tokens
        self.seen = set()
        self.reason = None

    def search(self, fetch, query, page):
        key = (query, page)
        if self.reason or self.calls <= 0 or key in self.seen:
            self.reason = self.reason or "repeat or call limit"
            raise BudgetExceeded(self.reason)
        self.calls -= 1
        self.seen.add(key)
        text = fetch(query, page)  # adapter returns validated model-facing text
        used = self.count(text)
        if used > self.remaining:
            self.reason = "result exceeds remaining token budget"
            raise BudgetExceeded(self.reason)
        self.remaining -= used
        return text
```

## Test with predictable results

For a small unit test, pass len as the counter and use simple ASCII strings from a fake fetch function. You are testing arithmetic in character units for this exercise. With an allowance of ten, return six characters for page one and four for page two. Both should pass. A further nonempty result should be rejected and subsequent attempts should stop before calling the fake server.

Start another instance and request the same page twice. Record the number of fetch invocations. Expect a single invocation and a clear duplicate reason. Then simulate a server returning identical text under two different page identifiers. The example admits both because it compares request keys. If this reflects real traffic, add a check for repeated document identifiers or normalized result fingerprints in the adapter.

Finally, replace the fake counter with the actual tokenizer and compare the admitted result totals with observed model request usage. Expect differences from message framing and repeated history. A host may send an earlier result again on later turns, so a one-time admission counter cannot stand in for a billing ledger.

## Reduce the payload at its source

Ask the server for document identifiers, titles and a short matching excerpt. Fetch the body of a selected document only when needed. Return a stable continuation cursor and make an exhausted search explicit. If the model needs one setting from an archived manual, a tool that retrieves a named section can avoid transferring every chapter.

Handle timeouts and malformed responses separately from oversized results. Apply transport size limits before parsing huge bodies, and put deadlines around slow calls. MCP supports cancellation notifications, but a late notification can arrive after the work has finished. A local timeout alone cannot prove that a remote operation stopped.

When the circuit opens, report which tool stopped, how much allowance remains and what evidence is already available. A useful partial answer might identify the two likely manuals and say that ownership remains unconfirmed. Keep the original search text out of routine logs when it might contain private material. Review counts and stop reasons before increasing any threshold.

## Verification checklist

- Verify that a repeated request is blocked before the fetch adapter runs a second time.
- Send a result that exactly fills the allowance and another that exceeds it by one measured unit.
- Compare model-facing text with the original tool result to detect duplicate structured and text representations.
- Confirm that restarting a single tool call cannot accidentally recreate the entire task budget.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=mcp-server-token-cost-circuit-breaker)

## Frequently asked questions

### Is this a dollar-denominated cap?

No. It bounds newly admitted search text under the supplied counter. A financial cap needs provider usage, applicable pricing, generated output and all other billable work, including requests that resend earlier results.

### Should errors consume the call allowance?

Usually yes for a bounded search loop. The example charges an attempt before fetching. If transient failures deserve a retry, implement a small explicit retry policy with a deadline and include those attempts in operational metrics.

### Can I truncate a large JSON response?

Cutting arbitrary bytes may create invalid data or remove a qualifier that changes the answer. Parse within a safe size limit, select complete authorized fields, and tell the caller which portion was omitted and how to retrieve it.

## Technical references

- [MCP tool results and error handling](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)

- [MCP cancellation semantics](https://modelcontextprotocol.io/specification/2025-06-18/basic/utilities/cancellation)

## Related guides

- [Compress MCP tool schemas without changing which calls are valid](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-tool-schema-token-compression.md)
- [Use a 3 KB handoff to reduce context drift](https://soldierking04d.github.io/dev-creator-tools/guides/stop-llm-context-rot-3kb-budget.md)
- [A pre-completion test gate for coding agents](https://soldierking04d.github.io/dev-creator-tools/guides/ai-agent-pre-completion-test-gate.md)
