# Compress MCP tool schemas without changing which calls are valid

> Measure a tools/list response, trim redundant prose and compare routing decisions against a fixed corpus before shipping a smaller tool catalog.

[Test Your Own Config Instantly in Browser — Free, Zero Login](https://soldierking04d.github.io/dev-creator-tools/index.html?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=mcp-tool-schema-token-compression#agent-auditor)

## Why a short question can start with a large prompt

An assistant answers a single order question but spends several seconds before making its first tool call. The connected server advertises dozens of tools. Each description includes the same onboarding paragraph, a full example response and policy text copied from an internal handbook. The user supplied seven words. The client may have supplied thousands more while preparing the model request.

First establish what the host actually sends. Some clients select a subset of tools, cache a stable prefix or load definitions on demand. Capture a sanitized discovery response and compare it with request diagnostics from the host. If only two tools reach the model, shrinking the other eighty may improve discovery traffic without reducing the billed input for that turn.

Separate three quantities in the experiment. Measure serialized bytes on the wire, tokenizer counts for the actual model input when available, and total cost per successful task including retries. A byte saving is easy to reproduce locally. A token saving depends on the tokenizer, serialization, caching and any wrappers added by the client.

## Rank the definitions and edit one description

Save one JSON RPC response from `tools/list` as `tools.json`. For a paginated catalog, collect each page and check for duplicate names before combining the tool arrays. Run the script below with Python 3. It expects a tool called `order_lookup` whose contract has been reviewed by its owner. Adapt the name and replacement sentence to the real behavior.

The script prints the current size of each definition, changes one description in memory and writes a separate candidate. The comparison strips only the edited top level field. All nested properties, required keys, enums, output schemas and annotations must survive the edit exactly. Inspect the size difference before using the candidate in a test client.

```python
import copy, json
from pathlib import Path

def size(value):
    return len(json.dumps(value, ensure_ascii=False,
                          separators=(",", ":")).encode("utf-8"))

original = json.loads(Path("tools.json").read_text(encoding="utf-8"))
tools = original["result"]["tools"]
for t in sorted(tools, key=size, reverse=True):
    print(size(t), t["name"])
candidate = copy.deepcopy(original)
after = candidate["result"]["tools"]
target, = [t for t in after if t["name"] == "order_lookup"]
target["description"] = (
    "Read one order by exact order ID in the current account. "
    "For partial matches use order_search."
)
for old, new in zip(tools, after):
    check = dict(new)
    if old["name"] == "order_lookup":
        check["description"] = old["description"]
    if check != old:
        raise ValueError(old["name"])
print("bytes saved", size(tools) - size(after))
Path("candidate.json").write_text(
    json.dumps(candidate, ensure_ascii=False, indent=2), encoding="utf-8")
```

## Keep the distinctions that change a decision

Suppose the catalog also contains `order_search` and `refund_lookup`. A description like “Get data” saves bytes and removes the only clue that one function requires an exact order identifier. Keep the accepted identifier, scope, side effects and nearest alternative. Move long tutorials into documentation that the client can retrieve when needed.

Build a small evaluation set with prompts for an exact order, an email search, an ambiguous number, a refund reference and a request to modify an order. For each, label the allowed tool names, the expected argument shape and whether the assistant should ask a question. A correct refusal to call anything counts as success on the ambiguous case.

Replay both catalogs against the same model configuration using a recording transport. Do not forward the calls to production services. Validate the arguments against the original schema and inspect the selected operation before returning a canned response. Repeat prompts that sometimes choose a different tool and report counts for each category separately.

## Watch for savings that disappear after deployment

A shorter field can cause an extra discovery round trip or a second model turn to recover a missing unit. Compare first call accuracy, invalid argument counts, median latency and input usage over complete tasks. Inspect the worst regressions individually. Confusing order and refund identifiers is more consequential than a minor delay on a read.

Keep the original catalog as a versioned fixture. Roll back the description change if a previously clear request starts picking a write operation or drops a required account selector. Enforce authorization and argument validation on the server regardless of the model’s choice. Descriptions influence routing and cannot enforce permission boundaries.

Once one change is understood, repeat on the next largest definition. Editing the entire catalog in a single pass makes it difficult to isolate a regression caused by a few deleted words.

## Verification checklist

- Collect every discovery page and record which definitions the host actually included for the test request.
- Report byte deltas separately from model input tokens and distinguish cached from uncached usage when possible.
- Verify that only reviewed descriptions changed and run valid and invalid argument fixtures against the original schema.
- Include a no-call case and a confusing neighboring operation in the routing comparison before rolling out the new text.

[AI Agent Rules & WAL Memory · $0+ Free Starter / $19 Complete Kit](https://soldierking8.gumroad.com/l/wahvap?utm_source=gh_pages&utm_medium=pseo_batch2&utm_campaign=mcp-tool-schema-token-compression)

## Frequently asked questions

### Can I replace repeated properties with references?

Only if every consumer in the path resolves the chosen schema dialect and references correctly. Test nested validation errors and client serialization first. A host that expands references before sending the request may erase the apparent savings.

### Is removing whitespace enough?

A server can emit compact JSON while the host parses and serializes it again. Measure a representation close to the model request before attributing input savings to formatting. The script normalizes whitespace on both sides of the comparison.

### Where do long response examples belong?

Keep examples that disambiguate a parameter close to that parameter. Put comprehensive response walkthroughs in separately accessible documentation. If the model must consult the walkthrough on nearly every call, measure that retrieval cost before deciding the split is worthwhile.

## Technical references

- [MCP tool discovery and schemas](https://modelcontextprotocol.io/specification/2025-06-18/server/tools)

- [JSON Schema object validation](https://json-schema.org/understanding-json-schema/reference/object)

## Related guides

- [Build a token budget for noisy MCP tools](https://soldierking04d.github.io/dev-creator-tools/guides/mcp-server-token-cost-circuit-breaker.md)
- [Use a 3 KB handoff to reduce context drift](https://soldierking04d.github.io/dev-creator-tools/guides/stop-llm-context-rot-3kb-budget.md)
- [Prevent AI-generated tests from passing when the implementation is broken](https://soldierking04d.github.io/dev-creator-tools/guides/prevent-ai-test-mock-cheating.md)
- [Build a Git pre-commit size gate for AI-generated diffs](https://soldierking04d.github.io/dev-creator-tools/guides/git-pre-commit-ai-diff-size-gate.md)
